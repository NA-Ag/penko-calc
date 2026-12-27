import zipfile,xml.etree.ElementTree as ET,math,sys
def values(path):
    out={}
    with zipfile.ZipFile(path) as z:
        for i in range(1,7):
            root=ET.fromstring(z.read('xl/worksheets/sheet%d.xml'%i))
            for c in root.findall('.//{*}c'):
                if c.find('{*}f') is None:continue
                typ=c.get('t','n')
                v=c.findtext('{*}v')
                assert typ!='e' and v is not None,(path,i,c.get('r'),v)
                out[i,c.get('r')]=float(v) if typ=='n' else v
    return out
for case in ['base','discount','missing']:
    ref=values('outputs/district-2026/District-Purchasing.xlsx' if case=='base' else '.checks/'+case+'.xlsx')
    for browser in ['chromium','firefox']:
        dest='.checks/district-'+browser+('-web' if '--web' in sys.argv else '')+'-'+case+'.xlsx'
        data=values(dest)
        assert data.keys()==ref.keys(),(len(data),len(ref))
        diff=[(k,v,data[k]) for k,v in ref.items() if not (v==data[k] or isinstance(v,float) and isinstance(data[k],float) and math.isclose(v,data[k],rel_tol=1e-12,abs_tol=1e-8))]
        print(dest,len(ref),'formulas',len(diff),'differences',diff[:4])
        assert not diff
