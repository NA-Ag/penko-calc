"""Create the test workbook from a blank LibreOffice Calc document, offline."""
import datetime, random, uno, subprocess, time, os, json
from pathlib import Path
from com.sun.star.beans import PropertyValue
def prop(k,v):
    p=PropertyValue(); p.Name=k; p.Value=v
    return p
root=Path.cwd()
pipe='penko_district_'+str(os.getpid())
proc=subprocess.Popen(['libreoffice','-env:UserInstallation='+(root/'.checks/district_profile').as_uri(),'--headless','--norestore','--nodefault','--accept=pipe,name='+pipe+';urp;StarOffice.ComponentContext'])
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
    doc.enableAutomaticCalculation(False)
    tabs.insertNewByName('Monthly',1)
    tabs.insertNewByName('Terms',4)
    tabs.insertNewByName('Checks',5)
    monthly,terms,checks=[tabs.getByName(n) for n in ['Monthly','Terms','Checks']]
    def table(s,widths,title,headers,n):
        setup(s,widths,title,headers)
        end=chr(64+len(headers))
        body=cell(s,f'A4:{end}{n}')
        body.Rows.Height=690
        body.CharHeight=10.
        body.CharColor=0x183650
        cell(s,'A3:'+end+'3').CharHeight=10.
        if n<100:
            for i in range(4,n+1,2):cell(s,f'A{i}:{end}{i}').CellBackColor=0xEDF6F6
    def note(s,ref,text):
        c=cell(s,ref);c.merge(True);c.CharColor=0x345873;c.CharHeight=10.
        c.Rows.Height=720
        cell(s,ref.split(':')[0]).String=text
    def total(s,ref):
        c=cell(s,ref);c.CharWeight=150.;c.CellBackColor=0xBCE9DC;c.Rows.Height=820
    def edit(s,ref):
        c=cell(s,ref);c.CellBackColor=0xFFF1C9;c.CharColor=0x144C99
    campuses=['Centro','Norte','Oriente','Poniente','Sur','Costa']
    table(prices,[3200,5800,3400],'04    /    Supply catalogue',['SKU','Product','Price (MXN)'],15)
    note(prices,'A2:C2','Sample prices per unit, before discounts')
    for i,(item,v) in enumerate(zip(['Notebook','Markers','Watercolours','Paper ream','Glue sticks','Ruler','Pencils','Atlas','Lab kit','Chalk','Folders','Counting beads'],[35,84,120,94,22,18,58,135,310,45,27,79]),4):
        row(prices,i,[f'00{i+97}',item,v])
    edit(prices,'C4:C15');cell(prices,'C4:C15').NumberFormat=money
    table(terms,[5000,3500,10800],'05    /    Order terms',['Input','Value','How it works'],6)
    note(terms,'A2:C2','Illustrative terms for all six campuses. Change yellow cells to test alternatives.')
    row(terms,4,['Volume discount',.05,'Applied to the full line when quantity reaches the threshold.'])
    row(terms,5,['Minimum units',20,'Quantity required for a discount on one order.'])
    row(terms,6,['Freight per order',45,'Flat fee added to every order after discount.'])
    edit(terms,'B4:B6');cell(terms,'B4').NumberFormat=percent;cell(terms,'B6').NumberFormat=money
    table(orders,[3000,3400,3000,2550,2400,2300,2950,3200,3000,3400,3200],'03    /    Order ledger     ·     MXN',['Order','Date','Campus','SKU','Units','Month','Unit price','Goods','Discount','Delivered','SKU check'],1203)
    note(orders,'A2:K2','Synthetic orders for 2026. Unlisted products show an alert and are excluded from delivered cost until corrected.')
    rng=random.Random(421)
    data=[];formulas=[]
    for i in range(4,1204):
        day=datetime.date(2026,1,1)+datetime.timedelta(days=rng.randrange(365))
        data.append((f'PO-{i-3:05}',(day-datetime.date(1899,12,30)).days,rng.choice(campuses),f'00{rng.randrange(101,113)}',rng.randint(1,36)))
        formulas.append((f'=MONTH(B{i})',f'=IF(K{i}="OK";VLOOKUP(D{i};Prices.$A$4:$C$15;3;0);0)',f'=E{i}*G{i}',f'=IF(E{i}>=Terms.$B$5;ROUND(H{i}*Terms.$B$4;2);0)',f'=IF(K{i}="OK";H{i}-I{i}+Terms.$B$6;0)',f'=IF(COUNTIF(Prices.$A$4:$A$15;D{i})=1;"OK";"Review")'))
    cell(orders,'A4:E1203').setDataArray(tuple(data))
    cell(orders,'F4:K1203').setFormulaArray(tuple(formulas))
    cell(orders,'B4:B1203').NumberFormat=fmt('YYYY-MM-DD')
    cell(orders,'G4:J1203').NumberFormat=money
    table(monthly,[2600]+[3350]*7,'02    /    Delivered cost by month and campus     ·     MXN',['Month']+campuses+['Total'],16)
    note(monthly,'A2:H2','January to December 2026. Each amount includes freight and the applicable discount.')
    for r in range(4,16):
        row(monthly,r,[r-3]+[f'=SUMIFS(Orders.$J$4:$J$1203;Orders.$F$4:$F$1203;$A{r};Orders.$C$4:$C$1203;{c}$3)' for c in 'BCDEFG']+[f'=SUM(B{r}:G{r})'])
    row(monthly,16,['Year']+[f'=SUM({c}4:{c}15)' for c in 'BCDEFGH'])
    cell(monthly,'B4:H16').NumberFormat=money;total(monthly,'A16:H16')
    table(summary,[3150,2450,3500,3500,3400,2650,2800],'01    /    District purchasing     ·     2026',['Campus','Orders','Budget','Delivered','Balance','Used','Status'],10)
    note(summary,'A2:G2','Six campuses   /   1,200 sample orders   /   Mexican pesos (MXN)   /   Yellow cells are editable inputs.')
    for i,name in enumerate(campuses,4):
        row(summary,i,[name,f'=COUNTIF(Orders.$C$4:$C$1203;A{i})',[280000,315000,298000,290000,310000,285000][i-4],f'=Monthly.{chr(62+i)}16',f'=C{i}-D{i}',f'=D{i}/C{i}',f'=IF(E{i}<0;"Over";"Within")'])
    row(summary,10,['District']+[f'=SUM({c}4:{c}9)' for c in 'BCDE']+['=D10/C10','=IF(E10<0;"Over";"Within")'])
    cell(summary,'C4:E10').NumberFormat=money;cell(summary,'F4:F10').NumberFormat=percent
    edit(summary,'C4:C9');total(summary,'A10:G10')
    note(summary,'A12:G12','Try changing the volume discount in Terms B4 from 5% to 10%. Check the new total in D10.')
    note(summary,'A13:G13','For a missing product test, replace Orders D4 with TEST. Check the alert on Checks, then undo.')
    table(checks,[6500,4000,3800,3200],'06    /    Reconciliation',['Test','Actual','Expected','Result'],7)
    note(checks,'A2:D2','Review any mismatch before relying on the totals.')
    for i,(label,a,b) in enumerate([('Orders by campus','=Overview.B10','=COUNTA(Orders.A4:A1203)'),('Unknown or duplicate SKUs','=COUNTIF(Orders.K4:K1203;"Review")',0),('Ledger vs. monthly cost','=ROUND(SUM(Orders.J4:J1203);2)','=ROUND(Monthly.H16;2)'),('Budget less spending','=ROUND(Overview.C10-Overview.D10;2)','=ROUND(Overview.E10;2)')],4):
        row(checks,i,[label,a,b,f'=IF(B{i}=C{i};"OK";"Review")'])
    cell(checks,'B6:C7').NumberFormat=money
    doc.enableAutomaticCalculation(True)
    doc.CurrentController.setActiveSheet(summary)
    out=root/'outputs/district-2026';out.mkdir(exist_ok=True,parents=True)
    for case,path in [('base',out/'District-Purchasing.xlsx'),('discount',root/'.checks/discount.xlsx'),('missing',root/'.checks/missing.xlsx')]:
        if case=='discount':cell(terms,'B4').Value=.10
        if case=='missing':cell(orders,'D4').String='TEST'
        doc.calculateAll()
        print(case,cell(summary,'D10').String,cell(checks,'D5').String)
        doc.storeToURL(path.as_uri(),(prop('FilterName','Calc MS Excel 2007 XML'),prop('Overwrite',True)))
finally:
    if doc:doc.close(True)
    if 'desktop' in globals():desktop.terminate()
    proc.wait(timeout=15)
