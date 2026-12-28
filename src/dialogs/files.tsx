import {useEffect,useState} from 'react'
import {website} from 'virtual:runtime'
import {SavedFiles} from '../saving/SavedFiles'
import {askReplace,attempt,closeDialog,confirmReplace,dialogGuard,enter,fresh,locale,modal,openDialog,problem,reset,focusMode,sample,startRecovery,stopRecovery,sync,togglePanel,toggleLines,hidePanel,updateDialog} from '../calc/book'
import {app,grid,sheet} from '../calc/state'
import {dom} from '../calc/viewport'
import {Act,Leave,WorkbookName} from '../components/actions'
import {Button,Field,still,useLive} from '../components/ui'
import {Grid} from '../core/engine'
import {csvOut,ods,readOffice,xlsx} from '../core/files'
import {entry,recover,seal,store,unseal,type Entry} from '../core/library'
import {errorText,isNumber,type ImportInfo,type Sheet,type SheetInput} from '../core/types'
import {download,pack,unpack} from '../core/workbook'
import {ImportPanel} from '../importer'
import {t,toggleLanguage} from '../language'
import {isPrivate,openMenu,warn} from '../private/workspace'
import {gallery} from './charts'
import {templates} from './templates'

export const nativeLimit=128*1024*1024,otherLimit=16000000
const extension=(name:string)=>name.split('.').pop()!.toLowerCase()
export const warning=()=>t('XLSX transfers plain cells and basic formulas. Basic formatting transfers. Dates, charts, comments, validation and macros may be lost. ODS transfers stored values only. CSV uses one sheet. Keep your original.','XLSX transfiere celdas y fórmulas básicas. Conserva estilos básicos. Se pueden perder fechas, gráficos, notas, reglas y macros. ODS solo transfiere valores guardados. CSV usa una hoja. Conserva el original.')

/** Lists what an imported file lost. */
function importNotes(book:SheetInput[]){
 const notes:string[]=[]
 const labels:[keyof ImportInfo,string][]=[
  ['tables',t('Named tables imported without Excel filters or table styling','Tablas con nombre importadas sin filtros ni estilos de tabla de Excel')],
  ['omittedTables',t('Table definitions skipped','Definiciones de tabla omitidas')],
  ['unknownErrors',t('Unrecognized errors loaded as text','Errores desconocidos cargados como texto')],
  ['unchecked',t('Formula results not compared with saved values','Resultados de fórmulas sin comparar con valores guardados')],
  ['shared',t('Shared formulas rebuilt','Fórmulas compartidas reconstruidas')],
  ['unresolved',t('Missing formulas · check cached values or blanks','Fórmulas ausentes · revisa los valores guardados o vacíos')],
  ['dates',t('Date values converted from 1904','Fechas convertidas desde 1904')],
  ['arrays',t('Array or data table formulas (saved values used when available)','Matrices o tablas de datos (se usan valores guardados si existen)')],
  ['hidden',t('Hidden items now visible','Elementos ocultos ahora visibles')],
  ['merges',t('Merged ranges shown separately','Rangos combinados mostrados por separado')],
  ['chartCount',t('Live charts rebuilt with simplified formatting','Gráficos vinculados con formato simplificado')],
  ['drawings',t('Drawing layers partially or fully omitted','Capas de dibujo omitidas total o parcialmente')],
  ['conditional',t('Conditional rules rebuilt with simplified colours and thresholds','Reglas condicionales reconstruidas con colores y límites simplificados')],
  ['skippedRules',t('Unsupported or overlapping conditional rules skipped','Reglas condicionales incompatibles o superpuestas omitidas')],
  ['validations',t('Rules omitted or incomplete','Reglas omitidas o incompletas')],
  ['panes',t('Pane splits simplified','Divisiones de paneles simplificadas')]
 ]
 for(const {name,info} of book){
  if(!info)continue
  for(const [key,label] of labels)if(info[key])notes.push(name+' · '+label+' × '+info[key])
  if(info.differences?.length)notes.push(name+' · '+t('Recalculation differs from the saved result. Check these cells','El recálculo difiere del resultado guardado. Revisa estas celdas')+' · '+info.differences.join(', '))
  if(info.iterative)notes.unshift(t('Iterative calculation is on. Review circular results under Formulas. Keep the original file.','Cálculo iterativo activo. Revisa los resultados circulares en Fórmulas. Conserva el archivo original.'))
  if(info.oldDates)notes.push(t('Check formula dates from the 1904 calendar.','Revisa fechas de fórmulas del calendario de 1904.'))
 }
 return notes
}
/** Lists what an Excel copy of the workbook would lose. */
function exportNotes(book:Sheet[]){
 const counts=new Map<string,number>(),add=(label:string)=>counts.set(label,(counts.get(label)||0)+1)
 for(const s of book){
  if(s.grid.arrays.size)add(t('Sheets with array results exported as values','Hojas con matrices exportadas como valores'))
  if(s.chart)add(t('Charts rebuilt with simplified layout','Gráficos con diseño simplificado'))
  if(s.pivot)add(t('Pivot settings','Ajustes de tabla dinámica'))
  if(s.protection)add(t('Sheet protection','Protección de hoja'))
  if(s.flow)add(t('Relationship canvas','Lienzo de relaciones'))
  if(s.relationship)add(t('Table relationship','Relación entre tablas'))
  if(s.views?.length)add(t('Interactive reports','Informes interactivos'))
  if(s.query)add(t('Saved query','Consulta guardada'))
  if(Object.keys(s.tables).length)add(t('Sheets with named tables','Hojas con tablas nombradas'))
  for(const style of s.styles.values()){
   if(style.note)add(t('Note','Nota'))
   if(style.locked)add(t('Cell lock','Bloqueo de celda'))
   if(style.visual||isNumber(style.above)||isNumber(style.below))add(t('Conditional highlight','Resaltado condicional'))
   if(style.rule==='number'||style.choices&&(style.choices.some(v=>/[,"\n\r]/.test(v))||style.choices.join(',').length>253))add(t('Validation rule','Regla de validación'))
  }
 }
 const notes=[...counts].map(([label,n])=>label+' × '+n)
 return notes.length?[t('Keep a native copy. XLSX omits or simplifies these features.','Conserva una copia nativa. XLSX omite o simplifica estas funciones.'),...notes]:[]
}
const Notes=({lines}:{lines:string[]})=>lines.length?<div className="compatibility">{lines.map((line,i)=><div key={i}>{line}</div>)}</div>:null

function writeCopy(ext:string){
 warn(()=>attempt(()=>{
  const blob=ext==='xlsx'?xlsx(app.sheets):ext==='ods'?ods(app.sheets):ext==='csv'?new Blob([csvOut(grid())]):new Blob([pack(app.sheets)])
  if(ext==='pcalc'&&blob.size>nativeLimit)throw Error('#LIMIT!')
  download((app.title||'Calc')+'.'+ext,blob,true)
  if(ext==='pcalc'&&app.dirty)modal(t('Check your download','Comprueba la descarga'),t('Confirm that the .pcalc file was saved before closing this workbook.','Confirma que se guardó el archivo .pcalc antes de cerrar este libro.'),[
   {label:t('File saved','Archivo guardado'),run:()=>{app.dirty=false;sync();closeDialog()},primary:true},
   {label:t('Try again','Volver a intentar'),run:save}
  ])
  else{sync();closeDialog()}
 }))
}
export function save(){
 openDialog({title:t('Save a copy','Guardar una copia'),text:warning()+' '+t('Saved version passwords do not encrypt downloads.','Las contraseñas de las versiones guardadas no cifran las descargas.'),body:<>
  <Notes lines={exportNotes(app.sheets)}/>
  <Act run={()=>encryptedCopy()}>{t('Encrypted workbook','Libro cifrado')+' · .pcalcx'}</Act>
  {[['pcalc','Penko Calc'],['xlsx','Excel'],['ods','OpenDocument'],['csv','CSV']].map(([ext,label])=><Button key={ext} primary={ext==='pcalc'} onClick={()=>writeCopy(ext)}>{label+' · .'+ext}</Button>)}
 </>})
}
export const chooseFile=()=>confirmReplace(()=>dom.file.click())
export async function openFile(file:File){
 const ext=extension(file.name),name=file.name.replace(/\.[^.]+$/,'')
 openDialog({title:t('Opening…','Abriendo…'),busy:true})
 try{
  if(file.size>(ext==='pcalc'?nativeLimit:otherLimit))throw Error()
  if(ext==='pcalcx')return encryptedCopy(file)
  if(ext==='csv'||ext==='tsv')return previewImport(await file.text(),file.name)
  let data:SheetInput[]
  if(ext==='pcalc')data=unpack(await file.text())
  else if(ext==='xlsx'||ext==='ods')data=await readOffice(new Uint8Array(await file.arrayBuffer()),ext==='ods',(sheet,n,total)=>{
   if(app.dialog?.busy)updateDialog({title:t('Opening','Abriendo')+' · '+sheet+' · '+Math.floor(100*n/total)+'%'})
  })
  else throw Error()
  if(data.some(s=>typeof s.name!=='string'))throw Error()
  reset(name,data,'file');closeDialog()
  if(ext!=='pcalc')openDialog({title:t('Import summary','Resumen de importación'),text:warning(),body:<>
   {ext==='xlsx'&&<Notes lines={importNotes(data)}/>}
   {sheet().chart&&<Act primary run={gallery}>{t('Chart gallery','Galería de gráficos')}</Act>}
  </>})
 }catch(e){problem(e)}
}
export function previewImport(text:string,filename?:string){
 const clipboard=!filename
 openDialog({title:clipboard?t('Paste special','Pegado especial'):filename,body:<ImportPanel text={text} filename={filename} x={clipboard?app.x:1} y={clipboard?app.y:1} grid={grid()} commit={writes=>{
  try{
   closeDialog()
   if(clipboard)enter(writes)
   else reset(filename.replace(/\.[^.]+$/,''),[{name:t('Data','Datos'),grid:new Grid(writes)}],'file')
  }catch(e){problem(e)}
 }}/>})
}

function EncryptedCopy({file}:{file?:File}){
 const [password,setPassword]=useState(''),[again,setAgain]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),live=useLive()
 async function go(){
  if(!password.trim()||!file&&password!==again)return setStatus(t('Check the passphrase fields.','Revisa los campos de contraseña.'))
  setBusy(true);setStatus('…')
  try{
   if(file){
    const data=unpack(await unseal(new Uint8Array(await file.arrayBuffer()),password))
    if(!live())return
    reset(file.name.replace(/\.pcalcx$/i,''),data,'protected')
   }else{
    const blob=await seal(pack(app.sheets),password)
    if(!live())return
    download((app.title||'Calc')+'.pcalcx',blob)
   }
   closeDialog()
  }catch(e){
   setStatus(errorText(e)==='#LIMIT!'?'#LIMIT!':t('Check the file and passphrase.','Revisa el archivo y la contraseña.'))
   setBusy(false)
  }finally{setPassword('');setAgain('')}
 }
 const props={type:'password',autoComplete:file?'current-password':'new-password',onKeyDown:(e:{key:string})=>{if(e.key==='Enter'&&!busy)void go()}}
 return <>
  <div className="pivotFields">
   <Field label={t('Passphrase','Contraseña')} value={password} onChange={setPassword} focus {...props}/>
   {!file&&<Field label={t('Repeat passphrase','Repite la contraseña')} value={again} onChange={setAgain} {...props}/>}
  </div>
  <p role="status">{status}</p>
  <Button primary disabled={busy} onClick={()=>void go()}>{file?t('Unlock workbook','Desbloquear libro'):t('Download encrypted copy','Descargar copia cifrada')}</Button>
 </>
}
function encryptedCopy(file?:File){
 openDialog({title:t('Encrypted workbook','Libro cifrado'),text:t('A lost passphrase cannot be recovered.','Una contraseña perdida no se puede recuperar.'),body:<EncryptedCopy file={file}/>})
}

export function help(){
 modalText('Penko Calc',[
  t('Type to enter a value. Double-click or use F2 to edit. Drag to select a range. Use the address box to jump to XFD1048576. Click the current sheet tab to rename it.','Escribe un valor. Usa doble clic o F2 para editar. Arrastra para seleccionar. Usa el cuadro de dirección para ir a XFD1048576. Pulsa la pestaña activa para cambiar su nombre.'),
  '=SUM(A1:A5)   ·   =IF(B2>0,B2*2,0)\nSUM · AVERAGE · MIN · MAX · COUNT · IF · ABS · ROUND',
  t('Use English function names, decimal points and commas. Use Budget!A1 for a sheet reference. Save a .pcalc copy to keep all sheets.','Usa funciones en inglés, punto decimal y comas. Usa Presupuesto!A1 para otra hoja. Guarda una copia .pcalc para conservar todas las hojas.'),
  t('Select a range such as A1:D7. Ctrl+D fills down and Ctrl+R fills right. Ctrl+B, I or U changes text formatting.','Selecciona un rango como A1:D7. Ctrl+D rellena hacia abajo y Ctrl+R hacia la derecha. Ctrl+B, I o U cambia el formato del texto.'),
  warning()
 ])
}
const modalText=(title:string,lines:string[])=>openDialog({title,body:<>{lines.map((line,i)=><p key={i}>{line}</p>)}</>})
export function workbookStats(){
 const logo=document.querySelector('.brand img')
 if(!still())logo?.animate([{transform:'translateY(0)'},{transform:'translateY(-8px) rotate(-12deg)'},{transform:'translateY(0) rotate(8deg)'},{transform:'none'}],600)
 let cells=0,formulas=0,charts=0
 for(const s of app.sheets){
  cells+=s.grid.cells.size
  for(const raw of s.grid.cells.values())if(raw.startsWith('='))formulas++
  charts+=Number(!!s.chart)+s.extraCharts.length
 }
 const lines:[string,number][]=[[t('Sheets','Hojas'),app.sheets.length],[t('Populated cells','Celdas con datos'),cells],[t('Formulas','Fórmulas'),formulas],[t('Charts','Gráficos'),charts]]
 openDialog({title:t('Workbook statistics','Estadísticas del libro'),text:app.title,body:<>
  {lines.map(([label,n])=><div key={label} className="statLine">{label}<strong>{n.toLocaleString(locale())}</strong></div>)}
  <Act run={help}>{t('Help','Ayuda')}</Act>
 </>})
}
const when=(row:Entry)=>new Date(row.created).toLocaleString(locale())
function RecentBooks(){
 const [books,setBooks]=useState<Entry[]>([]),[failed,setFailed]=useState(false),[password,setPassword]=useState(''),[status,setStatus]=useState(''),live=useLive()
 useEffect(()=>{
  store('getAll').then(rows=>{if(live())setBooks(rows.filter(r=>r.type==='book').sort((a,b)=>b.created-a.created).slice(0,5))}).catch(()=>{if(live())setFailed(true)})
 },[live])
 async function open(row:Entry){
  try{
   const data=unpack(await recover(row,password))
   if(!live())return
   closeDialog();confirmReplace(()=>reset(row.name,data,row.cipher?'protected':'file'))
  }catch{setStatus(t('Cannot open this copy. Check the file and passphrase.','No se puede abrir esta copia. Revisa el archivo y la contraseña.'))}
 }
 return <div className="recentBooks">
  {failed&&t('Library unavailable','Biblioteca no disponible')}
  {!!books.length&&<>
   <h3>{t('Recent versions','Versiones recientes')}</h3>
   {books.some(b=>b.cipher)&&<Field label={t('Passphrase','Contraseña')} type="password" value={password} onChange={setPassword}/>}
   <p role="status">{status}</p>
   {books.map(row=><Button key={row.id} onClick={()=>void open(row)}>{(row.cipher?'🔒 ':'')+row.name}<small>{when(row)}</small></Button>)}
  </>}
 </div>
}
export function filesMenu(){
 openDialog({title:t('Files','Archivos'),className:'fileDrawer',body:<>
  <WorkbookName/>
  <Leave run={()=>confirmReplace(fresh)}>{t('New','Nuevo')}</Leave>
  <Leave run={chooseFile}>{t('Open','Abrir')}</Leave>
  <SavedFiles locale={locale()} close={closeDialog} ask={askReplace}/>
  <Act run={templates}>{t('Templates','Plantillas')}</Act>
  <Act run={()=>library('book')}>{t('Workbook library','Biblioteca de libros')}</Act>
  <Act primary run={save}>{t('Save a copy','Guardar una copia')}</Act>
  {website&&location.protocol!=='file:'&&<Act run={()=>{
   const link=document.createElement('a');link.href='./Penko-Calc.html';link.download='Penko-Calc.html';link.click()
  }}>{t('Download offline Calc','Descargar Calc sin conexión')}</Act>}
  <Act run={()=>library('book','',true)}>{t('History','Historial')}</Act>
  <Leave run={()=>confirmReplace(()=>sample())}>{t('Example','Ejemplo')}</Leave>
  <Act run={workbookStats}>{t('Workbook statistics','Estadísticas del libro')}</Act>
  <Act run={help}>{t('Help','Ayuda')}</Act>
  <RecentBooks/>
 </>})
}
export function switchLanguage(){
 hidePanel();toggleLanguage();sync()
}
export function settings(){
 openDialog({title:t('Settings','Ajustes'),body:<>
  <Leave run={switchLanguage}>{t('Español','English')}</Leave>
  <Act run={()=>{toggleLines();closeDialog()}}>{t('Gridlines','Cuadrícula')}</Act>
  <Leave run={focusMode}>{t('Focus','Enfoque')}</Leave>
  <Act run={help}>{t('Help','Ayuda')}</Act>
 </>})
}

type LibraryKind='book'|'script'
function Library({kind,source,historyOnly}:{kind:LibraryKind;source:string;historyOnly:boolean}){
 const isBook=kind==='book',live=useLive(),again=()=>library(kind,source,historyOnly)
 const [name,setName]=useState(isBook?app.title:'Penko Script'),[password,setPassword]=useState(''),[status,setStatus]=useState('')
 const [saving,setSaving]=useState(false),[starting,setStarting]=useState(false),[copies,setCopies]=useState<Entry[]>([])
 const failed=()=>setStatus(t('Cannot save or open this copy. Check storage and passphrase.','No se puede guardar o abrir esta copia. Revisa el almacenamiento y la contraseña.'))
 useEffect(()=>{
  store('getAll').then(rows=>{if(live())setCopies(rows.filter(r=>r.type===kind&&(!historyOnly||r.name===app.title)).sort((a,b)=>b.created-a.created))}).catch(()=>{if(live())failed()})
 },[kind,historyOnly,live])
 async function toggleRecovery(){
  if(app.recovery){stopRecovery();return again()}
  if(!password.trim())return setStatus(t('Enter a passphrase first.','Primero escribe una contraseña.'))
  setStarting(true)
  const started=await startRecovery(password)
  if(!live())return
  if(started)again()
  else{setStarting(false);failed()}
 }
 async function saveVersion(){
  if(isPrivate()&&!password.trim())return setStatus(t('Enter a passphrase for a private version. The library name remains visible.','Escribe una contraseña para la versión privada. El nombre de la biblioteca seguirá visible.'))
  setSaving(true)
  try{
   if(!name.trim())throw Error()
   const text=isBook?pack(app.sheets):source
   const copy=await entry(name.trim(),text,kind,password)
   await store('add',copy)
   if(isBook&&pack(app.sheets)===text&&app.title===copy.name){app.dirty=false;sync()}
   if(live())again()
  }catch{failed();setSaving(false)}
 }
 async function open(row:Entry){
  try{
   const text=await recover(row,password)
   if(!live())return
   if(isBook){const data=unpack(text);closeDialog();confirmReplace(()=>reset(row.name,data,row.cipher?'protected':'file'))}
   else{closeDialog();hidePanel();app.script=text;togglePanel('script')}
  }catch{failed()}
 }
 function remove(row:Entry){
  modal(t('Delete this version?','¿Eliminar esta versión?'),row.name+' · '+new Date(row.created).toLocaleString(),[
   {label:t('Cancel','Cancelar'),run:again},
   {label:t('Delete','Eliminar'),run:async()=>{
    const open=dialogGuard()
    try{
     if(app.recovery?.id===row.id)stopRecovery()
     await store('delete',row.id)
     if(open())again()
    }catch(e){problem(e)}
   }}
  ])
 }
 return <div>
  <Field label={t('Name','Nombre')} value={name} onChange={setName}/>
  <Field label={t('Optional passphrase','Contraseña opcional')} type="password" value={password} onChange={setPassword}/>
  <p>{status}</p>
  {isBook&&<>
   <Button onClick={openMenu}>{t('Private workspace','Espacio privado')}</Button>
   <Button disabled={starting} onClick={()=>void toggleRecovery()}>{app.recovery&&!starting?t('Stop recovery copies','Detener copias de recuperación'):t('Start encrypted recovery','Iniciar recuperación cifrada')}</Button>
  </>}
  <Button primary disabled={saving} onClick={()=>void saveVersion()}>{t('Save version','Guardar versión')}</Button>
  {copies.map(row=><div key={row.id} className="version">
   {row.recovery&&<small>{t('Recovery copy','Copia de recuperación')}</small>}
   <strong>{(row.cipher?'🔒 ':'')+row.name}</strong>
   <small>{when(row)}</small>
   <Button onClick={()=>void open(row)}>{t('Open copy','Abrir copia')}</Button>
   <Button onClick={()=>remove(row)}>{t('Delete','Eliminar')}</Button>
  </div>)}
 </div>
}
export function library(kind:LibraryKind,source='',historyOnly=false){
 openDialog({title:historyOnly?t('Saved versions','Versiones guardadas'):kind==='book'?t('Workbook library','Biblioteca de libros'):t('Script library','Biblioteca de programas'),
  text:t('Optional copies stay in this browser. Other people using it can see names and dates and open unprotected copies. Each save adds a version. Delete versions separately. Downloads remain. A lost passphrase cannot be recovered.','Las copias opcionales quedan en este navegador. Quien lo use puede ver nombres y fechas y abrir copias sin protección. Cada guardado añade una versión. Elimina cada versión por separado. Las descargas permanecen. Una contraseña perdida no se puede recuperar.'),
  body:<Library kind={kind} source={source} historyOnly={historyOnly}/>})
}
