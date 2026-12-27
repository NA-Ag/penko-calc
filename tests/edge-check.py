"""Recalculate the formula edge cases in LibreOffice, offline."""
import uno, subprocess, time, os, json
from pathlib import Path
from com.sun.star.beans import PropertyValue
def prop(k,v):
    p=PropertyValue(); p.Name=k; p.Value=v
    return p
root=Path.cwd()
pipe='penko_catalog_'+str(os.getpid())
proc=subprocess.Popen(['libreoffice','-env:UserInstallation='+(root/'.checks/edge-profile').as_uri(),'--headless','--norestore','--nodefault','--accept=pipe,name='+pipe+';urp;StarOffice.ComponentContext'])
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
    doc=desktop.loadComponentFromURL('private:factory/scalc','_blank',0,(prop('Hidden',True),))
    s=doc.Sheets.getByIndex(0)
    expected=iter([1.01,-1.01,None,None,0,4,0,0,9,2.68])
    for formula in ['ROUND(1.005;2)','ROUND(-1.005;2)','LEFT("abc";-1)','MID("abc";0;1)','COUNTIF(A1:A4;0)','COUNTIF(A1:A4;"<>0")','IF("abc"="ABC";1;0)','COUNTIF(A1:A4;"<=0")','IFERROR(1/0;9)','ROUND(2.675;2)']:
        c=s.getCellRangeByName('Z1')
        c.Formula='='+formula
        doc.calculateAll()
        value=next(expected)
        assert (c.Error==502 if value is None else not c.Error and c.Value==value), (formula,c.String,c.Error)
    print("10 LibreOffice edge cases passed")
finally:
    if doc:doc.close(True)
    if 'desktop' in globals():desktop.terminate()
    proc.wait(timeout=15)
