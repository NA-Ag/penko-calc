"""Recalculate the new function catalogue in LibreOffice, offline."""
import uno, subprocess, time, os, json
from pathlib import Path
from com.sun.star.beans import PropertyValue
def prop(k,v):
    p=PropertyValue(); p.Name=k; p.Value=v
    return p
root=Path.cwd()
pipe='penko_catalog_'+str(os.getpid())
proc=subprocess.Popen(['libreoffice','-env:UserInstallation='+(root/'.checks/catalog-profile').as_uri(),'--headless','--norestore','--nodefault','--accept=pipe,name='+pipe+';urp;StarOffice.ComponentContext'])
doc=None
try:
    ctx=uno.getComponentContext()
    resolver=ctx.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver',ctx)
    for i in range(100):
        try:
            remote=resolver.resolve('uno:pipe,name='+pipe+';urp;StarOffice.ComponentContext')
            break
        except Exception: time.sleep(.15)
    desktop=remote.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop',remote)
    import math
    tests=json.loads((root/'.checks/catalog-cross.json').read_text())
    doc=desktop.loadComponentFromURL((root/'.checks/catalog-cross.xlsx').as_uri(),'_blank',0,(prop('Hidden',True),prop('ReadOnly',True)))
    doc.calculateAll()
    sheet=doc.Sheets.getByIndex(0)
    failed=[]
    for address,formula,value in tests:
        cell=sheet.getCellRangeByName(address)
        actual=cell.String if isinstance(value,str) else cell.Value
        if cell.Error or not (actual==value or isinstance(value,(int,float)) and math.isclose(value,actual,abs_tol=1e-10)):
            failed.append((address,formula,value,actual,cell.String))
    print(len(tests),'recalculated',len(failed),'differences',failed)
    assert not failed
finally:
    if doc:doc.close(True)
    if 'desktop' in globals():desktop.terminate()
    proc.wait(timeout=15)
