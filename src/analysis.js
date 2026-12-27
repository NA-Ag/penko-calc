import {Grid,link,point} from './engine.js'
import {limits} from './language.js'

const fail=code=>{throw Error(code)}
export function model(sheets,active,input,output){
 point(input);point(output)
 const copies=sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.grid.cells)}))
 link(copies)
 const grid=copies[active].grid
 if(grid.cells.get(input)?.startsWith('=')||typeof grid.value(input)!=='number'||!grid.cells.get(output)?.startsWith('='))fail('#INPUT!')
 return x=>{
  if(!Number.isFinite(x))fail('#NUM!')
  grid.set(input,String(x))
  const result=grid.value(output)
  if(typeof result!=='number'||!Number.isFinite(result))fail('#VALUE!')
  return result
 }
}
export function seek(evaluate,target,lo,hi){
 if(![target,lo,hi].every(Number.isFinite)||lo>=hi)fail('#BOUNDS!')
 const tolerance=Math.max(1e-9,Math.abs(target)*1e-10)
 let a=evaluate(lo)-target,b=evaluate(hi)-target
 if(Math.abs(a)<=tolerance&&Math.abs(b)<=tolerance)fail('#BOUNDS!')
 if(Math.abs(a)<=tolerance)return lo
 if(Math.abs(b)<=tolerance)return hi
 if(Math.sign(a)===Math.sign(b))fail('#BOUNDS!')
 for(let i=0;i<80;i++){
  const x=lo/2+hi/2,d=evaluate(x)-target
  if(Math.abs(d)<=tolerance)return x
  if(Math.sign(d)===Math.sign(a))lo=x
  else hi=x
 }
 fail('#CONVERGENCE!')
}
export function recipe(q){
 const [l,t,r,b]=limits(q.range)
 if(t===b||!Array.isArray(q.headers)||q.headers.length!==r-l+1||!q.headers.every(h=>typeof h==='string')||
 !Array.isArray(q.steps)||q.steps.length>32||q.steps.some(s=>!Number.isInteger(s.index)||s.index<0||s.index>r-l||
 !['trim','upper','lower','contains','equal','min','max','unique','asc','desc','filled','down','up','blank','number','rename','split'].includes(s.op)||typeof s.arg!=='string'||s.arg.length>500))fail('#QUERY!')
 return {range:q.range,headers:q.headers,steps:q.steps.map(({op,index,arg})=>({op,index,arg}))}
}
export function transform(data,q){
 recipe(q)
 if(JSON.stringify(data[0].map(String))!==JSON.stringify(q.headers))fail('#HEADER!')
 const headers=data[0].slice()
 let rows=data.slice(1).map(row=>row.slice())
 for(const {op,index:i,arg} of q.steps){
  const needle=arg.toLowerCase()
  if(['min','max'].includes(op)&&(!arg.trim()||!Number.isFinite(+arg)))fail('#VALUE!')
  if(op==='rename'){
   if(!arg.trim()||headers.some((v,j)=>j!==i&&String(v).toLowerCase()===arg.trim().toLowerCase()))fail('#HEADER!')
   headers[i]=arg.trim()
  }else if(op==='split'){
   if(!arg||headers.length>=16384||(rows.length+1)*(headers.length+1)>100000)fail('#LIMIT!')
   let name=String(headers[i])+' 2'
   while(headers.includes(name))name+=' 2'
   headers.push(name)
   for(const row of rows){
    const pos=typeof row[i]==='string'?row[i].indexOf(arg):-1
    row.push(pos<0?'':row[i].slice(pos+arg.length))
    if(pos>=0)row[i]=row[i].slice(0,pos)
   }
  }else if(op==='number'){
   for(const row of rows){
    const v=row[i]
    if(v===''||Number.isFinite(v))continue
    if(typeof v!=='string'||!/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(v.trim())||!Number.isFinite(+v)||v.replace(/\D/g,'').length>15)fail('#VALUE!')
    row[i]=+v
   }
  }else if(op==='down'||op==='up'||op==='blank'){
   let last=op==='blank'?arg:''
   for(let n=0;n<rows.length;n++){
    const row=rows[op==='up'?rows.length-1-n:n]
    if(row[i]==='')row[i]=last
    else if(op!=='blank')last=row[i]
   }
  }else if(op==='asc'||op==='desc'){
   const dir=op==='asc'?1:-1
   const order=new Intl.Collator(undefined,{numeric:true})
   rows.sort((a,b)=>dir*(typeof a[i]==='number'&&typeof b[i]==='number'?a[i]-b[i]:order.compare(String(a[i]),String(b[i]))))
  }else if(op==='unique'){
   const seen=new Set()
   rows=rows.filter(row=>!seen.has(row[i])&&seen.add(row[i]))
  }else if(op==='trim'||op==='upper'||op==='lower'){
   for(const row of rows)if(typeof row[i]==='string')row[i]=op==='trim'?row[i].trim().replace(/\s+/g,' '):op==='upper'?row[i].toUpperCase():row[i].toLowerCase()
  }else rows=rows.filter(row=>{
   const v=row[i]
   if(op==='filled')return v!==''
   if(op==='equal')return String(v).toLowerCase()===needle
   if(op==='contains')return String(v).toLowerCase().includes(needle)
   return typeof v==='number'&&(op==='min'?v>=+arg:v<=+arg)
  })
 }
 return [headers,...rows]
}
export function dashboard(data,group,measure,filter,value){
 const groups=new Map()
 let count=0,sum=0
 for(const row of data.slice(1)){
  if(filter>=0&&row[filter]!==value)continue
  const n=row[measure]
  if(typeof n!=='number')continue
  count++;sum+=n
  const k=row[group],entry=groups.get(k)||[k,0,0]
  entry[1]++;entry[2]+=n;groups.set(k,entry)
 }
 return {sum,count,rows:[...groups.values()]}
}
export function changes(before,after){
 const old=new Map(before.map(s=>[s.name,s.grid.cells])),now=new Map(after.map(s=>[s.name,s.grid.cells]))
 const out=[]
 for(const name of new Set([...old.keys(),...now.keys()])){
  const a=old.get(name),b=now.get(name)
  if(!a||!b)out.push([name,'',a?name:'',b?name:''])
  for(const key of new Set([...(a?.keys()||[]),...(b?.keys()||[])])){
   const v=a?.get(key)??'',w=b?.get(key)??''
   if(v!==w)out.push([name,key,v,w])
   if(out.length>100000)fail('#LIMIT!')
  }
 }
 return out
}

export function distribution(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length
 if(!n)return null
 let mean=0,m2=0
 a.forEach((v,i)=>{
  const d=v-mean
  mean+=d/(i+1)
  m2+=d*(v-mean)
 })
 const quantile=q=>{
  const k=(n-1)*q,i=Math.floor(k)
  return a[i]+(k-i)*(a[Math.ceil(k)]-a[i])
 }
 const q1=quantile(.25),q3=quantile(.75),margin=1.5*(q3-q1)
 const count=a[0]===a[n-1]?1:Math.min(12,Math.ceil(Math.sqrt(n)))
 const step=(a[n-1]-a[0])/count
 if(![mean,m2,step].every(Number.isFinite))throw Error('#NUM!')
 const bins=Array.from({length:count},(_,i)=>[a[0]+step*i,0])
 for(const v of a)bins[step?Math.min(count-1,Math.floor((v-a[0])/step)):0][1]++
 return {bins,stats:[n,values.length-n,a[0],q1,quantile(.5),mean,q3,a[n-1],n>1?Math.sqrt(m2/(n-1)):'',a.filter(v=>v<q1-margin||v>q3+margin).length]}
}

export function trend(data){
 const points=data.filter(r=>Number.isFinite(r[0])&&Number.isFinite(r.at(-1))).map(r=>[r[0],r.at(-1)])
 if(!points.length)return null
 let x=0,y=0,xx=0,yy=0,xy=0,left=Infinity,right=-Infinity,low=Infinity,high=-Infinity
 points.forEach(([a,b],i)=>{
  left=Math.min(left,a);right=Math.max(right,a);low=Math.min(low,b);high=Math.max(high,b)
  const dx=a-x,dy=b-y
  x+=dx/(i+1);y+=dy/(i+1)
  xx+=dx*(a-x);yy+=dy*(b-y);xy+=dx*(b-y)
 })
 const slope=xx?xy/xx:null
 return {points,left,right,low,high,slope,intercept:xx?y-slope*x:null,r2:xx&&yy?Math.min(1,(xy/Math.sqrt(xx)/Math.sqrt(yy))**2):null}
}


export function joinSpec(spec){
 const {left,right,mode,fold}=spec
 for(const side of [left,right]){
  if(!side||!Number.isInteger(side.sheet)||side.sheet<0||side.sheet>=256||typeof side.table!=='string'||typeof side.heading!=='string')fail('#REF!')
 }
 if(!['left','inner','anti','full','append'].includes(mode))fail('#VALUE!')
 return {left,right,mode,fold:!!fold,...(spec.cleanup?{cleanup:recipe(spec.cleanup)}:{})}
}
export function joinTables(a,b,spec){
 const {left,right,mode,fold}=joinSpec(spec)
 const index=(headers,name)=>{
  const h=headers.map(String)
  if(!h.includes(name)||new Set(h).size!==h.length||h.some(v=>!v.trim()))fail('#HEADER!')
  return h.indexOf(name)
 }
 const i=index(a[0],left.heading),j=index(b[0],right.heading)
 if(mode==='append'){
  const names=a[0].map(String),positions=new Map(b[0].map((v,i)=>[String(v),i]))
  if(names.length!==positions.size||names.some(h=>!positions.has(h)))fail('#HEADER!')
  if((a.length+b.length-1)*names.length>100000)fail('#LIMIT!')
  const order=names.map(h=>positions.get(h))
  return {rows:[...a.map(r=>r.slice()),...b.slice(1).map(r=>order.map(c=>r[c]))],missing:0,multiple:0}
 }
 const key=v=>fold&&typeof v==='string'?v.trim().toLowerCase():v
 const groups=new Map(),used=new Set(),matchedKeys=new Set()
 for(const row of b.slice(1)){
  const v=key(row[j])
  if(v==='')continue
  if(!groups.has(v))groups.set(v,[])
  groups.get(v).push(row)
 }
 const headers=a[0].map(String),seen=new Set(headers)
 if(mode!=='anti')for(const label of b[0]){
  const base=right.table+'.'+label
  let name=base,n=2
  while(seen.has(name))name=base+' '+n++
  seen.add(name);headers.push(name)
 }
 const rows=[headers]
 const put=(x,y)=>{
  if(headers.length>16384||(rows.length+1)*headers.length>100000)fail('#LIMIT!')
  rows.push(mode==='anti'?x.slice():[...x,...y])
 }
 let missing=0,multiple=0
 const blank=Array(b[0].length).fill('')
 for(const row of a.slice(1)){
  const matches=groups.get(key(row[i]))
  if(!matches){missing++;if(mode!=='inner')put(row,blank);continue}
  matchedKeys.add(key(row[i]))
  if(matches.length>1)multiple++
  if(mode!=='anti')for(const match of matches){put(row,match);used.add(match)}
 }
 if(mode==='full'){
  const empty=Array(a[0].length).fill('')
  for(const row of b.slice(1))if(!used.has(row))put(empty,row)
 }
 const profile=(data,col)=>{
  const seen=new Set()
  let blanks=0,duplicates=0
  for(const row of data.slice(1)){
   const k=key(row[col])
   if(k==='')blanks++
   else if(seen.has(k))duplicates++
   else seen.add(k)
  }
  return {blanks,duplicates,distinct:seen.size}
 }
 return {rows,missing,multiple,profiles:[profile(a,i),profile(b,j)],unmatchedRight:b.slice(1).filter(r=>!matchedKeys.has(key(r[j]))).length}
}
export function filterRecords(data,rules,any=false){
 const predicates=rules.map(({index,op,arg})=>{
  const q=arg.toLowerCase()
  if(['gt','ge','lt','le'].includes(op)&&(!arg.trim()||!Number.isFinite(+arg)))fail('#VALUE!')
  return row=>{
   const v=row[index],s=String(v).toLowerCase()
   switch(op){
    case 'empty':return v===''
    case 'filled':return v!==''
    case 'eq':return s===q
    case 'ne':return s!==q
    case 'prefix':return s.startsWith(q)
    case 'suffix':return s.endsWith(q)
    case 'contains':return s.includes(q)
    case 'excludes':return !s.includes(q)
    case 'gt':return Number.isFinite(v)&&v>+arg
    case 'ge':return Number.isFinite(v)&&v>=+arg
    case 'lt':return Number.isFinite(v)&&v<+arg
    case 'le':return Number.isFinite(v)&&v<=+arg
    default:fail('#VALUE!')
   }
  }
 })
 return data.filter((row,i)=>!i||!rules.length||predicates[any?'some':'every'](test=>test(row)))
}
export function previewFormula(sheets,active,id,formula){
 const book=sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.grid.cells)}))
 const g=book[active].grid
 g.set(id,formula)
 link(book)
 g.trace={id,steps:[]}
 const value=g.show(id)
 return {value,steps:g.trace.steps,refs:[...g.refs.get(id)||[]],size:[...g.spills.values()].filter(item=>item.root===id&&!item.error).length}
}


export function flowSpec({nodes,edges}){
 if(!Array.isArray(nodes)||!nodes.length||nodes.length>12||!Array.isArray(edges)||edges.length>=nodes.length)fail('#FLOW!')
 const index=n=>Number.isInteger(n)&&n>=0&&n<nodes.length
 const text=s=>typeof s==='string'&&s.trim()&&s.length<=32767
 const seen=new Set(),parents=new Map()
 for(const n of nodes){
  if(!n||!Number.isInteger(n.sheet)||n.sheet<0||n.sheet>=256||!text(n.table)||seen.has(n.sheet+':'+n.table)||
   ![n.x,n.y].every(v=>Number.isInteger(v)&&v>=0&&v<=5000))fail('#FLOW!')
  seen.add(n.sheet+':'+n.table)
 }
 for(const e of edges){
  if(!e||!index(e.from)||!index(e.to)||!text(e.key)||!text(e.target)||parents.has(e.to)||!['left','inner'].includes(e.mode)||typeof e.fold!=='boolean')fail('#FLOW!')
  parents.set(e.to,e.from)
  for(let i=e.from;i!==undefined;i=parents.get(i))if(i===e.to)fail('#FLOW!')
 }
 return {nodes,edges}
}
export function runFlow(flow,read){
 const {nodes,edges}=flowSpec(flow)
 if(nodes.length<2||edges.length!==nodes.length-1)fail('#DISCONNECTED!')
 const root=nodes.findIndex((_,i)=>!edges.some(e=>e.to===i))
 let rows=read(nodes[root])
 const offsets=new Map([[root,0]]),tables=new Map([[root,rows[0].map(String)]]),checks=[]
 while(offsets.size<nodes.length){
  const edge=edges.find(e=>offsets.has(e.from)&&!offsets.has(e.to))
  const {from,to,key,target,mode,fold}=edge
  const i=tables.get(from).indexOf(key)
  if(i<0)fail('#HEADER!')
  const right=read(nodes[to])
  const leftKey=String(rows[0][offsets.get(from)+i])
  const result=joinTables(rows,right,{left:{...nodes[from],heading:leftKey},right:{...nodes[to],heading:target},mode,fold})
  offsets.set(to,rows[0].length)
  tables.set(to,right[0].map(String))
  checks.push({edge,missing:result.missing,multiple:result.multiple,unmatchedRight:result.unmatchedRight,profiles:result.profiles,input:rows.length-1,output:result.rows.length-1})
  rows=result.rows
 }
 return {rows,checks,root}
}

