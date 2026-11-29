"""Build dist/data/catalogue.json: authored entries + collected source rows, curated by scripts/curate.py.

All curation decisions (sense identity, relevance, level, topic) live in curate.py; this file only does I/O.
"""
import json,runpy,sys
from collections import Counter
from pathlib import Path

root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'scripts'))
from curate import curate

runpy.run_path(str(root/'scripts/build-catalogue.py'),run_name='__main__')
path=root/'dist/data/catalogue.json'
data=json.loads(path.read_text(encoding='utf-8'))
raw=json.loads((root/'data/prep/catalogue.unreviewed.json').read_text(encoding='utf-8'))
raw+=json.loads((root/'data/topic-sources/catalogue.deduplicated.unreviewed.json').read_text(encoding='utf-8'))
apply=runpy.run_path(str(root/'scripts/apply-illustrations.py'))['apply']
result=curate(data['entries'],raw,illustrate=lambda entries:apply({'entries':entries})['entries'])
entries=result['entries'];with_examples=sum(bool(e.get('example') and e.get('translation')) for e in entries)
data.update(entries=entries,sourceCount=73,sourceItems=len(raw),authoredContentCount=with_examples,sourceOnlyCount=len(entries)-with_examples,
            note='Ví dụ và bản dịch do LexiLane biên soạn. Bậc học dùng để sắp xếp học liệu, không phải danh sách từ chính thức hoặc dự báo điểm của ETS; bậc tạm xếp theo tần suất và chủ đề có thể được điều chỉnh.')
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
report={'published':len(entries),'withExamples':with_examples,'held':result['held'],
        'heldReasons':dict(Counter(row['reason'] for row in result['held'])),
        'levels':dict(Counter(e['level'] for e in entries)),'staging':'wordfreq 3.1.1; provisional frequency bands; not an ETS score mapping'}
(root/'data/topic-sources/publication-summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='held'},ensure_ascii=False))
