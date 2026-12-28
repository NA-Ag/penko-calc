import {column} from './engine'
import {limits} from './language'
import {isNumber,type GridSheet,type ImportInfo,type Rows,type SheetInput,type Value} from './types'

const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const drawing='http://schemas.openxmlformats.org/drawingml/2006/'
const relns='http://schemas.openxmlformats.org/package/2006/relationships'
const tags=(n:Document|Element|null|undefined,t:string)=>n?[...n.getElementsByTagNameNS('*',t)]:[]
const first=(n:Document|Element|null|undefined,t:string):Element|undefined=>tags(n,t)[0]
const text=(n:Element|undefined,t:string)=>first(n,t)?.textContent
const esc=(v:unknown)=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function requireValue(v:unknown):asserts v{if(!v)throw Error('#CHART!')}
export interface Source{sheet:number;ref:string}
export interface SeriesSource{values:Source;categories:Source;label?:Source}
export type ChartKind='bar'|'line'|'area'|'dots'|'scatter'
export interface Chart{
 range:string;type:ChartKind;caption?:string;ink?:string
 /** Place over the grid, as fractions of the space around it. */
 pos?:[number,number]|null
 /** Place on the sheet in the units of an Excel drawing. */
 anchor?:number[]
 series?:SeriesSource[]
}
export interface Series extends SeriesSource{valuesData:Value[];labels:Value[];name:Value}
/** Reads one XML part of an open workbook file. */
export type ReadPart={(name:string):Promise<Document>;(name:string,optional:boolean):Promise<Document|null>}
export function checkSeries(series:SeriesSource[],count=256):SeriesSource[]{
 requireValue(Array.isArray(series)&&series.length&&series.length<=12)
 let size=0
 for(const s of series){
  requireValue(s.values&&s.categories)
  for(const src of [s.values,s.categories,s.label].filter(v=>!!v)){
   requireValue(Number.isInteger(src.sheet)&&src.sheet>=0&&src.sheet<count)
   const [l,t,r,b]=limits(src.ref)
   size+=(r-l+1)*(b-t+1)
   requireValue(size<=200000&&/^[A-Z]+\d+(:[A-Z]+\d+)?$/.test(src.ref))
  }
 }
 return series
}
function source(formula:string|null|undefined,names:string[]):Source{
 const m=/^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(formula||'')
 requireValue(m)
 const name=(m[1]||m[2]).replaceAll("''","'").toLowerCase()
 return {sheet:names.findIndex(v=>v.toLowerCase()===name),ref:m[3].replaceAll('$','').toUpperCase()}
}
async function resolve(xml:ReadPart,file:string,node:Element,kind:string,folder:string){
 const rels=await xml(file.replace(/([^/]+)$/,'_rels/$1.rels'),true)
 const id=node.getAttributeNS(office,'id')
 const link=tags(rels,'Relationship').find(r=>r.getAttribute('Id')===id&&r.getAttribute('Type')===office+'/'+kind&&r.getAttribute('TargetMode')!=='External')
 const path=link?.getAttribute('Target')?.replace(/^(?:\.\.\/|\/xl\/)/,'')
 requireValue(path?.startsWith(folder+'/')&&/^\w+\/[\w.-]+\.xml$/.test(path))
 return 'xl/'+path
}
export function validAnchor(a:unknown):a is number[]{
 return Array.isArray(a)&&a.length===8&&a.every((n,i)=>Number.isInteger(n)&&n>=0&&n<[16384,2147483648,1048576,2147483648][i%4])&&
  (a[4]>a[0]||a[4]===a[0]&&a[5]>a[1])&&(a[6]>a[2]||a[6]===a[2]&&a[7]>a[3])
}
function chartAnchor(item:Element){
 let parent=item.parentElement
 while(parent&&parent.localName!=='twoCellAnchor')parent=parent.parentElement
 if(!parent)return {}
 const anchor=['from','to'].flatMap(tag=>['col','colOff','row','rowOff'].map(field=>Number(text(first(parent,tag),field))))
 return validAnchor(anchor)?{anchor}:{}
}
export async function readCharts(xml:ReadPart,doc:Document,file:string,names:string[],info:ImportInfo){
 const out:Chart[]=[]
 for(const node of tags(doc,'drawing').slice(0,4)){
  try{
   const path=await resolve(xml,file,node,'drawing','drawings')
   const drawingDoc=await xml(path)
   const nodes=tags(drawingDoc,'chart')
   let complete=nodes.length>0&&!['pic','sp','cxnSp'].some(k=>first(drawingDoc,k))
   for(const item of nodes){
    if(out.length>=12){complete=false;break}
    try{
     const chart=await xml(await resolve(xml,path,item,'chart','charts'))
     const plot=first(chart,'plotArea')
     requireValue(plot)
     const plots=[...plot.children].filter(n=>n.localName.endsWith('Chart'))
     const type=({lineChart:'line',barChart:'bar',areaChart:'area',scatterChart:'scatter'} as Record<string,ChartKind|undefined>)[plots[0]?.localName]
     requireValue(plots.length===1&&type)
     if(type==='scatter'||type==='area')requireValue(tags(plots[0],'ser').length===1)
     const series=tags(plots[0],'ser').map(s=>{
      const label=text(first(s,'tx'),'f')
      return {values:source(text(first(s,type==='scatter'?'yVal':'val'),'f'),names),
       categories:source(text(first(s,type==='scatter'?'xVal':'cat'),'f'),names),
       ...(label?{label:source(label,names)}:{})}
     })
     checkSeries(series,names.length)
     const caption=tags(first(chart,'title'),'t').map(t=>t.textContent).join('').slice(0,80)
     out.push({...chartAnchor(item),series,caption,type,range:series[0].values.ref})
    }catch{complete=false}
   }
   if(complete)info.drawings--
  }catch{ /* Unsupported drawings stay counted in the import summary. */ }
 }
 info.chartCount=out.length
 return {chart:out[0]||null,extraCharts:out.slice(1)}
}
function read(sheets:GridSheet[],src:Source){
 const grid=sheets[src.sheet]?.grid
 requireValue(grid)
 const [l,t,r,b]=limits(src.ref),out:Value[]=[]
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)out.push(grid.show(column(x)+y))
 return out
}
/** The current names, labels and numbers of a chart, read from the sheets. */
export function chartSeries(sheets:GridSheet[],index:number,chart:Chart):Series[]{
 let series=chart.series
 if(!series){
  const [l,t,r,b]=limits(chart.range)
  const header=t<b&&typeof sheets[index].grid.show(column(r)+t)==='string'
  const ref=(x:number)=>({sheet:index,ref:column(x)+(t+Number(header))+':'+column(x)+b})
  series=[{categories:ref(l),values:ref(r),...(header?{label:{sheet:index,ref:column(r)+t}}:{})}]
 }
 return series.map(s=>{
  const values=read(sheets,s.values)
  const categories=read(sheets,s.categories)
  return {...s,valuesData:values,labels:values.length===1&&categories.length>1?['']:categories.slice(0,values.length),name:s.label?read(sheets,s.label)[0]:s.values.ref}
 })
}
export function drawSeries(canvas:HTMLCanvasElement,series:Series[],type:ChartKind,caption:string,ink?:string){
 const c=canvas.getContext('2d')!
 canvas.width=720;canvas.height=380
 c.fillStyle='#f6fbfa';c.fillRect(0,0,720,380)
 c.font='bold 18px system-ui';c.textAlign='center';c.fillStyle='#17354a';c.fillText(caption,360,28,670)
 const colors=[ink||'#087961','#5166be','#cc7331','#a84272','#3277a1','#808734']
 const count=Math.min(40,Math.max(...series.map(s=>s.valuesData.length)))
 const nums=series.flatMap(s=>s.valuesData.slice(0,count)).filter(isNumber)
 const lo=Math.min(0,...nums),hi=Math.max(0,...nums),step=614/count
 const y=(v:number)=>294-185*(v-lo)/(hi-lo||1)
 c.font='13px system-ui';c.textAlign='right'
 for(let i=0;i<=4;i++){
  const v=lo+i*(hi-lo)/4
  c.fillStyle='#dbe8e8';c.fillRect(86,y(v),615,1)
  c.fillStyle='#345369';c.fillText(String(+v.toPrecision(5)),80,y(v)+4,74)
 }
 c.textAlign='center'
 for(let i=0;i<count;i+=Math.ceil(count/10)){
  c.fillText(String(series[0].labels[i]??''),86+(i+.5)*step,318,Math.min(600,step*Math.ceil(count/10)-3))
 }
 series.forEach((s,j)=>{
  const w=656/Math.min(series.length,4),x=32+j%4*w,top=48+Math.floor(j/4)*18
  c.strokeStyle=c.fillStyle=colors[j%colors.length];c.lineWidth=3
  const width=Math.min(w-26,c.measureText(String(s.name)).width)
  c.fillRect(x+w/2-width/2-14,top-9,10,10);c.fillText(String(s.name),x+w/2+4,top,w-26)
  c.beginPath()
  let start=true
  s.valuesData.slice(0,count).forEach((v,i)=>{
   if(!isNumber(v)){start=true;return}
   const x=86+(i+.5)*step,bw=step*.78/series.length
   if(type==='bar'){
    const left=x-step*.39+j*bw
    c.fillRect(left,y(0),bw*.94,y(v)-y(0))
    if(count<=3)c.fillText(String(+v.toPrecision(7)),left+bw/2,y(v)+(v<0?16:-6),bw-5)
   }else{
    if(start)c.moveTo(x,y(v));else c.lineTo(x,y(v))
    start=false;c.fillRect(x-3,y(v)-3,6,6)
   }
  })
  if(type!=='bar')c.stroke()
 })
}

function formula(sheets:GridSheet[],src:Source){
 const sheet=sheets[src.sheet].name.replaceAll("'","''")
 return esc("'"+sheet+"'!"+src.ref.replace(/([A-Z]+)(\d+)/g,(_,col:string,row:string)=>'$'+col+'$'+row))
}
function reference(sheets:GridSheet[],src:Source,values:Value[],numeric:boolean){
 const kind=numeric?'num':'str'
 const points=values.map((v,i)=>numeric&&!Number.isFinite(v)?'':`<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')
 return `<c:${kind}Ref><c:f>${formula(sheets,src)}</c:f><c:${kind}Cache>${numeric?'<c:formatCode>General</c:formatCode>':''}<c:ptCount val="${values.length}"/>${points}</c:${kind}Cache></c:${kind}Ref>`
}
function chartXML(sheets:GridSheet[],i:number,chart:Chart){
 const scatter=['dots','scatter'].includes(chart.type),kind=scatter?'scatter':chart.type
 const options=kind==='bar'?'<c:barDir val="col"/><c:grouping val="clustered"/>':scatter?'<c:scatterStyle val="marker"/>':'<c:grouping val="standard"/>'
 const series=chartSeries(sheets,i,chart)
 const body=series.map((s,j)=>{
  const cat=scatter?'xVal':'cat',val=scatter?'yVal':'val'
  const title=s.label?'<c:tx>'+reference(sheets,s.label,[s.name],false)+'</c:tx>':''
  return `<c:ser><c:idx val="${j}"/><c:order val="${j}"/>${title}<c:${cat}>${reference(sheets,s.categories,s.labels,scatter)}</c:${cat}><c:${val}>${reference(sheets,s.values,s.valuesData,true)}</c:${val}></c:ser>`
 }).join('')
 const axis=(tag:string,id:number,position:string,other:number)=>`<c:${tag}><c:axId val="${id}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${position}"/><c:crossAx val="${other}"/><c:crosses val="autoZero"/></c:${tag}>`
 const title=chart.caption?`<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${esc(chart.caption)}</a:t></a:r></a:p></c:rich></c:tx></c:title>`:''
 return `<c:chartSpace xmlns:c="${drawing}chart" xmlns:a="${drawing}main"><c:chart>${title}<c:plotArea><c:layout/><c:${kind}Chart>${options}${body}<c:axId val="1"/><c:axId val="2"/></c:${kind}Chart>${axis(scatter?'valAx':'catAx',1,'b',2)}${axis('valAx',2,'l',1)}</c:plotArea>${series.length>1?'<c:legend><c:legendPos val="b"/></c:legend>':''}<c:plotVisOnly val="0"/></c:chart></c:chartSpace>`
}
export function writeCharts(sheets:SheetInput[],i:number,parts:Record<string,string>,types:string[]){
 const sheet=sheets[i],charts=[sheet.chart,...sheet.extraCharts||[]].filter(v=>!!v)
 if(!charts.length)return ''
 const id=i+1
 const add=(file:string,kind:string,data:string)=>{
  types.push(`<Override PartName="/xl/${file}" ContentType="application/vnd.openxmlformats-officedocument.drawing${kind}+xml"/>`)
  parts['xl/'+file]=data
 }
 const rels=(body:string)=>`<Relationships xmlns="${relns}">${body}</Relationships>`
 parts[`xl/worksheets/_rels/sheet${id}.xml.rels`]=rels(`<Relationship Id="dr1" Type="${office}/drawing" Target="../drawings/drawing${id}.xml"/>`)
 const links:string[]=[]
 const anchors=charts.map((chart,j)=>{
  const n=j+1,file=`chart${i*12+n}.xml`
  add('charts/'+file,'ml.chart',chartXML(sheets,i,chart))
  links.push(`<Relationship Id="rId${n}" Type="${office}/chart" Target="../charts/${file}"/>`)
  const x=j%2*9,y=Math.floor(j/2)*17+(chart.series?1:3)
  const bounds=validAnchor(chart.anchor)?chart.anchor:[x,0,y,0,x+8,0,y+16,0]
  const point=(tag:string,[x,dx,y,dy]:number[])=>`<xdr:${tag}><xdr:col>${x}</xdr:col><xdr:colOff>${dx}</xdr:colOff><xdr:row>${y}</xdr:row><xdr:rowOff>${dy}</xdr:rowOff></xdr:${tag}>`
  return `<xdr:twoCellAnchor>${point('from',bounds.slice(0,4))}${point('to',bounds.slice(4))}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${n}" name="Chart ${n}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${drawing}chart"><c:chart xmlns:c="${drawing}chart" r:id="rId${n}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
 })
 parts[`xl/drawings/_rels/drawing${id}.xml.rels`]=rels(links.join(''))
 add(`drawings/drawing${id}.xml`,'',`<xdr:wsDr xmlns:xdr="${drawing}spreadsheetDrawing" xmlns:a="${drawing}main" xmlns:r="${office}">${anchors.join('')}</xdr:wsDr>`)
 return `<drawing xmlns:r="${office}" r:id="dr1"/>`
}

/** Label, both values, difference and percentage change for two series. */
export function compareSeries(series:Series[],first:number,second:number):Rows{
 const a=series[first],b=series[second]
 requireValue(a&&b&&a!==b&&a.valuesData.length===b.valuesData.length)
 return a.valuesData.map((v,i)=>{
  const w=b.valuesData[i],label=a.labels[i]??''
  requireValue(label===(b.labels[i]??''))
  const known=isNumber(v)&&isNumber(w),d=known?w-v:''
  return [label,v,w,d,known&&v!==0?(w-v)/Math.abs(v)*100:'']
 })
}
