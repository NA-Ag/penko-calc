import zipfile,base64,json,io
def pack(parts):
 b=io.BytesIO()
 with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
  for k,v in parts.items():z.writestr(k,v)
 return base64.b64encode(b.getvalue()).decode('ascii')
s='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
xlsx=pack({
 'xl/workbook.xml':f'<workbook xmlns="{s}" xmlns:r="{r}"><sheets><sheet name="Example" sheetId="1" r:id="rId3"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Target="worksheets/sheet1.xml" Type="{r}/worksheet"/></Relationships>',
 'xl/worksheets/sheet1.xml':f'<worksheet xmlns="{s}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>6</v></c></row><row r="4"><c r="D4"><f>B1*3</f><v>18</v></c></row></sheetData></worksheet>',
 'xl/sharedStrings.xml':f'<sst xmlns="{s}"><si><t>Test</t></si></sst>'
})
ods=pack({'content.xml':'''<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
<table:table table:name="Data"><table:table-row table:number-rows-repeated="2"><table:table-cell table:number-columns-repeated="2"><text:p>Mañana</text:p></table:table-cell><table:table-cell office:value="14"/></table:table-row></table:table></office:document-content>'''})
advanced=pack({
 'xl/workbook.xml':f'<workbook xmlns="{s}" xmlns:r="{r}"><workbookPr date1904="1"/><sheets><sheet name="Review" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml" Type="{r}/worksheet"/></Relationships>',
 'xl/styles.xml':f'<styleSheet xmlns="{s}"><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
 'xl/worksheets/sheet1.xml':f'''<worksheet xmlns="{s}"><sheetData>
 <row r="1"><c r="A1"><v>4</v></c><c r="B1"><f t="shared" ref="B1:B2" si="0">A1+$A$1</f><v>8</v></c><c r="C1" s="1"><v>0</v></c></row>
 <row r="2"><c r="A2"><v>9</v></c><c r="B2"><f t="shared" si="0"/><v>13</v></c><c r="C2"><f t="shared" si="8"/><v>11</v></c><c r="D2" t="b"><v>0</v></c><c r="E2"><f>IF(D2,1,2)</f></c></row>
 <row r="3"><c r="A3" t="e"><v>#N/A</v></c><c r="B3" t="e"><f>SUM(A1:A3)</f><v>#N/A</v></c><c r="C3"><f>A1+1</f><v>99</v></c><c r="D3" t="inlineStr"><is><t>#N/A</t></is></c><c r="E3"><f>_xlfn.XMATCH(9,A1:A2)</f><v>2</v></c></row>
 </sheetData></worksheet>'''
})
with open('tests/fixtures.txt','w') as f:json.dump(dict(xlsx=xlsx,ods=ods,advanced=advanced),f)
