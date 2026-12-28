import './settings'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {website} from 'virtual:runtime'
import {App} from './App'
import {closeDialog,fresh,hooks,reset,sample,stopRecovery,switchTo,togglePanel} from './calc/book'
import {app,emit,narrow} from './calc/state'
import {pack,prepare,setOutputGuard,unpack} from './core/workbook'
import {Grid} from './core/engine'
import {spanish,t} from './language'
import * as workspace from './private/workspace'
import {start} from './saving/autosave'
import {Recovery} from './saving/Recovery'
import './style.css'

document.documentElement.lang=spanish()?'es':'en'
app.sheets=prepare([{name:'1',grid:new Grid()}])
app.leftClosed=narrow()
hooks.leavePrivate=workspace.reset
setOutputGuard(workspace.warn)
workspace.startWorkspace({
 close:closeDialog,started:stopRecovery,
 capture:()=>JSON.stringify([app.title,pack(app.sheets)]),
 restore:text=>{const [name,data]=JSON.parse(text) as [string,string];reset(name,unpack(data),'protected')}
})
async function open(){
 const openLast=await start({
  t,name:()=>app.title,blank:fresh,busy:()=>app.dragging,
  steps:{read:()=>[app.undo,app.redo],write:(undo,redo)=>{Object.assign(app,{undo,redo});emit()}},
  pack:()=>({body:JSON.stringify([app.title,app.active,pack(app.sheets)])}),
  open:body=>{
   const [name,active,data]=JSON.parse(body) as [string,number,string]
   reset(name,unpack(data),'file')
   if(app.sheets[active])switchTo(active)
  }
 })
 const root=createRoot(document.getElementById('root')!)
 flushSync(()=>root.render(<Recovery><App/></Recovery>))
 if(!await openLast())sample('start')
 if(matchMedia('(min-width:981px)').matches)togglePanel('home')
}
void open()
if(website&&'serviceWorker' in navigator)void navigator.serviceWorker.register('./sw.js')
