"""Merge saved Firecrawl facts with earlier facts; do not publish source examples."""
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit,urlunsplit
from bs4 import BeautifulSoup
from prep_catalogue import extract_page,clean

root=Path(__file__).resolve().parent.parent
out=root/'data/topic-sources'
out.mkdir(parents=True,exist_ok=True)
def save(name,value):
    (out/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def canonical_url(url):
    p=urlsplit(url)
    return urlunsplit((p.scheme,p.netloc,p.path.rstrip('/'),'',''))
def word_key(word):
    word=unicodedata.normalize('NFKC',word).casefold().replace('’',"'")
    word=re.sub(r'\(\s*(?:n|v|adj|adv|prep|noun|verb)(?:\s*[,/]\s*(?:n|v|adj|adv|prep))*\.?\s*\)','',word)
    return re.sub(r'\s+',' ',word).strip(' .,:;')
def meaning_key(meaning):
    return re.sub(r'[^\w\s]',' ',unicodedata.normalize('NFKC',meaning).casefold()).strip()
def pair_key(row):
    return word_key(row['word']),re.sub(r'\s+',' ',meaning_key(row['meaning']))

baseline=json.loads((root/'data/prep/catalogue.unreviewed.json').read_text(encoding='utf-8'))
published=json.loads((root/'dist/data/catalogue.json').read_text(encoding='utf-8'))['entries']
old_pairs={pair_key(e):e['id'] for e in baseline+published}
old_words={word_key(e['word']) for e in baseline+published}
old_pages={canonical_url(e['url']):e for e in json.loads((root/'data/prep/sources.json').read_text(encoding='utf-8'))}
pages=[json.loads(p.read_text(encoding='utf-8')) for p in sorted((root/'.local/prep-topic-source/documents').glob('*.json'))]
hub=json.loads((root/'.local/prep-topic-source/hub.json').read_text(encoding='utf-8'))
pages.append({'url':hub['metadata']['sourceURL'],'title':hub['metadata']['title'],'provider':'Firecrawl','scrapeId':hub['metadata']['scrapeId'],'html':hub['html'],'markdown':hub['markdown'],'metadata':hub['metadata']})
observations=[];inventory=[];links=[];pdf_pending=[]
for page in pages:
    rows,issues=extract_page(page)
    pdf=page['url'].split('?')[0].endswith('.pdf')
    if pdf:
        # The retrieved PDF visibly contains broken Vietnamese font mappings.
        pdf_pending.extend(rows)
    else:
        observations.extend(rows)
    inventory.append({'url':page['url'],'title':page['title'],'provider':'Firecrawl','scrapeId':page.get('scrapeId'),
                      'statusCode':page.get('metadata',{}).get('statusCode'),'observations':len(rows),
                      'quality':'needs_pdf_font_review' if pdf else 'unreviewed','issues':issues})
    soup=BeautifulSoup(page.get('html',''),'html.parser')
    for a in soup.find_all('a',href=True):
        url=a['href']
        if url.startswith(('https://','http://')):
            links.append({'from':page['url'],'url':url,'canonical':canonical_url(url),'text':clean(a.get_text(' ',strip=True))[:200]})
grouped={};duplicates=0
for row in observations:
    key=pair_key(row)
    if not key[0] or not key[1]:continue
    if key in grouped:
        duplicates+=1
    else:
        grouped[key]={'id':old_pairs.get(key,'topic-'+hashlib.sha256(('\0'.join(key)).encode()).hexdigest()[:16]),
                      'word':row['word'],'meaning':row['meaning'],'pos':row.get('pos',''),'ipa':row.get('ipa',''),
                      'existingPair':key in old_pairs,'existingHeadword':key[0] in old_words,'reviewStatus':'unreviewed',
                      'sources':[],'topics':[],'forms':[],'example':'','translation':'','patterns':[]}
    entry=grouped[key]
    source={k:row[k] for k in ['source','table','row','rawWord']}
    if source not in entry['sources']:entry['sources'].append(source)
    if row.get('section') and row['section'] not in entry['topics']:entry['topics'].append(row['section'])
    if row.get('forms') and row['forms'] not in entry['forms']:entry['forms'].append(row['forms'])
entries=list(grouped.values())
new_pairs=[e for e in entries if not e['existingPair']]
new_words={word_key(e['word']) for e in entries if not e['existingHeadword']}
by_word={}
for e in baseline+entries:
    key=word_key(e['word']);item=by_word.setdefault(key,{'word':e['word'],'senses':[],'sources':[]})
    if meaning_key(e['meaning']) not in {meaning_key(x) for x in item['senses']}:item['senses'].append(e['meaning'])
    for s in e.get('sources',[]):
        url=s.get('source')
        if url and url not in item['sources']:item['sources'].append(url)
retrieved={canonical_url(p['url']) for p in inventory}|set(old_pages)
direct=json.loads((root/'.local/prep-topic-source/direct-links.json').read_text(encoding='utf-8'))
coverage=[{'url':u,'text':t,'status':'retrieved_this_round' if any(canonical_url(p['url'])==u for p in inventory) else 'retrieved_previous_round' if u in old_pages else 'missing'} for u,t in direct.items()]
for link in links:
    p=urlsplit(link['url'])
    link['status']='retrieved' if link['canonical'] in retrieved else 'same_page_anchor' if link['canonical']==canonical_url(link['from']) else 'navigation_or_reference_not_followed'
stats={'retrievedPagesThisRound':len(pages),'previousRetrievedPages':len(old_pages),'successfulPages':sum(p['statusCode']==200 for p in inventory),
       'rootPrepBlogLinks':len(coverage),'rootPrepBlogLinksCovered':sum(p['status']!='missing' for p in coverage),
       'newObservations':len(observations),'distinctPairsInRound':len(entries),'duplicateObservationsWithinRound':duplicates,
       'pairsAlreadyInPreviousCatalogue':sum(e['existingPair'] for e in entries),'newPairsOrGlossVariants':len(new_pairs),
       'newHeadwords':len(new_words),'mergedHeadwords':len(by_word),'pdfObservationsPendingFontReview':len(pdf_pending),
       'bySource':dict(Counter(r['source'] for r in observations)),
       'note':'Exact normalized word/gloss duplicates are merged; different glosses remain for sense review. No source examples, exercises, images or audio are copied to lessons.'}
save('summary.json',stats);save('sources.json',inventory);save('observations.json',observations)
save('catalogue.deduplicated.unreviewed.json',entries);save('new-pairs.unreviewed.json',new_pairs)
save('merged-headwords.unreviewed.json',list(by_word.values()));save('pdf-font-review.json',pdf_pending)
save('link-inventory.json',links);save('prep-direct-link-coverage.json',coverage)
for offset in range(0,len(new_pairs),500):
    with (out/f'new-pairs.batch-{offset//500+1}.csv').open('w',encoding='utf-8-sig',newline='') as file:
        writer=csv.DictWriter(file,fieldnames=['word','pos','ipa','meaning']);writer.writeheader()
        writer.writerows({k:e[k] for k in ['word','pos','ipa','meaning']} for e in new_pairs[offset:offset+500])
print(json.dumps(stats,ensure_ascii=False))
