import {limits,type Bounds} from './language'
import {distribution,trend} from './analysis'
import {isNumber,type Row,type Rows,type Value} from './types'

export type Aggregation='sum'|'mean'|'count'|'distinct'|'min'|'max'|'ratio'
export const aggregations:Aggregation[]=['sum','mean','count','distinct','min','max','ratio']
export interface Filter{i:number;value:Value}
export type TileKind='k0'|'k1'|'k2'|'k3'|'chart0'|'chart1'|'note'|'table'|'map'|'heat'|'flow'|'funnel'|'forecast'
/** A tile on the 12-column dashboard. */
export interface Tile{kind:TileKind;x:number;y:number;w:number;h:number;text?:string}
/** A saved interactive report. */
export interface View{
 name:string;table:string;range:string;headers:string[]
 dims:[number,number];measure:number;denominator:number;op:Aggregation;shift:number
 filters:Filter[];baseline?:Filter[]|null;layout?:number|null;palette?:number|null;period?:number|null;board?:Tile[]|null
}
export function validateView(v:View):View{
 const [l,t,r,b]=limits(v.range)
 const width=r-l+1
 const col=(i:number)=>Number.isInteger(i)&&i>=0&&i<width
 const text=(x:unknown)=>typeof x==='string'&&x.length<=32767
 if(v.period!=null&&!col(v.period))throw Error("#REPORT!")
 if(v.palette!=null&&![0,1,2].includes(v.palette))throw Error("#REPORT!")
 if(v.board!=null&&!validBoard(v.board))throw Error("#REPORT!")
 const validFilters=(list:Filter[])=>Array.isArray(list)&&list.length<=16&&list.every(f=>f&&col(f.i)&&(text(f.value)||Number.isFinite(f.value)||typeof f.value==='boolean'))
 if(v.layout!=null&&![0,1,2,3].includes(v.layout)||t===b||width<2||!text(v.name)||v.name.length>80||!text(v.table)||!Array.isArray(v.headers)||v.headers.length!==width||
   !v.headers.every(text)||!col(v.measure)||!col(v.denominator)||!aggregations.includes(v.op)||
   !Array.isArray(v.dims)||v.dims.length!==2||!v.dims.every(col)||v.dims[0]===v.dims[1]||
   !validFilters(v.filters)||v.baseline!=null&&!validFilters(v.baseline)||
   !Number.isFinite(v.shift)||Math.abs(v.shift)>10000)throw Error('#REPORT!')
 return v
}
export function validateViews(items:View[]=[]):View[]{
 if(!Array.isArray(items)||items.length>16)throw Error('#REPORT!')
 return items.map(validateView)
}
interface Group{n:number;total:number;base:number;low:number;high:number;unique:Set<Value>|null}
export interface Bar{key:Value;value:number|null;n:number}
/** Filters, groups and totals a table for a report. */
export function insights(data:Rows,view:View){
 const {measure:m,op,filters,dims,denominator:d,shift,headers}=validateView(view)
 if(data[0].length!==headers.length||headers.some((h,j)=>h!==String(data[0][j])))throw Error('#HEADER!')
 const allowed=new Map<number,Set<Value>>()
 for(const f of filters){
  if(!allowed.has(f.i))allowed.set(f.i,new Set())
  allowed.get(f.i)!.add(f.value)
 }
 const group=():Group=>({n:0,total:0,base:0,low:Infinity,high:-Infinity,unique:op==='distinct'?new Set():null})
 function include(g:Group,row:Row){
  const v=row[m],other=row[d]
  if(op==='count'||op==='distinct'){
   if(v==='')return
   g.n++;g.unique?.add(v);return
  }
  if(!isNumber(v)||op==='ratio'&&!isNumber(other))return
  g.n++;g.total+=v;g.low=Math.min(g.low,v);g.high=Math.max(g.high,v)
  if(op==='ratio')g.base+=other as number
 }
 const metric=(g:Group):number|null=>{
  if(op==='count')return g.n
  if(op==='distinct')return g.unique!.size
  if(!g.n)return null
  return op==='ratio'?g.base?g.total/g.base:null:op==='mean'?g.total/g.n:op==='max'?g.high:op==='min'?g.low:g.total
 }
 const maps:Map<Value,Group>[]=[new Map(),new Map()],selected:number[]=[],overall=group(),all=group()
 for(let index=1;index<data.length;index++){
  const row=data[index]
  include(all,row)
  let missed=-1
  for(const [i,values] of allowed)if(!values.has(row[i])){
   if(missed!==-1){missed=-2;break}
   missed=i
  }
  if(missed===-1){selected.push(index);include(overall,row)}
  for(let j=0;j<2;j++){
   const dim=dims[j],key=row[dim],map=maps[j]
   if(missed!==-1&&missed!==dim)continue
   if(!map.has(key))map.set(key,group())
   include(map.get(key)!,row)
  }
 }
 const groups=maps.map(map=>Array.from(map,([key,g]):Bar=>({key,value:metric(g),n:g.n})).sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)))
 const value=metric(overall),base=metric(all)
 const projected=value==null?null:value*(1+shift/100)
 if([base,value,projected].some(x=>x!==null&&!Number.isFinite(x)))throw Error('#NUM!')
 const flags=new Set<number>()
 let bounds:[number,number]|null=null
 if(!['ratio','distinct','count'].includes(op)){
  const stats=distribution(selected.map(i=>data[i][m]))?.stats
  if(stats&&+stats[0]>=4){
   const q1=+stats[3],q3=+stats[6],margin=1.5*(q3-q1)
   bounds=[q1-margin,q3+margin]
   for(const i of selected){
    const n=data[i][m]
    if(isNumber(n)&&(n<bounds[0]||n>bounds[1]))flags.add(i)
   }
  }
 }
 function breakdown(axis:number,second?:number){
  const rows=new Map<Value,Map<Value|null,Group>>()
  for(const i of selected){
   const row=data[i],a=row[axis],b=second==null?null:row[second]
   if(!rows.has(a))rows.set(a,new Map())
   const cells=rows.get(a)!
   if(!cells.has(b))cells.set(b,group())
   include(cells.get(b)!,row)
  }
  return new Map([...rows].map(([key,cells])=>[key,new Map([...cells].map(([k,g])=>[k,metric(g)]))]))
 }
 return {groups,selected,value,base,projected,flags,bounds,included:overall.n,breakdown}
}

export type Insights=ReturnType<typeof insights>
/** Each group beside its value under the pinned baseline, largest changes first. */
export function compareSelections(current:Insights,baseline:Insights,view:View,filters:Filter[]):[Value,number|null,number|null,number|null][]{
 const map=(info:Insights,rules:Filter[])=>{
  const selected=new Set(rules.filter(f=>f.i===view.dims[0]).map(f=>f.value))
  return new Map(info.groups[0].filter(g=>!selected.size||selected.has(g.key)).map(g=>[g.key,g.value]))
 }
 const now=map(current,view.filters),then=map(baseline,filters)
 const empty=['sum','count','distinct'].includes(view.op)?0:null
 return [...new Set([...now.keys(),...then.keys()])].map(key=>{
  const a=then.has(key)?then.get(key)!:empty,b=now.has(key)?now.get(key)!:empty
  return [key,a,b,a===null||b===null?null:b-a] as [Value,number|null,number|null,number|null]
 }).sort((a,b)=>Math.abs(b[3]??0)-Math.abs(a[3]??0))
}

// Grow only through occupied neighbouring rows and columns. Explicit selections win.
export function reportRegion(x:number,y:number,filled:(x:number,y:number)=>boolean):Bounds|null{
 let l=x,r=x,a=y,b=y
 if(!filled(x,y))return null
 let prevL=l,prevR=r,prevA=a,prevB=b,first=true
 for(;;){
  const row=(j:number)=>{for(let i=l;i<=r;i++){
   if(!first&&j>=prevA-1&&j<=prevB+1&&i===prevL){i=prevR;continue}
   if(filled(i,j))return true
  }}
  const col=(i:number)=>{for(let j=a;j<=b;j++){
   if(!first&&i>=prevL-1&&i<=prevR+1&&j===prevA){j=prevB;continue}
   if(filled(i,j))return true
  }}
  const left=l>1&&col(l-1),right=r<16384&&col(r+1)
  const up=a>1&&row(a-1),down=b<1048576&&row(b+1)
  if(!left&&!right&&!up&&!down)break
  prevL=l;prevR=r;prevA=a;prevB=b;first=false
  if(left)l--
  if(right)r++
  if(up)a--
  if(down)b++
  if((r-l+1)*(b-a+1)>100000)throw Error('#LIMIT!')
 }
 return [l,a,r,b]
}

export type Idea=Pick<View,'op'|'measure'|'dims'|'denominator'>
/** Questions worth asking of a table, judged by its headings and contents. */
export function reportSuggestions(data:Rows):Idea[]{
 const titles=data[0].map(h=>String(h).trim().toLowerCase())
 const numeric:number[]=[],categories:{i:number;rank:number}[]=[]
 titles.forEach((title,i)=>{
  const values=new Set<Value>()
  let n=0,filled=0
  for(let j=1;j<data.length;j++){
   const v=data[j][i]
   if(v===''||v==null)continue
   filled++;if(Number.isFinite(v))n++
   values.add(v)
  }
  if(!filled)return
  const label=/^(id|code|código|year|año|month|mes|date|fecha|zip|cp|sku)$/.test(title)
  if(n===filled&&!label)numeric.push(i)
  else categories.push({i,rank:label&&n===filled&&values.size===filled?Infinity:values.size===1?100001:values.size})
 })
 const dims=categories.sort((a,b)=>a.rank-b.rank).map(o=>o.i)
 const sales=numeric.find(i=>/^(sales|ventas|revenue|ingresos)$/.test(titles[i]))
 const profit=numeric.find(i=>/^(profit|ganancia|beneficio|utilidad)$/.test(titles[i]))
 const main=sales??numeric.find(i=>/^(amount|importe|total)$/.test(titles[i]))??numeric[0]
 const ideas:Idea[]=[]
 function add(op:Aggregation,measure:number,dimension:number,denominator=measure){
  const other=[...dims,...titles.keys()].find(i=>i!==dimension&&i!==measure)??measure
  ideas.push({op,measure,dims:[dimension,other],denominator})
 }
 const dim=dims.find(i=>i!==main)??titles.findIndex((_,i)=>i!==main)
 if(main!=null){
  add('sum',main,dim)
  add('mean',main,dims[1]??dim)
  if(sales!=null&&profit!=null)add('ratio',profit,dim,sales)
 }
 const id=titles.findIndex((_,i)=>i!==dim&&data.slice(1).every(row=>row[i]!==''&&row[i]!=null))
 if(id>=0)add('count',id,dim)
 return ideas
}

function overlaps(a:Tile,b:Tile){
 return a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h
}
export function boardLayout(layout=0):Tile[]{
 const w=[6,7,5,12][layout]
 return [...([0,1,2,3] as const).map((i):Tile=>({kind:`k${i}`,x:i*3,y:0,w:3,h:2})),
  {kind:'chart0',x:0,y:2,w,h:5},
  {kind:'chart1',x:w===12?0:w,y:w===12?7:2,w:w===12?12:12-w,h:5}]
}
/** Moves or resizes a tile and pushes the ones it covers down. */
export function arrangeBoard(board:Tile[],index:number,patch:Partial<Tile>):Tile[]{
 const next=board.map(b=>({...b}))
 const target=Object.assign(next[index],patch)
 const placed=[target]
 for(const item of next.filter(b=>b!==target).sort((a,b)=>a.y-b.y)){
  for(;;){
   const hits=placed.filter(b=>overlaps(b,item))
   if(!hits.length)break
   item.y=Math.max(...hits.map(b=>b.y+b.h))
  }
  placed.push(item)
 }
 return next.some(b=>b.y+b.h>120)?board:next
}
function validBoard(board:Tile[]){
 const int=Number.isInteger
 return Array.isArray(board)&&board.length>0&&board.length<=18&&board.every((b,i)=>
  b&&['k0','k1','k2','k3','chart0','chart1','note','table','map','heat','flow','funnel','forecast'].includes(b.kind)&&
  [b.x,b.y,b.w,b.h].every(int)&&b.x>=0&&b.y>=0&&b.w>=2&&b.h>=2&&b.h<=12&&b.x+b.w<=12&&b.y+b.h<=120&&
  (b.kind!=='note'||typeof b.text==='string'&&b.text.length<=1500)&&
  !board.slice(0,i).some(a=>overlaps(a,b)))
}


export function dashboardTemplate(type:number){
 const board=boardLayout().slice(0,4)
 const tile=(kind:TileKind,x:number,y:number,w:number,h:number)=>board.push({kind,x,y,w,h})
 if(type===0){
  tile('heat',0,2,8,6);tile('chart0',8,2,4,6)
  tile('table',0,8,12,5)
 }else if(type===1){
  tile('flow',0,2,7,6);tile('funnel',7,2,5,6)
  tile('chart1',0,8,12,4)
 }else{
  tile('forecast',0,2,12,6)
  tile('chart0',0,8,6,5);tile('chart1',6,8,6,5)
 }
 return board
}

/** Continues an evenly spaced series by one step along its line of best fit. */
export function nextPeriod(series:[Value,number|null][],dates=false){
 if(series.length<3)return null
 const points:[number,number][]=[]
 for(const [key,value] of series){
  let x:Value=key
  if(!isNumber(value))return null
  if(dates){
   let d
   if(isNumber(key)&&key>=61&&key<2958466)d=new Date(Date.UTC(1899,11,30)+Math.floor(key)*86400000)
   else if(typeof key==='string'&&/^\d{4}-\d\d(-\d\d)?$/.test(key)){
    d=new Date(key+'T00:00:00Z')
    if(!Number.isFinite(+d)||!d.toISOString().startsWith(key))return null
   }else return null
   x=d.getUTCFullYear()*12+d.getUTCMonth()
  }
  if(!isNumber(x))return null
  points.push([x,value])
 }
 points.sort((a,b)=>a[0]-b[0])
 const step=points[1][0]-points[0][0]
 if(step<=0||points.slice(1).some(([x],i)=>Math.abs(x-points[i][0]-step)>step*1e-7))return null
 const fit=trend(points)!,next=fit.right+step
 if(fit.slope==null)return null
 const estimate=fit.slope*next+fit.intercept!
 if(!Number.isFinite(estimate)||!Number.isFinite(next))return null
 const label=(x:number)=>dates?Math.floor(x/12)+'-'+String(x%12+1).padStart(2,'0'):String(+x.toPrecision(12))
 return {points:points.map(([x,y])=>[label(x),y]),label:label(next),estimate,r2:fit.r2}
}

