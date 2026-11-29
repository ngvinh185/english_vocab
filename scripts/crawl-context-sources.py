"""Research crawl for "Từ trong ngữ cảnh": TOEIC Part 3/4/6/7 format guides on PREP, STUDY4 and ELSA.

Uses a self-hosted Firecrawl v2 API at http://localhost:3002 (see .local/firecrawl-source). Raw pages go to
.local/context-source/ (git-ignored) and are only read to learn passage formats; no passage is copied
into the app. The committed output is data/context-sources/links.json: title + URL for "Đọc thêm".
Plain HTTP instead of firecrawl-py: the SDK sends keys (storeInCache, maxAge) the self-hosted API rejects.
Usage: python scripts/crawl-context-sources.py [--map]
"""
import json,re,sys,urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
RAW=ROOT/'.local/context-source';RAW.mkdir(parents=True,exist_ok=True)
API='http://127.0.0.1:3002/v2/'

SEEDS=['https://prepedu.com/vi/blog/cau-truc-de-thi-toeic','https://prepedu.com/vi/blog/luyen-nghe-toeic-part-3',
       'https://prepedu.com/vi/blog/nghe-toeic-part-4','https://prepedu.com/vi/blog/meo-lam-bai-thi-toeic-part-6',
       'https://prepedu.com/vi/blog/meo-lam-bai-thi-toeic-part-7','https://prepedu.com/vi/blog/de-thi-toeic-reading',
       'https://prepedu.com/vi/blog/de-thi-toeic-phan-listening',
       # STUDY4 question-type guides, found via https://study4.com/posts/?term=toeic+part
       'https://study4.com/posts/2693/cach-xu-li-cau-hoi-ve-chu-de-muc-dich-trong-toeic-listening-part-4/',
       'https://study4.com/posts/2694/cach-lam-cau-hoi-ve-danh-tinh-dia-diem-trong-toeic-listening-part-4/',
       'https://study4.com/posts/2695/cach-lam-cau-hoi-ve-chi-tiet-bai-noi-trong-toeic-listening-part-4/',
       'https://study4.com/posts/2696/cach-lam-cau-hoi-ve-hanh-dong-tuong-lai-trong-toeic-listening-part-4/',
       'https://study4.com/posts/2755/cach-lam-dang-cau-hoi-ket-hop-bang-bieu-trong-toeic-listening-part-4-chi-tiet-nhat/',
       'https://study4.com/posts/2756/cach-lam-cau-hoi-ve-ham-y-cau-noi-trong-de-toeic-listening-part-4/',
       'https://study4.com/posts/2851/cach-lam-dang-cau-hoi-dien-cau-vao-doan-van-trong-toeic-reading-part-6/',
       'https://study4.com/posts/2852/cach-lam-dang-cau-hoi-tu-loai-trong-de-toeic-reading-part-6/',
       'https://study4.com/posts/2853/cach-lam-dang-cau-hoi-ngu-phap-trong-toeic-reading-part-6/',
       'https://study4.com/posts/2854/cach-lam-dang-cau-hoi-tu-vung-trong-toeic-reading-part-6/',
       'https://study4.com/posts/3721/cach-lam-dang-cau-hoi-ve-ham-y-cau-noi-trong-toeic-reading-part-7/',
       'https://study4.com/posts/3776/cach-lam-toeic-listening-part-3-dang-cau-hoi-ve-yeu-cau-goi-y/']
MAPS=[('https://study4.com/posts','toeic part'),('https://vn.elsaspeak.com','toeic part')]
WANT=re.compile(r'toeic.*(part-?[3467]\b|part-?[3467]-|reading|listening|doc-hieu|nghe)|(part-?[3467]).*toeic',re.I)

def post(endpoint,body,timeout=120):
    request=urllib.request.Request(API+endpoint,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request,timeout=timeout) as response:return json.load(response)

def slug(url):return re.sub(r'[^a-z0-9]+','-',url.lower()).strip('-')[:120]

def discover():
    found=[]
    for site,query in MAPS:
        try:
            links=post('map',{'url':site,'search':query,'limit':300}).get('links',[])
            found+=[u for u in (l['url'] if isinstance(l,dict) else l for l in links) if WANT.search(u) and '/tests/' not in u]
        except Exception as error:print('map failed',site,error)
    return list(dict.fromkeys(found))[:30]

def scrape(urls):
    pages=[]
    for url in urls:
        path=RAW/(slug(url)+'.json')
        if path.exists():pages.append(json.loads(path.read_text(encoding='utf-8')));continue
        try:
            data=post('scrape',{'url':url,'formats':['markdown'],'onlyMainContent':True}).get('data') or {}
            page={'url':url,'title':(data.get('metadata') or {}).get('title',''),'markdown':data.get('markdown','')}
            path.write_text(json.dumps(page,ensure_ascii=False),encoding='utf-8');pages.append(page);print('ok',len(page['markdown']),url)
        except Exception as error:print('scrape failed',url,error)
    return pages

if __name__=='__main__':
    urls=list(dict.fromkeys(SEEDS+(discover() if '--map' in sys.argv else [])))
    pages=scrape(urls)
    links=[{'title':re.split(r' [-|] ',p['title'])[0].strip(),'url':p['url'],
            'site':'PREP' if 'prepedu' in p['url'] else 'STUDY4' if 'study4' in p['url'] else 'ELSA',
            'part':(re.search(r'part-?(\d)',p['url']) or [None,None])[1]} for p in pages if len(p['markdown'])>500]
    out=ROOT/'data/context-sources';out.mkdir(exist_ok=True)
    (out/'links.json').write_text(json.dumps(links,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'scraped':len(pages),'links':len(links)},ensure_ascii=False))
