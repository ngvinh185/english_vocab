"""Validate authored material, keep provenance, merge equivalent senses, build static catalogue."""
import json
import re
from collections import Counter
from pathlib import Path
from curate_vocabulary import load_source

root=Path(__file__).resolve().parent.parent
source={e['id']:e for e in load_source()}
drafts=[json.loads(line) for line in (root/'data/curation/authored.jsonl').read_text(encoding='utf-8').splitlines()]
grouped,held={},[]
for row in drafts:
    if row['id'] not in source:
        raise ValueError('Unknown source ID')
    if not row['publish']:
        held.append(row)
        continue
    if not all(row.get(k) for k in ['word','meaning','example','translation','pos']) or row['level'] not in [350,550,750,900]:
        raise ValueError('Incomplete authored entry '+row['id'])
    if any(not all(p.get(k) for k in ['form','meaning','example','translation']) for p in row['patterns']):
        raise ValueError('Incomplete usage pattern '+row['id'])
    if len(row['word'])>160 or len(row['meaning'])>2000 or len(row['patterns'])>30:
        raise ValueError('Entry exceeds app limits')
    key=(re.sub(r'\s+',' ',row['word']).strip().casefold(),row['meaning'].strip().casefold())
    if key not in grouped:
        grouped[key]={k:v for k,v in row.items() if k not in ['correction','publish']}
        grouped[key].update({'sources':[],'parts':[],'aliases':[],'authorship':'LexiLane · biên soạn với Claude','reviewStatus':'editorial'})
    entry=grouped[key]
    original=source[row['id']]
    entry['aliases'].append(row['id'])
    entry['level']=min(entry['level'],row['level'])
    for part in original['parts']:
        if part not in entry['parts']:
            entry['parts'].append(part)
    for s in original['sources']:
        if s['source'] not in entry['sources']:
            entry['sources'].append(s['source'])
entries=sorted(grouped.values(),key=lambda e:(e['level'],e['topic'],e['word'].casefold()))
result={'entries':entries,'sourceCount':51,'sourceItems':len(source),'authoredItems':len(drafts),'heldItems':len(held),
        'note':'Mốc 350/550/750/900+ là cách biên soạn học liệu của LexiLane, không phải danh sách từ chính thức hoặc cam kết điểm TOEIC.'}
(root/'dist/data').mkdir(exist_ok=True)
(root/'dist/data/catalogue.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
(root/'data/curation/held.json').write_text(json.dumps(held,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'published':len(entries),'authored':len(drafts),'sourceItems':len(source),'levels':dict(Counter(e['level'] for e in entries))}))
