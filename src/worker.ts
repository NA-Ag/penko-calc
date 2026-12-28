import {execute,type Outcome,type Run,type ScriptError,type Trace} from './core/language'
import {Grid,link} from './core/engine'
import type {GridSheet,Iteration,Styles,Tables,Value} from './core/types'

/** Starts a script, or continues the one that is paused. */
export interface ScriptRequest{
 step:boolean;breaks:number[];watch:string[]
 source?:string;active?:number;tables?:Tables;styles?:Styles
 sheets?:{name:string;iteration?:Iteration|null;merges?:string[];styles?:Styles;tables?:Tables;cells:Map<string,string>}[]
}
export type ScriptReply=
 {done:false;value:Trace&{watch:[string,Value][]}}|
 {done:true;value:Outcome;ms:number}|
 {error:string;line?:number;col?:number;destination?:string}

let runner:Run|null=null,start=0,working:Grid
onmessage=({data}:MessageEvent<ScriptRequest>)=>{
 const reply=(message:ScriptReply)=>postMessage(message)
 try{
  if(data.source!==undefined){
   start=performance.now()
   const sheets=data.sheets!.map((s):GridSheet=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.cells)}))
   link(sheets)
   runner=execute(data.source,sheets[data.active!].grid,{tables:data.tables,styles:data.styles,trace:true,inspect:g=>{working=g}})
  }
  while(runner){
   const next=runner.next()
   if(next.done){reply({done:true,value:next.value,ms:performance.now()-start});runner=null;break}
   if(data.step||data.breaks.includes(next.value.line)){
    const watch=(data.watch||[]).slice(0,10).map((id):[string,Value]=>[id,working.show(id)])
    reply({done:false,value:{...next.value,watch}});break
   }
  }
 }catch(e){
  const {message,line,col,destination}=e as ScriptError
  reply({error:message,line,col,destination})
 }
}
