import {limits} from './language'
import {column} from './engine'
import {isNumber,type Rows,type Styles,type Value} from './types'

export type Measure='sum'|'count'|'mean'|'min'|'max'|'median'
export const measures:Measure[]=['sum','count','mean','min','max','median']
/** How one table is summarised: its rows, optional columns and the value to calculate. */
export interface PivotFields{
 headers:string[];op:Measure;row:number;col:number;value:number
 share?:'raw'|'grand'|'row'|'column';order?:'source'|'asc'|'desc'
}
export interface PivotSpec extends PivotFields{source:number;range:string;table?:string|null;width:number;height:number}
interface Group{n?:number;sum?:number;min?:number;max?:number;values?:number[]}
export function validatePivot(p:PivotSpec){
 const [l,t,r,b]=limits(p.range)
 if(p.table!=null&&typeof p.table!=='string'||!Number.isInteger(p.source)||p.source<0||p.source>=256||b===t||
    !Array.isArray(p.headers)||p.headers.length!==r-l+1||p.headers.some(v=>typeof v!=='string'||!v.trim())||
    !['raw','grand','row','column'].includes(p.share??'raw')||!['source','asc','desc'].includes(p.order??'source')||!measures.includes(p.op)||![p.row,p.value,...(p.col===-1?[]:[p.col])].every(i=>Number.isInteger(i)&&i<=r-l&&i>=0)||
    p.row===p.col||!Number.isInteger(p.width)||!Number.isInteger(p.height)||
    p.width<2||p.width>256||p.height<2||p.height*p.width>50000)throw Error('#PIVOT!')
 return p
}
function collect(group:Group,v:number,op:Measure){
 if(op==="median")(group.values??=[]).push(v)
 group.n=(group.n||0)+1
 group.sum=(group.sum??0)+v
 group.min=Math.min(group.min??v,v)
 group.max=Math.max(group.max??v,v)
}
function result(g:Group|undefined,op:Measure):number|''{
 if(!g?.n)return ''
 if(op==='median'){
  const a=g.values!.sort((a,b)=>a-b),i=Math.floor(a.length/2)
  return a.length%2?a[i]:a[i-1]/2+a[i]/2
 }
 const n=op==='count'?g.n:op==='mean'?g.sum!/g.n:g[op]
 if(!isNumber(n))throw Error('#NUM!')
 return n
}
export function pivot(data:Rows,p:PivotFields,total='Total',empty='(blank)'){
 const {row,col,value,op,headers}=p
 if(!measures.includes(op)||row===col||![row,value,...(col===-1?[]:[col])].every(i=>Number.isInteger(i)&&i>=0&&i<headers.length))throw Error('#PIVOT!')
 if(JSON.stringify(data[0].map(String))!==JSON.stringify(headers))throw Error('#HEADER!')
 const groups=new Map<Value,{cells:Map<Value|null,Group>;total:Group}>(),columns=new Map<Value|null,Group>(),grand:Group={}
 let skipped=0
 for(const line of data.slice(1)){
  const v=line[value]
  if(v===''||v==null||(op!=='count'&&typeof v!=='number')){skipped++;continue}
  const a=line[row],b=col===-1?null:line[col]
  if(!groups.has(a))groups.set(a,{cells:new Map(),total:{}})
  if(!columns.has(b))columns.set(b,{})
  if(columns.size>254||(groups.size+2)*(columns.size+(col===-1?1:2))>50000)throw Error('#LIMIT!')
  const group=groups.get(a)!
  if(!group.cells.has(b))group.cells.set(b,{})
  for(const g of [group.cells.get(b)!,group.total,columns.get(b)!,grand])collect(g,op==='count'?1:v as number,op)
 }
 if(!groups.size)throw Error('#DATA!')
 const name=(v:Value|null)=>v===''?empty:v as Value
 const labels=[...columns.keys()]
 const rows:Rows=[[headers[row],...(col===-1?[headers[value]]:[...labels.map(name),total])]]
 const sorted=[...groups]
 if(p.order==='asc'||p.order==='desc')sorted.sort((a,b)=>(p.order==='asc'?1:-1)*(+result(a[1].total,op)-+result(b[1].total,op)))
 const percent=p.share&&p.share!=='raw'
 if(percent&&!['sum','count'].includes(op))throw Error('#VALUE!')
 const show=(cell:Group|undefined,rowTotal:Group|undefined,colTotal:Group|undefined):Value=>{
  const n=result(cell,op)
  if(!percent||n==='')return n
  const base=result(p.share==='row'?rowTotal:p.share==='column'?colTotal:grand,op)
  return base?n/base:''
 }
 for(const [key,g] of sorted)rows.push([name(key),...labels.map(k=>show(g.cells.get(k),g.total,columns.get(k))),...(col===-1?[]:[show(g.total,g.total,grand)])])
 rows.push([total,...labels.map(k=>show(columns.get(k),grand,columns.get(k))),...(col===-1?[]:[show(grand,grand,grand)])])
 return {rows,skipped}
}
/** The cells and formats of a summary. Cells left over from a larger old one are cleared. */
export function pivotWrites(rows:Rows,old:{width:number;height:number}|null|undefined,percent=false){
 const writes:[string,string][]=[],styles:Styles=new Map()
 const height=rows.length,width=rows[0].length
 function put(i:number,j:number,v:Value){
  const id=column(j+1)+(i+1)
  writes.push([id,typeof v==='string'&&v?"'"+v:String(v)])
  styles.set(id,i>=height||j>=width?{}:i===0?{bg:'#08765d',color:'#ffffff',bold:true}:i===height-1?{bg:'#ccf2e5',color:'#17314a',bold:true}:{})
  if(percent&&i>0&&j>0&&typeof v==='number')styles.get(id)!.format='percent'
 }
 rows.forEach((r,i)=>r.forEach((v,j)=>put(i,j,v)))
 if(old)for(let i=0;i<old.height;i++)for(let j=0;j<old.width;j++)if(i>=height||j>=width)put(i,j,'')
 return {writes,styles}
}
