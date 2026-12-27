"""Recalculate the sales tracker export in LibreOffice, offline."""
import uno, subprocess, time, os, json
from pathlib import Path
from com.sun.star.beans import PropertyValue
def prop(k,v):
    p=PropertyValue(); p.Name=k; p.Value=v
    return p
root=Path.cwd()
pipe='penko_tracker_'+str(os.getpid())
proc=subprocess.Popen(['libreoffice','-env:UserInstallation='+(root/'.checks/tracker-profile').as_uri(),'--headless','--norestore','--nodefault','--accept=pipe,name='+pipe+';urp;StarOffice.ComponentContext'])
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
    for browser in ['chromium','firefox']:
        path=root/('.checks/flagship-'+browser+'.xlsx')
        doc=desktop.loadComponentFromURL(path.as_uri(),'_blank',0,(prop('Hidden',True),prop('ReadOnly',True)))
        doc.calculateAll()
        sheet=doc.Sheets.getByIndex(0)
        assert sheet.getCellRangeByName('F2').Value==440
        assert sheet.getCellRangeByName('F38').Value==900
        formats=sheet.ConditionalFormats.ConditionalFormats
        count=sum(f.getCount() for f in formats)
        print(browser,'conditional formats',count,'profit 440 and 900')
        assert count==5
        doc.close(True)
        doc=None
finally:
    if doc:doc.close(True)
    if 'desktop' in globals():desktop.terminate()
    proc.wait(timeout=15)
