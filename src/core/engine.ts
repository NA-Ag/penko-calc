import {extra,extraFunction,plainNames,random,volatile} from './more'
import {errorCode,errorText,fail,isNumber,type GridSheet,type Rows,type Tables,type Value} from './types'

/** A formula gives one value, or several rows when it fills neighbouring cells. */
export type Result=Value|Rows
export type Read=(ref:string)=>Value
export type Vars=Map<string,Value>
export type Call=(name:string,args:Value[])=>Result
type Group=Value[]&{width:number}
export interface Budget{left:number;perFormula?:number}
export interface Merge{l:number;t:number;r:number;b:number;root:string;ref:string}
export interface Spill{root:string;v?:Value;error?:string}
export interface Span{col:string;start:number;end:number;op:string}
export interface Convergence{pass:number;peak:number;ok:boolean;trace:[number,number][]}
type Stack=Set<string>&{loops?:Map<string,[Grid,string]>;previous?:Map<string,number>;created?:[Grid,string][]}
interface ArrayState{count:number;grids:Grid[];dirty?:boolean;busy?:boolean}

/** Lookups read a result cell only once it is chosen. Until then its place holds this function. */
const later=(read:()=>Value)=>read as unknown as Value
const resolve=(v:Value|(()=>Value))=>typeof v==='function'?v():v
const amount=(v:Value)=>typeof v==='number'?v:0

export const rows=1048576, cols=16384
export function column(n:number){
 let s=''
 for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s
 return s
}
export function point(id:string):[number,number]{
 const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(id)
 if(!m)throw Error('#REF!')
 const x=[...m[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)
 if(x>cols||+m[2]>rows)throw Error('#REF!')
 return [x,+m[2]]
}
export function* area(a:string,b:string){
 const [x,y]=point(a),[u,v]=point(b)
 if((Math.abs(x-u)+1)*(Math.abs(y-v)+1)>100000)throw Error('#LIMIT!')
 for(let j=Math.min(y,v);j<=Math.max(y,v);j++)
 for(let i=Math.min(x,u);i<=Math.max(x,u);i++)yield column(i)+j
}
const numeric=(v:unknown):number=>Number.isFinite(Number(v))?Number(v):fail('#VALUE!')
const number=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
export function literal(s:string):string|number{
 return s.startsWith("'")?s.slice(1):number.test(s)&&Number.isFinite(+s)?+s:s
}
const power:Record<string,number>={'=':1,'<>':1,'>':1,'<':1,'>=':1,'<=':1,'&':2,'+':3,'-':3,'*':4,'/':4,'^':5}
const cellName=/^(?:.+!)?[A-Z]{1,3}\d+$/
function reference(token:string){
 const end=token.lastIndexOf('!')+1
 return (token.slice(0,end)+token.slice(end).replaceAll('$','')).toUpperCase()
}
/** Reads and calculates one formula. Cells, names and custom functions come from the caller. */
export function expression(input:string,get:Read=()=>'',vars:Vars=new Map(),step=()=>{},call:Call|null=null,empty:((ref:string)=>boolean|undefined)|null=null,trace:((text:string,v:Result)=>void)|null=null,source:((ref:string)=>string)|null=null):Result{
 input=plainNames(input)
 const tok:string[]=input.match(/#(?:N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!|SPILL!|CALC!)|(?:'(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!\$?[a-z]+\$?\d+|"(?:[^"]|"")*"|\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|\$?[a-z_]+\$?\d*|<>|<=|>=|\S/giu)||[]
 if(tok.length>2048)fail('#LIMIT!')
 let pos=0
 const peek=()=>tok[pos], take=()=>tok[pos++]
 const expect=(t:string)=>take()===t||fail('#ERROR!')
 /** Reads the arguments of INDIRECT or OFFSET: first cell, last cell and sheet. */
 function dynamic(name:string,run:boolean):[string,string,string]|null{
  if(name==='INDIRECT'){
   const text=read(0,run);expect(')')
   if(!run)return null
   const ref=reference(String(text)),cut=ref.lastIndexOf('!')+1,[a,b=a]=ref.slice(cut).split(':')
   point(a);point(b)
   return [a,b,ref.slice(0,cut)]
  }
  const first=reference(take()||''),cut=first.lastIndexOf('!')+1,a=first.slice(cut)
  let b=a
  if(peek()===':'){take();b=reference(take()||'')}
  const parts:(number|undefined)[]=[]
  while(peek()===','){take();const value=peek()===','||peek()===')'?undefined:read(0,run);parts.push(value===undefined||!run?undefined:Math.trunc(numeric(value)))}
  expect(')')
  if(!run)return null
  const [l,t]=point(a),[r,bottom]=point(b),[down=0,right=0,height=bottom-t+1,width=r-l+1]=parts
  const x=l+right,y=t+down
  if(parts.length<2||height<1||width<1||x<1||y<1||x+width-1>cols||y+height-1>rows)fail('#REF!')
  return [column(x)+y,column(x+width-1)+(y+height-1),first.slice(0,cut)]
 }
 function read(min=0,run=true):Result{
  step()
  const begin=pos,token=take()||'',key=reference(token)
  // Skipped branches are parsed without a result, which never leaves this function.
  let v=undefined as unknown as Result,blank=false
  const referenceValue=()=>{
   const result=get(key)
   blank=result===''&&!!empty?.(key)
   return blank&&tok.length===1?0:result
  }
  if(token==='('){v=read(0,run);expect(')')}
  else if(token==='-'||token==='+'){v=read(6,run);if(run)v=numeric(v)*(token==='-'?-1:1)}
  else if(token.startsWith('#')){if(run)fail(token.toUpperCase())}
  else if(number.test(token))v=+token
  else if(token.startsWith('"'))v=token.slice(1,-1).replaceAll('""','"')
  else if(peek()==='('){
   take()
   if(['IFERROR','IFNA','ISERROR','ISNA','ISERR'].includes(key)){
    const start=pos
    let caught:string|false=false
    try{
     v=read(0,run)
     if(run&&typeof v==='number'&&!Number.isFinite(v))fail('#NUM!')
    }catch(e){
     const code=errorText(e)
     if(!run||!['#DIV/0!','#N/A','#NUM!','#REF!','#VALUE!','#NAME?','#NULL!','#CALC!'].includes(code))throw e
     caught=code
     pos=start;read(0,false)
    }
    if(key==='IFERROR'||key==='IFNA'){
     if(key==='IFNA'&&caught&&caught!=='#N/A')fail(caught)
     expect(',')
     const fallback=read(0,run&&!!caught)
     if(caught)v=fallback
    }else v=key==='ISNA'?caught==='#N/A':key==='ISERR'?!!caught&&caught!=='#N/A':!!caught
    expect(')')
   }else if(key==='IF'){
    const test=read(0,run);expect(',')
    const a=peek()===','||peek()===')'?0:read(0,run&&!!test)
    let b:Result=false
    if(peek()===','){take();b=peek()===')'?0:read(0,run&&!test)}
    expect(')');v=test?a:b
   }else if(key==='IFS'){
    let found=false
    for(;;){
     const test=read(0,run&&!found);expect(',')
     const value=read(0,run&&!found&&!!test)
     if(!found&&test){found=true;v=value}
     if(peek()!==',')break
     take()
    }
    expect(')')
    if(run&&!found)fail('#N/A')
   }else if(key==='CHOOSE'){
    const place=run?Math.trunc(numeric(read(0,run))):(read(0,run),0)
    let i=0
    while(peek()===','){take();const value=read(0,run&&++i===place);if(run&&i===place)v=value}
    expect(')')
    if(run&&(place<1||place>i))fail('#VALUE!')
   }else if(key==='SWITCH'){
    const target=read(0,run);let found=false
    while(peek()===','){
     take()
     const choice=read(0,run&&!found)
     if(peek()!==','){if(run&&!found){v=choice;found=true}break}
     take()
     const chosen=run&&!found&&(typeof choice==='string'&&typeof target==='string'?choice.toLowerCase()===target.toLowerCase():choice===target)
     const value=read(0,chosen)
     if(chosen){v=value;found=true}
    }
    expect(')')
    if(run&&!found)fail('#N/A')
   }else if((key==='ISBLANK'||key==='ISFORMULA')&&cellName.test(reference(peek()||''))&&tok[pos+1]===')'){
    const ref=reference(take());take()
    if(run){const value=get(ref);v=key==='ISBLANK'?value===''&&(empty?.(ref)??true):!!source?.(ref).startsWith('=')}
   }else if(key==='ISBLANK'||key==='ISFORMULA'){read(0,run);expect(')');v=false}
   else if(key==='INDIRECT'||key==='OFFSET'){
    const ref=dynamic(key,run)
    if(run){
     if(ref![0]!==ref![1])fail('#VALUE!')
     v=get(ref![2]+ref![0]);blank=v===''&&!!empty?.(ref![2]+ref![0])
     if(blank&&pos===tok.length)v=0
    }
   }else{
    const args:Value[]=[],groups:Group[]=[]
    while(peek()!==')'){
     const start=args.length;let width=1
     const moving=/^(?:INDIRECT|OFFSET)$/i.test(peek()||'')&&tok[pos+1]==='('?pos:-1
     let made:[string,string,string]|null=null
     if(moving>=0){
      const name=take().toUpperCase();take();made=dynamic(name,run)
      // Followed by more of a calculation, it is an ordinary value.
      if(peek()!==','&&peek()!==')'){pos=moving;made=null;args.push(read(0,run) as Value);groups.push(Object.assign(args.slice(start),{width}));if(peek()!==')')expect(',');continue}
     }
     if(moving>=0||tok[pos+1]===':'){
      let a='',b=''
      if(moving<0){a=reference(take());take();b=(take()||'').replaceAll('$','').toUpperCase()}
      else if(made){a=made[2]+made[0];b=made[1]}
      const split=a.lastIndexOf('!')+1
      if(run)width=Math.abs(point(a.slice(split))[0]-point(b)[0])+1
      if(run)for(const id of area(a.slice(split),b)){
       step()
       const target=a.slice(0,split)+id,offset=args.length-start
       // Subtotals inside the range are left out, so that a grand total counts each amount once.
       if(key==='SUBTOTAL'&&/^=\s*SUBTOTAL\s*\(/i.test(source?.(target)||'')){args.push('');continue}
       // A lookup depends on its key column/row and the chosen result only.
       const lazy=groups.length===1&&(key==='VLOOKUP'&&offset%width!==0||key==='HLOOKUP'&&offset>=width)||groups.length===2&&key==='XLOOKUP'
       args.push(lazy?later(()=>get(target)):get(target))
      }
      if(key==='FILTER'&&groups.length===1&&power[peek()]===1){
       const op=take(),target=read(1,run) as Value
       for(let i=start;i<args.length;i++)args[i]=compareValue(args[i],op,target)
      }
     }else args.push(read(0,run) as Value)
     groups.push(Object.assign(args.slice(start),{width}))
     if(peek()!==')')expect(',')
    }
    take()
    if(run){
     const nums=args.filter(n=>typeof n==='number')
     const sum=nums.reduce((a,b)=>a+b,0)
     switch(key){
      case 'TRUE':case 'FALSE':case 'NA':
       if(groups.length)fail('#ARGS!')
       if(key==='NA')fail('#N/A')
       v=key==='TRUE';break
      case 'SUM':v=sum;break
      case 'AVERAGE':v=nums.length?sum/nums.length:fail('#DIV/0!');break
      case 'COUNT':v=nums.length;break
      case 'MIN':case 'MAX':v=nums.length?nums.reduce((a,b)=>key==='MIN'?Math.min(a,b):Math.max(a,b)):0;break
      case 'ABS':v=Math.abs(numeric(args[0]));break
      default:v=call&&!functions.includes(key)?call(key,args):more(key,args,nums,groups)
     }
    }
   }
  }else if(key.includes('!')){if(run)v=referenceValue()}
  else if(vars.has(key))v=vars.get(key)!
  else if(/^[A-Z]{1,3}\d+$/.test(key)){point(key);if(run)v=referenceValue()}
  else if(key==='TRUE'||key==='FALSE')v=key==='TRUE'
  else fail(token?'#NAME?':'#ERROR!')
  if(trace&&run&&(pos>begin+1||key.includes('!')||/^[A-Z]+[0-9]+$/.test(key)))trace(tok.slice(begin,pos).join(''),v)
  if(Array.isArray(v)&&pos!==tok.length)fail('#VALUE!')
  while(peek()==='%'){take();if(run)v=numeric(v)/100}
  while((power[peek()]||0)>min){
   const op=take(),start=pos
   let b=read(power[op],run)
   if(run&&power[op]===1){
    if(blank&&typeof b==='number')v=0
    if(b===''&&typeof v==='number'&&pos===start+1&&/\d$/.test(tok[start])&&empty?.(reference(tok[start])))b=0
   }
   blank=false
   if(!run)continue
   if(op==='&'){const text=String(v)+b;if(text.length>32767)fail('#LIMIT!');v=text}
   else if(power[op]===1)v=compareValue(v as Value,op,b as Value)
   else{
    const x=numeric(v),y=numeric(b)
    if(op==='/'&&!y)fail('#DIV/0!')
    v=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='/'?x/y:x**y
   }
   if(trace)trace(tok.slice(begin,pos).join(''),v)
  }
  return v
 }
 const value=read()
 if(pos!==tok.length)fail('#ERROR!')
 if(typeof value==='string'&&value.length>32767)fail('#LIMIT!')
 if(typeof value==='number'&&!Number.isFinite(value))fail('#NUM!')
 return value
}
// Resolve local table references to ordinary A1 addresses before parsing.
export function resolveTables(raw:string,id:string,tables:Tables|undefined,read:Read){
 if(!raw.includes('['))return raw
 const row=point(id)[1]
 return raw.replace(/"(?:""|[^"])*"|'(?:''|[^'])*'!|([\p{L}_][\p{L}\d_.]*)?\[(@?)([^\[\]]+)\]/gu,(full:string,name:string|undefined,current:string|undefined,field:string|undefined)=>{
  if(!field)return full
  const matches:string[]=[]
  for(const [title,ref] of Object.entries(tables||{})){
   if(name&&name.toLowerCase()!==title.toLowerCase())continue
   if(!name&&!current)continue
   const [a,b=a]=ref.split(':'),[l,t]=point(a),[r,end]=point(b)
   const first=Math.min(t,end)+1,last=Math.max(t,end)
   if(current&&(row<first||row>last))continue
   if(first>last)continue
   for(let i=Math.min(l,r);i<=Math.max(l,r);i++){
    const c=column(i)
    if(String(read(c+(first-1))).trim().toLowerCase()===field.trim().toLowerCase())
     matches.push(current?c+row:c+first+':'+c+last)
   }
  }
  if(matches.length!==1)fail('#REF!')
  return matches[0]
 })
}
export function indexMerges(refs:string[]=[],cells:Map<string,string>=new Map()){
 const index=new Map<string,Merge>()
 for(const ref of refs){
  const parts=ref.split(':')
  if(parts.length!==2)fail('#REF!')
  const [l,t]=point(parts[0]),[r,b]=point(parts[1])
  if(l>r||t>b||parts[0]===parts[1])fail('#REF!')
  const rect={l,t,r,b,root:parts[0],ref}
  for(const id of area(parts[0],parts[1])){
   if(index.size>=100000)fail('#LIMIT!')
   if(index.has(id)||(id!==rect.root&&cells.has(id)))fail('#MERGE!')
   index.set(id,rect)
  }
 }
 return index
}
const arrayFormula=/^=\s*(SEQUENCE|TRANSPOSE|UNIQUE|SORT|FILTER)\s*\(/i
function compareValue(a:Value,op:string,b:Value){
 return op==='='?a===b:op==='<>'?a!==b:op==='>'?a>b:op==='<'?a<b:op==='>='?a>=b:a<=b
}
function condition(value:Value):(x:Value)=>boolean{
 const [,op='=',raw]=/^(<>|<=|>=|<|>|=)?([\s\S]*)$/.exec(String(value))!
 if(number.test(raw))return x=>x===''||typeof x==='boolean'?op==='<>':compareValue(Number(x),op,+raw)
 const target=raw.toLowerCase()
 if((op==='='||op==='<>')&&/[?*~]/.test(target)){
  const parts:(string|true|null)[]=[]
  for(let i=0;i<target.length;i++){
   const c=target[i]
   if(c==='~'&&['*','?','~'].includes(target[i+1]))parts.push(target[++i])
   else parts.push(c==='*'?null:c==='?'?true:c)
  }
  let budget=3000000
  return value=>{
   if(typeof value!=='string'||!value)return op==='<>'
   const s=value.toLowerCase()
   let i=0,j=0,star=-1,retry=0
   while(i<s.length){
    if(--budget<0)fail('#LIMIT!')
    if(parts[j]===null){star=j++;retry=i}
    else if(parts[j]===true||parts[j]===s[i]){i++;j++}
    else if(star>=0){i=++retry;j=star+1}
    else return op==='<>'
   }
   while(parts[j]===null){if(--budget<0)fail('#LIMIT!');j++}
   return (j===parts.length)===(op==='=')
  }
 }
 return x=>compareValue(String(x).toLowerCase(),op,target)
}
function arrayOutput(key:string,groups:Group[]):Rows{
 if(!groups.length)fail('#ARGS!')
 if(key==='SEQUENCE'){
  const [h,w=1,start=1,delta=1]=groups.map(g=>numeric(g[0]))
  if(groups.length>4||groups.some(g=>g.length!==1)||![h,w].every(v=>Number.isInteger(v)&&v>0)||h*w>50000)fail('#LIMIT!')
  return Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>start+delta*(i*w+j)))
 }
 const [source,b,c]=groups,w=source.width,h=source.length/w
 if(!Number.isInteger(h)||!h||source.length>50000)fail('#LIMIT!')
 if(key==='TRANSPOSE'){
  if(groups.length!==1)fail('#ARGS!')
  return Array.from({length:w},(_,i)=>Array.from({length:h},(_,j)=>source[j*w+i]))
 }
 const data=Array.from({length:h},(_,i)=>source.slice(i*w,i*w+w))
 if(key==='UNIQUE'){
  if(groups.length!==1)fail('#ARGS!')
  const seen=new Set<string>()
  return data.filter(row=>{const id=JSON.stringify(row);if(seen.has(id))return false;seen.add(id);return true})
 }
 if(key==='SORT'){
  const index=numeric(b?.[0]??1)-1,order=numeric(c?.[0]??1)
  if(groups.length>3||!Number.isInteger(index)||index<0||index>=w||![1,-1].includes(order))fail('#VALUE!')
  const collator=new Intl.Collator('en',{numeric:true})
  return data.sort((a,b)=>order*(typeof a[index]==='number'&&typeof b[index]==='number'?a[index]-b[index]:collator.compare(String(a[index]),String(b[index]))))
 }
 if(groups.length>3||b?.length!==h||b.width!==1)fail('#VALUE!')
 const kept=data.filter((_,i)=>!!b[i])
 return kept.length?kept:c?[[c[0]]]:fail('#CALC!')
}
/**
 * Turns whole columns and rows, such as B:B or 2:4, into the part of the sheet in use. The caller
 * notes each one, because a later entry anywhere along it changes the result.
 */
export function resolveStripes(formula:string,extent:(sheet:string,stripe:string)=>[number,number]){
 if(!formula.includes(':'))return formula
 return formula.replace(/"(?:""|[^"])*"|((?:'(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!)?(?<![\w.$:])(?:\$?([a-z]{1,3}):\$?([a-z]{1,3})|\$?([1-9]\d*):\$?([1-9]\d*))(?![\w(!.:])/giu,(full:string,sheet:string|undefined,a:string|undefined,b:string|undefined,from:string|undefined,to:string|undefined)=>{
  if(!a&&!from)return full
  if(a){
   const [first,last]=[point(a.toUpperCase()+1)[0],point(b!.toUpperCase()+1)[0]].sort((x,y)=>x-y)
   let end=1
   for(let i=first;i<=last;i++)end=Math.max(end,extent(sheet||'',column(i))[1])
   return (sheet||'')+column(first)+1+':'+column(last)+end
  }
  const [first,last]=[+from!,+to!].sort((x,y)=>x-y)
  if(last>rows)fail('#REF!')
  let end=1
  for(let i=first;i<=last;i++)end=Math.max(end,extent(sheet||'',String(i))[0])
  return (sheet||'')+'A'+first+':'+column(end)+last
 })
}
// Spill values never enter the user's cell map. Re-evaluate chained arrays until stable.
function reflow(state:ArrayState){
 if(!state.dirty||state.busy)return
 state.busy=true
 try{
  const grids=state.grids
  for(const g of grids){g.spills.clear();g.cache.clear()}
  if(!state.count)return
  const unstable=new Map<Grid,Set<string>>()
  for(let pass=0;pass<10;pass++){
   const output=new Map<Grid,Map<string,Spill>>()
   let stable=true,remaining=100000
   for(const g of grids){
    const next=new Map<string,Spill>();output.set(g,next)
    for(const root of g.arrays){
     const [x,y]=point(root)
     try{
      if(remaining<=0)fail("#LIMIT!")
      const values=g.value(root,undefined,undefined,true)
      if(!Array.isArray(values))fail('#VALUE!')
      const entries:[string,Spill][]=[]
      for(let i=0;i<values.length;i++)for(let j=0;j<values[i].length;j++){
       if(x+j>cols||y+i>rows)fail('#SPILL!')
       const id=column(x+j)+(y+i),v=values[i][j]
       if(g.refs.get(root)?.has(id))fail("#CYCLE!")
       if(g.merged?.has(id)||next.has(id)||id!==root&&(g.cells.has(id)||g.owner?.styles?.get(id)?.locked))fail('#SPILL!')
       if(typeof v==='number'&&!Number.isFinite(v))fail('#NUM!')
       if(--remaining<0)fail('#LIMIT!')
       entries.push([id,{root,v}])
      }
      for(const [id,item] of entries)next.set(id,item)
     }catch(e){next.set(root,{root,error:errorCode(e)})}
    }
    const changed=new Set<string>()
    for(const [id,item] of next){
     const prev=g.spills.get(id)
     if(!prev||item.v!==prev.v||item.error!==prev.error||item.root!==prev.root)changed.add(item.root)
    }
    for(const [id,item] of g.spills)if(next.get(id)?.root!==item.root)changed.add(item.root)
    if(changed.size)stable=false
    unstable.set(g,changed)
   }
   for(const [g,next] of output){g.spills=next;g.cache.clear()}
   if(stable)return
  }
  for(const g of grids){
   const changed=unstable.get(g)!
   for(const [id,item] of g.spills)if(changed.has(item.root))g.spills.delete(id)
   for(const root of changed)g.spills.set(root,{root,error:'#LIMIT!'})
  }
 }finally{state.busy=false;state.dirty=false}
}
export function inSpan(span:Span|undefined,id:string){
 if(!span||!id.startsWith(span.col))return false
 const n=Number(id.slice(span.col.length))
 return n>=span.start&&n<=span.end
}
// Large single-column summaries keep one interval instead of a million reverse edges.
function longSummary(formula:string):Span|undefined{
 const m=/^\s*(SUM|COUNT|COUNTA|COUNTBLANK|MIN|MAX|AVERAGE)\s*\(\s*\$?([a-z]{1,3})\$?([1-9]\d*)\s*:\s*\$?\2\$?([1-9]\d*)\s*\)\s*$/i.exec(formula)
 if(!m||Math.abs(+m[3]-+m[4])<100000)return
 const col=m[2].toUpperCase(),start=Math.min(+m[3],+m[4]),end=Math.max(+m[3],+m[4])
 point(col+end)
 return {col,start,end,op:m[1].toUpperCase()}
}
function summarizeColumn({col,start,end,op}:Span,calc:Read):number{
 let count=0,sum=0,filled=0,min=Infinity,max=-Infinity
 for(let row=start;row<=end;row++){
  const value=calc(col+row)
  if(value!=='')filled++
  if(typeof value!=='number')continue
  count++;sum+=value;min=Math.min(min,value);max=Math.max(max,value)
 }
 if(op==='COUNT')return count
 if(op==='COUNTA')return filled
 if(op==='COUNTBLANK')return end-start+1-filled
 if(op==='MIN')return count?min:0
 if(op==='MAX')return count?max:0
 if(!Number.isFinite(sum))fail('#NUM!')
 if(op==='AVERAGE')return count?sum/count:fail('#DIV/0!')
 return sum
}
/** One sheet of cells. Results are cached, and an edit only clears the formulas that depend on it. */
export class Grid{
 arrayState:ArrayState={count:0,grids:[this]}
 arrays=new Set<string>()
 spills=new Map<string,Spill>()
 prefix=''
 cells=new Map<string,string>()
 cache=new Map<string,Value>()
 longRanges=new Map<string,Span>()
 users=new Map<string,Set<string>>()
 /** Formulas that read a whole column or row, by its letter or number. */
 stripes=new Map<string,Set<string>>()
 striped=new Map<string,[Grid,string][]>()
 /** Formulas to work out again after every edit. */
 volatile=new Set<string>()
 private corner?:[number,number]
 refs=new Map<string,Set<string>>()
 iterations?:Map<string,Convergence>
 merged?:Map<string,Merge>
 lookup?:Map<string,Grid>
 book?:GridSheet[]
 owner?:GridSheet
 trace?:{id:string;steps:[string,Value][]}
 constructor(data:Iterable<readonly [string,string]>=[]){
  for(const [id,s] of data)this.set(id,s)
 }
 set(id:string,s:string){
  point(id)
  if(typeof s!=='string'||s.length>32767)fail('#LIMIT!')
  if(this.arrays.delete(id)){this.arrayState.count--;this.arrayState.dirty=true}
  if(arrayFormula.test(s)){this.arrays.add(id);this.arrayState.count++}
  if(this.arrayState.count)this.arrayState.dirty=true
  if(s)this.cells.set(id,s);else this.cells.delete(id)
  if(s.startsWith('=')&&volatile.test(s.replace(/"(?:""|[^"])*"/g,'')))this.volatile.add(id);else if(this.volatile.size)this.volatile.delete(id)
  this.corner=undefined
  this.invalidate(id)
 }
 /** The last column and row in use. */
 extent():[number,number]{
  if(this.corner&&!this.arrayState.count)return this.corner
  let x=1,y=1
  for(const list of [this.cells,this.spills])for(const id of list.keys()){const [a,b]=point(id);if(a>x)x=a;if(b>y)y=b}
  return this.corner=[x,y]
 }
 /** Forgets the results of a cell and of every formula that depends on it. */
 invalidate(id:string){
  if(!this.longRanges.size&&!this.stripes.size&&!this.users.has(id)&&!this.refs.has(id)&&!this.striped.has(id)){this.cache.delete(id);return}
  // Each edge points back to a formula, including formulas on other sheets.
  const pending:[Grid,string][]=[[this,id]],seen=new Set<string>()
  for(const [grid,key] of pending){
   const tag=grid.prefix+key
   if(seen.has(tag))continue
   seen.add(tag)
   grid.iterations?.delete(key);grid.cache.delete(key)
   for(const [owner,span] of grid.longRanges)if(inSpan(span,key))pending.push([grid,owner])
   const follow=(user:string)=>{
    const cut=user.indexOf('!')
    pending.push(cut<0?[grid,user]:[grid.book![Number(user.slice(0,cut))].grid,user.slice(cut+1)])
   }
   for(const user of grid.users.get(key)||[])follow(user)
   if(grid.stripes.size){
    const split=key.search(/\d/)
    for(const user of grid.stripes.get(key.slice(0,split))||[])follow(user)
    for(const user of grid.stripes.get(key.slice(split))||[])follow(user)
   }
   grid.detach(key)
  }
 }
 target(ref:string):[Grid|undefined,string]{
  const pos=ref.lastIndexOf('!')
  if(pos<0)return [this,ref]
  const name=ref.slice(0,pos).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase()
  return [this.lookup?.get(name),ref.slice(pos+1)]
 }
 detach(id:string){
  this.longRanges.delete(id)
  for(const [source,stripe] of this.striped.get(id)||[]){
   const users=source.stripes.get(stripe)
   users?.delete(source===this?id:this.prefix+id)
   if(users&&!users.size)source.stripes.delete(stripe)
  }
  this.striped.delete(id)
  for(const ref of this.refs.get(id)||[]){
   const [source,key]=this.target(ref)
   const users=source?.users.get(key)
   if(!users)continue
   users.delete(source===this?id:this.prefix+id)
   if(!users.size)source!.users.delete(key)
  }
  this.refs.delete(id)
 }
 used(){
  reflow(this.arrayState)
  const ids=new Set(this.cells.keys())
  for(const id of this.spills.keys())ids.add(id)
  return ids
 }
 value(id:string,budget?:Budget,stack?:Stack):Value
 value(id:string,budget:Budget|undefined,stack:Stack|undefined,build:boolean):Result
 value(id:string,budget?:Budget,stack?:Stack,build=false):Result{
  reflow(this.arrayState)
  if(!build&&!stack&&this.book?.[0].iteration&&!this.arrayState.busy&&!this.cache.has(id)&&this.cells.get(id)?.startsWith('=')){
   return iterate(this,id,budget??{left:1500000,perFormula:200000})
  }
  if(!build&&this.cache.has(id))return this.cache.get(id)!
  // One summary can depend on many individually small formulas. Bound each
  // formula separately while keeping an overall cap across the dependency graph.
  // Explicit budgets from import checks and scripts remain authoritative.
  const limit=budget??{left:1500000,perFormula:200000},open:Stack=stack??new Set()
  if(id.includes('!')){
   const [target,key]=this.target(id)
   if(!target)fail('#REF!')
   return target.value(key,limit,open)
  }
  const prefix=this.prefix
  const step=()=>{if(--limit.left<0)fail('#LIMIT!')}
  const calc=(k:string):Result=>{
   step()
   if(open.has(prefix+k)){
    if(!open.loops)fail('#CYCLE!')
    open.loops.set(prefix+k,[this,k])
    return open.previous!.get(prefix+k)??1
   }
   if(open.size>180)fail('#LIMIT!')
   if(!build||k!==id){
    const item=this.spills.get(k)
    if(item){if(item.error)fail(item.error);return item.v!}
    if(this.cache.has(k))return this.cache.get(k)!
   }
   const raw=this.cells.get(k)||''
   if(!raw.startsWith('='))return literal(raw)
   open.add(prefix+k)
   try{
   this.detach(k)
   const refs=new Set<string>();this.refs.set(k,refs)
   const readCell=(ref:string):Value=>{
    const [source,id]=this.target(ref)
    refs.add(ref)
    if(!source)fail('#REF!')
    if(!source.users.has(id))source.users.set(id,new Set())
    source.users.get(id)!.add(source===this?k:this.prefix+k)
    return source===this?calc(id) as Value:source.value(id,limit,open)
   }
   const formula=resolveStripes(resolveTables(raw.slice(1),k,this.owner?.tables,readCell),(sheet,stripe)=>{
    const [source]=this.target(sheet+'A1')
    if(!source)fail('#REF!')
    if(!source.stripes.has(stripe))source.stripes.set(stripe,new Set())
    source.stripes.get(stripe)!.add(source===this?k:this.prefix+k)
    if(!this.striped.has(k))this.striped.set(k,[])
    this.striped.get(k)!.push([source,stripe])
    return source.extent()
   })
   let remaining=limit.perFormula??0
   const tick=limit.perFormula===undefined?step:()=>{step();if(--remaining<0)fail('#LIMIT!')}
   const empty=(ref:string)=>{
    const [source,address]=this.target(ref)
    return source&&!source.cells.has(address)&&!source.spills.has(address)
   }
   const trace=this.trace?.id===k?this.trace:null
   if(trace)trace.steps.length=0
   const span=longSummary(formula)
   if(span)this.longRanges.set(k,span)
   const result=span?summarizeColumn(span,k=>calc(k) as Value):expression(formula,readCell,undefined,tick,null,empty,trace?(text,v)=>{
    if(trace.steps.length<100&&!Array.isArray(v))trace.steps.push([text.slice(0,1024),v])
   }:null,ref=>{const [source,address]=this.target(ref);return source?.cells.get(address)||''})
   if(span&&trace)trace.steps.push([formula,result as number])
   if(Array.isArray(result)){
    if(build&&k===id)return result
    if(this.arrayState.busy&&this.arrays.has(k))return result[0][0]
    fail('#VALUE!')
   }
   if(open.loops?.size)open.created!.push([this,k])
   this.cache.set(k,result)
   return result
   }finally{open.delete(prefix+k)}
  }
  return calc(id)
 }
 show(id:string):Value{
  try{return this.value(id)}catch(e){return errorCode(e)}
 }
}

function iterate(grid:Grid,id:string,budget:Budget):Value{
 const {passes,delta}=grid.book![0].iteration!
 const previous=new Map<string,number>(),trace:[number,number][]=[]
 let peak=Infinity
 for(let pass=1;pass<=Math.min(passes,500);pass++){
  const loops=new Map<string,[Grid,string]>(),created:[Grid,string][]=[]
  const stack:Stack=Object.assign(new Set<string>(),{loops,previous,created})
  let keep=false
  try{
   const result=grid.value(id,budget,stack)
   if(!loops.size)return result
   peak=0
   for(const [tag,[g,k]] of loops){
    const v=g.cache.get(k)
    if(!isNumber(v))fail('#VALUE!')
    peak=Math.max(peak,Math.abs(v-(previous.get(tag)??1)))
    previous.set(tag,v)
   }
   if(trace.length<39||pass===passes||peak<=Math.min(delta,1e-12))trace.push([pass,peak])
   keep=peak<=Math.min(delta,1e-12)
   if(keep||pass===passes){
    keep=peak<=delta
    for(const [g,k] of created)g.iterations!.set(k,{pass,peak,ok:keep,trace})
    if(keep)return result
   }
  }finally{
   if(!keep)for(const [g,k] of created)g.cache.delete(k)
  }
 }
 fail('#CONVERGENCE!')
}
/** Connects the sheets of a workbook so formulas can refer to one another. */
export function link(sheets:GridSheet[]){
 const state:ArrayState={count:sheets.reduce((n,s)=>n+s.grid.arrays.size,0),dirty:true,grids:sheets.map(s=>s.grid)}
 const lookup=new Map(sheets.map(s=>[s.name.toUpperCase(),s.grid]))
 for(const [i,owner] of sheets.entries()){
  const grid=owner.grid;grid.owner=owner;grid.lookup=lookup;grid.prefix=i+'!'
  grid.arrayState=state
  grid.merged=indexMerges(owner.merges,grid.cells)
  grid.iterations=new Map();grid.book=sheets;grid.cache.clear();grid.refs.clear();grid.users.clear();grid.longRanges.clear();grid.stripes.clear();grid.striped.clear()
 }
}
function normal(x:number){
 const z=Math.abs(x)
 if(z>38)return x<0?0:1
 const density=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)
 let tail
 if(z>=3){
  let r=0
  for(let i=80;i>0;i--)r=i/(z+r)
  tail=density/(z+r)
 }else{
  let term=z,sum=z
  for(let i=3;i<101;i+=2){term*=z*z/i;sum+=term}
  tail=.5-density*sum
 }
 return x<0?tail:1-tail
}
export const functions='NORMSDIST NORMDIST TRUE FALSE NA SUM AVERAGE MIN MAX COUNT ROUND ABS IF COUNTA PRODUCT MEDIAN SUMSQ AND OR NOT MOD POWER SQRT INT SIGN PI EXP LN LOG10 FLOOR CEILING LEN LOWER UPPER TRIM LEFT RIGHT MID CONCAT EXACT VALUE ISNUMBER ISTEXT COUNTIF SUMIF LARGE SMALL RANK INDEX MATCH VLOOKUP HLOOKUP XMATCH XLOOKUP PV FV PMT NPV EFFECT NOMINAL SYD IPMT PPMT XNPV DATE YEAR MONTH DAY EDATE EOMONTH DAYS STDEV VAR PERCENTILE CORREL NPER SLN SEQUENCE TRANSPOSE SORT UNIQUE FILTER SUMPRODUCT COUNTIFS SUMIFS IFERROR IFNA ISERROR ISNA ISERR AVERAGEIF AVERAGEIFS MAXIFS MINIFS COUNTBLANK ROWS COLUMNS TEXTJOIN CONCATENATE CLEAN PROPER FIND SUBSTITUTE REPLACE REPT UNICHAR UNICODE ROUNDUP ROUNDDOWN TRUNC QUOTIENT EVEN ODD ISEVEN ISODD FACT GCD LCM LOG DEGREES RADIANS SIN COS TAN ASIN ACOS ATAN SINH COSH TANH STDEVP VARP TIME HOUR MINUTE SECOND WEEKDAY'.split(' ').concat(extra)
/** Random numbers differ between calculations, so only one place may work them out. */
export const isRandom=(grid:Grid)=>[...grid.volatile].some(id=>random.test(grid.cells.get(id)||''))
function more(key:string,args:Value[],nums:number[]=[],groups:Group[]=[]):Result{
 const [a,b,c]=args as (Value|undefined)[] as Value[]
 const s=String(a??''),n=()=>numeric(a),k=()=>numeric(b)
 const ordered=()=>nums.slice().sort((a,b)=>a-b)
 const known=extraFunction(key,args,nums,groups)
 if(known!==undefined)return known
 switch(key){
  case 'SEQUENCE':case 'TRANSPOSE':case 'SORT':case 'UNIQUE':case 'FILTER':return arrayOutput(key,groups)
  case 'SUMPRODUCT':{
   const first=groups[0]
   if(!first||groups.some(g=>g.length!==first.length||g.width!==first.width))fail('#VALUE!')
   return first.reduce<number>((sum,_,i)=>sum+groups.reduce((v,g)=>v*amount(g[i]),1),0)
  }
  case 'AVERAGEIF':case 'AVERAGEIFS':case 'MINIFS':case 'MAXIFS':{
   const one=key==='AVERAGEIF'
   if(one&&(groups.length<2||groups.length>3))fail('#ARGS!')
   const [values,...criteria]=one?[groups[2]||groups[0],groups[0],groups[1]]:groups
   if(!values||!criteria.length||criteria.length%2)fail('#ARGS!')
   const tests:((i:number)=>boolean)[]=[]
   for(let j=0;j<criteria.length;j+=2){
    const g=criteria[j],v=criteria[j+1]
    if(g.length!==values.length||g.width!==values.width||v.length!==1)fail('#VALUE!')
    const test=condition(v[0])
    tests.push(i=>test(g[i]))
   }
   const found=values.filter((v,i):v is number=>isNumber(v)&&tests.every(check=>check(i)))
   if(key==='MINIFS'||key==='MAXIFS')return found.length?found.reduce((x,y)=>key==='MINIFS'?Math.min(x,y):Math.max(x,y)):0
   return found.length?found.reduce((x,y)=>x+y,0)/found.length:fail('#DIV/0!')
  }
  case 'COUNTIFS':case 'SUMIFS':{
   const first=groups[0],start=key==='SUMIFS'?1:0
   if(groups.length<start+2||(groups.length-start)%2)fail('#ARGS!')
   const predicates:((i:number)=>boolean)[]=[]
   for(let i=start;i<groups.length;i+=2){
    const values=groups[i],test=groups[i+1]
    if(test.length!==1||values.length!==first.length||values.width!==first.width)fail('#VALUE!')
    const match=condition(test[0])
    predicates.push(j=>match(values[j]))
   }
   return first.reduce<number>((total,v,i)=>total+(predicates.every(test=>test(i))?(start?amount(v):1):0),0)
  }
  case 'DATE':case 'YEAR':case 'MONTH':case 'DAY':case 'EDATE':case 'EOMONTH':case 'DAYS':{
   const day=86400000,epoch=Date.UTC(1899,11,30)
   const serial=(ms:number)=>{
    const v=(ms-epoch)/day
    if(!Number.isFinite(v)||v<2||v>2958465)fail('#NUM!')
    return v<=60?v-1:v
   }
   if(key==='DAYS')return Math.trunc(n())-Math.trunc(k())
   if(key==='DATE'){
    let y=Math.trunc(n())
    if(y<0)fail('#NUM!')
    if(y<1900)y+=1900
    return serial(Date.UTC(y,Math.trunc(k())-1,Math.trunc(numeric(c))))
   }
   const v=Math.floor(n())
   if(v<1||v>2958465||v===60)fail('#NUM!')
   const date=new Date(epoch+(v<60?v+1:v)*day)
   const y=date.getUTCFullYear(),m=date.getUTCMonth(),d=date.getUTCDate()
   if(key==='YEAR')return y
   if(key==='MONTH')return m+1
   if(key==='DAY')return d
   const target=m+Math.trunc(k()),last=Date.UTC(y,target+1,0)
   return serial(key==='EOMONTH'?last:Date.UTC(y,target,Math.min(d,new Date(last).getUTCDate())))
  }
  case 'VARP':case 'STDEVP':case 'VAR':case 'STDEV':{
   const sample=key.endsWith('P')?0:1
   if(nums.length<=sample)fail('#DIV/0!')
   let mean=0,total=0,i=0
   for(const v of nums){const delta=v-mean;mean+=delta/++i;total+=delta*(v-mean)}
   const variance=total/(i-sample)
   return key.startsWith('VAR')?variance:Math.sqrt(variance)
  }
  case 'PERCENTILE':{
   const values=groups[0]?.filter(v=>typeof v==='number').sort((x,y)=>x-y),p=numeric(groups[1]?.[0])
   if(!values?.length||p<0||p>1)fail('#NUM!')
   const index=(values.length-1)*p,i=Math.floor(index)
   return values[i]+(index-i)*(values[Math.ceil(index)]-values[i])
  }
  case 'CORREL':{
   const [xs,ys]=groups
   if(!xs||xs.length!==ys?.length)fail('#N/A')
   let count=0,mx=0,my=0,xx=0,yy=0,xy=0
   xs.forEach((x,i)=>{
    const y=ys[i]
    if(typeof x!=='number'||typeof y!=='number')return
    const dx=x-mx,dy=y-my
    count++;mx+=dx/count;my+=dy/count
    xx+=dx*(x-mx);yy+=dy*(y-my);xy+=dx*(y-my)
   })
   if(!xx||!yy)fail('#DIV/0!')
   return xy/Math.sqrt(xx*yy)
  }
  case 'SLN':return numeric(c)>0?(n()-k())/numeric(c):fail('#NUM!')
  case 'NPER':{
   const rate=n(),pay=k(),principal=numeric(c),future=numeric(args[3]??0),due=numeric(args[4]??0)
   if(rate<=-1||![0,1].includes(due))fail('#NUM!')
   if(!rate)return pay?-(principal+future)/pay:fail('#DIV/0!')
   const stream=pay*(1+rate*due)
   return Math.log((stream-rate*future)/(stream+rate*principal))/Math.log1p(rate)
  }
  case 'PMT':case 'FV':case 'PV':{
   if(args.length<3||args.length>5)fail('#ARGS!')
   const rate=n(),periods=k(),third=numeric(c),fourth=numeric(args[3]??0),due=numeric(args[4]??0)
   if(rate<=-1||periods<0||![0,1].includes(due))fail('#NUM!')
   const delta=Math.expm1(periods*Math.log1p(rate)),factor=1+delta
   const annuity=rate===0?periods:delta/rate*(1+rate*due)
   if(key==='PMT')return annuity?-(third*factor+fourth)/annuity:fail('#DIV/0!')
   if(key==='PV')return -(third*annuity+fourth)/factor
   return -(fourth*factor+third*annuity)
  }
  case 'NORMSDIST':
   if(args.length!==1)fail('#ARGS!')
   return normal(n())
  case 'NORMDIST':{
   if(args.length!==4)fail('#ARGS!')
   const sigma=numeric(c),z=(n()-k())/sigma
   if(sigma<=0)fail('#NUM!')
   return args[3]?normal(z):Math.exp(-z*z/2)/(sigma*Math.sqrt(2*Math.PI))
  }
  case 'EFFECT':case 'NOMINAL':{
   if(args.length!==2)fail('#ARGS!')
   const rate=n(),periods=Math.trunc(k())
   if(rate<=0||periods<1)fail('#NUM!')
   return key==='EFFECT'?Math.expm1(periods*Math.log1p(rate/periods)):periods*Math.expm1(Math.log1p(rate)/periods)
  }
  case 'SYD':{
   if(args.length!==4)fail('#ARGS!')
   const life=numeric(c),period=numeric(args[3])
   if(life<=0||period<1||period>life)fail('#NUM!')
   return (n()-k())*2*(life-period+1)/(life*(life+1))
  }
  case 'IPMT':case 'PPMT':{
   if(args.length<4||args.length>6)fail('#ARGS!')
   const rate=n(),per=k(),periods=numeric(c),pv=numeric(args[3]),future=numeric(args[4]??0),due=numeric(args[5]??0)
   if(per<1||per>periods||!Number.isInteger(per))fail('#NUM!')
   const payment=more('PMT',[rate,periods,pv,future,due]) as number
   const interest=rate===0||due&&per===1?0:rate*(more('FV',[rate,per-1,payment,pv,due]) as number)/(1+rate*due)
   return key==='IPMT'?interest:payment-interest
  }
  case 'XNPV':{
   if(groups.length!==3||groups[0].length!==1)fail('#ARGS!')
   const [,flows,days]=groups,rate=n(),cash=flows.filter(isNumber),dates=days.filter(isNumber)
   if(rate<=-1||!flows.length||flows.length!==days.length)fail('#NUM!')
   if(cash.length!==flows.length||dates.length!==days.length)fail('#VALUE!')
   const start=Math.floor(dates[0])
   if(start<1||dates.some(d=>d<start))fail('#NUM!')
   return cash.reduce<number>((total,v,i)=>total+v/(1+rate)**((Math.floor(dates[i])-start)/365),0)
  }
  case 'NPV':{
   if(args.length<2||n()<=-1)fail('#NUM!')
   let i=0
   return args.slice(1).reduce<number>((sum,v)=>typeof v==='number'?sum+v/(1+n())**(++i):sum,0)
  }
  case 'INDEX':{
   const list=groups[0],i=numeric(groups[1]?.[0]),j=numeric(groups[2]?.[0]??1)
   if(!Number.isInteger(i)||!Number.isInteger(j)||i<1||j<1||j>list.width||i*list.width>list.length)fail('#REF!')
   return list[(i-1)*list.width+j-1]
  }
  case 'XMATCH':case 'XLOOKUP':{
   const list=groups[1],lookup=key==='XLOOKUP',dest=groups[2],p=lookup?4:2
   if(!list||lookup&&!dest||groups.length>p+2)fail('#ARGS!')
   if(list.width!==1&&list.width!==list.length||lookup&&(dest.length!==list.length||dest.width!==list.width))fail('#VALUE!')
   const mode=numeric(groups[p]?.[0]??0),dir=numeric(groups[p+1]?.[0]??1)
   if(![-1,0,1].includes(mode)||![1,-1].includes(dir))fail('#VALUE!')
   const norm=(v:Value)=>typeof v==='string'?v.toLowerCase():v,target=norm(a)
   let found=-1,best:Value=0
   for(let i=dir===1?0:list.length-1;i>=0&&i<list.length;i+=dir){
    const v=norm(list[i])
    if(typeof v!==typeof target)continue
    if(v===target){found=i;break}
    if(mode===1&&v>target&&(found<0||v<best)||mode===-1&&v<target&&(found<0||v>best)){found=i;best=v}
   }
   if(found<0)return lookup&&groups[3]?groups[3][0]:fail('#N/A')
   return lookup?resolve(dest[found]):found+1
  }
  case 'MATCH':case 'VLOOKUP':case 'HLOOKUP':{
   const list=groups[1],dest=groups[2],table=key!=='MATCH',horizontal=key==='HLOOKUP'
   if(!list||groups.length>(table?4:3)||table&&!dest)fail('#ARGS!')
   if(!table&&list.width!==1&&list.width!==list.length)fail('#VALUE!')
   const stride=key==='VLOOKUP'?list.width:1,count=horizontal?list.width:list.length/stride
   const offset=table?numeric(dest[0])-1:0
   if(!Number.isInteger(offset)||offset<0||offset>=(horizontal?list.length/list.width:stride))fail('#REF!')
   const mode=table?Number(Boolean(groups[3]?.[0]??true)):numeric(dest?.[0]??1)
   if(![0,1,-1].includes(mode))fail('#VALUE!')
   const norm=(v:Value)=>typeof v==='string'?v.toLowerCase():v,target=norm(a)
   let found=-1
   for(let i=0;i<count;i++){
    const v=norm(list[i*stride])
    if(typeof v!==typeof target)continue
    if(!mode&&v===target){found=i;break}
    if(mode===1&&v<=target||mode===-1&&v>=target)found=i
   }
   if(found<0)fail('#N/A')
   return table?resolve(list[found*stride+offset*(horizontal?list.width:1)]):found+1
  }
  case 'COUNTA':return args.filter(v=>v!=='').length
  case 'PRODUCT':return nums.length?nums.reduce((v,x)=>v*x,1):0
  case 'SUMSQ':return nums.reduce((v,x)=>v+x*x,0)
  case 'MEDIAN':{const sorted=ordered(),i=sorted.length>>1;return sorted.length%2?sorted[i]:(sorted[i]+sorted[i-1])/2}
  case 'AND':return args.every(Boolean)
  case 'OR':return args.some(Boolean)
  case 'NOT':return !a
  case 'MOD':return k()?n()-k()*Math.floor(n()/k()):fail('#DIV/0!')
  case 'POWER':return n()**k()
  case 'SQRT':return Math.sqrt(n())
  case 'INT':return Math.floor(n())
  case 'SIGN':return Math.sign(n())
  case 'PI':return Math.PI
  case 'EXP':return Math.exp(n())
  case 'LN':return Math.log(n())
  case 'LOG10':return Math.log10(n())
  case 'FLOOR':case 'CEILING':{const f=b===undefined?1:k();return Math[key==='FLOOR'?'floor':'ceil'](n()/f)*f}
  case 'ROWS':case 'COLUMNS':{
   if(groups.length!==1)fail('#ARGS!')
   return key==='ROWS'?groups[0].length/groups[0].width:groups[0].width
  }
  case 'COUNTBLANK':return args.filter(x=>x==='').length
  case 'TEXTJOIN':{
   if(groups.length<3||groups[0].length!==1||groups[1].length!==1)fail('#ARGS!')
   const parts=args.slice(2).filter(v=>!b||v!=='').map(String)
   if(parts.reduce((len,v)=>len+v.length,0)+Math.max(0,parts.length-1)*s.length>32767)fail('#VALUE!')
   return parts.join(s)
  }
  case 'CLEAN':return s.replace(/[\x00-\x1f]/g,'')
  case 'PROPER':return s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu,(_,p:string,x:string)=>p+x.toUpperCase())
  case 'FIND':{
   const start=c===undefined?1:Math.trunc(numeric(c)),str=String(b)
   const idx=str.indexOf(s,start-1)
   if(start<1||start>str.length+1||idx<0)fail('#VALUE!')
   return idx+1
  }
  case 'SUBSTITUTE':{
   if(args.length<3||args.length>4)fail('#ARGS!')
   const from=String(b),to=String(c),nth=args.length===4?Math.trunc(numeric(args[3])):null
   if(nth!==null&&nth<1)fail('#VALUE!')
   if(!from)return s
   let offset=0,result='',count=0
   for(;;){
    const i=s.indexOf(from,offset)
    if(i<0)return result+s.slice(offset)
    result+=s.slice(offset,i)+(++count===nth||nth===null?to:from)
    if(result.length>32767)fail('#VALUE!')
    offset=i+from.length
   }
  }
  case 'REPLACE':{
   const start=Math.trunc(k())-1,len=Math.trunc(numeric(c))
   if(start<0||len<0||args.length!==4)fail('#VALUE!')
   return s.slice(0,start)+args[3]+s.slice(start+len)
  }
  case 'REPT':{
   const count=Math.trunc(k())
   if(count<0||s.length*count>32767)fail('#VALUE!')
   return s?s.repeat(count):''
  }
  case 'UNICHAR':{
   const cp=Math.trunc(n())
   if(cp<=0||cp>1114111||cp>=55296&&cp<=57343)fail('#VALUE!')
   return String.fromCodePoint(cp)
  }
  case 'UNICODE':return s.codePointAt(0)??fail('#VALUE!')
  case 'ROUND':case 'TRUNC':case 'ROUNDUP':case 'ROUNDDOWN':{
   const digits=b===undefined&&key==='TRUNC'?0:Math.trunc(k())
   if(digits>308)return n()
   if(digits< -308)return key==='ROUNDUP'&&n()?fail('#NUM!'):0
   const scale=(x:number,d:number)=>{const [m,e]=String(x).split('e');return Number(m+'e'+(Number(e||0)+d))}
   const v=scale(Math.abs(n()),digits)
   if(!Number.isFinite(v))return n()
   return Math.sign(n())*scale(key==='ROUND'?Math.round(v):key==='ROUNDUP'?Math.ceil(v):Math.floor(v),-digits)||0
  }
  case 'QUOTIENT':return k()?Math.trunc(n()/k()):fail('#DIV/0!')
  case 'ISEVEN':case 'ISODD':return Math.abs(Math.trunc(n()))%2===(key==='ISEVEN'?0:1)
  case 'EVEN':case 'ODD':{
   const m=Math.ceil(Math.abs(n()))
   return (n()<0?-1:1)*(m+(m%2===(key==='EVEN'?0:1)?0:1))
  }
  case 'FACT':{
   if(n()<0||n()>=171)fail('#NUM!')
   let result=1
   for(let i=2;i<=n();i++)result*=i
   return result
  }
  case 'GCD':case 'LCM':{
   if(!nums.length||nums.some(v=>v<0||!Number.isSafeInteger(Math.trunc(v))))fail('#NUM!')
   return nums.map(Math.trunc).reduce((x,y)=>{
    let i=x,j=y
    while(j)[i,j]=[j,i%j]
    const v=key==='GCD'?i:i?x/i*y:0
    return Number.isSafeInteger(v)?v:fail('#NUM!')
   })
  }
  case 'LOG':return Math.log(n())/Math.log(b===undefined?10:k())
  case 'DEGREES':return n()*180/Math.PI
  case 'RADIANS':return n()*Math.PI/180
  case 'SIN':case 'COS':case 'TAN':case 'ASIN':case 'ACOS':case 'ATAN':
  case 'SINH':case 'COSH':case 'TANH':return Math[key.toLowerCase() as 'sin'](n())
  case 'TIME':{
   const parts=[n(),k(),numeric(c)].map(Math.trunc)
   const seconds=parts[0]*3600+parts[1]*60+parts[2]
   if(seconds<0||parts.some(v=>v>32767))fail('#NUM!')
   return seconds%86400/86400
  }
  case 'HOUR':case 'MINUTE':case 'SECOND':{
   if(n()<0)fail('#NUM!')
   const seconds=Math.round(n()%1*86400)%86400
   return key==='HOUR'?Math.floor(seconds/3600):key==='MINUTE'?Math.floor(seconds/60)%60:seconds%60
  }
  case 'WEEKDAY':{
   const d=Math.floor(n()),type=b===undefined?1:Math.trunc(k())
   if(d<0||d>2958465||![1,2,3,11,12,13,14,15,16,17].includes(type))fail('#NUM!')
   const start=type===1?0:type>=11?(type-10)%7:1
   return (d+6-start+7)%7+(type===3?0:1)
  }
  case 'LEN':return s.length
  case 'UPPER':return s.toUpperCase()
  case 'LOWER':return s.toLowerCase()
  case 'TRIM':return s.trim().replace(/\s+/g,' ')
  case 'LEFT':case 'RIGHT':{
   const length=b===undefined?1:Math.trunc(k())
   if(length<0)fail('#VALUE!')
   return key==='LEFT'?s.slice(0,length):length?s.slice(-length):''
  }
  case 'MID':{
   const start=Math.trunc(k())-1,length=Math.trunc(numeric(c))
   if(start<0||length<0)fail('#VALUE!')
   return s.slice(start,start+length)
  }
  case 'CONCATENATE':case 'CONCAT':if(args.reduce<number>((n,x)=>n+String(x).length,0)>32767)fail('#LIMIT!');return args.join('')
  case 'EXACT':return a===b
  case 'VALUE':return n()
  case 'ISNUMBER':return typeof a==='number'
  case 'ISTEXT':return typeof a==='string'&&a!==''
  case 'LARGE':case 'SMALL':{
   const list=groups[0].filter(x=>typeof x==='number').sort((a,b)=>a-b)
   const i=numeric(groups[1]?.[0]);return list[key==='LARGE'?list.length-i:i-1]??fail('#NUM!')
  }
  case 'RANK':{
   const list=groups[1]||[]
   if(!list.includes(a))fail('#N/A')
   return 1+list.filter(v=>typeof v==='number'&&(groups[2]?.[0]?v<Number(a):v>Number(a))).length
  }
  case 'SUMIF':case 'COUNTIF':{
   if(!groups[1])fail('#ERROR!')
   const test=condition(groups[1][0])
   const list=groups[2]||groups[0]
   return groups[0].reduce<number>((total,x,i)=>{
    const yes=test(x)
    return total+(yes?(key==='COUNTIF'?1:amount(list[i])):0)
   },0)
  }
  default:fail('#NAME?')
 }
}
