import {Mascot} from './components/Mascot'
import {useEffect,useLayoutEffect,useRef,type ComponentProps} from 'react'
import {createPortal} from 'react-dom'
import {icon} from 'virtual:runtime'
import {addSheet,closeDialog,confirmReplace,enter,focusMode,fresh,hidePanel,record,redo,select,setTitle,sumSelection,switchTo,togglePanel,toggleTheme,undo} from './calc/book'
import {app,emit,key,narrow,useApp} from './calc/state'
import {setZoom} from './calc/tools'
import {stopPointing,suggest} from './calc/typing'
import {dom} from './calc/viewport'
import {Panel} from './components/Panel'
import {sections} from './components/sections'
import {commitText,editKeys,SheetView} from './components/SheetView'
import {Button,Modal} from './components/ui'
import {point} from './core/engine'
import {commandsMenu} from './dialogs/commands'
import {chooseFile,filesMenu,help,library,openFile,save,settings,switchLanguage,workbookStats} from './dialogs/files'
import {renameDialog} from './dialogs/rename'
import {templates} from './dialogs/templates'
import {Icon,type IconName} from './icons'
import {spanish,t,useLanguage} from './language'
import {PrivatePanel} from './private/PrivatePanel'
import {vault} from './private/workspace'
import {safeToClose} from './saving/autosave'
import {keepPreferences} from './saving/preferences'
import {SaveNotice,SaveStatus} from './saving/SavedFiles'

const recordHint=()=>t('Record cell writes, bold, colours, sorts and charts on one sheet. Stop appends code to Studio.','Graba cambios de celda, negrita, colores, orden y gráficos en una hoja. Parar añade el código al editor.')
function Header(){
 const s=useApp(),es=t('','es')
 return <header>
  <button id="left" type="button" aria-label={s.focus?t('Exit focus','Salir del enfoque'):t('File tools','Archivo')} onClick={()=>{
   if(app.focus)return focusMode()
   if(narrow())hidePanel()
   app.leftClosed=!app.leftClosed;emit()
  }}>{s.focus?'⤢':'☰'}</button>
  <img src={icon} width="42" height="42" alt=""/><strong>Penko <b>Calc</b></strong>
  <input id="title" aria-label={t('Workbook','Libro')} value={s.title} onChange={e=>setTitle(e.target.value)}/>
  <button id="record" type="button" title={recordHint()} className={s.recording?'recording':undefined} onClick={record}>{s.recording?t('■ Stop','■ Parar'):t('● Record','● Grabar')}</button>
  <button id="language" type="button" aria-label={es?'English':'Español'} onClick={switchLanguage}>{es?'EN':'ES'}</button>
  <button id="help" type="button" aria-label={t('Help','Ayuda')} onClick={help}>?</button>
  <button id="save" type="button" className="solid" onClick={save}>{t('Save','Guardar')}</button>
  <button id="right" type="button" aria-label={t('Show tools','Mostrar herramientas')} onClick={()=>{
   if(app.focus)return focusMode()
   if(app.section)hidePanel()
   app.rightClosed=!app.rightClosed;emit()
  }}>☷</button>
 </header>
}
function Tool({id,name,...props}:{id:IconName;name:string}&ComponentProps<'button'>){
 return <button id={id} type="button" {...props}><Icon name={id}/>{name}</button>
}
/** The left rail. On a phone it covers the sheet and closes after each choice. */
function Tools(){
 const s=useApp()
 return <nav id="tools" aria-label={t('Workbook actions','Acciones del libro')} inert={s.leftClosed||s.focus} onClick={()=>{if(narrow()){app.leftClosed=true;emit()}}}>
  <button type="button" className="brand" aria-label={t('Workbook statistics','Estadísticas del libro')} onClick={workbookStats}><Mascot><img src={icon} alt=""/></Mascot></button>
  <Tool id="files" name={t('Files','Archivos')} aria-expanded={!!s.dialog?.className?.includes('fileDrawer')} onClick={filesMenu}/>
  <Tool id="new" name={t('New','Nuevo')} onClick={()=>confirmReplace(fresh)}/>
  <Tool id="open" name={t('Open','Abrir')} onClick={chooseFile}/>
  <Tool id="desktopSave" name={t('Save','Guardar')} onClick={save}/>
  <Tool id="templates" name={t('Templates','Plantillas')} onClick={templates}/>
  <Tool id="library" name={t('Library','Biblioteca')} className={s.recovery?'recovering':undefined} onClick={()=>library('book')}/>
  <hr/>
  <Tool id="undo" name={t('Undo','Deshacer')} disabled={!s.undo.length} onClick={undo}/>
  <Tool id="redo" name={t('Redo','Rehacer')} disabled={!s.redo.length} onClick={redo}/>
  <hr/>
  <Tool id="sum" name={t('Sum','Suma')} onClick={sumSelection}/>
  <Tool id="desktopRecord" name={s.recording?t('Stop','Parar'):t('Record','Grabar')} title={recordHint()} className={s.recording?'recording':undefined} onClick={record}/>
  <Tool id="focus" name={t('Focus','Enfoque')} onClick={focusMode}/>
  <Tool id="theme" name={s.dark?t('Light mode','Modo claro'):t('Dark mode','Modo oscuro')} onClick={toggleTheme}/>
  <Tool id="settings" name={t('Settings','Ajustes')} onClick={settings}/>
 </nav>
}
function Ribbon(){
 const s=useApp()
 return <nav id="ribbon" aria-label={t('Editing tools','Herramientas de edición')} inert={s.rightClosed||s.focus}>
  {sections().map(({id,name})=><Tool key={id} id={id} name={name} aria-expanded={s.section===id} onClick={()=>togglePanel(id)}/>)}
  <button id="collapse" type="button" aria-expanded={!!s.section} aria-label={t('Toggle panel','Alternar panel')} onClick={()=>s.section?hidePanel():togglePanel(s.lastSection)}><Icon name="collapse"/></button>
 </nav>
}
function FormulaBar(){
 const {view,stamp}=useApp(),address=useRef<HTMLInputElement>(null),search=t('Find a tool','Buscar herramienta')+' · Ctrl+K',pick=t('Choose a value','Elegir un valor')
 // Both fields are typed in freely and follow the active cell after every change.
 useLayoutEffect(()=>{address.current!.value=view.cell;dom.raw.value=view.raw},[stamp])
 return <section id="formula">
  <button id="exitFocus" type="button" onClick={focusMode}>{t('Exit focus','Salir del enfoque')}</button>
  <input id="address" ref={address} aria-label={t('Cell','Celda')} spellCheck={false} onKeyDown={e=>{
   if(e.key!=='Enter')return
   try{
    const points=e.currentTarget.value.trim().toUpperCase().split(':').map(a=>point(a.trim()))
    if(points.length>2)throw Error()
    select(...points[0])
    if(points.length===2)select(...points[1],true)
   }catch{e.currentTarget.select()}
  }}/>
  <i><button id="fx" type="button" aria-label={t('Formula tools','Herramientas de fórmulas')} onClick={()=>togglePanel('formulas')}>ƒx</button></i>
  <input id="raw" ref={el=>{if(el)dom.raw=el}} aria-label={t('Formula','Fórmula')} autoComplete="off" spellCheck={false} maxLength={32767} readOnly={view.readOnly} onKeyDown={editKeys} onInput={e=>{stopPointing();suggest(e.currentTarget)}} onBlur={e=>{stopPointing();suggest(null);if(!e.currentTarget.readOnly)commitText(e.currentTarget.value)}}/>
  <select id="picker" hidden={!view.choices} aria-label={pick} value={view.choices?.includes(view.picked)?view.picked:''} onChange={e=>enter([[key(),e.target.value?"'"+e.target.value:'']])}>
   <option value="">{pick}</option>{view.choices?.map(value=><option key={value}>{value}</option>)}
  </select>
  <button id="commands" type="button" title={search} aria-label={search} onClick={commandsMenu}><Icon name="find"/>{t('Tools','Herramientas')}</button>
 </section>
}
function Footer(){
 const {sheets,active,view,dirty,zoom}=useApp(),tabs=useRef<HTMLDivElement>(null),name=sheets[active].name
 useLayoutEffect(()=>{tabs.current!.querySelector('.current')?.scrollIntoView({block:'nearest',inline:'nearest'})},[active,sheets.length,name])
 return <footer>
  <button id="add" type="button" aria-label={t('Add sheet','Añadir hoja')} onClick={addSheet}>＋</button>
  <div id="tabs" ref={tabs}>{sheets.map((s,i)=><button key={i} type="button" className={[i===active&&'current',s.protection&&'protectedSheet'].filter(Boolean).join(' ')} title={i===active?t('Rename sheet','Renombrar hoja'):s.name} onClick={()=>i===active?renameDialog():switchTo(i)}>{s.name}</button>)}</div>
  <span id="stats">{view.stats}</span><SaveStatus dirty={dirty}/><output>{view.status}</output>
  <button id="zoom" type="button" onClick={()=>setZoom(zoom>=1.5?.75:zoom+.25)}>{Math.round(zoom*100)+'%'}</button>
 </footer>
}
function MainDialog(){
 const {dialog,dialogId}=useApp()
 if(!dialog)return null
 const {title,text,alert,body,actions,className,busy}=dialog
 return <Modal className={className} blocked={!!busy} onCancel={closeDialog} labelledBy="heading">
  <div className="head"><strong id="heading">{title}</strong><button id="close" type="button" disabled={busy} aria-label={t('Close','Cerrar')} onClick={closeDialog}>✕</button></div>
  {alert&&<p role="alert">{alert}</p>}
  <div id="content" key={dialogId}>
   {text&&<p>{text}</p>}{body}
   {actions?.map(action=><Button key={action.label} primary={action.primary} onClick={action.run}>{action.label}</Button>)}
  </div>
 </Modal>
}
/** Shortcuts and layout changes that belong to the whole window. */
function useWindow(){
 useEffect(()=>{
  const phone=matchMedia('(max-width:690px)')
  const resize=()=>{app.leftClosed=phone.matches;app.rightClosed=false;app.panelStamp++;emit()}
  function keydown(e:KeyboardEvent){
   if(app.dialog||vault.get().view){if((e.ctrlKey||e.metaKey)&&e.key==='s')e.preventDefault();return}
   const leave=()=>{e.preventDefault();(document.activeElement as HTMLElement|null)?.blur()}
   if(e.key==='Escape'){
    if(app.section)hidePanel()
    else if(app.focus)focusMode()
    else if(narrow()){app.leftClosed=true;emit()}
   }
   if(!e.ctrlKey&&!e.metaKey)return
   if(e.key==='s'){leave();if(!app.dialog)save()}
   else if(e.key.toLowerCase()==='k'){leave();if(!app.dialog)commandsMenu()}
   else if(e.key==='f'){e.preventDefault();togglePanel('find')}
  }
  function pointerdown(e:PointerEvent){
   if(narrow()&&!app.leftClosed&&!(e.target instanceof Element&&e.target.closest('#tools,#left'))){app.leftClosed=true;emit()}
  }
  const leaving=(e:BeforeUnloadEvent)=>{if(app.dirty&&!safeToClose()){e.preventDefault();e.returnValue=true}}
  phone.addEventListener('change',resize);addEventListener('keydown',keydown);document.addEventListener('pointerdown',pointerdown);addEventListener('beforeunload',leaving)
  return()=>{phone.removeEventListener('change',resize);removeEventListener('keydown',keydown);document.removeEventListener('pointerdown',pointerdown);removeEventListener('beforeunload',leaving)}
 },[])
}
// The website's own title stays until there is a real workbook name.
const pageTitle=document.title
export function App(){
 const s=useApp()
 useLanguage();useWindow()
 useLayoutEffect(()=>{
  const {classList}=document.body
  classList.toggle('dark',s.dark);classList.toggle('focus',s.focus);classList.toggle('leftClosed',s.leftClosed);classList.toggle('rightClosed',s.rightClosed)
 },[s.dark,s.focus,s.leftClosed,s.rightClosed])
 useEffect(()=>keepPreferences({dark:s.dark,lines:s.lines,zoom:s.zoom,spanish:spanish()}))
 useEffect(()=>{document.title=s.title&&s.title!==t('Classroom supplies','Material escolar')?s.title+' · Penko Calc':pageTitle},[s.title])
 return <>
  <Header/><Tools/><Ribbon/><Panel/><FormulaBar/><SheetView/><Footer/>
  <input ref={el=>{if(el)dom.file=el}} type="file" id="file" accept=".xlsx,.ods,.csv,.tsv,.pcalc,.pcalcx" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void openFile(file);e.target.value=''}}/>
  <MainDialog/><PrivatePanel/><SaveNotice/>
  {s.paper&&createPortal(<div id="paper">{s.paper}</div>,document.body)}
 </>
}
