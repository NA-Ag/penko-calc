import {spawn} from 'virtual:runtime'
import {isRandom,type Grid} from '../core/engine'
import type {Value} from '../core/types'
import type {CalculateReply,CalculateRequest} from '../calculate'
import {app,grid} from './state'

/** Formulas on screen are calculated away from the interface. A newer revision discards older results. */
let worker:Worker|null=null,grids:Grid[]|null=null,failed=false,known=-1,flushing=false
const queued=new Set<string>(),pending=new Set<string>()
export const painted=new Map<string,Value>()
let ready:(ids:string[])=>void=()=>{}
export const onResults=(fn:typeof ready)=>{ready=fn}
const post=(message:CalculateRequest)=>worker?.postMessage(message)

export function discardWorker(){
 worker?.terminate();worker=null;grids=null;known=-1
 pending.clear();queued.clear();painted.clear()
}
/** Keeps the worker between tabs until the sheets themselves change. */
export function checkWorker(){
 if(grids&&(grids.length!==app.sheets.length||app.sheets.some((s,i)=>s.grid!==grids![i])))discardWorker()
}
export const sendPatch=(patch:[string,string][])=>post({active:app.active,patch})

/** The value to paint, or … while it is being calculated. */
export function screenValue(id:string):Value{
 const g=grid(),value=g.cells.get(id)
 if(!value?.startsWith('=')||g.cache.has(id)||!window.Worker||failed||g.arrayState.count||app.sheets.some(s=>s.grid.volatile.size&&isRandom(s.grid)))return g.show(id)
 if(known!==app.revision){
  known=app.revision;painted.clear();queued.clear();pending.clear()
 }
 if(!worker){
  worker=spawn('calculate')
  worker.onmessage=({data}:MessageEvent<CalculateReply>)=>{
   if(data.version!==app.revision)return
   for(const [k,v] of data.results){painted.set(k,v);pending.delete(k)}
   ready(data.results.map(([k])=>k))
  }
  worker.onerror=()=>{failed=true;discardWorker();ready([])}
  grids=app.sheets.map(s=>s.grid)
  post({sheets:app.sheets.map(s=>({name:s.name,iteration:s.iteration,tables:s.tables,cells:s.grid.cells})),active:app.active,version:app.revision,keys:[]})
 }
 if(painted.has(id))return painted.get(id)!
 if(!pending.has(id))queued.add(id)
 if(!flushing){
  flushing=true
  queueMicrotask(()=>{
   flushing=false
   if(!worker||known!==app.revision||!queued.size)return
   const keys=[...queued];queued.clear()
   for(const k of keys)pending.add(k)
   post({keys,version:app.revision,active:app.active})
  })
 }
 return '…'
}
