"""Catalogue curation: the one place that decides sense identity, level and topic.

    curate(authored, raw, illustrate=..., freq=...) -> {'entries': [...], 'held': [...]}

Pure: reads and writes no files. `illustrate` applies the example ledger by stable id (it runs before
merging, because the ledger addresses entries by their original id and gloss).
Levels are LexiLane's study order, not an ETS mapping. Authored levels always win.
"""
import re,unicodedata

LEVELS=(350,550,750,900)
POS_TAG=r'\(\s*(?:n|v|adj|adv|prep|noun|verb)(?:\s*[,/]\s*(?:n|v|adj|adv|prep))*\.?\s*\)'
# Themed general-English source pages: their rows get the page's own topic, not a guessed TOEIC topic.
SOURCE_TOPICS=(('bang-dong-tu-bat-quy-tac','Động từ bất quy tắc'),('100-tu-vung-cac-con-vat','Động vật'),
               ('tu-vung-tieng-anh-ve-co-the-nguoi','Cơ thể người'))
BLOCKED={'shit'}
TOPIC_RULES=[('Tuyển dụng',r'recruit|hiring|interview|applying|job advertis|nghe nghiep|tuyen dung|dao tao'),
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

def _norm(value):
    return re.sub(r'\s+',' ',unicodedata.normalize('NFKC',value).casefold()).strip()
def word_key(value):
    return _norm(re.sub(POS_TAG,'',value,flags=re.I)).strip(' .,:;')
def _pair_key(word,meaning):
    return word_key(word),re.sub(r'\s+',' ',re.sub(r'[^\w\s]',' ',_norm(meaning))).strip()
def _glosses(meaning):
    meaning=re.sub(POS_TAG,'',meaning,flags=re.I)
    return [g for g in (_norm(part).strip(' .') for part in re.split(r'[,;/]',meaning)) if g]

def level_of(word,sources,freq):
    """Frequency band; TOEIC-listed words get lower cut-offs so receipt/brochure/invoice are not ranked as rare."""
    word=re.sub(r'\s*\([^)]*\)','',word).strip() or word  # "(phr v)" labels distort frequency
    f=freq(word)
    cuts=(4.5,3.2,2.5) if any('toeic' in s for s in sources) else (4.7,4.0,3.2)
    level=next((lv for lv,cut in zip(LEVELS,cuts) if f>=cut),900)
    return max(550,level) if len(word.split())>1 else level

def topic_of(row):
    text=' '.join(row.get('topics',row.get('sections',[])))
    text=''.join(c for c in unicodedata.normalize('NFD',text.casefold()) if not unicodedata.combining(c)).replace('đ','d')
    return next((topic for topic,pattern in TOPIC_RULES if re.search(pattern,text)),'Đời sống')

def source_topic(entry):
    """Topic of the one themed page all of an unauthored entry's sources come from, else None."""
    if entry.get('levelMethod')!='frequency-provisional':return None
    topics={next((t for tag,t in SOURCE_TOPICS if tag in s),None) for s in entry['sources']}
    return topics.pop() if len(topics)==1 and None not in topics else None

def _add_source_rows(authored,raw,freq,held):
    entries=list(authored);by_pair={_pair_key(e['word'],e['meaning']):e for e in entries}
    covered={i for e in entries for i in [e['id'],*e.get('aliases',[])]}
    known={}
    for e in authored:
        k=word_key(e['word'])
        if k not in known or e['level']<known[k]['level']:known[k]=e
    for row in raw:
        if row['id'] in covered:continue
        sources=list(dict.fromkeys(s['source'] if isinstance(s,dict) else s for s in row.get('sources',[])))
        pair=_pair_key(row['word'],row['meaning'])
        if pair in by_pair:
            existing=by_pair[pair]
            existing['sources']=list(dict.fromkeys(existing['sources']+sources))
            if row['id'] not in existing['aliases']:existing['aliases'].append(row['id'])
            covered.add(row['id']);continue
        word=re.sub(POS_TAG,'',row['word'],flags=re.I).strip();meaning=row['meaning'].strip()
        if not word or not meaning or len(word)>160 or len(meaning)>2000 or not re.search('[A-Za-z]',word):
            held.append({'id':row['id'],'word':word,'reason':'missing_or_invalid_vocabulary_fields'});continue
        previous=known.get(word_key(word))
        patterns=[{'form':word+' → '+f['past']+' → '+f['past_participle'],'meaning':'Nguyên mẫu → quá khứ → quá khứ phân từ','example':'','translation':''}
                  for f in row.get('forms',[]) if f.get('past') and f.get('past_participle')]
        entry={'id':row['id'],'word':word,'meaning':meaning,'pos':row.get('pos',''),'ipa':row.get('ipa',''),
               'level':previous['level'] if previous else level_of(word,sources,freq),
               'topic':previous['topic'] if previous else topic_of(row),'parts':row.get('parts',[]),'sources':sources,
               'example':'','translation':'','patterns':patterns,'collocations':[],'aliases':[row['id']],
               'authorship':'Từ, nghĩa và IPA tham khảo từ nguồn được dẫn','reviewStatus':'source',
               'levelMethod':'inherited-editorial' if previous else 'frequency-provisional'}
        entries.append(entry);by_pair[pair]=entry;covered.add(row['id'])
    return entries

def _merge_senses(entries):
    """Same word + a shared gloss or the same authored example = one sense. Merged ids stay in `aliases`."""
    groups={}
    for e in entries:groups.setdefault(word_key(e['word']),[]).append(e)
    out=[]
    for rows in groups.values():
        parent=list(range(len(rows)))
        def find(i):
            while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
            return i
        seen={}
        for i,row in enumerate(rows):
            for g in _glosses(row['meaning'])+(['example:'+_norm(row['example'])] if row.get('example') else []):
                if g in seen:parent[find(i)]=find(seen[g])
                else:seen[g]=i
        clusters={}
        for i,row in enumerate(rows):clusters.setdefault(find(i),[]).append(row)
        for cluster in clusters.values():
            cluster.sort(key=lambda e:(e['reviewStatus']=='editorial',bool(e.get('patterns')),bool(e.get('collocations')),len(e['meaning'])),reverse=True)
            main=dict(cluster[0]);have=set(_glosses(main['meaning']))
            for other in cluster[1:]:
                plain=re.sub(r'\s*\((?:n|v|adj|adv|prep|noun|verb)\)','',other['meaning'],flags=re.I)
                extra=[g for g in re.split(r'\s*[,;/]\s*',plain.strip()) if g and _norm(g).strip(' .') not in have]
                if extra:main['meaning']+=', '+', '.join(extra);have.update(_norm(g).strip(' .') for g in extra)
                main['level']=min(main['level'],other['level'])
                if not main.get('pos'):main['pos']=other.get('pos','')
                if not main.get('ipa'):main['ipa']=other.get('ipa','')
                if not main.get('example') and other.get('example'):main['example'],main['translation']=other['example'],other['translation']
                forms={p['form'] for p in main.get('patterns',[])}
                main['patterns']=main.get('patterns',[])+[p for p in other.get('patterns',[]) if p['form'] not in forms]
                for k in ('collocations','sources','parts'):main[k]=list(dict.fromkeys(main.get(k,[])+other.get(k,[])))
                main['aliases']=list(dict.fromkeys(main.get('aliases',[])+[other['id']]+other.get('aliases',[])))
            out.append(main)
    return out

def curate(authored,raw,illustrate=lambda entries:entries,freq=None):
    if freq is None:
        from wordfreq import zipf_frequency
        freq=lambda word:zipf_frequency(word,'en')
    held=[]
    entries=illustrate(_add_source_rows(authored,raw,freq,held))
    kept=[]
    for e in entries:
        if word_key(e['word']) in BLOCKED and e.get('reviewStatus')!='editorial':
            held.append({'id':e['id'],'word':e['word'],'meaning':e['meaning'],'reason':'blocked_word'});continue
        e['topic']=source_topic(e) or e['topic']
        kept.append(e)
    order=lambda e:(e['level'],e['topic'],e['word'].casefold(),e['meaning'])
    entries=sorted(_merge_senses(sorted(kept,key=order)),key=order)  # pre-sort: the merged entry's main gloss must not depend on input order
    return {'entries':entries,'held':held}
