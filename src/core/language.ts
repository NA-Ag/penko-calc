import {Grid,area,column,expression,functions,link,point,type Vars} from './engine'
import {fail,isNumber,type CellStyle,type GridSheet,type NumberFormat,type Row,type Rows,type Styles,type Tables,type Value} from './types'
import type {Chart} from './charts'

export const commands=['REPORT','BRANCH','TRIM','UPPER','LOWER','FILLED','KEEP','CALC','ASC','DESC','OUTPUT','DEF','LET','SET','FORMULA','FOR','FOR EACH','IF','ELSE','END','CHECK','CLEAR','BOLD','COLOR','FILL','SORT','UNIQUE','FORMAT','CHART']
interface Place{line:number;col:number}
export interface Statement extends Place{op:string;args:string[];body:Statement[];other?:Statement[]}
/** Turns Penko Script text into a list of statements. Nothing runs here. */
export function parse(source:string):Statement[]{
 if(source.length>32767)fail('#LIMIT!')
 const root:Statement[]=[],stack:{body:Statement[];node?:Statement}[]=[{body:root}]
 for(const [n,line] of source.split('\n').entries()){
  const text=line.trim()
  if(!text||text.startsWith('//'))continue
  const here=stack.at(-1)!,loc={line:n+1,col:line.indexOf(text)+1}
  function error():never{throw Object.assign(Error('#SYNTAX!'),loc)}
  if(/^END$/i.test(text)){if(stack.length===1)error();stack.pop();continue}
  if(/^ELSE$/i.test(text)){
   if(!here.node||here.node.op!=='IF'||here.node.other)error()
   here.body=here.node.other=[];continue
  }
  const patterns:[string,RegExp][]=[
   ['DEF',/^DEF\s+([a-z]+)\s*\(([a-z,\s]*)\)\s*=\s*(.+)$/i],
   ['FOR',/^FOR\s+([a-z]+)\s*=\s*(\d+)\s+TO\s+(\d+)$/i],
   ['EACH',/^FOR\s+EACH\s+([a-z]+)\s+IN\s+TABLE\s+"([^"]+)"$/i],
   ['IF',/^IF\s+(.+)$/i],['CHECK',/^CHECK\s+(.+)$/i],
   ['ASSIGN',/^(SET|FORMULA|LET)\s+([^\s=]+)\s*=\s*(.+)$/i],
   ['EDIT',/^(CLEAR|BOLD|COLOR|FILL|SORT|UNIQUE|FORMAT|CHART)\s+(\S+)(?:\s+(\S+))?$/i]
  ]
  let node:Statement|undefined
  for(const [kind,pattern] of patterns){
   const match=pattern.exec(text)
   if(!match)continue
   const args=match.slice(1)
   const op=['ASSIGN','EDIT'].includes(kind)?args.shift()!.toUpperCase():kind
   node={op,args,body:[],...loc}
   break
  }
  if(!node)error()
  here.body.push(node)
  if(['IF','FOR','EACH'].includes(node.op)){
   if(stack.length>16)error()
   stack.push({body:node.body,node})
  }
 }
 if(stack.length>1)throw Object.assign(Error('#END!'),stack.at(-1)!.node)
 return root
}
export const palette:Record<string,string>={RED:'#bb3045',GREEN:'#087257',BLUE:'#245db7',GOLD:'#e9b241',WHITE:'#ffffff',BLACK:'#172838',MINT:'#cef4e5',ROSE:'#ffdde3'}
export type Bounds=[number,number,number,number]
export function bounds(a:string,b=a):Bounds{
 const [x,y]=point(a),[u,v]=point(b)
 return [Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)]
}
/** The left, top, right and bottom of a range such as A1:C9. */
export function limits(range:string):Bounds{
 const parts=range.split(':')
 if(parts.length>2)fail('#REF!')
 const [l,t,r,b]=bounds(parts[0],parts[1])
 if((r-l+1)*(b-t+1)>100000)fail('#LIMIT!')
 return [l,t,r,b]
}
export function tableMap(grid:Grid,range:string){
 const [l,t,r,b]=limits(range),heads=new Map<string,string>()
 for(let c=l;c<=r;c++){
  const label=String(grid.value(column(c)+t)).trim().replace(/\s+/g,'').toUpperCase()
  if(!label||heads.has(label))fail('#HEADER!')
  heads.set(label,column(c))
 }
 return {heads,t,b}
}
/** Moves the relative references of a formula, as copying it to another cell does. */
export function shift(raw:string,dx:number,dy:number){
 if(!raw.startsWith('='))return raw
 const move=(fixed:string|undefined,n:number,by:number,limit:number)=>{
  const v=fixed?n:n+by
  if(v<1||v>limit)fail('#REF!')
  return v
 }
 return raw.replace(/\[[^\]]+\]|"(?:""|[^"])*"|'(?:''|[^'])*'!|\b[A-Za-z_]\w*!|(?<![\w.$:])(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\w(!.:])|(?<![\w.$:])(\$?)([1-9]\d*):(\$?)([1-9]\d*)(?![\w(!.:])|(?<![\w.])(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)(?![\w(])/g,(all:string,...m:(string|undefined)[])=>{
  if(m[1])return m[0]+column(move(m[0],point(m[1].toUpperCase()+1)[0],dx,16384))+':'+m[2]+column(move(m[2],point(m[3]!.toUpperCase()+1)[0],dx,16384))
  if(m[5])return m[4]!+move(m[4],+m[5],dy,1048576)+':'+m[6]+move(m[6],+m[7]!,dy,1048576)
  if(!m[9])return all
  const [x,y]=point(m[9].toUpperCase()+m[11])
  return m[8]+column(move(m[8],x,dx,16384))+m[10]+move(m[10],y,dy,1048576)
 })
}
export interface Options{
 tables?:Tables;styles?:Styles;trace?:boolean
 /** Receives the private copy the script works on, so its cells can be watched. */
 inspect?:(grid:Grid)=>void
}
export interface Trace{line:number;vars:Vars;writes:number;last:string[];steps:number}
export interface Outcome{
 writes:Map<string,string>;styles:Styles;results:Map<string,Value>;steps:number;profile:Map<number,number>
 chart?:{range:string;type:Chart['type']}|null
 report?:Rows;output?:string;counts?:number[]
}
export type Run=Generator<Trace,Outcome,void>
/** Where a script stopped. */
export interface ScriptError extends Error{line?:number;col?:number;destination?:string}
export function* execute(source:string,grid:Grid,options:Options={}):Run{
 if(source.length>32767)fail('#LIMIT!')
 if(source.split('\n').find(s=>s.trim()&&!s.trim().startsWith('//'))?.trim().match(/^REPORT\b/i)){
  options.inspect?.(grid)
  return yield* executeReport(source,grid,options)
 }
 const tree=parse(source)
 const copy=new Grid(grid.cells),vars:Vars=new Map(),writes=new Map<string,string>(),styles:Styles=new Map(),loops=new Set<string>(),tables=new Map<string,ReturnType<typeof tableMap>&{row:number}>()
 const sheets=(grid.book||[]).map((s):GridSheet=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:s.grid===grid?copy:new Grid(s.grid.cells)}))
 if(sheets.length)link(sheets)
 options.inspect?.(copy)
 const budget={left:150000},step=()=>{if(--budget.left<0)fail('#LIMIT!')}
 let node:Partial<Statement>={},destination='',steps=0,chart:Outcome['chart']=null,chars=0
 const profile=new Map<number,number>(),original:Styles=options.styles||new Map(),style=(k:string):CellStyle=>styles.get(k)||original.get(k)||{}
 const expand=(s:string)=>s.replace(/"(?:""|[^"])*"|\[([a-z]+)\]|([a-z]+)\.([\p{L}\p{N}_]+)/giu,(all:string,name:string|undefined,alias:string|undefined,field:string)=>{
  if(name)return String(vars.get(name.toUpperCase())??fail('#NAME?'))
  if(!alias)return all
  const table=tables.get(alias.toUpperCase())
  if(!table)return all
  return (table.heads.get(field.toUpperCase())??fail('#COLUMN!'))+table.row
 })
 const definitions=new Map<string,{names:string[];body:string}>(),calls:string[]=[]
 function call(name:string,args:Value[]){
  const def=definitions.get(name)
  if(!def)fail('#NAME?')
  if(args.length!==def.names.length)fail('#ARGS!')
  if(calls.includes(name)||calls.length>16)fail('#CYCLE!')
  calls.push(name)
  const local:Vars=new Map(def.names.map((p,i)=>[p,args[i]]))
  try{return expression(def.body,k=>copy.value(k,budget),local,step,call)}
  finally{calls.pop()}
 }
 function value(s:string){return expression(expand(s),k=>copy.value(k,budget),vars,step,call)}
 function record(k:string,v?:string,fmt?:CellStyle){
  step();destination=k;point(k)
  if(v!==undefined){chars+=v.length;if(chars>4000000)fail('#LIMIT!');copy.set(k,v);writes.set(k,v)}
  if(fmt)styles.set(k,fmt)
  if(writes.size>10000||styles.size>10000)fail('#LIMIT!')
 }
 function* block(nodes:Statement[]):Generator<Trace,void,void>{
  for(const item of nodes){
   node=item;destination='';step();steps++
   const {op,args,line}=item,[a,b,c]=args
   profile.set(line,(profile.get(line)||0)+1)
   if(options.trace)yield {line,vars,writes:writes.size,last:recent,steps}
   if(op==='DEF'){
    const name=a.toUpperCase(),names=b.trim()?b.split(',').map(n=>n.trim().toUpperCase()):[]
    if(definitions.has(name)||functions.includes(name)||names.length!==new Set(names).size||names.some(n=>!/^[A-Z]+$/.test(n)))fail('#NAME?')
    definitions.set(name,{names,body:c})
   }else if(op==='FOR'||op==='EACH'){
    const name=a.toUpperCase()
    if(vars.has(name)||loops.size>=4)fail('#LIMIT!')
    const table=op==='EACH'?Object.assign(tableMap(copy,Object.entries(options.tables||{}).find(([n])=>n.toUpperCase()===b.toUpperCase())?.[1]??fail('#TABLE!')),{row:0}):null
    const first=table?table.t+1:+b,last=table?table.b:+c
    if(first>last||!Number.isSafeInteger(last))fail('#LIMIT!')
    loops.add(name)
    for(let i=first;i<=last;i++){
     node=item;step();vars.set(name,i)
     if(table){table.row=i;tables.set(name,table)}
     yield* block(item.body)
    }
    vars.delete(name);loops.delete(name);tables.delete(name)
   }else if(op==='IF')yield* block(value(a)?item.body:item.other||[])
   else if(op==='CHECK'){if(!value(a))fail('#CHECK!')}
   else if(op==='LET'){
    const name=a.toUpperCase()
    if(!/^[A-Z]+$/.test(name)||loops.has(name))fail('#NAME?')
    vars.set(name,value(b) as Value)
   }else{
    const range=expand(a).toUpperCase()
    const [l,t,r,end]=limits(range)
    if(op==='FORMAT'&&!/^(GENERAL|INTEGER|DECIMAL|PERCENT|CURRENCY|EURO|STERLING|DATE)$/i.test(b))fail('#SYNTAX!')
    if(op==='CHART'&&b&&!/^(BAR|LINE|AREA|DOTS|SCATTER)$/i.test(b))fail('#SYNTAX!')
    if(op==='SORT'&&b&&!/^(ASC|DESC)$/i.test(b))fail('#SYNTAX!')
    if(op==='BOLD'&&b&&!/^(ON|OFF)$/i.test(b))fail('#SYNTAX!')
    if(['UNIQUE','CLEAR'].includes(op)&&b)fail('#SYNTAX!')
    if(op==='CHART'){chart={range,type:(b?.toLowerCase()||'bar') as Chart['type']};continue}
    if(op==='SORT'||op==='UNIQUE'){
     const idx=b?.toUpperCase()==='DESC'?-1:1
     const data:{raw:string;style:CellStyle;v:Value;j:number}[][]=[],seen=new Set<string>()
     for(let j=t+1;j<=end;j++){
      const row:typeof data[number]=[]
      for(let i=l;i<=r;i++){
       const k=column(i)+j
       row.push({raw:copy.cells.get(k)||'',style:style(k),v:copy.value(k,budget),j})
      }
      const sig=JSON.stringify(row.map(cell=>cell.v))
      if(op==='UNIQUE'&&seen.has(sig))continue
      seen.add(sig);data.push(row)
     }
     if(op==='SORT')data.sort(([a],[b])=>idx*String(a.v).localeCompare(String(b.v),'en',{numeric:true}))
     for(let j=t+1;j<=end;j++)for(let i=l;i<=r;i++){
      const cell=data[j-t-1]?.[i-l]
      record(column(i)+j,cell?shift(cell.raw,0,j-cell.j):'',cell?.style||{})
     }
     continue
    }
    const rhs=op==='FORMULA'?expand(b):null
    const result=op==='SET'?value(b):null
    for(const k of area(column(l)+t,column(r)+end)){
     const [u,v]=point(k)
     if(op==='SET')record(k,typeof result==='string'&&result?"'"+result:String(result))
     else if(op==='FORMULA')record(k,shift('='+rhs,u-l,v-t))
     else if(op==='CLEAR')record(k,'')
     else if(op==='FORMAT')record(k,undefined,{...style(k),format:b.toLowerCase()==='general'?null:b.toLowerCase() as NumberFormat})
     else if(op==='BOLD')record(k,undefined,{...style(k),bold:b?.toUpperCase()!=='OFF'})
     else{
      const col=palette[b?.toUpperCase()]||b
      if(!/^#[a-f0-9]{6}$/i.test(col))fail('#COLOR!')
      record(k,undefined,{...style(k),[op==='FILL'?'bg':'color']:col})
     }
     recent[0]=k;recent[1]=copy.cells.get(k)||''
     origins.set(k,item)
    }
   }
  }
 }
 const recent:string[]=[],origins=new Map<string,Statement>()
 try{
  yield* block(tree)
  const results=new Map<string,Value>()
  for(const [k,v] of writes){
   node=origins.get(k)||node;destination=k
   if(v===(grid.cells.get(k)||''))writes.delete(k)
   else results.set(k,copy.value(k,budget))
  }
  for(const [k,s] of styles)if(JSON.stringify(s)===JSON.stringify(original.get(k)||{}))styles.delete(k)
  return {writes,styles,chart,results,steps,profile}
 }catch(err){throw Object.assign(err as Error,{line:node.line,col:node.col,destination})}
}
/** Runs a whole script on a copy of the grid and returns the changes it would make. */
export function run(source:string,grid:Grid,options?:Options):Outcome{
 return execute(source,grid,{...options,trace:false}).next().value as Outcome
}
export function program(source:string,grid:Grid){return run(source,grid).writes}

export const reportOps=['TRIM','UPPER','LOWER','FILLED','KEEP','CALC','UNIQUE','ASC','DESC','BRANCH']
const reportOutputs=['SHEET','DASHBOARD','CSV']
export interface ReportStep{op:string;field:string;line?:number;name?:string;sign?:string;value?:string;other?:string;yes?:string;no?:string}
export interface ReportPlan{table?:string;range?:string;steps:ReportStep[];output:string;line?:number;end?:number}
/** Writes a list of report steps as Penko Script. */
export function reportCode(plan:ReportPlan){
 const q=(text:unknown)=>JSON.stringify(text)
 return ['REPORT '+(plan.table?'TABLE '+q(plan.table):plan.range),
  ...plan.steps.map(s=>s.op==='BRANCH'?'BRANCH '+q(s.name)+' IF '+q(s.field)+' '+s.sign+' '+q(s.value)+' THEN '+q(s.yes)+' ELSE '+q(s.no):
   s.op==='CALC'?'CALC '+q(s.name)+' = '+q(s.field)+' '+s.sign+' '+q(s.other):
   s.op==='KEEP'?'KEEP '+q(s.field)+' '+s.sign+' '+q(s.value):s.op+' '+q(s.field)),
  'OUTPUT '+plan.output].join('\n')
}
export function readReport(source:string):ReportPlan{
 if(source.length>32767)fail('#LIMIT!')
 const plan:ReportPlan={steps:[],output:''}
 for(const [n,raw] of source.split('\n').entries()){
  const text=raw.trim()
  if(!text||text.startsWith('//'))continue
  function error():never{throw Object.assign(Error('#SYNTAX!'),{line:n+1,col:1})}
  const tokens=text.match(/"(?:\\.|[^"\\])*"|[^\s"]+|"/g) as string[]
  const [cmd,a,b,c,d,e]=tokens,op=cmd.toUpperCase()
  const str=(v:string|undefined):string=>{
   if(!v?.startsWith('"'))error()
   try{return JSON.parse(v)}catch{return error()}
  }
  if(!plan.line){
   if(op!=='REPORT')error()
   if(tokens.length===3&&a.toUpperCase()==='TABLE'){
    plan.table=str(b);if(!plan.table)error()
   }else if(tokens.length===2){plan.range=a.toUpperCase();limits(plan.range)}
   else error()
   plan.line=n+1
  }else if(plan.output)error()
  else if(op==='OUTPUT'){
   if(tokens.length!==2||!reportOutputs.includes(a.toUpperCase()))error()
   plan.output=a.toUpperCase();plan.end=n+1
  }else{
   if(plan.steps.length>=32)fail('#LIMIT!')
   const s:ReportStep={op,field:'',line:n+1}
   if(op==='BRANCH'){
    if(tokens.length!==10||b.toUpperCase()!=='IF'||tokens[6].toUpperCase()!=='THEN'||tokens[8].toUpperCase()!=='ELSE'||!['=','<>','>','<','>=','<='].includes(d))error()
    Object.assign(s,{name:str(a),field:str(c),sign:d,value:str(e),yes:str(tokens[7]),no:str(tokens[9])})
   }else if(op==='CALC'){
    if(tokens.length!==6||b!=='='||!['+','-','*','/'].includes(d))error()
    Object.assign(s,{name:str(a),field:str(c),sign:d,other:str(e)})
   }else if(op==='KEEP'){
    if(tokens.length!==4||!['=','<>','>','<','>=','<='].includes(b))error()
    Object.assign(s,{field:str(a),sign:b,value:str(c)})
   }else{
    if(!reportOps.includes(op)||tokens.length!==2)error()
    s.field=str(a)
   }
   plan.steps.push(s)
  }
 }
 if(!plan.output)fail('#END!')
 return plan
}
export function* executeReport(source:string,grid:Grid,options:Options={}):Run{
 const plan=readReport(source)
 const profile=new Map<number,number>(),counts:number[]=[]
 let line=plan.line!
 const trace=():Trace=>({line,vars:new Map(),writes:0,last:[],steps:profile.size})
 try{
  profile.set(line,1)
  if(options.trace)yield trace()
  const ref=plan.table?Object.entries(options.tables||{}).find(([name])=>name===plan.table)?.[1]:plan.range
  if(!ref)fail('#TABLE!')
  const [l,t,r,b]=limits(ref)
  if(t===b)fail('#REF!')
  const rows:Rows=[]
  for(let j=t;j<=b;j++){
   const row:Row=[]
   for(let i=l;i<=r;i++)row.push(grid.show(column(i)+j))
   rows.push(row)
  }
  const headers=rows.shift()!.map(String)
  if(headers.some(h=>!h.trim())||new Set(headers).size!==headers.length)fail('#COLUMN!')
  const index=(name='')=>{
   const i=headers.indexOf(name)
   if(i<0)fail('#COLUMN!')
   return i
  }
  let data=rows
  const collator=new Intl.Collator('en',{numeric:true})
  for(const s of plan.steps){
   line=s.line!;profile.set(line,1)
   if(options.trace)yield trace()
   const i=index(s.field),op=s.op,name=s.name??'',limit=s.value??''
   if(op==='CALC'){
    const j=index(s.other)
    if(!name.trim()||headers.includes(name))fail('#COLUMN!')
    if(headers.length>=16384||(headers.length+1)*(data.length+1)>100000)fail('#LIMIT!')
    headers.push(name)
    for(const row of data){
     const a=row[i],b=row[j]
     if(a===''||b===''){row.push('');continue}
     if(!isNumber(a)||!isNumber(b))fail('#VALUE!')
     if(s.sign==='/'&&b===0)fail('#DIV/0!')
     const v=s.sign==='+'?a+b:s.sign==='-'?a-b:s.sign==='*'?a*b:a/b
     if(!Number.isFinite(v))fail('#NUM!')
     row.push(v)
    }
   }else if(op==='KEEP'||op==='BRANCH'){
    const sign=s.sign!,n=Number(limit)
    if(!['=','<>'].includes(sign)&&(!limit.trim()||!Number.isFinite(n)))fail('#VALUE!')
    const matches=(row:Row)=>{
     const v=row[i]
     if(sign==='='||sign==='<>')return (String(v).toLowerCase()===limit.toLowerCase())===(sign==='=')
     return isNumber(v)&&(sign==='>'?v>n:sign==='<'?v<n:sign==='>='?v>=n:v<=n)
    }
    if(op==='KEEP')data=data.filter(matches)
    else{
     if(!name.trim()||headers.includes(name))fail('#COLUMN!')
     if(headers.length>=16384||(headers.length+1)*(data.length+1)>100000)fail('#LIMIT!')
     headers.push(name)
     for(const row of data)row.push((matches(row)?s.yes:s.no)??'')
    }
   }else if(op==='FILLED')data=data.filter(row=>row[i]!=='')
   else if(op==='UNIQUE'){
    const seen=new Set<Value>()
    data=data.filter(row=>!seen.has(row[i])&&!!seen.add(row[i]))
   }else if(op==='ASC'||op==='DESC'){
    data.sort(({[i]:a},{[i]:b})=>(op==='ASC'?1:-1)*(isNumber(a)&&isNumber(b)?a-b:collator.compare(String(a),String(b))))
   }else for(const row of data){
    const v=row[i]
    if(typeof v==='string')row[i]=op==='TRIM'?v.trim().replace(/\s+/g,' '):op==='UPPER'?v.toUpperCase():v.toLowerCase()
   }
   counts.push(data.length)
  }
  line=plan.end!;profile.set(line,1)
  if(options.trace)yield trace()
  if(plan.output==='DASHBOARD'&&(!data.length||headers.length<2))fail('#EMPTY!')
  return {report:[headers,...data],output:plan.output,counts,profile,steps:profile.size,writes:new Map(),styles:new Map(),results:new Map()}
 }catch(e){throw Object.assign(e as Error,{line,col:1})}
}

