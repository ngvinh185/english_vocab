"""Publish all usable word/gloss facts; keep missing authored examples explicitly empty.

Provisional stages for new facts use general English frequency, not an ETS mapping.
Previously authored levels, examples and corrections take precedence.
"""
import json,re,runpy,unicodedata
from collections import Counter
from pathlib import Path
from wordfreq import zipf_frequency

root=Path(__file__).resolve().parent.parent
runpy.run_path(str(root/'scripts/build-catalogue.py'),run_name='__main__')
path=root/'dist/data/catalogue.json'
data=json.loads(path.read_text(encoding='utf-8'))
authored=data['entries'];entries=list(authored);held=[]
def normalized(value):
    return re.sub(r'\s+',' ',unicodedata.normalize('NFKC',value).casefold()).strip()
def word_key(value):
    value=re.sub(r'\(\s*(?:n|v|adj|adv|prep|noun|verb)(?:\s*[,/]\s*(?:n|v|adj|adv|prep))*\.?\s*\)','',value,flags=re.I)
    return normalized(value).strip(' .,:;')
def meaning_key(value):
    return re.sub(r'\s+',' ',re.sub(r'[^\w\s]',' ',normalized(value))).strip()
def key(row):return word_key(row['word']),meaning_key(row['meaning'])
by_pair={key(e):e for e in entries}
covered={id for e in entries for id in [e['id'],*e.get('aliases',[])]}
known={}
for e in authored:
    k=word_key(e['word'])
    if k not in known or e['level']<known[k]['level']:known[k]=e
rules=[('Tuyển dụng',r'recruit|hiring|interview|applying|job advertis|nghe nghiep|tuyen dung|dao tao'),
       ('Tài chính',r'banking|accounting|investment|financial|taxes|salaries|benefits|invoice|ngan hang|ke toan|tai chinh|luong|phuc loi'),
       ('Công nghệ',r'computer|electronic|technology|may tinh|cong nghe|dien tu'),
       ('Giao thông',r'shipping|airlines|traffic|transport|giao thong|van chuyen|hang khong'),
       ('Sức khỏe',r'hospital|pharmacy|health|body|co the|bo phan|benh vien|suc khoe|hieu thuoc'),
       ('Du lịch',r'travel|hotel|du lich|khach san'),
       ('Công việc',r'office|conference|correspondence|procedures|van phong|hoi nghi|thu tin'),
       ('Kinh doanh',r'contract|marketing|warrant|business|inventory|product development|quality control|renting|leasing|hop dong|bao hanh|kinh doanh|hang hoa'),
       ('Mua sắm',r'shopping|ordering|mua sam|dat hang'),
       ('Học tập',r'education|school|university|hoc tap|truong hoc'),
       ('Giao tiếp',r'emotion|communication|conversation|cam xuc|giao tiep')]
def topic_of(row):
    text=' '.join(row.get('topics',row.get('sections',[])))
    text=''.join(c for c in unicodedata.normalize('NFD',text.casefold()) if not unicodedata.combining(c)).replace('đ','d')
    return next((topic for topic,pattern in rules if re.search(pattern,text)),'Đời sống')
def stage(word):
    freq=zipf_frequency(word,'en')
    level=350 if freq>=4.7 else 550 if freq>=4 else 750 if freq>=3.2 else 900
    if len(word.split())>1:level=max(550,level)
    return level
raw=json.loads((root/'data/prep/catalogue.unreviewed.json').read_text(encoding='utf-8'))
raw+=json.loads((root/'data/topic-sources/catalogue.deduplicated.unreviewed.json').read_text(encoding='utf-8'))
for row in raw:
    if row['id'] in covered:continue
    pair=key(row)
    sources=[s['source'] if isinstance(s,dict) else s for s in row.get('sources',[])]
    if pair in by_pair:
        existing=by_pair[pair]
        existing['sources']=list(dict.fromkeys(existing['sources']+sources))
        if row['id'] not in existing['aliases']:existing['aliases'].append(row['id'])
        covered.add(row['id']);continue
    word=re.sub(r'\(\s*(?:n|v|adj|adv|prep|noun|verb)(?:\s*[,/]\s*(?:n|v|adj|adv|prep))*\.?\s*\)','',row['word'],flags=re.I).strip()
    meaning=row['meaning'].strip()
    if not word or not meaning or len(word)>160 or len(meaning)>2000 or not re.search('[A-Za-z]',word):
        held.append({'id':row['id'],'word':word,'reason':'missing_or_invalid_vocabulary_fields'});continue
    previous=known.get(word_key(word));level=previous['level'] if previous else stage(word)
    topic=previous['topic'] if previous else topic_of(row)
    forms=row.get('forms',[]);patterns=[]
    for form in forms:
        if form.get('past') and form.get('past_participle'):
            patterns.append({'form':word+' → '+form['past']+' → '+form['past_participle'],'meaning':'Nguyên mẫu → quá khứ → quá khứ phân từ','example':'','translation':''})
    entry={'id':row['id'],'word':word,'meaning':meaning,'pos':row.get('pos',''),'ipa':row.get('ipa',''),
           'level':level,'topic':topic,'parts':row.get('parts',[]),'sources':list(dict.fromkeys(sources)),
           'example':'','translation':'','patterns':patterns,'collocations':[],'aliases':[row['id']],
           'authorship':'Từ, nghĩa và IPA tham khảo từ nguồn được dẫn','reviewStatus':'source',
           'levelMethod':'inherited-editorial' if previous else 'frequency-provisional'}
    entries.append(entry);by_pair[pair]=entry;covered.add(row['id'])
entries.sort(key=lambda e:(e['level'],e['topic'],e['word'].casefold(),e['meaning']))
data.update(entries=entries,sourceCount=73,sourceItems=len(raw),authoredContentCount=len(authored),
            sourceOnlyCount=len(entries)-len(authored),
            note='Bậc học do LexiLane sắp xếp, không phải danh sách ETS hoặc dự báo điểm. Mục mới thu thập chưa có ví dụ biên soạn; bậc tạm xếp theo tần suất tiếng Anh và chủ đề, có thể điều chỉnh.')
data=runpy.run_path(str(root/'scripts/apply-illustrations.py'))['apply'](data)
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
report={'published':len(entries),'authored':data['authoredContentCount'],'sourceOnly':data['sourceOnlyCount'],'held':held,
        'levels':dict(Counter(e['level'] for e in entries)),'staging':'wordfreq 3.1.1; provisional frequency bands; not an ETS score mapping'}
(root/'data/topic-sources/publication-summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report,ensure_ascii=False))
