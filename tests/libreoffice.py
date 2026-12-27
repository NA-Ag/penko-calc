"""Create the test workbook from a blank LibreOffice Calc document, offline."""
import uno, subprocess, time, os, json
from pathlib import Path
from com.sun.star.beans import PropertyValue
def prop(k,v):
    p=PropertyValue(); p.Name=k; p.Value=v
    return p
root=Path.cwd()
pipe='penko_sample_'+str(os.getpid())
proc=subprocess.Popen(['libreoffice','-env:UserInstallation='+(root/'.checks/creator').as_uri(),'--headless','--norestore','--nodefault','--accept=pipe,name='+pipe+';urp;StarOffice.ComponentContext'])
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
    tabs=doc.Sheets
    summary=tabs.getByIndex(0); summary.Name='Overview'
    tabs.insertNewByName('Orders',1); tabs.insertNewByName('Prices',2)
    orders=tabs.getByIndex(1); prices=tabs.getByIndex(2)
    locale=uno.createUnoStruct('com.sun.star.lang.Locale'); locale.Language='en';locale.Country='US'
    def fmt(code):
        n=doc.NumberFormats.queryKey(code,locale,True)
        return n if n>=0 else doc.NumberFormats.addNew(code,locale)
    money=fmt('"$"#,##0.00'); percent=fmt('0.00%')
    def cell(s,key):return s.getCellRangeByName(key)
    def row(s,r,items):
        for i,v in enumerate(items):
            c=s.getCellByPosition(i,r-1)
            if isinstance(v,(float,int)):c.Value=v
            elif v.startswith('='):c.Formula=v
            else:c.String=v
    def setup(s,widths,title,head):
        end=chr(64+len(widths))
        for i,width in enumerate(widths):s.Columns.getByIndex(i).Width=width
        band=cell(s,'A1:'+end+'1');band.merge(True)
        row(s,1,[title]);row(s,3,head)
        for r,color,height,size in [(1,0x17354A,1100,16),(3,0x087960,800,11)]:
            band=cell(s,'A'+str(r)+':'+end+str(r))
            band.CellBackColor=color;band.CharColor=0xffffff;band.CharWeight=150.;band.CharHeight=float(size)
            s.Rows.getByIndex(r-1).Height=height
    setup(prices,[3300,6200,3600],'03    /    Price list     ·     MXN',['SKU','Item','Unit price'])
    for i,item in enumerate([('00101','Notebook',35),('00102','Pencil pack',58),('00103','Watercolours',120),('00104','Paper ream',94),('00105','Glue stick',22),('00106','Ruler',18)],4):row(prices,i,item)
    cell(prices,'C4:C9').NumberFormat=money
    setup(orders,[3300,3200,3000,2900,3200,3500],'02    /    Classroom orders     ·     MXN',['Order','Room','SKU','Units','Unit price','Amount'])
    for i,(room,sku,qty) in enumerate([('Ocean',1,30),('Forest',2,12),('Sun',3,8),('Ocean',4,5),('Forest',5,26),('Sun',6,30),('Ocean',2,8),('Forest',1,28),('Sun',1,32)],4):
        row(orders,i,[f'PO-{i-3:03}',room,f'{100+sku:05}',qty,f'=VLOOKUP(C{i};Prices.$A$4:$C$9;3;0)',f'=D{i}*E{i}'])
    cell(orders,'E4:F12').NumberFormat=money
    setup(summary,[3700,3400,3400,3300,3200,3300],'01    /    School supplies     ·     Spring term',['Classroom','Budget','Ordered','Balance','Used','Status'])
    row(summary,2,['MXN    /    Sample data    ·    3 classrooms    ·    9 orders'])
    for i,(room,budget) in enumerate([('Ocean',2400),('Forest',2100),('Sun',3000)],4):
        row(summary,i,[room,budget,f'=SUMIF(Orders.$B$4:$B$12;A{i};Orders.$F$4:$F$12)',f'=B{i}-C{i}',f'=C{i}/B{i}',f'=IF(D{i}<0;"Over";"Within")'])
    row(summary,7,['Total','=SUM(B4:B6)','=SUM(C4:C6)','=B7-C7','=C7/B7','=IF(D7<0;"Over";"Within")'])
    cell(summary,'B4:D7').NumberFormat=money;cell(summary,'E4:E7').NumberFormat=percent
    for s,n,end in [(summary,7,'F'),(orders,12,'F'),(prices,9,'C')]:
        for i in range(4,n+1):
            s.Rows.getByIndex(i-1).Height=740
            if i%2==0:cell(s,f'A{i}:{end}{i}').CellBackColor=0xEFF6F8
    total=cell(summary,'A7:F7');total.CellBackColor=0xC9EFE3;total.CharWeight=150.
    cell(summary,'F5').CharColor=0xAB392D
    cell(prices,'C4:C9').CellBackColor=0xFFF1C4
    cell(summary,'A2:F2').merge(True);cell(summary,'A9:F9').merge(True)
    cell(summary,'A9:F9').CharColor=0x315874;summary.Rows.getByIndex(8).Height=750
    row(summary,9,['Change Prices C4 from 35 to 40 to test all three sheets.'])
    doc.CurrentController.setActiveSheet(summary);doc.calculateAll()
    def results():
        out={}
        for s in [summary,orders,prices]:
            values={}
            for y in range(12):
                for x in range(6):
                    c=s.getCellByPosition(x,y)
                    if c.Formula.startswith('='):
                        assert not c.Error,(s.Name,c.Formula,c.Error)
                        values[chr(65+x)+str(y+1)]=c.String if x==5 and s==summary else c.Value
            out[s.Name]=values
        return out
    before=results()
    path=root/'examples/School-Supplies.xlsx'
    doc.storeToURL(path.as_uri(),(prop('FilterName','Calc MS Excel 2007 XML'),prop('Overwrite',True)))
    cell(prices,'C4').Value=40;doc.calculateAll()
    after=results()
    (root/'.checks/expected.json').write_text(json.dumps([before,after]))
    print(before['Overview'],after['Overview'])
finally:
    if doc:doc.close(True)
    if 'desktop' in globals():desktop.terminate()
    proc.wait(timeout=15)
