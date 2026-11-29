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

def example_rows():
    rows=json.loads(LEDGER.read_text(encoding='utf-8')) if LEDGER.exists() else []
    for path in sorted((ROOT/'data/illustrations/authored').glob('*.json')):
        rows.extend(json.loads(path.read_text(encoding='utf-8')))
    if len({row['id'] for row in rows})!=len(rows):raise ValueError('Duplicate illustration IDs')
    by_id={row['id']:row for row in rows}
    fixes=ROOT/'data/illustrations/review-fixes.json'
    for fix in json.loads(fixes.read_text(encoding='utf-8')) if fixes.exists() else []:
        row=by_id[fix['id']]
        if fix.get('published'):
            row['previousExample']=row['example'];row['previousTranslation']=row['translation']
        row.update({k:v for k,v in fix.items() if k not in ['id','published']})
    corrections=ROOT/'data/illustrations/corrections.json'
    for correction in json.loads(corrections.read_text(encoding='utf-8')) if corrections.exists() else []:
        row=by_id.get(correction['id'])
        if row is None:continue
        if row['word'] not in [correction['word'],correction.get('correctedWord',correction['word'])] or row['meaning'] not in [correction['originalMeaning'],correction['meaning']]:
            raise ValueError('Illustration correction source changed: '+row['id'])
        row.update(word=correction.get('correctedWord',correction['word']),meaning=correction['meaning'])
    return rows

def apply(data):
    ledger=example_rows()
    by_id={e['id']:e for e in data['entries']}
    corrections=ROOT/'data/illustrations/corrections.json'
    for row in json.loads(corrections.read_text(encoding='utf-8')) if corrections.exists() else []:
        entry=by_id[row['id']]
        if entry['word'] not in [row['word'],row.get('correctedWord',row['word'])] or entry['meaning'] not in [row['originalMeaning'],row['meaning']]:
            raise ValueError('Correction source changed: '+row['id'])
        entry['source_correction']={'word':row['word'],'meaning':row['originalMeaning'],'pos':row.get('originalPos',entry.get('pos','')),'ipa':row.get('originalIpa',entry.get('ipa','')),'patterns':row.get('originalPatterns',entry.get('patterns',[]))}
        entry.update(word=row.get('correctedWord',row['word']),meaning=row['meaning'],pos=row.get('pos',entry.get('pos','')),ipa=row.get('ipa',entry.get('ipa','')))
        if 'patterns' in row:entry['patterns']=row['patterns']
    for row in ledger:
        entry=by_id[row['id']]
        if (entry['word'],entry['meaning'])!=(row['word'],row['meaning']):
            raise ValueError('Illustration sense changed: '+row['id'])
        old_pair=(entry.get('example'),entry.get('translation'))
        previous_pair=(row.get('previousExample'),row.get('previousTranslation'))
        if entry.get('example') and entry['example']!=row['example'] and old_pair!=previous_pair:
            raise ValueError('Refusing to replace an existing example: '+row['id'])
        entry.update(example=row['example'],translation=row['translation'],
                     authorship='Ví dụ và bản dịch do LexiLane biên soạn',reviewStatus='illustrated')
        if row.get('previousExample') and row.get('previousTranslation'):
            entry['example_correction']={'example':row['previousExample'],'translation':row['previousTranslation']}
    data['authoredContentCount']=sum(bool(e.get('example') and e.get('translation')) for e in data['entries'])
    data['sourceOnlyCount']=len(data['entries'])-data['authoredContentCount']
    data['note']='Ví dụ và bản dịch do LexiLane biên soạn. Bậc học dùng để sắp xếp học liệu, không phải danh sách từ chính thức hoặc dự báo điểm của ETS; bậc tạm xếp theo tần suất và chủ đề có thể được điều chỉnh.'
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
