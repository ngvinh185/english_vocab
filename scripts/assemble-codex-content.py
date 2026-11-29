"""Build locally authored Codex vocabulary from a compact, reviewable text ledger.

No SDK, account, model API or network is used. Each row supplies an original
example and translation; source IDs and source meanings remain traceable.
"""
import json
import re
from pathlib import Path
from curate_vocabulary import load_source, TOPICS

root=Path(__file__).resolve().parent.parent
groups=json.loads((root/'data/curation/codex-groups.json').read_text(encoding='utf-8'))
rows=[]
for file in sorted((root/'data/curation').glob('codex-*.txt')):
    for line_number,line in enumerate(file.read_text(encoding='utf-8').splitlines(),1):
        if not line.strip() or line.startswith('#'):
            continue
        fields=line.split('|')
        if len(fields)<5:
            raise ValueError(f'{file.name}:{line_number}: missing fields')
        key,example,translation,level,topic=fields[:5]
        selectors=key.split('.')
        group=groups[int(selectors[0])]
        sources=group['entries'] if len(selectors)==1 else [group['entries'][int(selectors[1])]]
        editorial_pos=fields[5] if len(fields)>5 else ''
        pattern=fields[6] if len(fields)>6 else ''
        overrides=(fields[7] if len(fields)>7 else '').split('~')
        overrides+=['']*(3-len(overrides))
        for source in sources:
            word,meaning,ipa=overrides[:3]
            word=word or source['word']
            meaning=meaning or source['meaning']
            pos=editorial_pos or source['pos'] or 'expression'
            ipa=ipa or source['ipa']
            patterns=[]
            if pattern:
                form,pattern_meaning=pattern.split('~',1)
                patterns=[{'form':form,'meaning':pattern_meaning,'example':example,'translation':translation}]
            row={'id':source['id'],'word':word,'meaning':meaning,'pos':pos,'ipa':ipa,'example':example,
                 'translation':translation,'level':int(level),'topic':TOPICS[int(topic)],'patterns':patterns,
                 'collocations':[],'publish':True,'correction':'Biên soạn ví dụ và bản dịch bằng Codex; chuẩn hóa khi cần.',
                 'authorship':'LexiLane · biên soạn với Codex'}
            if len(selectors)>2:
                row['id']=source['id']+'-'+selectors[2]
                row['source_id']=source['id']
            rows.append(row)
ids=[row['id'] for row in rows]
if len(ids)!=len(set(ids)):
    raise ValueError('Duplicate editorial row IDs')
(root/'data/curation/codex-authored.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'codexEntries':len(rows),'coveredSources':len({r.get('source_id',r['id']) for r in rows})}))
