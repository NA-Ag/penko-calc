import {readCharts,writeCharts,type ReadPart} from './charts'
import {shift,limits} from './language'
import {Grid,column,point,literal,resolveTables,area,link,indexMerges} from './engine'
import {volatile} from './more'
import {readDate,readTime} from './dates'
import {errorText,isNumber,type CellStyle,type GridSheet,type ImportInfo,type NumberFormat,type SheetInput,type Sizes,type Styles,type Tables,type Value,type Visual} from './types'

const truthy=(v:string|null|undefined)=>v==='1'||v==='true'
const enc=new TextEncoder(),dec=new TextDecoder()
function guard(ok:unknown):asserts ok{if(!ok)throw Error('Invalid or unsupported file')}
const view=(b:Uint8Array)=>new DataView(b.buffer,b.byteOffset,b.length)
const crcTable=Uint32Array.from({length:256},(_,v)=>{
 for(let n=0;n<8;n++)v=(v>>>1)^((v&1)?0xedb88320:0)
 return v
})
function crc(bytes:Uint8Array){
 let v=-1
 for(const byte of bytes)v=(v>>>8)^crcTable[(v^byte)&255]
 return (~v)>>>0
}
function zip(parts:Record<string,string>){
 const chunks:Uint8Array<ArrayBuffer>[]=[],index:Uint8Array<ArrayBuffer>[]=[]
 let pos=0
 for(const [path,xml] of Object.entries(parts)){
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(xml))throw Error('#XML!')
  const name=enc.encode(path),data=enc.encode(xml.replaceAll('\r','&#13;'))
  const h=new Uint8Array(30),v=view(h)
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true)
  v.setUint32(14,crc(data),true)
  for(const offset of [18,22])v.setUint32(offset,data.length,true)
  v.setUint16(26,name.length,true)
  const c=new Uint8Array(46),d=view(c)
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true)
  c.set(h.slice(4),6);d.setUint32(42,pos,true)
  chunks.push(h,name,data);index.push(c,name)
  pos+=30+name.length+data.length
 }
 const end=new Uint8Array(22),d=view(end)
 d.setUint32(0,0x06054b50,true)
 for(const off of [8,10])d.setUint16(off,index.length/2,true)
 d.setUint32(12,index.reduce((s,a)=>s+a.length,0),true);d.setUint32(16,pos,true)
 return new Blob([...chunks,...index,end])
}
async function archive(b:Uint8Array<ArrayBuffer>):Promise<ReadPart>{
 const v=view(b),u=(i:number)=>v.getUint16(i,true),l=(i:number)=>v.getUint32(i,true)
 let end=b.length-22
 while(end>=0&&l(end)!==0x06054b50)end--
 guard(end>=0&&u(end+10)<4000)
 let p=l(end+16),left=48*1024*1024
 const map=new Map<string,{start:number;len:number;size:number;method:number;check:number}>()
 for(let n=0;n<u(end+10);n++){
  guard(l(p)===0x02014b50&&!(u(p+8)&1))
  const name=dec.decode(b.slice(p+46,p+46+u(p+28))),off=l(p+42)
  const start=off+30+u(off+26)+u(off+28)
  guard(!map.has(name)&&start+l(p+20)<=b.length&&l(off)===0x04034b50)
  map.set(name,{start,len:l(p+20),size:l(p+24),method:u(p+10),check:l(p+16)})
  p+=46+u(p+28)+u(p+30)+u(p+32)
 }
 return (async(name:string,optional=false)=>{
  if(optional&&!map.has(name))return null
  const item=map.get(name);guard(item&&[0,8].includes(item.method)&&(left-=item.size)>=0)
  let data=b.slice(item.start,item.start+item.len)
  if(item.method===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
   data=new Uint8Array(item.size)
   let i=0
   while(true){
    const {value,done}=await reader.read();if(done)break
    if(i+value.length>data.length){await reader.cancel();guard(false)}
    data.set(value,i);i+=value.length
   }
   guard(i===item.size)
  }
  guard(data.length===item.size&&crc(data)===item.check)
  const xml=dec.decode(data);guard(!/<!DOCTYPE|<!ENTITY/i.test(xml))
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  guard(!doc.querySelector('parsererror'));return doc
 }) as ReadPart
}
const esc=(s:unknown)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const all=(node:Document|Element,name:string)=>[...node.getElementsByTagNameNS('*',name)]
const safe=(s:string)=>s&&(/^[=']/.test(s)||typeof literal(s)==='number')?"'"+s:s
export type InputMode='smart'|'text'|'formula'|'number'
/** Protects codes, long numbers and formulas in typed or imported text. */
export function inputValue(s:string,mode:InputMode='smart'){
 if(!s)return ''
 if(mode==='text'||s.startsWith("'")||s.startsWith('=')&&mode!=='formula')return "'"+s
 if(mode!=='number'&&(/^[+-]?0\d/.test(s)||/^\+\d/.test(s)||/^\d+[eE][+-]?\d+$/.test(s)||/^[+-]?[\d.]+$/.test(s)&&s.replace(/\D/g,'').length>15))return "'"+s
 return s
}
/**
 * Reads what somebody types or pastes as a spreadsheet does: 50%, $1,200.50, 1,200, dates and times
 * become numbers with a format.
 */
export function readEntry(text:string,dayFirst:boolean):{raw:string;format?:NumberFormat}{
 if(text.startsWith('=')||text.startsWith("'"))return {raw:text}
 const s=text.trim()
 if(s.length<=40){
  const m=/^([-(])?\s*([$€£])?\s*([-+])?(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*([$€£%])?\)?$/.exec(s)
  const paired=s.startsWith('(')===s.endsWith(')')
  if(m&&paired&&(m[4]||m[5])&&!(m[2]&&m[6])&&(m[2]||m[6]||m[4]?.includes(',')||m[1]==='(')){
   const digits=(m[4]||'0').replaceAll(',','')+(m[5]||'')
   if(digits.replace(/\D/g,'').length<=15){
    const value=Number(digits)*((m[1]?-1:1)*(m[3]==='-'?-1:1)),sign=m[2]||m[6]
    if(sign==='%')return {raw:String(Number((value/100).toPrecision(15))),format:'percent'}
    return {raw:String(value),format:sign==='€'?'euro':sign==='£'?'sterling':sign?'currency':m[5]?'decimal':'integer'}
   }
  }
  const date=readDate(s,dayFirst)
  if(date!==null)return {raw:String(date),format:'date'}
  const time=readTime(s)
  if(time!==null)return {raw:String(time),format:'time'}
  const both=/^(\S+(?:\s\S+){0,2}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)$/i.exec(s)
  if(both){
   const d=readDate(both[1],dayFirst),t=readTime(both[2])
   if(d!==null&&t!==null)return {raw:String(d+t),format:'datetime'}
  }
 }
 return {raw:inputValue(text,'formula')}
}
/** The format a new formula should have when its result is a date. */
export const formulaFormat=(raw:string):NumberFormat|undefined=>/^=\s*(TODAY|DATE|EDATE|EOMONTH|WORKDAY|DATEVALUE)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*(?:[-+]\s*\d+)?$/i.test(raw)?'date':/^=\s*NOW\s*\(\s*\)$/i.test(raw)?'datetime':/^=\s*TIME(VALUE)?\s*\([^()]*\)$/i.test(raw)?'time':undefined
/** Splits CSV or similar text into rows. The separator is detected when it is not given. */
export function separate(text:string,separator?:string):string[][]{
 text=text.replace(/^\uFEFF/,'')
 const first=text.match(/^(?:"(?:[^"]|"")*"|[^"\r\n])*/)![0].replace(/"(?:[^"]|"")*"/g,'')
 const sep=separator||[',',';','\t','|'].sort((a,b)=>first.split(b).length-first.split(a).length)[0]
 const rows:string[][]=[]
 let row:string[]=[],field='',quoted=false,count=0
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n'
  if(c==='"'&&(quoted||!field)){
   if(quoted&&text[i+1]==='"'){field+='"';i++}
   else quoted=!quoted
  }else if(!quoted&&(c===sep||c==='\n'||c==='\r')){
   if(i===text.length&&!field&&!row.length&&/[\r\n]$/.test(text))break
   guard(++count<=1000000&&field.length<=32767&&row.length<16384)
   row.push(field);field=''
   if(c!==sep){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[]}
  }else field+=c
 }
 guard(!quoted)
 return rows
}
export interface AdaptOptions{mode?:InputMode;transpose?:boolean;skip?:boolean;trim?:boolean;decimal?:boolean;textCols?:number[];x?:number;y?:number}
export function adapt(rows:string[][],{mode='smart',transpose=false,skip=false,trim=false,decimal=false,textCols=[],x=1,y=1}:AdaptOptions={}){
 const writes:[string,string][]=[]
 const protectedCols=new Set(textCols)
 rows.forEach((row,j)=>row.forEach((field,i)=>{
  let v=trim?field.trim().replace(/[\s\u00a0]+/gu,' '):field
  const kind=protectedCols.has(i)?'text':mode
  if(decimal&&kind!=='text'&&/^-?(?:0|[1-9]\d*),\d+$/.test(v)&&v.replace(/\D/g,'').length<=15)v=v.replace(',','.')
  if(skip&&!v)return
  const id=column(x+(transpose?j:i))+(y+(transpose?i:j))
  point(id)
  const raw=inputValue(v,kind)
  guard(raw.length<=32767)
  writes.push([id,raw])
 }))
 return writes
}
export function csv(text:string){
 return new Grid(adapt(separate(text)))
}
export function csvOut(grid:Grid){
 let w=1,h=1
 for(const id of grid.used()){const [x,y]=point(id);w=Math.max(w,x);h=Math.max(h,y)}
 guard(w*h<=1000000)
 return Array.from({length:h},(_,r)=>Array.from({length:w},(_,c)=>{
  const value=grid.show(column(c+1)+(r+1))
  const s=typeof value==='string'&&/^\s*[=+@-]/.test(value)?"'"+value:String(value)
  return '"'+s.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
}
const base='http://schemas.openxmlformats.org/',m=base+'spreadsheetml/2006/main',rel=base+'officeDocument/2006/relationships',pkg=base+'package/2006/relationships'
type SheetRows=Map<number,[number,string][]>
function layoutXML(sheet:SheetInput,rows:SheetRows){
 const {freezeCol:x,freezeRow:y}=sheet
 const pane=x||y?'<pane '+(x?'xSplit="1" ':'')+(y?'ySplit="1" ':'')+'topLeftCell="'+(x?'B':'A')+(y?'2':'1')+'" activePane="'+(x&&y?'bottomRight':x?'topRight':'bottomLeft')+'" state="frozen"/>':''
 const widths=Object.entries(sheet.widths||{}).map(([i,w])=>'<col min="'+i+'" max="'+i+'" width="'+(w/7).toFixed(3)+'" customWidth="1"/>')
 for(const i of Object.keys(sheet.heights||{}))if(!rows.has(+i))rows.set(+i,[])
 return '<sheetViews><sheetView workbookViewId="0">'+pane+'</sheetView></sheetViews>'+(widths.length?'<cols>'+widths.join('')+'</cols>':'')
}
function conditionalXML(sheet:SheetInput){
 const groups=new Map<string,{kind:Visual;scope:string;ids:string[]}>(),thresholds=new Map<string,{op:string;value:number;ids:string[]}>()
 for(const [id,fmt] of sheet.styles||[]){
  for(const key of ['above','below'] as const){
   const value=fmt[key]
   if(!isNumber(value))continue
   const op=key==='above'?'greaterThan':'lessThan',idKey=op+value
   if(!thresholds.has(idKey))thresholds.set(idKey,{op,value,ids:[]})
   thresholds.get(idKey)!.ids.push(id)
  }
  if(!fmt.visual)continue
  const key=fmt.visual+':'+fmt.scope
  if(!groups.has(key))groups.set(key,{kind:fmt.visual,scope:String(fmt.scope),ids:[]})
  groups.get(key)!.ids.push(id)
 }
 let xml='',priority=0
 for(const {op,value,ids} of thresholds.values()){
  for(let i=0;i<ids.length;i+=1000){
   xml+='<conditionalFormatting sqref="'+ids.slice(i,i+1000).join(' ')+'"><cfRule type="cellIs" operator="'+op+'" priority="'+(++priority)+'" dxfId="2"><formula>'+value+'</formula></cfRule></conditionalFormatting>'
  }
 }
 for(const {kind,scope,ids} of groups.values()){
  const attrs={bars:'dataBar',scale:'colorScale',duplicates:'duplicateValues',average:'aboveAverage'}[kind]
  if(!attrs)continue
  let ranges=ids.join(' ')
  try{
   const [l,t,r,b]=limits(scope)
   if((r-l+1)*(b-t+1)===ids.length&&ids.every(id=>{
    const [x,y]=point(id);return x>=l&&x<=r&&y>=t&&y<=b
   }))ranges=column(l)+t+':'+column(r)+b
  }catch{}
  const bounds='<cfvo type="min"/><cfvo type="max"/>'
  const body=kind==='bars'?'<dataBar>'+bounds+'<color rgb="FF159975"/></dataBar>':kind==='scale'?'<colorScale>'+bounds+'<color rgb="FFF3B4B4"/><color rgb="FFB4F3DA"/></colorScale>':''
  xml+='<conditionalFormatting sqref="'+ranges+'"><cfRule type="'+attrs+'" priority="'+(++priority)+'"'+(body?'':' dxfId="'+(kind==='duplicates'?0:1)+'"')+'>'+body+'</cfRule></conditionalFormatting>'
 }
 return xml
}
function validationXML(sheet:SheetInput){
 const rules:string[]=[]
 for(const [id,fmt] of sheet.styles||[]){
  let rule=''
  if(fmt.choices?.length&&!fmt.choices.some(v=>/[,"\n\r]/.test(v))&&fmt.choices.join(',').length<=253)
   rule='type="list"><formula1>&quot;'+esc(fmt.choices.join(','))+'&quot;</formula1>'
  else if(fmt.rule==='positive')rule='type="decimal" operator="greaterThan"><formula1>0</formula1>'
  if(rule)rules.push('<dataValidation sqref="'+id+'" allowBlank="1" showErrorMessage="1" '+rule+'</dataValidation>')
 }
 return rules.length?'<dataValidations count="'+rules.length+'">'+rules.join('')+'</dataValidations>':''
}
const errorCode=/^#(?:N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!|SPILL!|CALC!)$/
function cachedFormula(grid:Grid,key:string,formula:string){
 if(errorCode.test(formula))return 't="e"><v>'+formula+'</v>'
 let type='',cache=''
 try{
  const v=grid.value(key)
  if(typeof v==='string'){type=' t="str"';cache=esc(v)}
  else if(typeof v==='boolean'){type=' t="b"';cache=v?'1':'0'}
  else if(isNumber(v))cache=String(v)
 }catch(e){
  if(errorCode.test(errorText(e))){type=' t="e"';cache=errorText(e)}
 }
 formula=formula.replace(/"(?:""|[^"])*"|\b(?:XLOOKUP|XMATCH|IFNA|IFS|SWITCH|XOR|TEXTBEFORE|TEXTAFTER|ISFORMULA|MAXIFS|MINIFS|UNICHAR|UNICODE|TEXTJOIN|CONCAT|[A-Z]+\.[A-Z]+)(?=\s*\()/gi,v=>v.startsWith('"')?v:'_xlfn.'+v.toUpperCase())
 return (type.trim()||'t="n"')+'><f>'+esc(formula)+'</f>'+(cache!==''||type?'<v>'+cache+'</v>':'')
}
/** Writes an Excel workbook. */
export function xlsx(sheets:SheetInput[]){
 const parts:Record<string,string>={},names:string[]=[],links:string[]=[],types:string[]=[]
 if(sheets.some(s=>s.grid.book!==sheets))link(sheets)
 const styles=styleIndex(sheets)
 parts['xl/styles.xml']=styles.xml
 links.push(`<Relationship Id="styles" Type="${rel}/styles" Target="styles.xml"/>`)
 types.push('<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>')
 sheets.forEach(({name,grid,styles:local},i)=>{
  const rows:SheetRows=new Map(),id=i+1
  const used=grid.used()
  if(local)for(const key of local.keys())used.add(key)
  for(const key of used){
   const raw=grid.spills.has(key)?'':grid.cells.get(key)||''
   const [x,y]=point(key)
   if(!rows.has(y))rows.set(y,[])
   const v=grid.spills.has(key)?grid.show(key):literal(raw)
   // Keep the source decimal digits of numeric constants, including digits
   // beyond the shortest round-trip representation of a JavaScript number.
   const digits=typeof v==='number'&&raw&&Number(raw)===v?raw:String(v)
   const body=raw.startsWith('=')?cachedFormula(grid,key,resolveTables(raw.slice(1),key,sheets[i].tables,k=>grid.value(k))):typeof v==='number'?'t="n"><v>'+digits+'</v>':typeof v==='boolean'?'t="b"><v>'+Number(v)+'</v>':'t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is>'
   rows.get(y)!.push([x,'<c r="'+key+'" s="'+styles.id(local?.get(key))+'" '+body+'</c>'])
  }
  const path='worksheets/sheet'+id+'.xml'
  const sheet=sheets[i]
  const merges=sheet.merges?.length?'<mergeCells count="'+sheet.merges.length+'">'+sheet.merges.map(ref=>'<mergeCell ref="'+esc(ref)+'"/>').join('')+'</mergeCells>':''
  parts['xl/'+path]='<worksheet xmlns="'+m+'">'+layoutXML(sheet,rows)+'<sheetData>'+[...rows].sort(([a],[b])=>a-b).map(([r,cells])=>{
   const h=sheet.heights?.[r]
   return '<row r="'+r+'"'+(h?' ht="'+h*.75+'" customHeight="1"':'')+'>'+cells.sort(([a],[b])=>a-b).map(c=>c[1]).join('')+'</row>'
  }).join('')+'</sheetData>'+merges+conditionalXML(sheet)+validationXML(sheet)+writeCharts(sheets,i,parts,types)+'</worksheet>'
  names.push(`<sheet name="${esc(name)}" sheetId="${id}" r:id="rId${id}"/>`)
  links.push(`<Relationship Id="rId${id}" Type="${rel}/worksheet" Target="${path}"/>`)
  types.push(`<Override PartName="/xl/${path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
 })
 parts['[Content_Types].xml']=`<Types xmlns="${base}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${types.join('')}</Types>`
 parts['_rels/.rels']=`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
 parts['xl/_rels/workbook.xml.rels']=`<Relationships xmlns="${pkg}">${links.join('')}</Relationships>`
 const it=sheets[0].iteration
 const options=it?' iterate="1" iterateCount="'+Number(it.passes)+'" iterateDelta="'+Number(it.delta)+'"':''
 parts['xl/workbook.xml']=`<workbook xmlns="${m}" xmlns:r="${rel}"><sheets>${names.join('')}</sheets><calcPr fullCalcOnLoad="1"${options}/></workbook>`
 return zip(parts)
}
/** Reads an .xlsx or .ods file. Formulas are kept and compared with their saved results. */
export async function readOffice(bytes:Uint8Array<ArrayBuffer>,ods=false,progress?:(sheet:string,done:number,total:number)=>void):Promise<SheetInput[]>{
 const xml=await archive(bytes)
 if(ods){
  const doc=await xml('content.xml')
  const attr=(e:Element,k:string)=>[...e.attributes].find(a=>a.localName===k)?.value
  let left=200000
  return all(doc,'table').map(table=>{
   const grid=new Grid();let y=1
   for(const row of all(table,'table-row')){
    const nr=+(attr(row,'number-rows-repeated')||1);let x=1
    for(const cell of row.children){
     if(!['table-cell','covered-table-cell'].includes(cell.localName))continue
     const nc=+(attr(cell,'number-columns-repeated')||1)
     const bool=attr(cell,'boolean-value')
     const val=attr(cell,'value')??attr(cell,'date-value')??(bool===undefined?undefined:['true','1'].includes(bool)?'=TRUE':'=FALSE')??safe(all(cell,'p').map(p=>p.textContent).join('\n'))
     guard(Number.isSafeInteger(nr)&&nr>0&&Number.isSafeInteger(nc)&&nc>0)
     if(val){
      guard((left-=nc*nr)>=0&&x+nc<=16385&&y+nr<=1048577)
      for(let j=0;j<nr;j++)for(let i=0;i<nc;i++)grid.set(column(x+i)+(y+j),val)
     }
     x+=nc
    }
    y+=nr
   }
   return {name:attr(table,'name')!,grid}
  })
 }
 const book=await xml('xl/workbook.xml'),links=await xml('xl/_rels/workbook.xml.rels')
 const stylesById=readStyles(await xml('xl/styles.xml',true))
 const strings=await xml('xl/sharedStrings.xml',true)
 const texts=(node:Element)=>all(node,'t').map(e=>e.textContent).join('')
 const shared=strings?all(strings,'si').map(texts):[]
 const sheets:(SheetInput&{info:ImportInfo})[]=[],checks:{grid:Grid;key:string;info:ImportInfo;type:string|null;saved:Value}[]=[]
 const oldDates=truthy(all(book,'workbookPr')[0]?.getAttribute('date1904'))
 const calc=all(book,'calcPr')[0]
 const iterative=truthy(calc?.getAttribute('iterate'))
 const iteration=iterative?{passes:Math.min(500,Math.max(1,Math.trunc(Number(calc.getAttribute('iterateCount'))||100))),delta:Math.max(0,Number(calc.getAttribute('iterateDelta')??.001)||0)}:null
 const sheetList=all(book,'sheet')
 guard(sheetList.length>0&&sheetList.length<=256)
 for(const sheet of sheetList){
  const id=sheet.getAttributeNS(rel,'id')
  const path=all(links,'Relationship').find(e=>e.getAttribute('Id')===id)?.getAttribute('Target')
  guard(path&&/^\/?(xl\/)?worksheets\/[^/]+\.xml$/.test(path))
  const doc=await xml(path.startsWith('/')?path.slice(1):path.startsWith('xl/')?path:'xl/'+path)
  const grid=new Grid()
  const styles:Styles=new Map(),masters=new Map<string|null,[number,number,string]>(),cells=all(doc,'c')
  const info:ImportInfo={conditional:0,skippedRules:0,iterative:iterative&&sheets.length===0,differences:[],unchecked:0,unknownErrors:0,oldDates:Number(oldDates),shared:0,unresolved:0,arrays:0,dates:0,hidden:0,merges:all(doc,'mergeCell').length,drawings:all(doc,'drawing').length,validations:0,panes:0}
  if(['hidden','veryHidden'].includes(sheet.getAttribute('state')??''))info.hidden++
  const pane=all(doc,'pane')[0],frozen=pane?.getAttribute('state')==='frozen'
  const freezeCol=frozen&&Number(pane.getAttribute('xSplit'))===1,freezeRow=frozen&&Number(pane.getAttribute('ySplit'))===1
  if(pane&&(!frozen||Number(pane.getAttribute('xSplit'))>1||Number(pane.getAttribute('ySplit'))>1))info.panes++
  const widths:Sizes={},heights:Sizes={}
  let budget=200000
  for(const col of all(doc,'col')){
   const start=Number(col.getAttribute('min')),end=Number(col.getAttribute('max')),w=Number(col.getAttribute('width'))
   guard(Number.isInteger(start)&&Number.isInteger(end)&&start>0&&end>=start&&end<=16384&&(budget-=end-start+1)>=0)
   if(Number(col.getAttribute('hidden')))info.hidden+=end-start+1
   if(w>0)for(let i=start;i<=end;i++)widths[i]=Math.min(600,Math.max(42,Math.round(w*7)))
  }
  for(const row of all(doc,'row')){
   const h=Number(row.getAttribute('ht')),i=Number(row.getAttribute('r'))
   if(Number(row.getAttribute('hidden')))info.hidden++
   if(h>0&&Number.isInteger(i)&&i>0&&i<=1048576)heights[i]=Math.min(200,Math.max(20,Math.round(h/.75)))
  }
  for(const f of all(doc,'f')){
   if(f.getAttribute('t')==='shared'&&f.textContent)masters.set(f.getAttribute('si'),[...point(f.parentElement!.getAttribute('r')??''),f.textContent])
  }
  let processed=0
  const seen=new Set<string>()
  for(const c of cells){
   if(++processed%4096===0){
    progress?.(sheet.getAttribute('name')??'',processed,cells.length)
    await new Promise(resolve=>setTimeout(resolve,0))
   }
   const key=c.getAttribute('r'),style=stylesById[Number(c.getAttribute('s'))]
   guard(key&&!seen.has(key));seen.add(key)
   if(style&&Object.keys(style).length){point(key);styles.set(key,style)}
   let f:Element|undefined,v=''
   const type=c.getAttribute('t')
   for(let child:Element|null=c.firstElementChild;child;child=child.nextElementSibling){
    if(child.localName==='f')f=child
    else if(child.localName==='v')v=child.textContent??''
   }
   let formula=f?.textContent
   if(f?.getAttribute('t')==='shared'&&!formula){
    const master=masters.get(f!.getAttribute('si'))
    if(master){
     const [x,y]=point(key)
     try{formula=shift('='+master[2],x-master[0],y-master[1]).slice(1);info.shared++}catch{}
    }
    if(!formula)info.unresolved++
   }
   if(f&&['array','dataTable'].includes(f.getAttribute('t')??'')){info.arrays++;if(v!==''||type==='str')formula=''}
   if(formula)formula=formula.replace(/"(?:""|[^"])*"|_xlfn\.(?:XLOOKUP|XMATCH|IFNA|MAXIFS|MINIFS|UNICHAR|UNICODE|TEXTJOIN|CONCAT)(?=\s*\()/gi,v=>v.startsWith('"')?v:v.slice(6).toUpperCase())
   if(type==='s')guard(Object.hasOwn(shared,v))
   let raw=formula?'='+formula:type==='s'?safe(shared[+v]):type==='inlineStr'?safe(texts(c)):type==='b'?(truthy(v)?'=TRUE':'=FALSE'):type==='str'?safe(v):v
   // Only explicit formula elements may create executable expressions.
   if(!formula&&type!=='b'&&raw.startsWith('='))raw=safe(raw)
   if(!formula&&type==='e'){
    if(errorCode.test(v))raw='='+v
    else{raw=safe(v);info.unknownErrors++}
   }
   // Today's date and random numbers are never the same as when the file was saved.
   if(formula&&!volatile.test(formula)){
    if(checks.length>=200||!v&&type!=='str'||type!==null&&!['n','str','b','e'].includes(type))info.unchecked++
    else checks.push({grid,key,info,type,saved:type==='b'?truthy(v):type==='str'||type==='e'?v:Number(v)+(oldDates&&style?.format==='date'?1462:0)})
   }
   if(oldDates&&style?.format==='date'&&!formula&&v&&(!type||type==='n')&&Number.isFinite(+v)){raw=String(+v+1462);info.dates++}
   if(raw)grid.set(key,raw)
  }
  const conditions=all(doc,'conditionalFormatting').flatMap(tag=>all(tag,'cfRule').map(rule=>({rule,tag})))
  conditions.sort((a,b)=>Number(a.rule.getAttribute('priority'))-Number(b.rule.getAttribute('priority')))
  for(const [i,{rule,tag}] of conditions.entries()){
   const type=rule.getAttribute('type')
   const visual=new Map<string|null,Visual>([['dataBar','bars'],['colorScale','scale'],['duplicateValues','duplicates'],['aboveAverage','average']]).get(type)
   const op=rule.getAttribute('operator')
   const threshold=type==='cellIs'&&(op==='greaterThan'||op==='lessThan')?(op==='greaterThan'?'above' as const:'below' as const):null
   const value=threshold?(all(rule,'formula')[0]?.textContent??'').trim():''
   let scope='xlsx'+i
   try{
    if(threshold&&(!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!Number.isFinite(+value)))throw Error()
    if(!visual&&!threshold||type==='aboveAverage'&&(['0','false'].includes(rule.getAttribute('aboveAverage')??'')||Number(rule.getAttribute('stdDev'))||truthy(rule.getAttribute('equalAverage'))))throw Error()
    const ids=new Set<string>()
    for(const ref of tag.getAttribute('sqref')!.trim().split(/\s+/)){
     const [l,t,r,b]=limits(ref.replaceAll('$',''))
     if((budget-=(r-l+1)*(b-t+1))<0)throw Error()
     for(const id of area(column(l)+t,column(r)+b)){
      if(threshold?Number.isFinite(styles.get(id)?.[threshold]):styles.get(id)?.visual)throw Error()
      ids.add(id)
     }
    }
    const ref=tag.getAttribute('sqref')!.trim().replaceAll('$','')
    if(!/\s/.test(ref))scope=ref
    const patch:CellStyle=threshold?{[threshold]:+value}:{visual,scope}
    for(const id of ids)styles.set(id,{...styles.get(id),...patch})
    info.conditional++
   }catch{info.skippedRules++}
  }
  for(const rule of all(doc,'dataValidation')){
   const expr=all(rule,'formula1')[0]?.textContent||''
   const kind=rule.getAttribute('type')
   let patch:CellStyle|undefined
   if(kind==='list'&&/^"[^"]+"$/.test(expr)&&expr.slice(1,-1).split(',').length<=100)patch={choices:expr.slice(1,-1).split(',')}
   if(kind==='decimal'&&rule.getAttribute('operator')==='greaterThan'&&expr==='0')patch={rule:'positive'}
   if(!patch||!rule.hasAttribute('sqref')){info.validations++;continue}
   try{
    for(const ref of rule.getAttribute('sqref')!.trim().split(/\s+/)){
     const [a,b=a]=ref.replaceAll('$','').split(':')
     for(const k of area(a,b)){if(--budget<0)throw Error();styles.set(k,{...styles.get(k),...patch})}
    }
   }catch{info.validations++}
  }
  const merges:string[]=[],covered=new Set<string>()
  let remaining=100000
  for(const tag of all(doc,'mergeCell')){
   if(remaining<=0)break
   try{
    const ref=tag.getAttribute('ref')!.replaceAll('$','')
    const ids=indexMerges([ref],grid.cells)
    remaining-=ids.size
    if(remaining<0||[...ids.keys()].some(k=>covered.has(k)))continue
    for(const k of ids.keys())covered.add(k)
    merges.push(ref);info.merges--
   }catch{ /* Keep the original values visible when the region cannot be merged. */ }
  }
  const tables:Tables=Object.create(null),parts=all(doc,'tablePart')
  if(parts.length){
   let omitted=parts.length
   info.tables=0;info.omittedTables=omitted
   const file=path.split('/').pop()
   const links=await xml('xl/worksheets/_rels/'+file+'.rels',true)
   const targets=new Map((links?all(links,'Relationship'):[]).filter(r=>r.getAttribute('Type')===rel+'/table'&&!r.hasAttribute('TargetMode')).map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]))
   for(const part of parts.slice(0,256)){
    const target=targets.get(part.getAttributeNS(rel,'id'))
    if(!target||!/^(?:\.\.\/|\/xl\/)tables\/[\w.-]+\.xml$/.test(target))continue
    try{
     const table=(await xml('xl/tables/'+target.split('/').pop())).documentElement
     const name=table.getAttribute('displayName')||table.getAttribute('name')
     if(!name||name.length>255||!/^[_\p{L}][\w.\p{L}]*$/u.test(name)||Object.hasOwn(tables,name)||table.getAttribute('headerRowCount')==='0')continue
     const [l,t,r,b]=limits(table.getAttribute('ref')!.replaceAll('$',''))
     const end=b-Number(table.getAttribute('totalsRowCount')||0)
     if(!Number.isInteger(end)||end<=t||end>b)continue
     tables[name]=column(l)+t+':'+column(r)+end
     info.tables++;info.omittedTables=--omitted
    }catch{ /* Keep cells available if optional table metadata cannot be read. */ }
   }
  }
  const charts=await readCharts(xml,doc,'xl/worksheets/'+path.split('/').pop(),sheetList.map(s=>s.getAttribute('name')??''),info)
  sheets.push({...charts,iteration:sheets.length?null:iteration,name:sheet.getAttribute('name')??'',grid,styles,widths,heights,freezeRow,freezeCol,info,merges,tables})
 }
 link(sheets)
 // Bound work on opening large files. Never replace a live formula with its cached result.
 const budget={left:250000}
 for(const {grid,key,info,type,saved} of checks){
  if(budget.left<=0||grid.arrayState.count){info.unchecked++;continue}
  let actual:Value,error=false
  try{actual=grid.value(key,budget)}catch(e){
   if(errorText(e)==='#LIMIT!'){info.unchecked++;continue}
   actual=errorText(e);error=true
  }
  const close=typeof saved==='number'&&typeof actual==='number'&&Math.abs(saved-actual)<=1e-12*Math.max(1,Math.abs(saved),Math.abs(actual))
  if(error!==(type==='e')||!close&&actual!==saved)info.differences.push(key)
 }
 return sheets
}

const formats={integer:1,decimal:2,percent:10,date:14,datetime:22,time:20,currency:164,euro:165,sterling:166}
const colorHex=(v:string)=>'FF'+v.slice(1).toUpperCase()
function styleIndex(sheets:SheetInput[]){
 const list:CellStyle[]=[{}],ids=new Map([['{}',0]])
 const id=(style?:CellStyle):number=>{
  const {visual:_,scope:_s,choices:_c,rule:_r,locked:_l,note:_n,above:_a,below:_b,...base}=style||{}
  const key=JSON.stringify(base)
  if(!ids.has(key)){ids.set(key,list.length);list.push(base)}
  return ids.get(key)!
 }
 for(const sheet of sheets)for(const style of sheet.styles?.values()||[])id(style)
 const tag=(key:string,items:string[])=>`<${key} count="${items.length}">${items.join('')}</${key}>`
 const fonts=tag('fonts',list.map(f=>'<font>'+(f.bold?'<b/>':'')+(f.italic?'<i/>':'')+(f.underline?'<u/>':'')+`<sz val="${f.size||11}"/>`+(f.color?`<color rgb="${colorHex(f.color)}"/>`:'')+'<name val="Arial"/></font>'))
 const fills=tag('fills',['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>',...list.slice(1).map(f=>f.bg?`<fill><patternFill patternType="solid"><fgColor rgb="${colorHex(f.bg)}"/><bgColor indexed="64"/></patternFill></fill>`:'<fill><patternFill patternType="none"/></fill>')])
 const sides:[string,string][]=[['left','l'],['right','r'],['top','t'],['bottom','b']]
 const borders=tag('borders',list.map(f=>'<border>'+sides.map(([name,side])=>f.border?.includes(side)?`<${name} style="thin"><color auto="1"/></${name}>`:`<${name}/>`).join('')+'<diagonal/></border>'))
 const xfs=tag('cellXfs',list.map((f,i)=>`<xf xfId="0" fontId="${i}" fillId="${i&&i+1}" borderId="${i}" numFmtId="${(f.format&&formats[f.format])||0}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${f.align||'general'}"${f.wrap?' wrapText="1"':''}/></xf>`))
 const xml=`<styleSheet xmlns="${m}"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="&quot;€&quot;#,##0.00"/><numFmt numFmtId="166" formatCode="&quot;£&quot;#,##0.00"/></numFmts>${fonts}${fills}${borders}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${xfs}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="3"><dxf><fill><patternFill><bgColor rgb="FFFFDFB3"/></patternFill></fill></dxf><dxf><fill><patternFill><bgColor rgb="FFC3E7FB"/></patternFill></fill></dxf><dxf><fill><patternFill><bgColor rgb="FFFFE2DF"/></patternFill></fill></dxf></dxfs></styleSheet>`
 return {xml,id}
}
function readStyles(doc:Document|null):CellStyle[]{
 if(!doc)return []
 const color=(node?:Element)=>{
  const rgb=node?.getAttribute('rgb')?.slice(-6)??''
  return /^[a-f0-9]{6}$/i.test(rgb)?'#'+rgb.toLowerCase():null
 }
 const fonts=all(doc,'font'),fills=all(doc,'fill'),lines=all(doc,'border')
 const formatsById:Record<string,NumberFormat>={1:'integer',2:'decimal',3:'integer',4:'decimal',9:'percent',10:'percent',14:'date',15:'date',16:'date',17:'date',18:'time',19:'time',20:'time',21:'time',22:'datetime',37:'integer',38:'integer',39:'decimal',40:'decimal',44:'currency',45:'time',46:'time',47:'time'}
 for(const fmt of all(doc,'numFmt')){
  const code=fmt.getAttribute('formatCode')||'',plain=code.replace(/"[^"]*"|\\.|\[[^\]]*\]|general|red|_./gi,'')
  const f=/[%]/.test(code)?'percent':/[yd]|m{3}/i.test(plain)?/h/i.test(plain)?'datetime':'date':/h|s/i.test(plain)?'time':code.includes('€')?'euro':code.includes('£')?'sterling':code.replace(/\[\$-/g,'').includes('$')?'currency':/0\.0/.test(plain)?'decimal':/#,##0/.test(plain)?'integer':null
  if(f)formatsById[fmt.getAttribute('numFmtId')??'']=f
 }
 return [...(all(doc,'cellXfs')[0]?.children||[])].map(xf=>{
  const fmt:CellStyle={},font=fonts[Number(xf.getAttribute('fontId'))],fill=fills[Number(xf.getAttribute('fillId'))]
  if(font){
   const fg=color(all(font,'color')[0])
   if(fg)fmt.color=fg
   const size=Number(all(font,'sz')[0]?.getAttribute('val'))
   if(Number(xf.getAttribute('fontId'))&&[9,10,11,12,14,16,18,20,24,28,36].includes(size))fmt.size=size
   for(const [name,prop] of [['b','bold'],['i','italic'],['u','underline']] as const){
    const tag=all(font,name)[0]
    if(tag&&!['false','0','none'].includes(tag.getAttribute('val')??''))fmt[prop]=true
   }
  }
  if(fill){
   const bg=color(all(fill,'fgColor')[0]);if(bg)fmt.bg=bg
  }
  const edge=lines[Number(xf.getAttribute('borderId'))]
  const drawn=edge?(['top','right','bottom','left'] as const).filter(side=>![null,'none'].includes(all(edge,side)[0]?.getAttribute('style')??null)).map(side=>side[0]).join(''):''
  if(drawn)fmt.border=drawn
  if(truthy(all(xf,'alignment')[0]?.getAttribute('wrapText')))fmt.wrap=true
  const align=all(xf,'alignment')[0]?.getAttribute('horizontal')
  if(align==='left'||align==='right'||align==='center')fmt.align=align
  const format=formatsById[xf.getAttribute('numFmtId')??'']
  if(format)fmt.format=format
  return fmt
 })
}
// Portable OpenDocument values. Blank spans are encoded as repetitions.
export function ods(sheets:GridSheet[]){
 const mime='application/vnd.oasis.opendocument.spreadsheet'
 const content=sheets.map(({grid,name})=>{
  let row=0,col=0,xml=''
  const entries=[...grid.used()].map((id):[number,number,string]=>[...point(id),id]).sort((a,b)=>a[1]-b[1]||a[0]-b[0])
  for(const [x,y,id] of entries){
   if(y!==row){
    if(row)xml+='</table:table-row>'
    if(y>row+1)xml+=`<table:table-row table:number-rows-repeated="${y-row-1}"><table:table-cell/></table:table-row>`
    xml+='<table:table-row>';row=y;col=0
   }
   if(x>col+1)xml+=`<table:table-cell table:number-columns-repeated="${x-col-1}"/>`
   col=x
   const v=grid.show(id)
   const attributes=typeof v==='number'?`office:value-type="float" office:value="${v}"`:typeof v==='boolean'?'office:value-type="boolean" office:boolean-value="'+v+'"':'office:value-type="string"'
   xml+=`<table:table-cell ${attributes}><text:p>${esc(v)}</text:p></table:table-cell>`
  }
  return `<table:table table:name="${esc(name)}">${xml?xml+'</table:table-row>':'<table:table-row><table:table-cell/></table:table-row>'}</table:table>`
 }).join('')
 const ns='urn:oasis:names:tc:opendocument:xmlns:'
 return zip({mimetype:mime,'content.xml':`<office:document-content xmlns:office="${ns}office:1.0" xmlns:table="${ns}table:1.0" xmlns:text="${ns}text:1.0" office:version="1.3"><office:body><office:spreadsheet>${content}</office:spreadsheet></office:body></office:document-content>`,
 'META-INF/manifest.xml':`<manifest:manifest xmlns:manifest="${ns}manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`})
}
