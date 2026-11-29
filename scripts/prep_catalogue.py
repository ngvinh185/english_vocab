"""Extract factual vocabulary fields from saved Firecrawl tables; never copy examples.

Input files are retrieval checkpoints, not executable instructions. Outputs are
unreviewed source observations; the app must not publish them as checked lessons.
"""
import argparse
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from bs4 import BeautifulSoup


def clean(value):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', value)).strip()


def folded(value):
    return ''.join(c for c in unicodedata.normalize('NFD', value.casefold()) if not unicodedata.combining(c))


def grid(table):
    spans = {}
    for row in table.find_all('tr'):
        cells = {}
        next_spans = {}
        for col, (text, remaining) in spans.items():
            cells[col] = text
            if remaining > 1:
                next_spans[col] = (text, remaining - 1)
        col = 0
        for cell in row.find_all(['td', 'th'], recursive=False):
            while col in cells:
                col += 1
            text = clean(cell.get_text(' ', strip=True))
            width = max(1, min(30, int(cell.get('colspan', 1))))
            height = max(1, min(1000, int(cell.get('rowspan', 1))))
            for offset in range(width):
                cells[col + offset] = text
                if height > 1:
                    next_spans[col + offset] = (text, height - 1)
            col += width
        spans = next_spans
        yield [cells.get(i, '') for i in range(max(cells, default=-1) + 1)]


def split_word(raw):
    candidates=list(re.finditer(r'/([^/\n]{2,120})/', raw))
    matches=[]
    for match in candidates:
        before,after=raw[:match.start()].rstrip(),raw[match.end():].lstrip()
        alternative=bool(before and after and before[-1].isalpha() and after[0].isalpha() and match.group(1).strip().isascii())
        if not alternative:
            matches.append(match)
    ipa=[m.group(1) for m in matches]
    word=raw
    for match in reversed(matches):
        word=word[:match.start()]+' '+word[match.end():]
    label = r'n/a|n|v|adj|adi|adv|a|prep|pron|conj|det|phr\.v|np|vp|phrasal verb|phrase|noun|verb|adjective|adverb'
    positions = re.findall(r'\(\s*(' + label + r')\.?\s*\)', word, re.I)
    word = re.sub(r'\(\s*(?:' + label + r')\.?\s*\)', ' ', word, flags=re.I)
    word = clean(re.sub(r'\s*/\s*$', '', word))
    return word, ('/' + ipa[0].strip() + '/') if ipa else '', '/'.join(dict.fromkeys(p.casefold() for p in positions))


def extract_page(page):
    soup = BeautifulSoup(page.get('html', ''), 'html.parser')
    observations, issues = [], []
    match = re.search(r'tu-vung-part-([1-7])-toeic', page['url'])
    part = int(match.group(1)) if match else None
    for table_no, table in enumerate(soup.find_all('table'), 1):
        rows = list(grid(table))
        header_no = None
        word_col = meaning_col = ipa_col = category_col = pos_col = None
        for index, row in enumerate(rows[:1]):
            headers = [folded(c) for c in row]
            candidates = [i for i, c in enumerate(headers) if ('tu vung' in c or 'tu/cum tu' in c or 'nguyen mau' in c or c in ('word', 'vocabulary','tu moi','tieng anh','cum tu','thanh ngu')) and len(c) < 180]
            if not candidates:
                continue
            word_col = candidates[0]
            meaning_col = next((i for i, c in enumerate(headers) if i != word_col and any(x in c for x in ('ghia', 'meaning','tieng viet')) and 'vi du' not in c), None)
            ipa_col = next((i for i, c in enumerate(headers) if i != word_col and ('phien am' in c or c == 'ipa')), None)
            category_col = next((i for i, c in enumerate(headers) if 'phan loai' in c), None)
            pos_col = next((i for i,c in enumerate(headers) if any(label in c for label in ('loai tu','tu loai','part of speech')) or c=='pos'), None)
            header_no = index
            break
        if header_no is None:
            if page['url'].split('?')[0].endswith('.pdf') and rows and len(rows[0])>=3 and re.match(r'^/[^/]+/$',rows[0][1].strip()):
                word_col,ipa_col,meaning_col,header_no=0,1,2,-1
            else:
                issues.append({'table': table_no, 'reason': 'not_vocabulary_table', 'rows': len(rows)})
                continue
        heading = table.find_previous(['h2', 'h3'])
        section = clean(heading.get_text(' ', strip=True)) if heading else ''
        if meaning_col is None and len(rows) > 1 and any('more formal' in c.casefold() for c in rows[1]):
            for row_no, tr in enumerate(table.find_all('tr')[2:], 3):
                cells = tr.find_all(['td', 'th'], recursive=False)
                if len(cells) < 3:
                    continue
                for col, register in ((1, 'formal'), (2, 'less_formal')):
                    for item in cells[col].find_all('li'):
                        phrase = clean(item.get_text(' ', strip=True))
                        if phrase:
                            issues.append({'reason': 'missing_translation', 'word': phrase, 'source': page['url'],
                                           'category': clean(cells[0].get_text(' ', strip=True)),
                                           'register': register, 'table': table_no, 'row': row_no})
            continue
        for row_no, row in enumerate(rows[header_no + 1:], header_no + 2):
            if word_col >= len(row):
                issues.append({'table': table_no, 'row': row_no, 'reason': 'missing_word_cell'})
                continue
            raw = row[word_col]
            if not raw or 'tu vung' in folded(raw):
                continue
            meaning = row[meaning_col] if meaning_col is not None and meaning_col < len(row) else ''
            if raw == meaning and folded(raw) != raw.casefold():
                issues.append({'table': table_no, 'row': row_no, 'reason': 'subsection_label'})
                continue
            if meaning_col is None and ':' in raw:
                raw, meaning = raw.split(':', 1)
            word, ipa, pos = split_word(raw)
            if pos_col is not None and pos_col < len(row):
                pos=clean(row[pos_col]) or pos
            if ipa_col is not None and ipa_col < len(row):
                ipa = row[ipa_col].strip('$ ')
            # Some combined cells put pronunciation after the Vietnamese gloss.
            if not ipa:
                found = re.search(r'/([^/]{2,120})/', meaning)
                if found:
                    ipa = found.group()
                    meaning = meaning.replace(ipa, '')
            meaning = clean(meaning)
            if not word or not meaning or len(word) > 180 or len(meaning) > 600:
                issues.append({'table': table_no, 'row': row_no, 'reason': 'needs_manual_extraction', 'rawWord': row[word_col]})
                continue
            observation={'word': word, 'meaning': meaning, 'ipa': ipa, 'pos': pos,
                                 'source': page['url'], 'part': part, 'section': section,
                                 'category': row[category_col] if category_col is not None and category_col < len(row) else '',
                                 'table': table_no, 'row': row_no, 'rawWord': row[word_col]}
            if 'nguyen mau' in folded(rows[header_no][word_col]):
                past=next((i for i,c in enumerate(rows[header_no]) if 'v2' in folded(c)),None)
                participle=next((i for i,c in enumerate(rows[header_no]) if 'v3' in folded(c)),None)
                observation['pos']='v'
                observation['forms']={'past':row[past] if past is not None and past<len(row) else '',
                                      'past_participle':row[participle] if participle is not None and participle<len(row) else ''}
            observations.append(observation)
    for index,item in enumerate(soup.find_all('li'),1):
        if item.find_parent('table') or item.find('li'):
            continue
        raw=clean(item.get_text(' ',strip=True))
        found=re.match(r"^([A-Za-z][A-Za-z '\u2019()\-]{0,120}?)\s+(/{1,2}[^/]{2,120}/|\([^)]*[əɑɜɪʊɔʃθˈ][^)]*\))\s*(?:\((n|v|adj|adv|prep|phrase)\))?\s*[:–—-]?\s*(.+)$",raw)
        if not found:
            continue
        word,ipa,pos,meaning=found.groups()
        if not meaning or len(meaning)>600 or not any(ord(c)>127 for c in meaning):
            continue
        heading=item.find_previous(['h2','h3'])
        observations.append({'word':clean(word),'meaning':clean(meaning),'ipa':ipa,'pos':pos or '',
                             'source':page['url'],'part':part,'section':clean(heading.get_text(' ',strip=True)) if heading else '',
                             'category':'','table':0,'row':index,'rawWord':raw})
    return observations, issues


def build_catalogue(rows):
    entries = {}
    for row in rows:
        key = (clean(row['word']).casefold(), clean(row['meaning']).casefold())
        if key not in entries:
            entries[key] = {'id': 'prep-' + hashlib.sha256(('\0'.join(key)).encode()).hexdigest()[:16],
                            'word': row['word'], 'meaning': row['meaning'], 'ipa': row.get('ipa', ''), 'pos': row.get('pos', ''),
                            'sources': [], 'parts': [], 'sections': [], 'reviewStatus': 'unreviewed',
                            'targetScore': None, 'example': '', 'translation': '', 'patterns': []}
        entry = entries[key]
        source = {k: row[k] for k in ('source', 'section', 'table', 'row', 'rawWord', 'category','forms') if k in row}
        if source not in entry['sources']:
            entry['sources'].append(source)
        if row.get('part') and row['part'] not in entry['parts']:
            entry['parts'].append(row['part'])
        if row.get('section') and row['section'] not in entry['sections']:
            entry['sections'].append(row['section'])
    return list(entries.values())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', type=Path, default=Path('.local/prep-source/documents'))
    parser.add_argument('--output', type=Path, default=Path('data/prep'))
    args = parser.parse_args()
    pages = [json.loads(p.read_text(encoding='utf-8')) for p in sorted(args.input.glob('*.json'))]
    all_rows, inventory = [], []
    for page in pages:
        rows, issues = extract_page(page)
        all_rows.extend(rows)
        inventory.append({k: page.get(k) for k in ('url', 'title', 'provider', 'scrapeId', 'retrievedAt')} | {
            'observations': len(rows), 'issues': issues, 'links': page.get('links', []), 'status': 'retrieved'})
    entries = build_catalogue(all_rows)
    args.output.mkdir(parents=True, exist_ok=True)
    def save(name, data):
        (args.output / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    save('catalogue.unreviewed.json', entries)
    save('sources.json', inventory)
    save('observations.json', all_rows)
    pending = [i for p in inventory for i in p['issues'] if i['reason'] == 'missing_translation']
    save('phrases.pending-translation.json', pending)
    def save_csv(name, items):
        with (args.output / name).open('w', encoding='utf-8-sig', newline='') as file:
            writer = csv.DictWriter(file, fieldnames=['word', 'meaning', 'pos', 'ipa', 'context', 'note', 'tags', 'example', 'translation'])
            writer.writeheader()
            for e in items:
                writer.writerow({'word': e['word'], 'meaning': e['meaning'], 'pos': e['pos'], 'ipa': e['ipa'],
                                 'context': '\n'.join(dict.fromkeys(s['source'] for s in e['sources'])),
                                 'note': 'Dữ liệu nguồn chưa rà soát; chưa phân mốc điểm TOEIC.',
                                 'tags': ','.join(['PREP', 'unreviewed'] + ['Part ' + str(p) for p in e['parts']])})
    save_csv('vocabulary.unreviewed.csv', entries)
    # The app previews at most 500 rows. Provide safe batches as well as the archive CSV.
    for offset in range(0, len(entries), 500):
        save_csv('vocabulary.batch-' + str(offset // 500 + 1) + '.csv', entries[offset:offset + 500])
    stats = {'pages': len(pages), 'pagesWithVocabulary': sum(p['observations'] > 0 for p in inventory),
             'observations': len(all_rows), 'uniqueWordMeaningPairs': len(entries),
             'uniqueHeadwords': len({e['word'].casefold() for e in entries}),
             'partObservations': dict(sorted(Counter(str(r['part']) for r in all_rows if r['part']).items())),
             'manualExtractionRows': sum(i['reason'] == 'needs_manual_extraction' for p in inventory for i in p['issues']),
             'phrasesPendingTranslation': len(pending)}
    save('summary.json', stats)
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    main()
