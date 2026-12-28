import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {website} from 'virtual:runtime'
import {App} from './App'
import {closeDialog,hooks,reset,sample,stopRecovery,togglePanel} from './calc/book'
import {app,narrow} from './calc/state'
import {pack,prepare,setOutputGuard,unpack} from './core/workbook'
import {Grid} from './core/engine'
import {spanish} from './language'
import * as workspace from './private/workspace'
import './style.css'

document.documentElement.lang=spanish()?'es':'en'
app.sheets=prepare([{name:'1',grid:new Grid()}])
app.leftClosed=narrow()
hooks.leavePrivate=workspace.reset
setOutputGuard(workspace.warn)
workspace.startWorkspace({
 close:closeDialog,started:stopRecovery,
 capture:()=>JSON.stringify([app.title,pack(app.sheets)]),
 restore:text=>{const [name,data]=JSON.parse(text) as [string,string];reset(name,unpack(data))}
})
const root=createRoot(document.getElementById('root')!)
flushSync(()=>root.render(<App/>))
sample()
if(matchMedia('(min-width:981px)').matches)togglePanel('home')
if(website&&'serviceWorker' in navigator)void navigator.serviceWorker.register('./sw.js')
