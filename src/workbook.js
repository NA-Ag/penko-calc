import {validateViews} from './insights.js'
import {checkSeries,validAnchor} from './charts.js'
import {flowSpec,joinSpec,recipe,trend} from './analysis.js'
import {validatePivot} from './pivot.js'
import {Grid,column,point,link} from './engine.js'
import {limits} from './language.js'
const cleanStyle=obj=>{
 const out={}
 for(const key of ['bold','italic','underline','wrap','locked'])if(obj[key])out[key]=true
 for(const key of ['bg','color'])if(/^#[a-f0-9]{6}$/i.test(obj[key]))out[key]=obj[key]
 if(['left','center','right'].includes(obj.align))out.align=obj.align
 if(['decimal','percent','currency','euro','sterling','integer','date'].includes(obj.format))out.format=obj.format
 if([11,12,14,16,18,20].includes(obj.size))out.size=obj.size
 if(typeof obj.note==='string')out.note=obj.note.slice(0,1000)
 if(Array.isArray(obj.choices)&&obj.choices.length&&obj.choices.length<=100&&obj.choices.every(v=>typeof v==='string'&&v&&v.length<=120))out.choices=obj.choices
 if(['bars','scale','duplicates','average'].includes(obj.visual)&&typeof obj.scope==='string'&&obj.scope.length<=32){
  limits(obj.scope);out.visual=obj.visual;out.scope=obj.scope
 }
 if(Number.isFinite(obj.above))out.above=obj.above
 if(Number.isFinite(obj.below))out.below=obj.below
 if(obj.rule==='number'||obj.rule==='positive')out.rule=obj.rule
 return out
}
export function prepare(sheets){
 if(!sheets.length||sheets.length>256)throw Error()
 const names=new Set()
 for(const s of sheets){
  if(typeof s.name!=='string'||!s.name.trim()||s.name.length>31||names.has(s.name.toUpperCase()))throw Error()
  names.add(s.name.toUpperCase())
  s.merges??=[];s.styles??=new Map();s.tables??={};s.chart??=null;s.extraCharts??=[]
 }
 link(sheets)
 return sheets
}
function geometry(s){
 const sizes=(map,min,max,limit)=>Object.fromEntries(Object.entries(map||{}).filter(([i,v])=>Number.isInteger(+i)&&+i>=1&&+i<=limit&&Number.isInteger(v)&&v>=min&&v<=max))
 const protection=s.protection===true?true:typeof s.protection==='string'?s.protection:false
 if(typeof protection==='string')limits(protection)
 const it=s.iteration
 const iteration=it&&Number.isInteger(it.passes)&&it.passes>=1&&it.passes<=500&&Number.isFinite(it.delta)&&it.delta>=0?{passes:it.passes,delta:it.delta}:null
 return {flow:s.flow?flowSpec(s.flow):null,views:validateViews(s.views),iteration,protection,relationship:s.relationship?joinSpec(s.relationship):null,merges:s.merges||[],widths:sizes(s.widths,42,600,16384),heights:sizes(s.heights,20,200,1048576),freezeRow:!!s.freezeRow,freezeCol:!!s.freezeCol}
}
export function pack(sheets){
 return JSON.stringify({format:'calc1',sheets:sheets.map(s=>({...geometry(s),name:s.name,query:s.query,example:s.example,cells:[...s.grid.cells],styles:[...s.styles],tables:s.tables,grow:s.grow,chart:s.chart,extraCharts:s.extraCharts,pivot:s.pivot}))})
}
function readChart(chart,count){
 limits(chart.range)
 return {...(validAnchor(chart.anchor)?{anchor:chart.anchor}:{}),...(chart.series?{series:checkSeries(chart.series,count)}:{}),range:chart.range,type:['line','area','dots','bar','scatter'].includes(chart.type)?chart.type:'bar',...(Array.isArray(chart.pos)&&chart.pos.length===2&&chart.pos.every(v=>Number.isFinite(v)&&v>=0&&v<=1)?{pos:chart.pos}:{}),...(chart.caption?{caption:String(chart.caption).slice(0,80)}:{}),...(/^#[a-f0-9]{6}$/i.test(chart.ink)?{ink:chart.ink}:{})}
}
export function unpack(text){
 const value=JSON.parse(text)
 if(value.format!=='calc1'||!Array.isArray(value.sheets))throw Error()
 return prepare(value.sheets.map(s=>{
  if(!Array.isArray(s.cells)||s.styles!=null&&!Array.isArray(s.styles))throw Error('#FILE!')
  const grid=new Grid(),styles=new Map()
  for(const pair of s.cells){
   if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||typeof pair[1]!=='string'||!pair[1]||grid.cells.has(pair[0]))throw Error('#FILE!')
   grid.set(pair[0],pair[1])
  }
  for(const pair of s.styles||[]){
   if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||styles.has(pair[0]))throw Error('#FILE!')
   point(pair[0]);styles.set(pair[0],cleanStyle(pair[1]))
  }
  const tables=Object.fromEntries(Object.entries(s.tables||{}).map(([name,r])=>{limits(r);return [name,r]}))
  if(s.extraCharts&&(!Array.isArray(s.extraCharts)||(!s.chart&&s.extraCharts.length)||s.extraCharts.length>11))throw Error('#LIMIT!')
  return {...geometry(s),query:s.query?recipe(s.query):null,grow:typeof s.grow==='string'&&Object.hasOwn(tables,s.grow)?s.grow:null,pivot:s.pivot?validatePivot(s.pivot):null,name:s.name,example:!!s.example,grid,styles,tables,extraCharts:(s.extraCharts||[]).map(c=>readChart(c,value.sheets.length)),chart:s.chart?readChart(s.chart,value.sheets.length):null}
 }))
}
const formatters=new Map()
export function display(v,style,es){
 if(typeof v!=='number'||!style?.format)return String(v)
 if(style.format==='date'){
  const d=new Date(Date.UTC(1899,11,30)+(Math.floor(v)+(v>=1&&v<60?1:0))*86400000)
  return Number.isNaN(+d)?'#NUM!':d.toISOString().slice(0,10)
 }
 const locale=es?'es-MX':'en-US'
 const key=locale+':'+style.format
 if(formatters.has(key))return formatters.get(key).format(v)
 const currency=style.format==='euro'?'EUR':style.format==='sterling'?'GBP':style.format==='currency'?'USD':null
 const options=currency?{style:'currency',currency,currencyDisplay:'narrowSymbol'}:style.format==='percent'?{style:'percent',maximumFractionDigits:2}:style.format==='integer'?{maximumFractionDigits:0}:{minimumFractionDigits:2,maximumFractionDigits:2}
 const formatter=new Intl.NumberFormat(locale,options)
 if(formatters.size<24)formatters.set(key,formatter)
 return formatter.format(v)
}
export function matrix(grid,range){
 const [l,t,r,b]=limits(range),data=[]
 for(let j=t;j<=b;j++){
  const row=[]
  for(let i=l;i<=r;i++)row.push(grid.show(column(i)+j))
  data.push(row)
 }
 return data
}
export function summarize(data){
 const groups=new Map()
 for(const row of data.slice(1)){
  const label=String(row[0]),v=row.at(-1)
  if(typeof v==='number')groups.set(label,(groups.get(label)||0)+v)
 }
 return [...groups]
}
export function graph(canvas,data,type,{caption='',ink='#03856c'}={}){
 const c=canvas.getContext('2d'),rows=data.filter(r=>typeof r.at(-1)==='number').slice(0,40)
 const w=canvas.width=640,h=canvas.height=350
 c.fillStyle='#f4faf8';c.fillRect(0,0,w,h)
 if(caption){c.font='bold 18px system-ui';c.textAlign='center';c.fillStyle='#19314a';c.fillText(caption,320,23,600)}
 if(type==='scatter'){
  const fit=trend(data)
  if(!fit)return
  const {points,left,right,low,high,slope,intercept,r2}=fit
  const X=v=>left===right?340:92+500*(v-left)/(right-left)
  const Y=v=>low===high?165:276-222*(v-low)/(high-low)
  c.font='14px system-ui';c.textAlign='right'
  const short=v=>String(+v.toPrecision(5))
  for(let i=0;i<=4;i++){
   const y=276-i*55.5
   c.fillStyle='#d3e2df';c.fillRect(82,y,524,1)
   c.fillStyle='#19314a'
   if(low!==high||i===2)c.fillText(short(low+(high-low)*i/4),74,y+5,70)
   if(left!==right||i===2)c.fillText(short(left+(right-left)*i/4),X(left+(right-left)*i/4)+30,300,82)
  }
  c.fillStyle=ink;c.globalAlpha=.65
  for(const [x,y] of points){c.beginPath();c.arc(X(x),Y(y),4,0,Math.PI*2);c.fill()}
  c.globalAlpha=1
  if(Number.isFinite(slope)){
   c.save();c.beginPath();c.rect(82,50,524,230);c.clip()
   c.strokeStyle='#b75024';c.lineWidth=2;c.beginPath()
   c.moveTo(X(left),Y(left*slope+intercept));c.lineTo(X(right),Y(right*slope+intercept));c.stroke();c.restore()
   c.textAlign='center';c.fillStyle='#19314a'
   c.fillText('y = '+short(slope)+'x '+(intercept<0?'− ':'+ ')+short(Math.abs(intercept))+(r2===null?'':'    R² = '+short(r2)),320,334,600)
  }
  return
 }
 const values=rows.map(r=>r.at(-1)),max=Math.max(0,...values),min=Math.min(0,...values)
 const y=v=>58+(max-v)*220/(max-min||1),step=584/rows.length
 c.strokeStyle='#99b9b4';c.beginPath();c.moveTo(18,y(0));c.lineTo(622,y(0));c.stroke()
 c.font='16px system-ui';c.textAlign='center';c.lineWidth=4;c.strokeStyle=ink;c.beginPath()
 if(type==='area'&&rows.length){
  c.moveTo(28+step*.5,y(0))
  values.forEach((v,i)=>c.lineTo(28+step*(i+.5),y(v)))
  c.lineTo(28+step*(rows.length-.5),y(0));c.closePath();c.fillStyle=ink+'35';c.fill();c.beginPath()
 }
 rows.forEach((r,i)=>{
  const x=28+step*(i+.5),v=values[i]
  c.fillStyle=ink
  if(type==='dots'){c.beginPath();c.arc(x,y(v),5,0,Math.PI*2);c.fill()}
  else if(type==='line'||type==='area'){c.lineTo(x,y(v));c.fillRect(x-4,y(v)-4,8,8)}
  else c.fillRect(x-step*.34,y(0),step*.68,y(v)-y(0))
  c.fillStyle='#19314a'
  if(rows.length<=12||i%Math.ceil(rows.length/10)===0){
   c.fillText(String(r[0]),x,328,Math.max(40,step-5))
   c.fillText(String(v),x,y(v)+(v<0?20:-10),Math.max(40,step-5))
  }
 })
 if(type==='line'||type==='area')c.stroke()
}
let outputGuard=null
export function setOutputGuard(fn){outputGuard=fn}
export function download(name,blob,approved=false){
 if(outputGuard&&!approved&&!name.endsWith('.pcalcx'))return outputGuard(()=>download(name,blob,true))
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function report(data,title){
 const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return '<!doctype html><meta charset="utf-8"><title>'+esc(title)+'</title><h1>'+esc(title)+'</h1><table border="1">'+data.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table>'
}

// A sheet rename is a single undoable operation. Preserve quoted strings and external paths.
export function protectedCell(s,id){
 if(!s.protection)return false
 if(s.protection===true)return true
 const [l,t,r,b]=limits(s.protection),[x,y]=point(id)
 return x<l||x>r||y<t||y>b
}
export function renamePlan(book,index,name){
 const old=book[index].name.toUpperCase(),edits=[]
 const token=/"(?:""|[^"])*"|\[[^\]]*\]|('(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!(?=\$?[a-z]+\$?\d+)/giu
 for(const [i,s] of book.entries())for(const [id,raw] of s.grid.cells){
  if(!raw.startsWith('=')||!raw.includes('!'))continue
  const next=raw.replace(token,(full,part,offset)=>{
   if(!part||raw[offset-1]===']')return full
   const label=part.replace(/^'|'$/g,'').replaceAll("''","'")
   return label.toUpperCase()===old?"'"+name.replaceAll("'","''")+"'!":full
  })
  if(next===raw)continue
  if(next.length>32767)throw Error('#LIMIT!')
  if(protectedCell(s,id)||s.styles.get(id)?.locked)throw Error('#LOCKED!')
  edits.push([i,id,raw,next])
 }
 return edits
}
