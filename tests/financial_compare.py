from zipfile import ZipFile
from xml.etree import ElementTree as ET
from decimal import Decimal
import sys
def cells(name):
    with ZipFile('.checks/samples/'+name+'.xlsx') as z:
        def text(n):return ''.join(t.text or '' for t in n.findall('.//{*}t'))
        shared=[text(i) for i in ET.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []
        out={}
        for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//{*}c'):
            v=c.findtext('{*}v')
            t=c.get('t','n')
            out[c.get('r')]=shared[int(v)] if t=='s' else text(c) if t=='inlineStr' else Decimal(v) if t=='n' and v else v
        return out
ref=cells('Financial-Sample')
assert len(ref)==11216
for browser in ['chromium','firefox']:
    actual=cells(browser+('-web' if '--web' in sys.argv else ''))
    changes=[(id,v,actual.get(id)) for id,v in ref.items() if actual.get(id)!=v]
    print(browser,len(ref),len(changes),'different',changes[:3])
    for i,col in enumerate('JKL',1):
        total=sum(ref[col+str(n)] for n in range(2,702))
        print(col,total,actual.get('R'+str(i)))
        assert abs(actual['R'+str(i)]-total)<Decimal('0.00001')
    assert not changes
