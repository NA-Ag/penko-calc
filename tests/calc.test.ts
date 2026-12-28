import {test} from 'vitest'
import assert from 'node:assert/strict'
import type {FlowSpec,JoinSpec,QueryStep} from '../src/core/analysis'
import type {Chart} from '../src/core/charts'
import type {View} from '../src/core/insights'
import type {Trace} from '../src/core/language'
import type {PivotFields,PivotSpec} from '../src/core/pivot'
import type {Styles,Translate,Value} from '../src/core/types'
/** For inputs that are wrong on purpose. */
const broken=(v:unknown)=>v as never
const english:Translate=en=>en
import {Grid,column,point,expression} from '../src/core/engine'
import {program} from '../src/core/language'
import {csv,csvOut,xlsx} from '../src/core/files'
test('sparse limits',()=>{
 assert.equal(column(16384),'XFD')
 assert.deepEqual(point('XFD1048576'),[16384,1048576])
 for(const id of ['XFE1','A1048577','A0','ABC'])assert.throws(()=>point(id))
 const g=new Grid([['XFD1048576','5'],['A1','=XFD1048576*2']])
 assert.equal(g.value('A1'),10);assert.equal(g.cells.size,2)
})
test('dirty dependency chain and lazy branches',()=>{
 const g=new Grid([['A1','2'],['B1','=A1*5'],['C1','=IF(A1>0,B1,1/0)'],['D1','=1+1']])
 assert.equal(g.value('C1'),10);g.value('D1')
 g.set('A1','3');assert.equal(g.cache.size,1);assert.equal(g.value('C1'),15)
 g.set('A1','0');assert.equal(g.show('C1'),'#DIV/0!')
 g.set('A1','=B1');assert.equal(g.show('C1'),'#CYCLE!')
 g.set('A1','1');assert.equal(g.value('C1'),5)
})
test('formula operations',()=>{
 const g=new Grid([['A1','2'],['A2','4'],['A3','x']])
 for(const [fn,n] of Object.entries({SUM:6,AVERAGE:3,MIN:2,MAX:4,COUNT:2})){
  g.set('B1','='+fn+'($A$1:A3)');assert.equal(g.value('B1'),n)
 }
 assert.equal(expression('ROUND(-2.5,0)+ABS(-4)+50%'),1.5)
 assert.equal(expression('1+2*3^2'),19)
 assert.equal(expression('"hello"&"!"'),'hello!')
 assert.throws(()=>expression('window.open()'))
})
test('script preview is atomic, bounded and does not evaluate browser code',()=>{
 const g=new Grid()
 const out=program('LET RATE = 3\nFOR I = 2 TO 4\nSET B[I] = I*RATE\nFORMULA C[I] = B[I]+1\nEND',g)
 assert.equal(g.cells.size,0);assert.equal(new Grid(out).value('C4'),13)
 assert.throws(()=>program('SET A1 = 4\nfetch("test")',g))
 assert.throws(()=>program('FOR I = 1 TO 9999999\nEND',g))
 assert.equal(g.cells.size,0)
})
test('CSV quoting and text safety',()=>{
 const g=csv('"a,b";value\r\n"hello\nthere";007\n=1;2')
 assert.equal(g.value('B2'),'007');assert.equal(g.value('A2'),'hello\nthere')
 assert.equal(g.value('A3'),'=1');assert.match(csvOut(g),/'=1/)
})
test('workbook ZIP package',async()=>{
 const zip=xlsx([{name:'A&B',grid:new Grid([['A1','123'],['A2','=A1+1']])}])
 assert.equal((await zip.text()).slice(0,2),'PK')
 assert.match(await zip.text(),/A&amp;B/)
})

import {readFileSync} from 'node:fs'
for(const suffix of ['','-es'])test('documented Penko Script examples '+(suffix||'en'),()=>{
 const guide=readFileSync(new URL('../docs/Penko-Script'+suffix+'.md',import.meta.url),'utf8')
 const examples=[...guide.matchAll(/```text\n([\s\S]*?)\n```/g)]
 assert.equal(examples.length,9)
 const visual=run(examples[8][1],new Grid([['A1','Material'],['B1',suffix?'Cantidad':'Quantity'],['C1',suffix?'Costo unitario':'Unit cost'],['A2',' Paper '],['B2','24'],['C2','18'],['B3','3'],['C3','12']]),{tables:{Supplies:'A1:C3'}})
 assert.equal(visual.output,'DASHBOARD');assert.deepEqual(visual.report!.slice(1),[['Paper',24,18,432]])
 const [fixed,total,conditional,text]=examples.slice(0,4).map(([,src])=>new Grid(program(src,new Grid())))
 const fn=run(examples[4][1],new Grid())
 assert.equal(fn.results.get('A1'),60);assert.ok(fn.styles.get('A1')!.bold)
 const chart=run(examples[5][1],new Grid())
 assert.equal(chart.results.get('B5'),16);assert.equal(chart.chart!.type,'line')
 const unique=run(examples[6][1],new Grid())
 assert.equal(unique.results.get('A2'),10);assert.equal(unique.results.get('A3'),2);assert.ok(!unique.writes.has('A4'))
 const table=run(examples[7][1],new Grid([['A1','Quantity'],['B1','Unit cost'],['C1','Total'],['A2','4'],['B2','55']]),{tables:{Supplies:'A1:C2'}})
 assert.equal(table.results.get('C2'),220)
 assert.equal(fixed.value('D1'),60)
 fixed.set('A1','10')
 assert.equal(fixed.value('C1'),60);assert.equal(fixed.value('D1'),50)
 assert.equal(total.value('C6'),40);total.set('B5','5');assert.equal(total.value('C6'),44)
 assert.equal(conditional.value('C1'),'—');conditional.set('B1','7');assert.equal(conditional.value('C1'),2.57)
 assert.equal(text.value('B1'),'ID-0017');assert.equal(text.value('C1'),'A "B"')
})

import {link,functions} from '../src/core/engine'
import {parse,run,execute,shift} from '../src/core/language'
import {pack,prepare,unpack,summarize,report} from '../src/core/workbook'
import {entry,recover} from '../src/core/library'
test('sheet name quoting, cross sheet sums, invalidation and cycles',()=>{
 const a=new Grid([['A1','2'],['A2','6']]),b=new Grid([['C1',"=SUM('Term 1'!A1:A2)"],['D1','=C1*2']])
 link([{name:'Term 1',grid:a},{name:'Review',grid:b}])
 assert.equal(b.value('D1'),16);a.set('A1','4');assert.equal(b.value('D1'),20)
 a.set('A1','=Review!D1');assert.equal(b.show('C1'),'#CYCLE!')
 a.set('A1','1');assert.equal(b.value('D1'),14)
})
test('new formulas cover every advertised family',()=>{
 const g=new Grid([['A1','1'],['A2','4'],['A3','7'],['H1','-100'],['H2','110'],['H3','0'],['I1','45292'],['I2','45657']])
 const close:Record<string,number>={IRR:.1,XIRR:.1,RATE:.02922854}
 const fixtures={
  'IFERROR(1/0,42)':42,'IFNA(NA(),7)':7,'ISNA(NA())':true,'ISERR(1/0)':true,'ISERROR(NA())':true,
  'AVERAGEIF(A1:A3,">1")':5.5,'AVERAGEIFS(A1:A3,A1:A3,"<7")':2.5,'MINIFS(A1:A3,A1:A3,">1")':4,'MAXIFS(A1:A3,A1:A3,"<7")':4,
  'COUNTBLANK(A1:A4)':1,'ROWS(A1:A3)':3,'COLUMNS(A1:A3)':1,
  'TEXTJOIN("-",TRUE,A1:A3)':'1-4-7','CONCATENATE("a","b")':'ab','CLEAN("Hello")':'Hello','PROPER("penko calc")':'Penko Calc',
  'FIND("c","abc")':3,'SUBSTITUTE("a-b","-","/")':'a/b','REPLACE("123",2,1,"A")':'1A3','REPT("Hi",2)':'HiHi','UNICHAR(65)':'A','UNICODE("A")':65,
  'ROUNDUP(-2.31,1)':-2.4,'ROUNDDOWN(2.39,1)':2.3,'TRUNC(-3.8)':-3,'QUOTIENT(7,2)':3,'EVEN(3)':4,'ODD(4)':5,
  'ISEVEN(4)':true,'ISODD(3)':true,'FACT(5)':120,'GCD(12,18)':6,'LCM(4,6)':12,'LOG(8,2)':3,'DEGREES(PI())':180,'RADIANS(180)':Math.PI,
  'SIN(0)':0,'COS(0)':1,'TAN(0)':0,'ASIN(0)':0,'ACOS(1)':0,'ATAN(0)':0,'SINH(0)':0,'COSH(0)':1,'TANH(0)':0,
  'STDEVP(A1:A3)':Math.sqrt(6),'VARP(A1:A3)':6,'TIME(12,0,0)':0.5,'HOUR(0.5)':12,'MINUTE(TIME(9,15,0))':15,'SECOND(TIME(9,15,30))':30,'WEEKDAY(DATE(2024,1,1),2)':1,
  'SUMPRODUCT(A1:A3,A1:A3)':66,'COUNTIFS(A1:A3,">1",A1:A3,"<7")':1,'SUMIFS(A1:A3,A1:A3,">1")':11,
  'SEQUENCE(1,1,9)':9,'TRANSPOSE(A1:A3)':1,'SORT(A1:A3,1,-1)':7,'FILTER(A1:A3,A1:A3>2)':4,'UNIQUE(A1:A3)':1,
  'DATE(2024,1,1)':45292,'YEAR(45292)':2024,'MONTH(45292)':1,'DAY(45292)':1,'DAYS(45293,45292)':1,
  'EDATE(45292,1)':45323,'EOMONTH(45292,1)':45351,'VAR(A1:A3)':9,'STDEV(A1:A3)':3,
  'CORREL(A1:A3,A1:A3)':1,'PERCENTILE(A1:A3,0.25)':2.5,'NPER(0,-10,120)':12,'SLN(100,10,3)':30,
  'INDEX(A1:A3,2)':4,'MATCH(4,A1:A3,0)':2,'XMATCH(4,A1:A3)':2,'HLOOKUP(1,A1:A3,3,FALSE)':7,'VLOOKUP(6,A1:A3,1,TRUE)':4,'XLOOKUP(6,A1:A3,A1:A3,"none")':'none',
  'EFFECT(1,1)':1,'NOMINAL(1,1)':1,'SYD(100,10,3,1)':45,'IPMT(0,1,12,120)':0,'PPMT(0,1,12,120)':-10,'XNPV(0,A1:A3,A1:A3)':12,
  'PMT(0,12,120)':-10,'PV(0,12,-10)':120,'FV(0,12,-10)':120,'NPV(0,A1:A3)':12,
  'NORMSDIST(0)':.5,'NORMDIST(3,3,2,TRUE)':.5,'TRUE()':true,'FALSE()':false,'NA()':'#N/A','SUM(A1:A3)':12,'COUNT(A1:A3)':3,'MIN(A1:A3)':1,'MAX(A1:A3)':7,'AVERAGE(A1:A3)':4,
  'ABS(-4)':4,'ROUND(2.5,0)':3,'IF(1,4,0)':4,'COUNTA(A1:A4)':3,
  'MEDIAN(A1:A3)':4,'PRODUCT(A1:A3)':28,'SUMSQ(A1:A3)':66,'AND(1,1)':true,'OR(1,0)':true,'NOT(0)':true,
  'MOD(-1,3)':2,'POWER(3,2)':9,'SQRT(16)':4,'INT(-1.4)':-2,'SIGN(-2)':-1,'PI()':Math.PI,
  'EXP(0)':1,'LN(1)':0,'LOG10(100)':2,'FLOOR(7,2)':6,'CEILING(7,2)':8,'LEN("abc")':3,'UPPER("ab")':'AB',
  'LOWER("ABC")':'abc','TRIM(" a   b ")':'a b','LEFT("xyz",2)':'xy','RIGHT("xyz",2)':'yz',
  'MID("abcd",2,2)':'bc','CONCAT("A","B")':'AB','EXACT("A","a")':false,'VALUE("41")':41,
  'ISNUMBER(A1)':true,'ISTEXT("a")':true,'COUNTIF(A1:A3,">3")':2,'SUMIF(A1:A3,">3")':11,
  'LARGE(A1:A3,2)':4,'SMALL(A1:A3,1)':1,'RANK(4,A1:A3)':2,
  'TODAY()>45000':true,
  'NOW()>=TODAY()':true,
  'RAND()<1':true,
  'RANDBETWEEN(3,3)':3,
  'CHOOSE(2,"a","b")':"b",
  'IFS(1>2,"a",TRUE,"b")':"b",
  'SWITCH(2,1,"one",2,"two","other")':"two",
  'SUBTOTAL(9,A1:A3)':12,
  'INDIRECT("A"&2)':4,
  'OFFSET(A1,1,0)':4,
  'TEXT(1234.5,"$#,##0.00")':"$1,234.50",
  'DATEVALUE("2024-01-01")':45292,
  'TIMEVALUE("6:00 PM")':.75,
  'DATEDIF(DATE(2020,2,15),DATE(2024,1,1),"Y")':3,
  'NETWORKDAYS(DATE(2024,1,1),DATE(2024,1,31))':23,
  'WORKDAY(DATE(2024,1,1),5)':45299,
  'WEEKNUM(DATE(2024,12,31))':53,
  'ISOWEEKNUM(DATE(2024,12,31))':1,
  'ISBLANK(A9)':true,
  'ISLOGICAL(TRUE)':true,
  'ISFORMULA(A1)':false,
  'SEARCH("N?O","penko")':3,
  'TEXTBEFORE("a-b-c","-")':"a",
  'TEXTAFTER("a-b-c","-",-1)':"c",
  'CHAR(65)':"A",
  'CODE("A")':65,
  'XOR(TRUE,FALSE)':true,
  'MODE(1,2,2,3)':2,
  'QUARTILE(A1:A3,1)':2.5,
  'SLOPE(A1:A3,A1:A3)':1,
  'INTERCEPT(A1:A3,A1:A3)':0,
  'RSQ(A1:A3,A1:A3)':1,
  'FORECAST(10,A1:A3,A1:A3)':10,
  'AVERAGEA(A1:A3)':4,
  'COUNTUNIQUE(1,1,2)':2,
  'GEOMEAN(4,4)':4,
  'MROUND(7.3,0.5)':7.5,
  'ATAN2(1,0)':0,
  'COMBIN(5,2)':10,
  'PERMUT(5,2)':20,
  'DB(1000,100,5,1)':369,
  'DDB(1000,100,5,1)':400,
  'IRR(H1:H3)':'close','XIRR(H1:H2,I1:I2)':'close','RATE(12,-10,100)':'close'
 }
 assert.deepEqual(new Set(functions),new Set(Object.keys(fixtures).map(k=>k.split('(')[0])))
 for(const [code,out] of Object.entries(fixtures)){
  g.set('B1','='+code)
  if(out==='close')assert.ok(Math.abs(Number(g.show('B1'))-close[code.split('(')[0]])<1e-7,code+' '+g.show('B1'))
  else assert.equal(g.show('B1'),out,code)
 }
})
test('named table binding, step trace, IF, styling and guarded writes',()=>{
 const g=new Grid([['A1','Total'],['B1','Unit cost'],['C1','Qty'],['C2','4'],['B2','2']])
 const script='FOR EACH row IN TABLE "Data"\n FORMULA row.Total = row.UnitCost * row.Qty\n IF row.Total > 5\n BOLD row.Total\n ELSE\n CLEAR row.Total\n END\nEND'
 const r=run(script,g,{tables:{Data:'A1:C2'}})
 assert.equal(r.results.get('A2'),8);assert.equal(r.styles.get('A2')!.bold,true)
 assert.ok(!g.cells.has('A2'))
 const step=execute(script,g,{trace:true,tables:{Data:'A1:C2'}})
 assert.equal((step.next().value as Trace).line,1);assert.deepEqual([...(step.next().value as Trace).vars],[['ROW',2]])
 assert.throws(()=>run(script.replace('UnitCost','Unitt'),g,{tables:{Data:'A1:C2'}}),(e:Error&{line?:number})=>e.line===2&&e.message==='#COLUMN!')
 assert.throws(()=>run('SET B2 = 0\nCHECK B2>0',g),(e:Error&{line?:number})=>e.line===2&&e.message==='#CHECK!')
 assert.equal(g.value('B2'),2)
 assert.throws(()=>parse('IF 1\nSET A1=2'),/#END!/)
 assert.throws(()=>run('FORMULA A1 = UNKNOWN()',g),/#NAME/)
})
test('range autofill and sort preserve row references',()=>{
 assert.equal(shift('=B2*$C$4+"B2"',1,2),'=C4*$C$4+"B2"')
 const result=run('SET A1 = "a"\nSET A2 = 3\nSET A3 = 1\nFORMULA B2:B3 = A2 * 2\nSORT A1:B3',new Grid())
 assert.equal(result.results.get('B2'),2);assert.equal(result.results.get('B3'),6)
 assert.deepEqual(summarize([['name','sum'],['a',2],['b',3],['a',4]]),[['a',6],['b',3]])
 assert.ok(!report([['<test>']],'test').includes('<test>'))
})
test('old workbooks, style and chart round trips',()=>{
 const old=unpack('{"format":"calc1","sheets":[{"name":"Old","cells":[["A1","4"]]}]}')
 old[0].styles.set('A1',{bold:true,note:'a',rule:'number'})
 old[0].chart={type:'bar',range:'A1:A2'}
 old[0].tables={Data:'A1:B3'}
 const s=unpack(pack(old))[0]
 assert.equal(s.grid.value('A1'),4);assert.equal(s.styles.get('A1')!.note,'a');assert.equal(s.chart!.range,'A1:A2')
 assert.deepEqual(s.tables,old[0].tables)
})
test('optional encrypted version can be opened with the right passphrase',async()=>{
 const s=await entry('Example','data','book','correct')
 assert.equal(s.text,undefined);assert.equal(await recover(s,'correct'),'data')
 await assert.rejects(recover(s,'incorrect'))
})
import {pivot,pivotWrites,validatePivot} from '../src/core/pivot'
const spec:PivotSpec={source:0,range:'A1:C6',headers:['Group','Type','Value'],op:'mean',row:0,col:1,value:2,width:4,height:4}
const inputs=[spec.headers,['a','x',1],['a','x',3],['b','y',8],['b','x',''],['c','x','skip']]
test('pivot totals aggregate individual values across both dimensions',()=>{
 const {rows,skipped}=pivot(inputs,spec)
 assert.deepEqual(rows,[['Group','x','y','Total'],['a',2,'',2],['b','',8,8],['Total',2,8,4]])
 assert.equal(skipped,2)
 for(const [op,v] of [['sum',12],['count',4],['min',1],['max',8]] as const){
  assert.equal(pivot(inputs,{...spec,op,col:-1}).rows.at(-1)![1],v)
 }
})
test('pivot shrink, literal labels and native persistence',()=>{
 const out=pivotWrites([['Group','Value'],['=1+1',0],['Total',0]],spec)
 const g=new Grid(out.writes)
 assert.equal(g.value('A2'),'=1+1')
 assert.equal(g.value('B2'),0)
 assert.equal(new Map(out.writes).get('D4'),'')
 const book=prepare([{name:'Source',grid:new Grid()},{name:'Result',grid:g,pivot:spec}])
 assert.deepEqual(unpack(pack(book))[1].pivot,spec)
 assert.throws(()=>validatePivot({...spec,height:50001}))
 assert.throws(()=>pivot(inputs,{...spec,headers:['changed']}))
})
test('lookup dimensions, fallback, relative positions and recurring payments',()=>{
 const g=new Grid([['A1','Ash'],['B1','3'],['A2','Elm'],['B2','9']])
 const calc=(s:string)=>{g.set('E1','='+s);return g.show('E1')}
 assert.equal(calc('VLOOKUP("elm",A1:B2,2,FALSE)'),9)
 assert.equal(calc('XLOOKUP("Ash",A1:A2,B1:B2)'),3)
 assert.equal(calc('INDEX(A1:B2,MATCH("ELM",A1:A2,0),2)'),9)
 assert.equal(calc('INDEX(A1:B2,1,3)'),'#REF!')
 assert.equal(calc('XLOOKUP("x",A1:A2,B1:B2)'),'#N/A')
 assert.equal(calc('ROUND(PMT(6%/12,360,100000),2)'),-599.55)
 assert.equal(calc('ROUND(PV(6%/12,360,PMT(6%/12,360,100000)),2)'),100000)
})
test('portable workbook layout, lists and chart options round-trip',()=>{
 const s=prepare([{name:'Test',grid:new Grid(),freezeCol:true,freezeRow:true,widths:{1:164},heights:{8:55},chart:{range:'A1:B4',type:'area',caption:'Growth',ink:'#ab67cd'}}])[0]
 s.styles.set('A1',{choices:['A','B'],above:11})
 const loaded=unpack(pack([s]))[0]
 for(const k of ['freezeCol','freezeRow','widths','heights','chart','styles'] as const)assert.deepEqual(loaded[k],s[k])
})
import {adapt,separate,inputValue} from '../src/core/files'
test('preserve identifiers, quoted line breaks, decimal commas and literal formulas',()=>{
 const data=separate('\uFEFF"code;id";value;note\r\n00003;12,50;"a\nb"\n123456789012345678;1E10;=SUM(A1:A2)\n')
 const g=new Grid(adapt(data,{decimal:true}))
 assert.equal(g.value('A2'),'00003')
 assert.equal(g.value('B2'),12.5)
 assert.equal(g.value('C2'),'a\nb')
 assert.equal(g.value('A3'),'123456789012345678')
 assert.equal(g.value('B3'),'1E10')
 assert.equal(g.value('C3'),'=SUM(A1:A2)')
 assert.equal(inputValue('=2+2','formula'),'=2+2')
 assert.throws(()=>separate('x,"oops'))
})
test('transpose, column text override, blank skipping and bounds',()=>{
 const writes=adapt([['1','2'],['','  A\u00a0  B ']],{textCols:[0],skip:true,trim:true,transpose:true,x:3,y:2})
 assert.deepEqual(writes,[['C2',"'1"],['C3','2'],['D3','A B']])
 assert.throws(()=>adapt([['a','b']],{x:16384}))
})
import {diagnostic,compare,repeats,extendTable} from '../src/core/review'
test('formula errors distinguish literal text from calculation failures',()=>{
 const grid=new Grid([['A1','="#REF!"'],['B1','=1/0'],['C1','=C1']])
 assert.equal(diagnostic(grid,'A1',english),undefined)
 assert.match(diagnostic(grid,'B1',english)!.message,/divisor/)
 assert.equal(diagnostic(grid,'C1',english)!.code,'#CYCLE!')
})
test('reconcile exact keys across reordered fields, keeping ambiguous records visible',()=>{
 const a=[['ID','Cost'],['01',2],[1,3],[2,4],[2,4],['',0],['X',9]]
 const b=[['cost','id'],[3,1],[4,'01'],[5,2],[7,'Y']]
 const {matched,changes}=compare(a,b,0)
 assert.equal(matched,1)
 assert.deepEqual(changes.map(r=>r[0]),['changed','ambiguous','ambiguous','ambiguous','blank','left','right'])
 assert.deepEqual(repeats(a),[[3,4]])
 assert.deepEqual(repeats([...a,['01',7]],0),[[1,7],[3,4]])
 assert.throws(()=>compare(a,[['id','ID']],0))
})
test('auto-expansion shifts formulas and copies formatting without notes or overwrites',()=>{
 const s=prepare([{name:'Data',grid:new Grid([['A2','3'],['B2','=A2*$C$1']]),tables:{Sales:'A1:B2'},grow:'Sales'}])[0]
 s.styles.set('B2',{bold:true,note:'Private'})
 const result=extendTable(s,[['A3','6'],['A4','7'],['B4','8']])
 assert.equal(result!.tables.Sales,'A1:B4')
 assert.equal(result!.writes.get('B3'),'=A3*$C$1')
 assert.equal(result!.writes.get('B4'),'8')
 assert.deepEqual(result!.styles.get('B3'),{bold:true})
 assert.equal(unpack(pack([s]))[0].grow,'Sales')
 s.grid.set('B3','total')
 assert.equal(extendTable(s,[['A3','8']]),undefined)
})
import {model,seek,recipe,transform,dashboard,changes} from '../src/core/analysis'
test('what-if copies, cross-sheet feedback, bounded solutions and discontinuities',()=>{
 const book=prepare([{name:'Sales',grid:new Grid([['A1','3'],['B1','=Other!A1+1']])},{name:'Other',grid:new Grid([['A1','=Sales!A1*4']])}])
 const f=model(book,0,'A1','B1')
 assert.equal(f(7),29)
 assert.equal(seek(f,21,0,10),5)
 assert.equal(book[0].grid.value('B1'),13)
 assert.throws(()=>seek(f,100,0,1))
 assert.throws(()=>seek(()=>42,42,0,10))
 assert.throws(()=>seek(v=>v>1?2:0,1,0,2))
 assert.throws(()=>model(book,0,'B1','A1'))
})
test('ordered transformations and dashboard filtering retain original data and exact categories',()=>{
 const rows=[['Code','Cost'],[' a ',2],['a',4],['b',1]]
 const q={range:'A1:B4',headers:rows[0].map(String),steps:(['trim','upper','unique'] as const).map(op=>({index:0,op,arg:''}))}
 assert.deepEqual(transform(rows,q),[rows[0],['A',2],['B',1]])
 assert.equal(rows[1][0],' a ')
 assert.deepEqual(dashboard(rows,0,1,0,'a'),{count:1,sum:4,rows:[['a',1,4]]})
 const book=prepare([{name:'test',grid:new Grid(),query:q}])
 assert.deepEqual(unpack(pack(book))[0].query,q)
 assert.throws(()=>recipe({...q,steps:[broken({op:'unknown',index:0,arg:''})]}))
 assert.throws(()=>transform([['id','Cost']],q))
})
test('raw formula audit distinguishes two formulas giving the same value',()=>{
 const book=(v:string)=>[{name:'X',grid:new Grid([['A1',v]])}]
 assert.deepEqual(changes(book('=1+1'),book('=2')),[['X','A1','=1+1','=2']])
})
test('leap day, clamped months and statistical boundaries',()=>{
 const g=new Grid()
 const calc=(s:string)=>{g.set('A1','='+s);return g.show('A1')}
 assert.equal(calc('DAY(EDATE(DATE(2024,1,31),1))'),29)
 assert.equal(calc('DAY(EOMONTH(DATE(2023,1,1),1))'),28)
 assert.equal(calc('CORREL(1,1)'),'#DIV/0!')
 assert.equal(calc('PERCENTILE(B1:B2,2)'),'#NUM!')
 assert.equal(calc('ROUND(NPER(6%/12,PMT(6%/12,360,100000),100000),1)'),360)
})
import {business} from '../src/core/business'
import {seal,unseal} from '../src/core/library'
test('local table reference calculations, edits and reopen',()=>{
 const g=new Grid([['A1','Units'],['B1','Price'],['C1','Amount'],['A2','2'],['B2','4'],['C2','=[@Units]*[@Price]'],['D1','=SUM(Sales[Amount])']])
 const book=prepare([{name:'Data',grid:g,tables:{Sales:'A1:C2'}}])
 assert.equal(g.value('D1'),8)
 g.set('B2','5');assert.equal(g.value('D1'),10)
 assert.equal(unpack(pack(book))[0].grid.value('D1'),10)
 g.set('A1','Qty');assert.equal(g.show('D1'),'#REF!')
})
test('portable encrypted workbook round trip and incorrect passphrase',async()=>{
 const src=prepare([business('invoice','Invoice',english)])
 src[0].styles.set('B1',{locked:true})
 const data=new Uint8Array(await (await seal(pack(src),'local test phrase')).arrayBuffer())
 assert.equal(unpack(await unseal(data,'local test phrase'))[0].styles.get('B1')!.locked,true)
 await assert.rejects(unseal(data,'wrong'))
 await assert.rejects(unseal(data.slice(0,10),'local test phrase'))
})
test('invoice arithmetic, cash flow carry and income statement',()=>{
 const create=(kind:string)=>business(kind,'Report',english).grid
 const g=create('invoice')
 g.set('B6','3');g.set('C6','25');g.set('B19','0.16');g.set('D21','7')
 assert.equal(g.value('D22'),80)
 const f=create('cash');f.set('B2','50');f.set('B3','30');f.set('B6','5')
 assert.equal(f.value('D9'),75)
 const n=create('income');n.set('B2','100');n.set('B3','40');n.set('B5','20');n.set('B8','5')
 assert.equal(n.value('B9'),35)
})
import {renamePlan} from '../src/core/workbook'
test('renaming sheets respects quoted strings, escaped names, locks and external paths',()=>{
 const book=prepare([{name:"Bob's",grid:new Grid()},{name:'Report',grid:new Grid([['A1',"='Bob''s'!$A$1"],['B1',`="'Bob''s'!A1"`]])}])
 const plan=renamePlan(book,0,"O'Brien")
 assert.deepEqual(plan,[[1,'A1',"='Bob''s'!$A$1","='O''Brien'!$A$1"]])
 book[1].styles.set('A1',{locked:true})
 assert.throws(()=>renamePlan(book,0,'Data'),/#LOCKED/)
 const report=new Grid([['A1','=SUM(Input!A1:A2)+[Other]Input!A1'],['B1','=PreInput!A1']])
 const two=prepare([{name:'Input',grid:new Grid()},{name:'Report',grid:report}])
 assert.equal(renamePlan(two,0,'New data')[0][3],"=SUM('New data'!A1:A2)+[Other]Input!A1")
})
test('edits invalidate only reachable formulas across sheets, even after an IF changes branches',()=>{
 const [a,b,c]=[new Grid([['A1','1'],['B1','7'],['C1','9']]),new Grid([['A1','=IF(A!A1,A!B1,A!C1)'],['B1','=A!C1*2']]),new Grid([['A1','=B!A1+1']])]
 link([{name:'A',grid:a},{name:'B',grid:b},{name:'C',grid:c}])
 assert.equal(c.value('A1'),8);assert.equal(b.value('B1'),18)
 a.set('B1','11')
 assert.equal(b.cache.get('B1'),18);assert.ok(!c.cache.has('A1'))
 assert.equal(c.value('A1'),12)
 a.set('A1','0');assert.equal(c.value('A1'),10)
 a.set('B1','30');assert.equal(c.cache.get('A1'),10)
 a.set('C1','2');assert.equal(c.value('A1'),3)
})

import {indexMerges} from '../src/core/engine'
test('merge geometry rejects overlaps and covered data',()=>{
 assert.equal(indexMerges(['A1:C2']).get('C2')!.root,'A1')
 assert.throws(()=>indexMerges(['A1:B2','B2:C3']),/#MERGE!/)
 assert.throws(()=>indexMerges(['A1:B2'],new Map([['B1','1']])),/#MERGE!/)
})
test('array results expand, block atomically and shrink across sheets',()=>{
 const g=new Grid([['A1','=SEQUENCE(3,2)'],['D1','=FILTER(A1:B3,B1:B3>2)']])
 const other=new Grid([['A1','=SUM(Data!D1:E2)']])
 link([{name:'Data',grid:g},{name:'Total',grid:other}])
 assert.equal(other.value('A1'),18)
 g.set('B3','occupied')
 assert.equal(g.show('A1'),'#SPILL!')
 assert.equal(g.spills.has('B2'),false)
 g.set('B3','')
 assert.equal(other.value('A1'),18)
 g.set('A1','=SEQUENCE(2,2)')
 assert.equal(other.value('A1'),7)
 assert.equal(g.spills.has('E2'),false)
})
test('array bounds, cycles and merged destinations leave independent arrays usable',()=>{
 const grid=new Grid([['A1','=TRANSPOSE(B1:B2)'],['C1','=SEQUENCE(2)'],['F1','=SEQUENCE(2)'],['XFD1','=SEQUENCE(1,2)']])
 link([{name:'Main',grid,merges:['C2:D2']}])
 assert.equal(grid.show('C1'),'#SPILL!')
 assert.equal(grid.show('A1'),'#CYCLE!')
 assert.equal(grid.show('XFD1'),'#SPILL!')
 assert.equal(grid.value('F2'),2)
})


import {distribution,trend} from '../src/core/analysis'
test('column statistics count exclusions, interpolate quartiles and flag outliers',()=>{
 const d=distribution(['header',1,2,3,4,100,'','#REF!'])
 assert.deepEqual(d!.stats.slice(0,8),[5,3,1,2,3,22,4,100])
 assert.equal(d!.stats.at(-1),1)
 assert.equal(d!.bins.reduce((n,r)=>n+r[1],0),5)
 assert.deepEqual(distribution([3,3])!.bins,[[3,2]])
 assert.equal(distribution([1])!.stats[8],'')
 assert.equal(distribution(['x']),null)
})
test('scatter fits numeric pairs, including beyond the first 40',()=>{
 const d=trend([['x','y'],...Array.from({length:60},(_,i)=>[i,3-i*2])])
 assert.equal(d!.points.length,60)
 assert.equal(d!.slope,-2)
 assert.equal(d!.intercept,3)
 assert.ok(Math.abs(d!.r2!-1)<1e-12)
 assert.equal(trend([[1,1],[1,3]])!.slope,null)
 assert.equal(trend([[1,3],[2,3]])!.r2,null)
})
test('pivot shares, median, sorting and percentage styles',()=>{
 const headers=['Store','Month','Amount'],data=[headers,['A','May',1],['B','May',3],['B','June',6]]
 const p:PivotFields={headers,row:0,col:1,value:2,op:'sum',order:'desc',share:'grand'}
 const {rows}=pivot(data,p)
 assert.deepEqual(rows[1],['B',.3,.6,.9])
 assert.equal(pivotWrites(rows,null,true).styles.get('B2')!.format,'percent')
 assert.equal(pivot(data,{...p,share:'row'}).rows[1][1],1/3)
 assert.equal(pivot(data,{...p,share:'column'}).rows[1][1],.75)
 assert.equal(pivot(data,{...p,share:'raw',op:'median'}).rows[1][3],4.5)
 assert.throws(()=>pivot(data,{...p,op:'median'}),/#VALUE!/)
})
test('native files retain live formats and scatter charts',()=>{
 const [s]=unpack(pack(prepare([{name:'Demo',grid:new Grid(),styles:new Map([['A1',{visual:'bars',scope:'A1:A3'}]]),chart:{range:'A1:B3',type:'scatter'}}])))
 assert.equal(s.chart!.type,'scatter')
 assert.equal(s.styles.get('A1')!.visual,'bars')
})


import {formulaGaps} from '../src/core/review'
test('patterns catch overwritten values and gaps, ignoring absolute references and intentional edges',()=>{
 const g=new Grid([['A1','=B1*$C$1'],['A3','=B3*$C$1'],['A2','8'],['B5','=B4'],['D5','=D4']])
 assert.deepEqual(formulaGaps(g),[{id:'A2',expected:'=B2*$C$1',actual:'8'},{id:'C5',expected:'=C4',actual:''}])
 assert.equal(g.cells.get('A2'),'8')
})
test('cash flow dates, payment splits and effective rate inversion',()=>{
 const g=new Grid([['A1','-100'],['A2','110'],['B1','100'],['B2','465']])
 function value(f:string){g.set('C1','='+f);return g.show('C1')}
 assert.ok(Math.abs(+value('XNPV(0.1,A1:A2,B1:B2)'))<1e-10)
 assert.ok(Math.abs(+value('NOMINAL(EFFECT(0.12,12),12)')-.12)<1e-10)
 assert.equal(value('IPMT(0.01,1,12,1000)'),-10)
 assert.equal(value('IPMT(0.01,1,12,1000,0,1)'),0)
 for(const due of [0,1])for(const i of [1,6,12]){
  const args='0.01,'+i+',12,1000,0,'+due
  assert.ok(Math.abs(+value('IPMT('+args+')+PPMT('+args+')-PMT(0.01,12,1000,0,'+due+')'))<1e-10)
 }
 assert.equal(value('PPMT(0,13,12,1000)'),'#NUM!')
})
test('queries split, fill and convert without mutating source',()=>{
 const data=[['Name','Amount'],['A-B-C','3'],['','4'],['Q','']]
 const q={headers:data[0],range:'A1:B4',steps:[['down',0],['split',0,'-'],['blank',1,'5'],['number',1],['rename',0,'Code']].map(([op,index,arg=''])=>({op,index,arg}) as QueryStep)}
 assert.deepEqual(transform(data,q),[['Code','Amount','Name 2'],['A',3,'B-C'],['A',4,'B-C'],['Q',5,'']])
 assert.equal(data[2][0],'')
 assert.throws(()=>transform([data[0],['a','123456789123456789']],q),/#VALUE!/)
})
test('chart collection persists independently and respects limits',()=>{
 const chart:Chart={range:'A1:B6',type:'scatter',pos:[.1,.2]}
 const book=prepare([{name:'Charts',grid:new Grid(),chart,extraCharts:[{...chart,type:'line',caption:'Other'}]}])
 assert.deepEqual(unpack(pack(book))[0].extraCharts,book[0].extraCharts)
 book[0].extraCharts=Array(12).fill(chart)
 assert.throws(()=>unpack(pack(book)),/#LIMIT!/)
})
test('script FORMAT changes presentation and preserves cell data',()=>{
 const g=new Grid([['A1','4']])
 const result=run('FORMAT A1:A2 CURRENCY',g,{styles:new Map([['A1',{bold:true}]])})
 assert.deepEqual(result.styles.get('A1'),{bold:true,format:'currency'})
 assert.equal(result.writes.size,0)
 assert.throws(()=>run('FORMAT A1 UNKNOWN',g))
})


import {joinTables,filterRecords,previewFormula} from '../src/core/analysis'
import {protectedCell} from '../src/core/workbook'
test('lookup direction and closest numeric matches on unsorted records',()=>{
 const g=new Grid([['A1','7'],['A2','2'],['A3','7'],['A4','9'],['B1','11'],['B2','12'],['B3','13'],['B4','14']])
 function calc(f:string){g.set('C1','='+f);return g.show('C1')}
 assert.equal(calc('XMATCH(7,A1:A4,0,-1)'),3)
 assert.equal(calc('XLOOKUP(7,A1:A4,B1:B4,"none",0,-1)'),13)
 assert.equal(calc('XLOOKUP(6,A1:A4,B1:B4,"none",-1)'),12)
 assert.equal(calc('XLOOKUP(6,A1:A4,B1:B4,"none",1)'),11)
 assert.equal(calc('XMATCH(0,A1:A4,-1)'),'#N/A')
 assert.equal(calc('HLOOKUP(11,A1:B4,4,FALSE)'),14)
 assert.equal(calc('HLOOKUP(11,A1:B4,5,FALSE)'),'#REF!')
})
test('joins preserve repeated matches and distinguish blanks and text identifiers',()=>{
 const a=[['ID'],[' a '],[''],['1']],b=[['Code'],['a'],['A'],[''],[1]]
 const spec:JoinSpec={left:{sheet:0,table:'Sales',heading:'ID'},right:{sheet:1,table:'Map',heading:'Code'},fold:true,mode:'left'}
 const r=joinTables(a,b,spec)
 assert.equal(r.missing,2);assert.equal(r.multiple,1)
 assert.equal(r.rows.length,5)
 assert.equal(joinTables(a,b,{...spec,mode:'inner'}).rows.length,3)
 assert.equal(joinTables(a,b,{...spec,mode:'full'}).rows.length,7)
 assert.deepEqual(joinTables(a,b,{...spec,mode:'anti'}).rows,[['ID'],[''],['1']])
 assert.throws(()=>joinTables(a,[['Other']],spec),/#HEADER!/)
})
test('advanced filters preserve headings and combine text and numeric conditions',()=>{
 const rows=[['Name','N'],['Red',3],['Redwood',0],['Blue',4]]
 const rules=[{op:'prefix',arg:'re',index:0},{op:'ge',arg:'3',index:1}]
 assert.deepEqual(filterRecords(rows,rules),rows.slice(0,2))
 assert.deepEqual(filterRecords(rows,rules,true),rows)
 assert.throws(()=>filterRecords(rows,[{op:'gt',arg:'NaN',index:1}]),/#VALUE!/)
})
test('native sheets retain protection and relationships and guard rename rewrites',()=>{
 const book=prepare([{name:'Data',grid:new Grid()},{name:'Totals',grid:new Grid([['A1','=Data!A1']]),protection:'B1:C4',relationship:{left:{sheet:0,table:'A',heading:'ID'},right:{sheet:1,table:'B',heading:'Key'},mode:'inner',fold:false}}])
 const copy=unpack(pack(book))
 assert.deepEqual(copy[1].relationship,book[1].relationship)
 assert.equal(protectedCell(copy[1],'B3'),false)
 assert.equal(protectedCell(copy[1],'A1'),true)
 assert.throws(()=>renamePlan(copy,0,'Other'),/#LOCKED!/)
})
test('draft previews resolve across sheets without changing existing values',()=>{
 const book=prepare([{name:'Source',grid:new Grid([['A1','4']])},{name:'Report',grid:new Grid([['A1','9']])}])
 assert.equal(previewFormula(book,1,'A1','=Source!A1*2').value,8)
 assert.equal(previewFormula(book,1,'A1','=SEQUENCE(2,2)').size,4)
 assert.equal(book[1].grid.value('A1'),9)
})


test('spreadsheet error literals propagate unless the branch is skipped',()=>{
 const g=new Grid([['A1','=#N/A'],['A2',"'#N/A"],['B1','=SUM(A1:A2)'],['B2','=IF(FALSE(),#DIV/0!,TRUE())'],['B3','=IF(TRUE(),#REF!,1)']])
 assert.throws(()=>g.value('A1'),/#N\/A/)
 assert.equal(g.value('A2'),'#N/A')
 assert.equal(g.show('B1'),'#N/A')
 assert.equal(g.value('B2'),true)
 assert.equal(g.show('B3'),'#REF!')
})

import {display} from '../src/core/workbook'
test('workbook formatting preserves pound, euro and dollar labels without converting the amount',()=>{
 const g=new Grid([['A1','12'],['B1','12'],['C1','12']])
 const styles:Styles=new Map([['A1',{format:'sterling'}],['B1',{format:'euro'}],['C1',{format:'currency'}]])
 const [s]=unpack(pack(prepare([{name:'Money',grid:g,styles}])))
 for(const [id,symbol] of [['A1','£'],['B1','€'],['C1','$']]){
  for(const es of [true,false])assert.ok(display(s.grid.value(id),s.styles.get(id),es).includes(symbol))
  assert.equal(s.grid.value(id),12)
 }
})

test('cached display formats stay independent across currencies and locales',()=>{
 for(const es of [true,false,true])for(const [format,currency] of [['currency','USD'],['sterling','GBP'],['euro','EUR']] as const){
  assert.equal(display(1234.5,{format},es),new Intl.NumberFormat(es?'es-MX':'en-US',{style:'currency',currency,currencyDisplay:'narrowSymbol'}).format(1234.5))
 }
})

test('cold totals can combine many small calculations without relaxing script budgets',()=>{
 const g=new Grid([['A1','=SUM(B1:B120)'],['C1','2']])
 for(let i=1;i<=120;i++)g.set('B'+i,'=SUM(C1:C1000)')
 assert.equal(g.value('A1'),240)
 g.set('C1','3')
 assert.throws(()=>g.value('A1',{left:100}),/#LIMIT!/)
 assert.equal(g.value('A1'),360)
})

test('omitted IF arms, true blanks and empty strings are distinct',()=>{
 const g=new Grid([['A2','=""'],['B1','=IF(A1=0,1,)'],['B2','=IF(A2=0,1,)'],['B3','=IF(0=A1,,42)'],['B4','=A1'],['B5','=IF(FALSE,2)']])
 assert.deepEqual(['B1','B2','B3','B4','B5'].map(id=>g.value(id)),[1,0,0,0,false])
 g.set('A1','8')
 assert.equal(g.value('B3'),42)
})
test('unselected lookup result errors do not contaminate the selected value',()=>{
 const g=new Grid([['A1','1'],['A2','2'],['B1','8'],['B2','=1/0'],['C1','=VLOOKUP(1,A1:B2,2)'],['C2','=XLOOKUP(1,A1:A2,B1:B2)'],['C3','=HLOOKUP(1,A1:B2,2,FALSE)'],['C4','=VLOOKUP(2,A1:B2,2,FALSE)']])
 for(const id of ['C1','C2','C3'])assert.equal(g.value(id),id==='C3'?2:8)
 assert.equal(g.show('C4'),'#DIV/0!')
 g.set('B1','12')
 assert.equal(g.value('C1'),12)
 assert.equal(g.value('C2'),12)
})

import {chartSeries,compareSeries} from '../src/core/charts'
test('iteration stays opt-in, converges across tabs, recalculates after edits and persists',()=>{
 const a=new Grid([['A1','=(Other!B1+A2)/2'],['A2','10']]),b=new Grid([['B1','=First!A1']])
 const book=prepare([{name:'First',grid:a},{name:'Other',grid:b}])
 assert.equal(a.show('A1'),'#CYCLE!')
 book[0].iteration={passes:100,delta:1e-9}
 link(book)
 assert.ok(Math.abs(+a.value('A1')-10)<1e-9)
 assert.equal(a.iterations!.get('A1')!.ok,true)
 a.set('A2','40')
 assert.ok(Math.abs(+b.value('B1')-40)<1e-9)
 const restored=unpack(pack(book))
 assert.ok(Math.abs(+restored[0].grid.value('A1')-40)<1e-9)
})
test('divergent iteration does not publish intermediate results',()=>{
 const grid=new Grid([['A1','=A1+1'],['A2','=A1*2']])
 prepare([{name:'Loop',grid,iteration:{passes:8,delta:1e-6}}])
 assert.equal(grid.show('A2'),'#CONVERGENCE!')
 assert.equal(grid.cache.has('A1'),false)
 assert.equal(grid.iterations!.get('A1')!.pass,8)
 grid.set('A1','5')
 assert.equal(grid.value('A2'),10)
})
test('normal probability and density around the tails',()=>{
 const g=new Grid([['A1','=NORMSDIST(-3)'],['A2','=NORMDIST(1,1,1,FALSE)'],['A3','=NORMDIST(1,1,0,TRUE)']])
 assert.ok(Math.abs(+g.value('A1')-.001349898031630093)<1e-14)
 assert.ok(Math.abs(+g.value('A2')-.3989422804014327)<1e-14)
 assert.equal(g.show('A3'),'#NUM!')
})
test('chart data stays live through native save and variance comparisons guard zero bases',()=>{
 const series=['B','C'].map(c=>({label:{sheet:1,ref:c+'1'},categories:{sheet:1,ref:'A2:A3'},values:{sheet:1,ref:c+'2:'+c+'3'}}))
 const book=unpack(pack(prepare([{name:'Dashboard',grid:new Grid(),chart:{series,type:'bar',range:'B2:B3'}},
  {name:'Data',grid:new Grid([['A2','East'],['A3','West'],['B1','Plan'],['C1','Actual'],['B2','100'],['C2','120'],['B3','0'],['C3','5']])}])))
 const read=()=>chartSeries(book,0,book[0].chart!)
 assert.deepEqual(compareSeries(read(),0,1),[['East',100,120,20,20],['West',0,5,5,'']])
 book[1].grid.set('C2','95')
 assert.equal(compareSeries(read(),0,1)[0][3],-5)
 const bad=read();bad[0].labels[0]='South'
 assert.throws(()=>compareSeries(bad,0,1),/#CHART!/)
})


import {insights,compareSelections,validateViews} from '../src/core/insights'
const headersBI=['Country','Team','Sales','Profit']
const recordsBI=[headersBI,['CA','A',100,20],['CA','B',300,30],['US','A',50,5],['US','B',0,0]]
const viewBI:View={name:'Sales',table:'',range:'A1:D5',headers:headersBI,dims:[0,1],measure:2,denominator:2,op:'sum',filters:[{i:0,value:'CA'}],shift:10}
test('linked reports keep alternatives visible and compare only included groups',()=>{
 const base=insights(recordsBI,viewBI)
 assert.equal(base.groups[0].length,2)
 assert.equal(base.groups[1][0].value,300)
 assert.equal(base.value,400)
 const view={...viewBI,filters:[...viewBI.filters,{i:0,value:'US'},{i:1,value:'A'}]}
 const now=insights(recordsBI,view)
 assert.deepEqual(now.selected,[1,3])
 assert.equal(now.projected,165)
 assert.deepEqual(compareSelections(now,base,view,viewBI.filters),[['CA',400,100,-300],['US',0,50,50]])
})
test('weighted ratios skip incomplete pairs and leave undefined ratios blank',()=>{
 const view:View={...viewBI,measure:3,op:'ratio'}
 assert.equal(insights(recordsBI,view).value,.125)
 assert.equal(insights([...recordsBI,['CA','A',100,'']],{...view,range:'A1:D6'}).value,.125)
 assert.equal(insights(recordsBI,{...view,filters:[{i:0,value:'US'},{i:1,value:'B'}]}).value,null)
})
test('reports preserve baseline and reject mismatched headers or invalid filters',()=>{
 const views=[{...viewBI,baseline:[{i:1,value:'B'}]}]
 assert.deepEqual(unpack(pack(prepare([{name:'Data',grid:new Grid(),views}])))[0].views,views)
 assert.throws(()=>validateViews([{...viewBI,baseline:[{i:8,value:'x'}]}]),/#REPORT!/)
 assert.throws(()=>insights(recordsBI,{...viewBI,headers:headersBI.slice().reverse()}),/#HEADER!/)
})
test('outlier flags keep source indexes',()=>{
 const result=insights([headersBI,...[1,2,2,3,100].map(x=>['CA','A',x,0])],{...viewBI,range:'A1:D6'})
 assert.deepEqual([...result.flags],[5])
})
test('formula steps respect conditional execution',()=>{
 const book=prepare([{name:'Data',grid:new Grid([['A1','3']])}])
 const {steps,value}=previewFormula(book,0,'B1','=IF(1=1,2+A1*4,1/0)')
 assert.equal(value,14)
 assert.ok(steps.some(([text,v])=>text==='A1*4'&&v===12))
 assert.ok(!steps.some(([text,v])=>text==='1/0'||v==='#DIV/0!'))
})

import {reportRegion,reportSuggestions} from '../src/core/insights'
test('detect a table around a cell, stop at gaps and enforce the area limit',()=>{
 const block=(x:number,y:number)=>x>=2&&x<=5&&y>=4&&y<=12||x===7
 assert.deepEqual(reportRegion(3,8,block),[2,4,5,12])
 assert.equal(reportRegion(6,4,block),null)
 assert.deepEqual(reportRegion(2,4,(x,y)=>block(x,y)&&x!==7&&(x!==2||y===4)),[2,4,5,12])
 assert.throws(()=>reportRegion(1,1,()=>true),/#LIMIT!/)
})
test('Spanish questions choose sales over numeric identifiers and calculate margin',()=>{
 const data=[['ID','Zona','Ventas','Utilidad'],[1,'Sur',80,10],[2,'Norte',20,5]]
 const ideas=reportSuggestions(data)
 assert.equal(ideas[0].measure,2)
 assert.equal(ideas[0].dims[0],1)
 assert.equal(insights(data,{...viewBI,headers:data[0].map(String),range:'A1:D3',filters:[],...ideas.find(x=>x.op==='ratio')}).value,.15)
 assert.throws(()=>validateViews([{...viewBI,layout:4}]),/#REPORT!/)
})

import {boardLayout,arrangeBoard} from '../src/core/insights'
test('dashboard tiling pushes neighbours without changing the original view',()=>{
 for(const preset of [0,1,2,3]){
  const original=boardLayout(preset)
  const board=arrangeBoard(original,4,{x:0,y:0})
  assert.equal(original[0].y,0)
  assert.equal(board[0].y,5)
  const views=[{...viewBI,board,palette:2}]
  assert.deepEqual(unpack(pack(prepare([{name:'Data',grid:new Grid(),views}])))[0].views,views)
 }
})
test('dashboard rejects malformed, overlapping or out of bounds tiles',()=>{
 const board=boardLayout()
 for(const patch of [{x:-1},{w:13},{y:120},broken({kind:'script'}),{x:3},broken({kind:'note',text:42})]){
  assert.throws(()=>validateViews([{...viewBI,board:[{...board[0],...patch},...board.slice(1)]}]),/#REPORT!/)
 }
 assert.throws(()=>validateViews([{...viewBI,palette:3}]),/#REPORT!/)
})


import {dashboardTemplate,nextPeriod} from '../src/core/insights'
test('templates round trip and two-axis summaries respect filters',()=>{
 const views=[0,1,2].map(i=>({...viewBI,board:dashboardTemplate(i),period:1}))
 assert.deepEqual(unpack(pack(prepare([{name:'Reports',grid:new Grid(),views}])))[0].views,views)
 const cells=insights(recordsBI,{...viewBI,op:'ratio',measure:3}).breakdown(0,1)
 assert.equal(cells.get('CA')!.get('B'),.1)
 assert.equal(cells.has('US'),false)
 assert.throws(()=>validateViews([{...viewBI,period:-1}]),/#REPORT!/)
})
test('period estimates sort observations, cross calendar years and reject irregular inputs',()=>{
 const fit=nextPeriod([['2024-12',6],['2024-10',2],['2024-11',4]],true)
 assert.equal(fit!.label,'2025-01')
 assert.equal(fit!.estimate,8)
 assert.equal(nextPeriod([[1,1],[2,2],[3,3]])!.estimate,4)
 for(const rows of [[[1,1],[2,2]],[[1,1],[2,2],[4,3]],[[1,1],[2,null],[3,3]],[[1,1],[1,2],[3,3]]] as [Value,number|null][][])assert.equal(nextPeriod(rows),null)
})


test('stack by heading preserves types and refuses missing or duplicate columns',()=>{
 const a=[['ID','Sales'],['001',20]],b=[['Sales','ID'],[15,'002']]
 const side={sheet:0,table:'Data',heading:'ID'}
 const spec:JoinSpec={left:side,right:side,mode:'append'}
 assert.deepEqual(joinTables(a,b,spec).rows,[...a,['002',15]])
 assert.throws(()=>joinTables(a,[['Other','ID']],spec),/#HEADER!/)
 assert.throws(()=>joinTables(a,[['ID','ID']],spec),/#HEADER!/)
})
test('saved cleanup uses refreshed matches with correct duplicate and blank profiles',()=>{
 const a=[['ID'],['a'],[' ']],b=[['ID','City'],['A',' North '],['a',' South '],['B','Elsewhere']]
 const side={sheet:0,table:'Data',heading:'ID'}
 const spec:JoinSpec={left:side,right:side,mode:'left',fold:true,cleanup:{range:'A1:C4',headers:['ID','Data.ID','Data.City'],steps:[{op:'trim',index:2,arg:''},{op:'filled',index:2,arg:''}]}}
 const saved=unpack(pack(prepare([{name:'Data',grid:new Grid(),relationship:spec}])))[0].relationship
 assert.deepEqual(saved,spec)
 b[1][1]=' East '
 const report=joinTables(a,b,saved)
 assert.equal(report.profiles![0].blanks,1)
 assert.equal(report.profiles![1].duplicates,1)
 assert.equal(report.unmatchedRight,1)
 assert.equal(report.multiple,1)
 assert.deepEqual(transform(report.rows,saved!.cleanup!).slice(1),[['a','A','East'],['a','a','South']])
})


import {flowSpec,runFlow} from '../src/core/analysis'
const flowModel:FlowSpec={
 nodes:['Orders','Products','Cities'].map((table,i)=>({table,sheet:i,x:i*320,y:10})),
 edges:[{from:1,to:2,key:'City',target:'City',mode:'left',fold:true},{from:0,to:1,key:'Product',target:'ID',mode:'left',fold:false}]
}
test('relationship chains follow dependencies and preserve new values after native reload',()=>{
 const sources=[[['Product','City'],[1,'wrong'],[2,'unknown']],[['ID','City'],[1,' A ']],[['City','Region'],['a','North'],['A','South']]]
 const book=prepare(flowModel.nodes.map(({table})=>({name:table,grid:new Grid()})))
 book[0].flow=flowModel
 const saved=unpack(pack(book))[0].flow
 assert.deepEqual(saved,flowModel)
 const run=()=>runFlow(saved,n=>sources[n.sheet])
 assert.deepEqual(run().rows.slice(1).map(r=>r.at(-1)),['North','South',''])
 assert.equal(run().checks[1].multiple,1)
 sources[2][1][1]='New'
 saved!.edges[0].mode='inner'
 assert.deepEqual(run().rows.slice(1).map(r=>r.at(-1)),['New','South'])
})
test('relationship diagrams reject cycles, multiple inputs, stale keys and disconnected execution',()=>{
 const [a,b]=flowModel.edges
 for(const edges of [[a,{...b,from:2}],[a,{...b,to:2}],[{...a,from:1,to:1}],[{...a,to:9}]]){
  assert.throws(()=>flowSpec({...flowModel,edges}),/#FLOW!/)
 }
 assert.throws(()=>runFlow({...flowModel,edges:[a]},()=>[]),/#DISCONNECTED!/)
 assert.throws(()=>runFlow(flowModel,()=>[['wrong'],['a']]),/#HEADER!/)
})


import {readReport,reportCode} from '../src/core/language'
test('visual program round trips and executes with ordered row counts without source writes',()=>{
 const g=new Grid([['A1','Area'],['B1','Sales'],['C1','Cost'],['A2',' North '],['A3','south'],['B2','10'],['C2','3']])
 const source='REPORT TABLE "Orders"\nTRIM "Area"\nKEEP "Area" = "north"\nCALC "Profit" = "Sales" - "Cost"\nDESC "Profit"\nOUTPUT CSV'
 assert.equal(reportCode(readReport(source)),source)
 const v=run(source,g,{tables:{Orders:'A1:C3'}})
 assert.deepEqual(v.report,[['Area','Sales','Cost','Profit'],['North',10,3,7]])
 assert.deepEqual(v.counts,[2,1,1,1])
 assert.equal(g.cells.get('A2'),' North ')
 assert.equal(v.writes.size,0)
 assert.equal(v.output,'CSV')
})
test('visual programs treat quoted data as text and reject mixed scripts',()=>{
 const value='a"b\nSET A1 = 32'
 const source=reportCode({range:'A1:A2',steps:[{op:'KEEP',field:'Key',sign:'=',value}],output:'SHEET'})
 assert.equal(readReport(source).steps[0].value,value)
 const g=new Grid([['A1','Key'],['A2','0']])
 assert.throws(()=>run(source+'\nSET A1 = 32',g),/#SYNTAX!/)
 assert.throws(()=>run('REPORT A1:A2\nCALC "Bad" = "Key" / "Key"\nOUTPUT SHEET',g),/#DIV\/0!/)
 assert.throws(()=>run('REPORT A1:A2\nTRIM "Other"\nOUTPUT SHEET',g),/#COLUMN!/)
 assert.throws(()=>run('REPORT A1:A2\nOUTPUT DASHBOARD',g),/#EMPTY!/)
 assert.throws(()=>run('REPORT A1:A2\n'+'TRIM "Key"\n'.repeat(33)+'OUTPUT SHEET',g),/#LIMIT!/)
})


import {examples} from '../src/core/catalog'
test('catalogue samples run against the same checked examples as the engine',()=>{
 assert.deepEqual(examples.map(s=>s.split('(')[0]).sort(),functions.slice().sort())
})
test('lazy error handling tracks dependencies and never hides circular references',()=>{
 const g=new Grid([['A1','=1/B1'],['B1','0'],['C1','=IFERROR(A1,IFERROR(A1,42))'],['D1','=IFNA(A1,0)'],['E1','=IFERROR(E1,0)']])
 assert.equal(g.show('C1'),42)
 assert.equal(g.show('D1'),'#DIV/0!')
 assert.equal(g.show('E1'),'#CYCLE!')
 g.set('B1','2')
 assert.equal(g.show('C1'),.5)
 g.set('C1','=IFERROR(11,C1)')
 assert.equal(g.show('C1'),11)
 assert.ok(!g.refs.get('C1')!.has('C1'))
})
test('conditional aggregation supports wildcard searches and escaped literal marks',()=>{
 const g=new Grid([['A1','Map'],['A2','market'],['A3','M*'],['B1','5'],['B2','7'],['B3','10']])
 for(const [f,v] of [['COUNTIF(A1:A3,"M?P")',1],['SUMIF(A1:A3,"ma*",B1:B3)',12],['AVERAGEIFS(B1:B3,A1:A3,"M~*")',10],['MAXIFS(B1:B3,A1:A3,"<>M~*")',7]]){
  g.set('D1','='+f);assert.equal(g.show('D1'),v)
 }
})


test('large column summaries update downstream cells without per-row dependency maps',()=>{
 const g=new Grid([['A1','1'],['A100001','4'],['B1','=SUM($A$1:$A$100001)'],['C1','=B1*2'],['D1','=COUNTBLANK(A1:A100001)']])
 assert.equal(g.value('C1'),10)
 assert.equal(g.value('D1'),99999)
 assert.ok(g.users.size<10)
 g.set('A55000','8')
 assert.equal(g.value('C1'),26)
 assert.equal(g.value('D1'),99998)
 g.set('A1','=E1+1')
 g.set('E1','3')
 assert.equal(g.value('C1'),32)
 g.set('B1','8')
 assert.equal(g.longRanges.has('B1'),false)
 g.set('A3','=SUM(A1:A100001)')
 assert.equal(g.show('A3'),'#CYCLE!')
})
test('conditional labels are available to subsequent steps and preserve quoted text',()=>{
 const g=new Grid([['A1','Amount'],['A2','-1'],['A3','2']])
 const plan={range:'A1:A3',output:'SHEET',steps:[{op:'BRANCH',field:'Amount',sign:'<',value:'0',name:'Flag',yes:'Review "now"',no:'OK'},{op:'KEEP',field:'Flag',sign:'=',value:'OK'}]}
 const src=reportCode(plan)
 assert.equal(reportCode(readReport(src)),src)
 assert.deepEqual(run(src,g).report,[['Amount','Flag'],[2,'OK']])
 assert.throws(()=>run(src.replace('THEN','THAN'),g),/#SYNTAX!/)
})
test('native workbooks preserve chart offsets and pivot source table names',()=>{
 const anchor=[1,100,2,200,8,300,19,1000]
 const saved:PivotSpec={range:'A1:B2',source:0,table:'Entries',headers:['Name','Value'],row:0,col:-1,value:1,op:'sum',width:2,height:3}
 const book=prepare([{name:'Source',grid:new Grid(),tables:{Entries:'A1:B2'},chart:{range:'A1:B2',type:'bar',anchor}},{name:'Report',grid:new Grid(),pivot:saved}])
 const restored=unpack(pack(book))
 assert.deepEqual(restored[0].chart!.anchor,anchor)
 assert.equal(restored[1].pivot!.table,'Entries')
 book[0].chart!.anchor=[0,0,0,0,0,0,0,0]
 assert.equal(unpack(pack(book))[0].chart!.anchor,undefined)
})

test('reject damaged native cell lists before replacing the workbook',()=>{
 for(const cells of [undefined,{},['A1'],[['A1','1'],['A1','2']],[['A1','1','extra']]])
  assert.throws(()=>unpack(JSON.stringify({format:'calc1',sheets:[{name:'Test',cells}]})),/#FILE!/)
})
test('decimal rounding and text argument bounds',()=>{
 for(const [formula,result] of [['ROUND(1.005,2)',1.01],['ROUND(-1.005,2)',-1.01],['ROUND(2.675,2)',2.68],['ROUND(-250,-2)',-300],['IFERROR(LEFT("abc",-1),9)',9],['IFERROR(RIGHT("abc",-1),9)',9],['IFERROR(MID("abc",0,1),9)',9]])
  assert.equal(new Grid([['Z1','='+formula]]).value('Z1'),result,String(formula))
})
test('blank cells are distinct from numeric zero in conditional counts',()=>{
 for(const [criterion,result] of [['0',0],['"<>0"',4],['"<=0"',0]]){
  const g=new Grid([['Z1','=COUNTIF(A1:A4,'+criterion+')']])
  assert.equal(g.value('Z1'),result)
  g.set('A1','0')
  assert.equal(g.value('Z1'),criterion==='"<>0"'?3:1)
 }
})
import {ods} from '../src/core/files'
test('XML exports refuse invalid text and preserve carriage returns and emoji',async()=>{
 for(const write of [xlsx,ods]){
  const book=(text:string)=>[{name:'Test',grid:new Grid([['A1',text]])}]
  for(const bad of ['a\u0001b','x\ud800'])assert.throws(()=>write(book(bad)),/#XML!/)
  assert.match(await write(book('a\r🐧')).text(),/a&#13;🐧/)
 }
})

import {readEntry} from '../src/core/files'
import {movePlan,resizePlan} from '../src/core/structure'
import {continueSeries} from '../src/core/fill'
test('whole columns and rows follow later entries on any sheet',()=>{
 const one=new Grid([['A1','2'],['A2','3'],['C1','=SUM(A:A)'],['C2','=SUMIF(A:A,">2",B:B)'],['C3','=SUM(1:1)-C1']]),two=new Grid([['B1','=COUNT(One!A:A)']])
 prepare([{name:'One',grid:one},{name:'Two',grid:two}])
 assert.equal(one.value('C1'),5);assert.equal(two.value('B1'),2)
 one.set('A9','10');one.set('B9','7')
 assert.equal(one.value('C1'),15);assert.equal(two.value('B1'),3);assert.equal(one.value('C2'),7)
 one.set('A10','=SUM(A:A)');assert.equal(one.show('A10'),'#CYCLE!')
 assert.equal(shift('=SUM(A:A)+SUM($B:$B)+SUM(2:3)',1,2),'=SUM(B:B)+SUM($B:$B)+SUM(4:5)')
})
test('subtotals are not counted twice and errors in other branches stay hidden',()=>{
 const g=new Grid([['A1','5'],['A2','=SUBTOTAL(9,A1:A1)'],['A3','=SUBTOTAL(9,A1:A2)'],['B1','=IFS(TRUE,1,1/0,2)'],['B2','=CHOOSE(1,4,1/0)'],['B3','=SWITCH(1,1,"x",1/0,2)'],['B4','=SUM(OFFSET(A1,0,0,1,1))+SUM(INDIRECT("A1:A2"))'],['B5','=IFS(FALSE,1)']])
 assert.equal(g.value('A3'),5);assert.equal(g.value('B1'),1);assert.equal(g.value('B2'),4);assert.equal(g.value('B3'),'x');assert.equal(g.value('B4'),15);assert.equal(g.show('B5'),'#N/A')
})
test('typed values are read as amounts, percentages, dates and times',()=>{
 const read=(s:string,es=false)=>{const {raw,format}=readEntry(s,es);return raw+' '+(format||'')}
 for(const [typed,expected] of [['50%','0.5 percent'],['$1,200.50','1200.5 currency'],['-$5','-5 currency'],['(1,200)','-1200 integer'],['€3','3 euro'],['1,200','1200 integer'],['12/28/2026','46384 date'],['28/12/2026','46384 date'],['28 Dec 2026','46384 date'],['2:30 PM','0.6041666666666666 time'],['2026-12-28 06:00','46384.25 datetime'],['007',"'007 "],['1,20','1,20 '],['Room 4','Room 4 '],['=A1','=A1 '],["'50%","'50% "],['2026-02-30','2026-02-30 ']])assert.equal(read(typed),expected,typed)
 assert.equal(read('3/4/2026',true),'46115 date');assert.equal(read('3/4/2026'),'46085 date')
})
test('inserting and deleting lines keeps every reference on the same cells',()=>{
 const make=()=>{
  const g=new Grid([['A1','1'],['A2','2'],['A3','3'],['B1','=SUM(A1:A3)'],['B2','=$A$3&"A3"'],['B3','=SUM(A:A)'],['B4','=A2']]),other=new Grid([['A1',"='My data'!A3+A3"]])
  return prepare([{name:'My data',grid:g,merges:['C2:D3'],tables:{List:'A1:A3'},heights:{3:50},chart:{range:'A2:B3',type:'bar'}},{name:'Two',grid:other}])
 }
 const after=(plan:ReturnType<typeof resizePlan>)=>Object.fromEntries(plan.changes.map(([id,,v])=>[id,v])),meta=(plan:ReturnType<typeof resizePlan>)=>Object.fromEntries(plan.metadata.map(m=>[m[0],m[2]]))
 const add=resizePlan(make(),0,true,2,2)
 assert.equal(after(add).B1,'=SUM(A1:A5)');assert.equal(after(add).B4,'=$A$5&"A3"');assert.equal(after(add).B5,'=SUM(A:A)');assert.equal(after(add).B6,'=A4')
 assert.deepEqual(add.renamed,[[1,'A1',"='My data'!A3+A3","='My data'!A5+A3"]])
 assert.deepEqual(meta(add).merges,['C4:D5']);assert.deepEqual(meta(add).tables,{List:'A1:A5'});assert.deepEqual(meta(add).heights,{5:50});assert.equal((meta(add).chart as Chart).range,'A4:B5')
 const drop=resizePlan(make(),0,true,2,-1)
 assert.equal(after(drop).B1,'=SUM(A1:A2)');assert.equal(after(drop).B3,'=#REF!');assert.equal(after(drop).B2,'=SUM(A:A)')
 const side=resizePlan(make(),0,false,1,-1)
 assert.equal(after(side).A1,'=SUM(#REF!)');assert.equal(after(side).A3,'=SUM(#REF!)')
 const move=movePlan(make(),0,[1,3,1,3],5,0)
 assert.equal(after(move).F3,'3');assert.equal(after(move).B2,'=$F$3&"A3"');assert.equal(after(move).B1,undefined)
})
test('dragging continues numbers, names and dates',()=>{
 assert.deepEqual(continueSeries(['1','3'],3,true),['5','7','9']);assert.deepEqual(continueSeries(['1','3'],2,true,true),['-1','-3'])
 assert.deepEqual(continueSeries(['4'],2,true),['4','4']);assert.deepEqual(continueSeries(['46384'],2,true,false,true),['46385','46386'])
 assert.deepEqual(continueSeries(['Nov'],3,true),['Dec','Jan','Feb']);assert.deepEqual(continueSeries(['Week 1'],2,true),['Week 2','Week 3'])
 assert.deepEqual(continueSeries(['=A1*2'],2,true),['=A2*2','=A3*2']);assert.deepEqual(continueSeries(['a','b'],3,true),['a','b','a'])
})
test('borders, wrapping and time formats survive a save',()=>{
 const styles:Styles=new Map([['A1',{border:'trbl',wrap:true,format:'datetime',size:24}],['A2',{visual:'bars',scope:'xlsx0'}]])
 const back=unpack(pack(prepare([{name:'One',grid:new Grid([['A1','46384.25'],['A2','3']]),styles}])))[0]
 assert.deepEqual(back.styles.get('A1'),{border:'trbl',wrap:true,format:'datetime',size:24});assert.equal(back.styles.get('A2')?.visual,'bars')
 assert.equal(display(46384.25,{format:'datetime'},false),'2026-12-28 06:00')
})
