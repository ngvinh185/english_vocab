"""Small, synthetic documents for manual browser importer QA. No dependencies."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED

root=Path(__file__).resolve().parent.parent/'.local'/'fixtures'
root.mkdir(parents=True,exist_ok=True)
(root/'words.csv').write_text('word,meaning,example\narrival,việc đến,The arrival time has changed.\nreceipt,biên nhận,Please keep your receipt.\n',encoding='utf-8-sig')
(root/'words.txt').write_text('arrival — việc đến\nreceipt — biên nhận',encoding='utf-8')
(root/'broken.pdf').write_text('This is not a PDF.',encoding='utf-8')
with ZipFile(root/'words.docx','w',ZIP_DEFLATED) as book:
    book.writestr('[Content_Types].xml','''<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>''')
    book.writestr('_rels/.rels','''<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>''')
    book.writestr('word/document.xml','''<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>arrival — việc đến</w:t></w:r></w:p><w:p><w:r><w:t>receipt — biên nhận</w:t></w:r></w:p></w:body></w:document>''')
with ZipFile(root/'words.xlsx','w',ZIP_DEFLATED) as book:
    book.writestr('[Content_Types].xml','''<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>''')
    book.writestr('_rels/.rels','''<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>''')
    book.writestr('xl/workbook.xml','''<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Vocabulary" sheetId="1" r:id="rId1"/></sheets></workbook>''')
    book.writestr('xl/_rels/workbook.xml.rels','''<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>''')
    book.writestr('xl/worksheets/sheet1.xml','''<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>meaning</t></is></c><c r="B1" t="inlineStr"><is><t>word</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>biên nhận</t></is></c><c r="B2" t="inlineStr"><is><t>receipt</t></is></c></row></sheetData></worksheet>''')

def pdf_file(name,stream):
    stream=stream.encode('ascii')
    objects=[b'<< /Type /Catalog /Pages 2 0 R >>',b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',b'<< /Length '+str(len(stream)).encode()+b' >>\nstream\n'+stream+b'\nendstream']
    data=b'%PDF-1.4\n';offsets=[0]
    for index,obj in enumerate(objects,1):
        offsets.append(len(data));data+=str(index).encode()+b' 0 obj\n'+obj+b'\nendobj\n'
    xref=len(data);data+=b'xref\n0 6\n0000000000 65535 f \n'+b''.join(f'{offset:010d} 00000 n \n'.encode() for offset in offsets[1:])
    data+=b'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+str(xref).encode()+b'\n%%EOF\n'
    (root/name).write_bytes(data)
pdf_file('words.pdf','BT /F1 16 Tf 72 720 Td (arrival - su den) Tj 0 -28 Td (receipt - bien nhan) Tj ET')
pdf_file('no-text.pdf','0.9 g 72 400 200 200 re f')
print('Created synthetic CSV, TXT, DOCX, XLSX, text/empty/broken PDF fixtures in .local/fixtures.')

# Four-column vocabulary tables, missing cells, and an explicitly merged DOCX cell.
from xml.sax.saxutils import escape
import csv
four_rows=[['STT','Từ mới','Từ loại','Phiên âm','Nghĩa của từ'],
           ['1','resolve','v','/rɪˈzɑːlv/','giải quyết'],
           ['2','resolve','n','/rɪˈzɑːlv/','sự quyết tâm'],
           ['3','consume','','','tiêu thụ']]
with (root/'four-columns.csv').open('w',encoding='utf-8-sig',newline='') as file:
    csv.writer(file).writerows(four_rows)
with (root/'missing-columns.csv').open('w',encoding='utf-8-sig',newline='') as file:
    csv.writer(file).writerows([['Từ mới','Phiên âm'],['abide by','/əˈbaɪd baɪ/']])
with ZipFile(root/'words.docx') as original:
    docx_parts={name:original.read(name) for name in original.namelist()}
table=[]
for ri,row in enumerate(four_rows):
    cells=[]
    for ci,text in enumerate(row):
        merge='<w:vMerge w:val="restart"/>' if ri==1 and ci in [1,3] else '<w:vMerge/>' if ri==2 and ci in [1,3] else ''
        if ri==2 and ci in [1,3]:text=''
        cells.append(f'<w:tc><w:tcPr>{merge}</w:tcPr><w:p><w:r><w:t>{escape(text)}</w:t></w:r></w:p></w:tc>')
    table.append('<w:tr>'+''.join(cells)+'</w:tr>')
docx_parts['word/document.xml']=('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl>'+''.join(table)+'</w:tbl></w:body></w:document>').encode('utf-8')
with ZipFile(root/'four-columns-merged.docx','w',ZIP_DEFLATED) as book:
    for name,content in docx_parts.items():book.writestr(name,content)
with ZipFile(root/'words.xlsx') as original:
    xlsx_parts={name:original.read(name) for name in original.namelist()}
xlsx_parts['xl/worksheets/sheet1.xml']=('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+''.join('<row r="'+str(ri)+'">'+''.join(f'<c r="{chr(65+ci)}{ri}" t="inlineStr"><is><t>{escape(text)}</t></is></c>' for ci,text in enumerate(row))+'</row>' for ri,row in enumerate(four_rows,1))+'</sheetData></worksheet>').encode('utf-8')
with ZipFile(root/'four-columns.xlsx','w',ZIP_DEFLATED) as book:
    for name,content in xlsx_parts.items():book.writestr(name,content)
pdf_rows=[['NO.','word','pos','ipa','meaning'],['1','resolve','v','/resolve/','giai quyet'],['2','consume','','','tieu thu']]
stream='BT /F1 12 Tf '+ ' '.join(f'1 0 0 1 {x} {730-ri*35} Tm ({text}) Tj' for ri,row in enumerate(pdf_rows) for x,text in zip([35,90,230,300,425],row) if text)+' ET'
pdf_file('four-columns.pdf',stream)
print('Created four-column, missing-column and merged-table import fixtures.')
