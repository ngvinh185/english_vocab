"""Apply reviewed, original bilingual examples by stable source entry ID.

Batch files identify a topic and explicitly selected words. Materializing the
ledger records the original gloss too, so rebuilding never applies a sentence
to a newly introduced sense merely because its headword is the same.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
PATH=ROOT/'dist/data/catalogue.json'
LEDGER=ROOT/'data/illustrations/examples.json'

def apply(data):
    ledger=json.loads(LEDGER.read_text(encoding='utf-8')) if LEDGER.exists() else []
    by_id={e['id']:e for e in data['entries']}
    corrections=ROOT/'data/illustrations/corrections.json'
    for row in json.loads(corrections.read_text(encoding='utf-8')) if corrections.exists() else []:
        entry=by_id[row['id']]
        if entry['word']!=row['word'] or entry['meaning'] not in [row['originalMeaning'],row['meaning']]:
            raise ValueError('Correction source changed: '+row['id'])
        entry['meaning']=row['meaning']
    for row in ledger:
        entry=by_id[row['id']]
        if (entry['word'],entry['meaning'])!=(row['word'],row['meaning']):
            raise ValueError('Illustration sense changed: '+row['id'])
        if entry.get('example') and entry['example']!=row['example']:
            raise ValueError('Refusing to replace an existing example: '+row['id'])
        entry.update(example=row['example'],translation=row['translation'],
                     authorship='Ví dụ và bản dịch do LexiLane biên soạn',reviewStatus='illustrated')
    data['authoredContentCount']=sum(bool(e.get('example') and e.get('translation')) for e in data['entries'])
    data['sourceOnlyCount']=len(data['entries'])-data['authoredContentCount']
    return data

if __name__=='__main__':
    import sys
    data=json.loads(PATH.read_text(encoding='utf-8'))
    ledger=json.loads(LEDGER.read_text(encoding='utf-8')) if LEDGER.exists() else []
    covered={r['id'] for r in ledger}
    for filename in sys.argv[1:]:
        topic=None
        for number,line in enumerate(Path(filename).read_text(encoding='utf-8').splitlines(),1):
            if line.startswith('# topic: '):topic=line.removeprefix('# topic: ').strip();continue
            if not line.strip() or line.startswith('#'):continue
            words,example,translation=[x.strip() for x in line.split('|||')]
            if not topic or not example or not translation:raise ValueError((filename,number))
            for word in words.split(';;'):
                matches=[e for e in data['entries'] if e['topic']==topic and e['word'].casefold()==word.strip().casefold()]
                if not matches:raise ValueError('Unknown target: '+word+' / '+str(topic))
                for e in matches:
                    if e['id'] in covered or e.get('example'):continue
                    ledger.append({**{k:e[k] for k in ['id','word','meaning']},'example':example,'translation':translation,'batch':Path(filename).name})
                    covered.add(e['id'])
    LEDGER.parent.mkdir(parents=True,exist_ok=True)
    LEDGER.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    data=apply(data)
    PATH.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print(json.dumps({'total':len(data['entries']),'withExamples':data['authoredContentCount'],'missing':data['sourceOnlyCount'],'newLedger':len(ledger)},ensure_ascii=False))
