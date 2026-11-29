"""Audit original example coverage and the selected source-sense mappings."""
import json,re,runpy
from pathlib import Path
root=Path(__file__).resolve().parents[1]
catalogue=json.loads((root/'dist/data/catalogue.json').read_text(encoding='utf-8'))
entries={e['id']:e for e in catalogue['entries']}
ledger=runpy.run_path(str(root/'scripts/apply-illustrations.py'))['example_rows']()
assert len({r['id'] for r in ledger})==len(ledger)
for row in ledger:
    saved=entries[row['id']]
    for field in ['word','meaning','example','translation']:assert saved[field]==row[field],(row['id'],field)
    assert len(row['example'].split())>=4 and len(row['translation'].split())>=3,row['id']
    word=re.sub(r'\s*\((?:phr v|v phr|phr|n|v|adj|adv)\)\s*$','',row.get('targetForm',row['word']),flags=re.I).casefold()
    word=word.replace('(someone)','someone')
    if word.startswith('isp ('):word='isp'
    assert re.search(r'(?<!\w)'+re.escape(word)+r'(?:s|es|ing|ed)?(?!\w)',row['example'].casefold()),(row['word'],row['example'])
complete=sum(bool(e['example'] and e['translation']) for e in entries.values())
assert complete==catalogue['authoredContentCount']
assert len(entries)-complete==catalogue['sourceOnlyCount']
assert complete==len(entries),'Every published word/sense needs a bilingual example'
print(json.dumps({'originalExamplesAdded':len(ledger),'totalWithExamples':complete,'remaining':len(entries)-complete}))
