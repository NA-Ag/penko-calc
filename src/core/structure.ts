import {column,cols,point,rows} from './engine'
import {limits} from './language'
import {fail,type CellStyle,type Sheet,type Styles} from './types'

type Bounds=[left:number,top:number,right:number,bottom:number]
/** Says where an area goes. Null means that all of it was deleted. */
export type Move=(area:Bounds)=>Bounds|null
type Edit=[id:string,before:string,after:string]
export interface Plan{
 changes:Edit[];formats:[id:string,before:CellStyle,after:CellStyle][]
 metadata:[key:keyof Sheet,before:unknown,after:unknown,sheet?:number][]
 renamed:[sheet:number,id:string,before:string,after:string][]
}
const token=/"(?:""|[^"])*"|\[[^\]]*\]|((?:'(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!)?(?<![\w.$:])(?:(\$?)([a-z]{1,3})(\$?)([1-9]\d*)(?::(\$?)([a-z]{1,3})(\$?)([1-9]\d*))?(?![\w(!])|(\$?)([a-z]{1,3}):(\$?)([a-z]{1,3})(?![\w(!.:])|(\$?)([1-9]\d*):(\$?)([1-9]\d*)(?![\w(!.:]))/giu
/** Rewrites the references of a formula to one sheet after its cells move. */
export function follow(raw:string,here:boolean,name:string,move:Move){
 if(!raw.startsWith('='))return raw
 return raw.replace(token,(full:string,...m:(string|undefined)[])=>{
  const sheet=m[0],offset=m[17] as unknown as number
  if(!m[2]&&!m[10]&&!m[14]||raw[offset-1]===']')return full
  if(sheet?sheet.slice(0,-1).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase()!==name.toUpperCase():!here)return full
  const prefix=sheet||'',x=(s:string)=>point(s.toUpperCase()+1)[0]
  if(m[10]){
   const a=x(m[10]),b=x(m[12]!),next=move([Math.min(a,b),1,Math.max(a,b),rows])
   return next?prefix+m[9]+column(next[0])+':'+m[11]+column(next[2]):prefix+'#REF!'
  }
  if(m[14]){
   const a=+m[14],b=+m[16]!,next=move([1,Math.min(a,b),cols,Math.max(a,b)])
   return next?prefix+m[13]+next[1]+':'+m[15]+next[3]:prefix+'#REF!'
  }
  if(+m[4]!>rows||m[8]&&+m[8]>rows)return full
  const l=x(m[2]!),t=+m[4]!,r=m[6]?x(m[6]):l,b=m[8]?+m[8]:t
  if(l>cols||r>cols)return full
  const next=move([Math.min(l,r),Math.min(t,b),Math.max(l,r),Math.max(t,b)])
  if(!next)return '#REF!'
  const [nl,nt,nr,nb]=next,first=m[1]!+column(l<=r?nl:nr)+m[3]+(t<=b?nt:nb)
  return prefix+first+(m[6]?':'+m[5]+column(l<=r?nr:nl)+m[7]+(t<=b?nb:nt):'')
 }).replace(/(?:'(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!#REF!/gu,'#REF!')
}
/** Inserts rows or columns before a place, or deletes them when the count is negative. */
export function shifting(vertical:boolean,at:number,count:number):Move{
 const i=vertical?1:0,j=vertical?3:2,limit=vertical?rows:cols
 return area=>{
  const next=[...area] as Bounds,lo=area[i],hi=area[j]
  if(lo===1&&hi===limit)return next
  if(count>0){
   if(lo>=at)next[i]=lo+count
   if(hi>=at)next[j]=Math.min(limit,hi+count)
   return next[i]>limit?null:next
  }
  const last=at-count-1
  if(lo>=at&&hi<=last)return null
  next[i]=lo>last?lo+count:Math.min(lo,at)
  next[j]=hi>last?hi+count:Math.min(hi,at-1)
  return next
 }
}
const write=([l,t,r,b]:Bounds)=>column(l)+t+':'+column(r)+b
function area(ref:string,move:Move){
 const next=move(limits(ref))
 return next&&(ref.includes(':')?write(next):column(next[0])+next[1])
}
/** Moves the cells of one sheet, with everything in the workbook that refers to them. */
function relocate(book:Sheet[],index:number,move:Move,place:(x:number,y:number)=>[number,number]|null):Plan{
 const s=book[index],plan:Plan={changes:[],formats:[],metadata:[],renamed:[]}
 const cells=new Map<string,string>(),styles:Styles=new Map()
 const goes=(id:string)=>{const [x,y]=point(id),to=place(x,y);if(!to)return '';if(to[0]>cols||to[1]>rows)fail('#LIMIT!');return column(to[0])+to[1]}
 for(const [id,raw] of s.grid.cells){const to=goes(id);if(to)cells.set(to,follow(raw,true,s.name,move))}
 for(const [id,style] of s.styles){
  const to=goes(id)
  if(!to)continue
  if(!style.scope||/^xlsx/.test(style.scope)){styles.set(to,style);continue}
  const scope=area(style.scope,move),{visual,scope:_,...rest}=style
  styles.set(to,scope?{...rest,visual,scope}:rest)
 }
 for(const id of new Set([...s.grid.cells.keys(),...cells.keys()])){
  const before=s.grid.cells.get(id)||'',after=cells.get(id)||''
  if(after.length>32767)fail('#LIMIT!')
  if(before!==after)plan.changes.push([id,before,after])
 }
 for(const id of new Set([...s.styles.keys(),...styles.keys()])){
  const before=s.styles.get(id)||{},after=styles.get(id)||{}
  if(before!==after&&JSON.stringify(before)!==JSON.stringify(after))plan.formats.push([id,before,after])
 }
 const set=<K extends keyof Sheet>(sheet:number,key:K,after:Sheet[K])=>{
  if(JSON.stringify(book[sheet][key])!==JSON.stringify(after))plan.metadata.push([key,book[sheet][key],after,sheet])
 }
 set(index,'merges',s.merges.flatMap(ref=>{const next=move(limits(ref));return next&&(next[0]<next[2]||next[1]<next[3])?[write(next)]:[]}))
 set(index,'tables',Object.fromEntries(Object.entries(s.tables).flatMap(([name,ref])=>{const next=area(ref,move);return next?[[name,next]]:[]})))
 book.forEach((other,i)=>{
  if(i!==index)for(const [id,raw] of other.grid.cells){
   if(!raw.startsWith('=')||!raw.includes('!'))continue
   const next=follow(raw,false,s.name,move)
   if(next!==raw)plan.renamed.push([i,id,raw,next])
  }
  const charts=[...other.chart?[other.chart]:[],...other.extraCharts].flatMap(chart=>{
   const own=i===index?area(chart.range,move):chart.range
   if(!own)return []
   let lost=false
   const series=chart.series?.map(one=>{
    const next={...one}
    for(const key of ['values','categories','label'] as const){
     const source=one[key]
     if(!source||source.sheet!==index)continue
     const ref=area(source.ref,move)
     if(ref)next[key]={...source,ref};else if(key==='label')delete next.label;else lost=true
    }
    return next
   })
   return lost?[]:[{...chart,range:own,...(series?{series}:{})}]
  })
  set(i,'chart',charts[0]??null);set(i,'extraCharts',charts.slice(1))
  // Reports and pivot tables remember the headings they were made from, so their width cannot change.
  const keep=(ref:string)=>{
   const old=limits(ref),next=move(old)
   if(!next||next[2]-next[0]!==old[2]-old[0]||next[1]===next[3])fail('#SUMMARY!')
   return write(next)
  }
  if(other.pivot?.source===index)set(i,'pivot',{...other.pivot,range:keep(other.pivot.range)})
  if(i!==index)return
  if(other.query)set(i,'query',{...other.query,range:keep(other.query.range)})
  if(other.views?.length)set(i,'views',other.views.map(v=>({...v,range:keep(v.range)})))
 })
 return plan
}
export function resizePlan(book:Sheet[],index:number,vertical:boolean,at:number,count:number):Plan{
 const s=book[index],last=at-count-1,move=shifting(vertical,at,count)
 if(count<0)for(const [id,style] of s.styles)if(style.locked){const n=point(id)[vertical?1:0];if(n>=at&&n<=last)fail('#LOCKED!')}
 const plan=relocate(book,index,move,(x,y)=>{
  const n=vertical?y:x
  if(count<0&&n>=at&&n<=last)return null
  const to=n>=at?n+count:n
  return vertical?[x,to]:[to,y]
 })
 // New rows look like the one above, and new columns like the one on the left.
 if(count>0&&at>1)for(const [id,style] of s.styles){
  const [x,y]=point(id)
  if((vertical?y:x)!==at-1)continue
  const {note:_n,visual:_v,scope:_s,locked:_l,...look}=style
  if(Object.keys(look).length)for(let i=0;i<count;i++){
   const to=vertical?column(x)+(at+i):column(at+i)+y,known=plan.formats.find(f=>f[0]===to)
   if(known)known[2]=look;else plan.formats.push([to,s.styles.get(to)||{},look])
  }
 }
 const key=vertical?'heights' as const:'widths' as const,sizes=s[key]||{}
 const after=Object.fromEntries(Object.entries(sizes).flatMap(([i,v])=>count<0&&+i>=at&&+i<=last?[]:[[+i>=at?+i+count:+i,v]]))
 if(count>0&&sizes[at-1])for(let i=0;i<count;i++)after[at+i]=sizes[at-1]
 if(JSON.stringify(sizes)!==JSON.stringify(after))plan.metadata.push([key,s[key],after,index])
 return plan
}
/** Moves one area of a sheet to another place, as cutting and pasting does. */
export function movePlan(book:Sheet[],index:number,from:Bounds,dx:number,dy:number):Plan{
 const [l,t,r,b]=from,inside=(x:number,y:number)=>x>=l&&x<=r&&y>=t&&y<=b
 if(l+dx<1||t+dy<1||r+dx>cols||b+dy>rows)fail('#REF!')
 const covered=(x:number,y:number)=>inside(x-dx,y-dy)
 for(const [id,style] of book[index].styles)if(style.locked){const [x,y]=point(id);if(inside(x,y)||covered(x,y))fail('#LOCKED!')}
 return relocate(book,index,
  a=>inside(a[0],a[1])&&inside(a[2],a[3])?[a[0]+dx,a[1]+dy,a[2]+dx,a[3]+dy]:a,
  (x,y)=>inside(x,y)?[x+dx,y+dy]:covered(x,y)?null:[x,y])
}
