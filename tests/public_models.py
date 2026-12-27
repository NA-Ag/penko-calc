import zipfile,xml.etree.ElementTree as ET,math,sys,collections
def values(path):
    out={}
    with zipfile.ZipFile('.checks/samples/'+path+'.xlsx') as z:
        book=ET.fromstring(z.read('xl/workbook.xml'))
        pr=book.find('{*}workbookPr')
        old=pr is not None and pr.get('date1904') in ('1','true')
        styles=ET.fromstring(z.read('xl/styles.xml')).find('{*}cellXfs')
        names=[i.get('name') for i in ET.fromstring(z.read('xl/workbook.xml')).findall('.//{*}sheet')]
        for i,name in enumerate(names,1):
            root=ET.fromstring(z.read('xl/worksheets/sheet%d.xml'%i))
            for c in root.findall('.//{*}c'):
                f=c.find('{*}f')
                if f is None:continue
                typ=c.get('t','n')
                v=c.findtext('{*}v')
                if typ=='n' and v:
                    v=float(v)
                    if old and styles[int(c.get('s','0'))].get('numFmtId') in ('14','15','16','17'):v+=1462
                out[name,c.get('r')]=(v,typ,f.text)
        charts=[]
        for path in z.namelist():
            if path.startswith('xl/charts/chart') and path.endswith('.xml'):
                plot=ET.fromstring(z.read(path)).find('.//{*}plotArea')
                charts.append(tuple(tuple(f.text for f in series.findall('.//{*}f')) for series in plot.findall('.//{*}ser')))
        charts.sort()
    return names,out,charts
for name in ['forecast','kpi','ginzu']:
    names,src,charts=values(name)
    for browser in ['chromium','firefox']:
        sheets,dest,retained=values(name+'-'+browser+('-web' if '--web' in sys.argv else ''))
        assert names==sheets
        diff=[];skipped=0
        for k,(a,t,f) in src.items():
            b,u,_=dest.get(k,(None,None,None))
            if a is None or a=='' and t!='str':skipped+=1;continue
            if t==u and (a==b or isinstance(a,float) and isinstance(b,float) and math.isclose(a,b,rel_tol=1e-10,abs_tol=1e-8)):continue
            diff.append((k,a,t,b,u,f))
        print(name,browser,len(names),'sheets',len(src),'formulas',len(src.keys()-dest.keys()),'missing',skipped,'no cache',len(diff),'differences',len(charts),len(retained),'charts')
        assert not src.keys()-dest.keys()
        assert not diff and charts==retained and not skipped
        if browser=='chromium':
            print(collections.Counter((t,u,str(b)[:15]) for k,a,t,b,u,f in diff).most_common(6))
            print(str(diff[:3])[:430])
