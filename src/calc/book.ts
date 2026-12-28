import {flushSync} from 'react-dom'
import {column,Grid,link,point,rows as maxRows,area} from '../core/engine'
import {formulaFormat,readEntry} from '../core/files'
import {limits} from '../core/language'
import {resizePlan,type Plan} from '../core/structure'
import {store,entry} from '../core/library'
import {extendTable} from '../core/review'
import {errorText,isNumber,type CellStyle,type Rows,type Sheet,type SheetInput,type Styles,type Value} from '../core/types'
import {display,pack,prepare,protectedCell,renamePlan} from '../core/workbook'
import {spanish,t} from '../language'
import {adopt,leave,replaceSafely,seal,touch,type Origin} from '../saving/autosave'
import {checkWorker,discardWorker,onResults,painted,screenValue,sendPatch} from './calculator'
import {cellBox,dom,redraw,scrollToCell} from './viewport'
import {app,emit,grid,key,anchorKey,narrow,range,selected,sheet,single,type Command,type DialogAction,type DialogSpec,type Recovery,type Section} from './state'

/** Set while a private workspace must be left before another workbook opens. */
export const hooks={leavePrivate:()=>{}}

// Dialogs
export function openDialog(spec:DialogSpec){
 app.dialog=spec;app.dialogId++
 flushSync(emit)
}
export function modal(title:string,text?:string,actions?:DialogAction[]){openDialog({title,text,actions})}
/** Changes the frame of the open dialog and keeps its contents. */
export function updateDialog(patch:Partial<DialogSpec>){
 if(app.dialog){app.dialog={...app.dialog,...patch};emit()}
}
export function closeDialog(){
 if(!app.dialog)return
 app.dialog=null
 flushSync(emit)
 dom.scroll?.focus()
}
/** Stays true while the current dialog is open. Slow work checks it before it changes anything. */
export function dialogGuard(){
 const id=app.dialogId
 return()=>!!app.dialog&&app.dialogId===id
}
export function problem(e:unknown){
 const message=errorText(e)
 modal(t('Could not complete','No se pudo completar'),message==='#XML!'?t('Some text cannot be exported to Excel or OpenDocument. Save a .pcalc copy to keep it intact.','Hay texto que no se puede exportar a Excel u OpenDocument. Guarda una copia .pcalc para conservarlo.'):message.startsWith('#')?message:t('Check the file format, cell addresses and size. No changes applied.','Revisa el formato, las celdas y el tamaño. No se aplicaron cambios.'))
}
/** Runs an action and explains it if it fails. */
export function attempt(fn:()=>unknown){try{fn()}catch(e){problem(e)}}
export function confirmReplace(fn:()=>void){
 if(!app.dirty)return fn()
 replaceSafely(fn,()=>askReplace(fn))
}
export function askReplace(fn:()=>void){
 modal(t('Replace workbook?','¿Reemplazar el libro?'),t('Unsaved edits will be lost.','Se perderán los cambios sin guardar.'),[
  {label:t('Cancel','Cancelar'),run:closeDialog},
  {label:t('Replace','Reemplazar'),run:()=>{closeDialog();fn()},primary:true}
 ])
}

// Opening and creating workbooks
export function reset(name:string,data:SheetInput[],origin:Origin='template'){
 if(!data.length||data.length>256||data.some(s=>!s.name||s.name.length>31))throw Error()
 const sheets=prepare(data)
 hooks.leavePrivate();leave();stopRecovery()
 app.sheets=sheets;app.revision++
 app.recording=false;app.recorded=[];hidePanel()
 app.active=0;app.title=name;app.dirty=false;app.undo=[];app.redo=[];app.script=null
 adopt(origin);switchTo(0)
}
export function fresh(){reset(t('Untitled','Sin título'),[{name:t('Sheet 1','Hoja 1'),grid:new Grid()}])}
export function sample(origin:Origin='template'){
 const data:Rows=[[t('Material','Material'),t('Quantity','Cantidad'),t('Unit cost','Costo unitario'),t('Total','Total')],
  [t('Notebooks','Cuadernos'),24,18],[t('Pencils','Lápices'),48,4],[t('Folders','Carpetas'),24,7],[t('Paint sets','Pinturas'),6,55],[t('Paper','Papel'),3,92]]
 const g=new Grid()
 data.forEach((r,i)=>{r.forEach((v,j)=>g.set(column(j+1)+(i+1),String(v)));if(i)g.set('D'+(i+1),'=B'+(i+1)+'*C'+(i+1))})
 g.set('A7','Total');g.set('D7','=SUM(D2:D6)')
 reset(t('Classroom supplies','Material escolar'),[{name:t('Budget','Presupuesto'),grid:g,example:true,tables:{Supplies:'A1:D6'}}],origin)
}
export function setTitle(name:string){
 app.title=name;app.dirty=true;queueRecovery();emit()
}

// Sheets
export function switchTo(i:number){
 if(app.recording&&i!==app.active)record()
 checkWorker()
 app.revision++;app.active=i;app.left=app.topRow=0
 dom.scroll.scrollTop=dom.scroll.scrollLeft=0
 select(1,1)
}
export function addSheet(){
 const {sheets}=app
 if(sheets.length>=256)return problem(Error('#LIMIT!'))
 let n=sheets.length+1,name:string
 do{name=t('Sheet ','Hoja ')+n++}while(sheets.some(s=>s.name.toLowerCase()===name.toLowerCase()))
 app.sheets=prepare([...sheets,{name,grid:new Grid()}])
 app.dirty=true;app.redo=[];queueRecovery();switchTo(app.sheets.length-1)
}
/** Replaces the active sheet, for instance after filling a new one. */
export function replaceSheet(value:SheetInput){
 app.sheets=prepare(app.sheets.map((s,i)=>i===app.active?value:s))
 switchTo(app.active)
}
export function newRows(data:Rows){
 if(app.sheets.length>=256)throw Error('#LIMIT!')
 const g=new Grid()
 data.forEach((r,i)=>r.forEach((v,j)=>g.set(column(j+1)+(i+1),typeof v==='string'&&v?"'"+v:String(v))))
 addSheet();replaceSheet({...sheet(),grid:g})
}
export function protectedNotice(){
 sync()
 modal(t('Protected sheet','Hoja protegida'),t('Use Review to turn off sheet protection before changing this area.','Desactiva la protección de la hoja en Revisar antes de cambiar esta zona.'))
 return false
}
export function renameSheet(value:string){
 const {sheets,active}=app,name=value.trim()
 if(!name||name.startsWith("'")||name.endsWith("'")||/[\\/?*:\[\]]/.test(name)||sheets.some((s,i)=>i!==active&&s.name.toLowerCase()===name.toLowerCase()))return problem(Error())
 if(name===sheet().name)return closeDialog()
 try{
  const renamed=renamePlan(sheets,active,name)
  const command:Command={active,changes:[],formats:[],metadata:[['name',sheet().name,name]],renamed}
  remember(command)
  commit(command,2);closeDialog()
 }catch(e){
  if(errorText(e)==='#LOCKED!')modal(t('Locked reference','Referencia bloqueada'),t('Unlock formulas referring to this sheet before renaming.','Desbloquea las fórmulas que hacen referencia a esta hoja antes de cambiar su nombre.'))
  else problem(e)
 }
}

// Edits
type Metadata={[K in keyof Sheet]?:Sheet[K]|undefined}
function remember(command:Command){
 app.undo.push(command)
 if(app.undo.length>80)app.undo.shift()
 app.redo=[]
}
export function enter(entries:[string,string][],looks:Styles=new Map()){
 const expanded=extendTable(sheet(),entries)
 return expanded?apply([...expanded.writes],new Map([...expanded.styles,...looks]),{tables:expanded.tables}):apply(entries,looks)
}
/** Reads typed or pasted text, so that 50% or 28/12/2026 becomes a number with a format. */
export function enterText(entries:[string,string][]){
 const writes:[string,string][]=[],looks:Styles=new Map(),plain=!sheet().protection
 for(const [id,text] of entries){
  const {raw,format=formulaFormat(raw)}=text?readEntry(text,spanish()):{raw:''}
  writes.push([id,raw])
  const style=sheet().styles.get(id)
  if(format&&plain&&!style?.format&&!style?.locked)looks.set(id,{...style,format})
 }
 return enter(writes,looks)
}
/** Applies a change that moves cells, together with the references to them on every sheet. */
export function applyPlan(plan:Plan){
 if(sheet().protection)return protectedNotice()
 if(app.recording)return notice(t('Recording','Grabando'),t('Stop recording before moving, inserting or deleting cells.','Detén la grabación antes de mover, insertar o eliminar celdas.'))
 const command:Command={active:app.active,...plan}
 remember(command);commit(command,2)
 return true
}
/** Inserts rows or columns, or deletes them when the count is negative. */
export function resize(vertical:boolean,at:number,count:number){
 try{applyPlan(resizePlan(app.sheets,app.active,vertical,at,count))}
 catch(e){
  const code=errorText(e)
  if(code==='#SUMMARY!')modal(t('Used by a report','En uso por un informe'),t('A report, query or pivot table reads this area by its headings. Create it again after changing the columns, or delete it first.','Un informe, consulta o tabla dinámica lee esta zona por sus encabezados. Elimínalo primero o créalo de nuevo después del cambio.'))
  else if(code==='#LOCKED!')notice(t('Locked cell','Celda bloqueada'),t('Unlock the selection in Review to continue.','Desbloquea la selección en Revisar para continuar.'))
  else problem(e)
 }
}
function notice(title:string,text:string){sync();modal(title,text);return false}
/** Makes one undoable change to the active sheet. Returns false if a rule prevents it. */
export function apply(entries:Iterable<[string,string]>=[],styles:Styles=new Map(),meta:Metadata={},operation=''):boolean|undefined{
 const {sheets,active}=app
 if(sheet().protection&&operation!=='unprotect'&&(styles.size||Object.keys(meta).length))return protectedNotice()
 const changes:Command['changes']=[],formats:Command['formats']=[]
 for(const [id,v] of entries){
  point(id)
  if(typeof v!=='string'||v.length>32767)throw Error('#LIMIT!')
  const spill=grid().spills.get(id)
  if(spill&&spill.root!==id&&v)return notice(t('Array result','Resultado de matriz'),t('Edit the formula in ','Edita la fórmula en ')+spill.root)
  const merged=grid().merged?.get(id)
  if(v&&merged&&merged.root!==id)return notice(t('Merged range','Rango combinado'),merged.ref+' · '+t('Unmerge in Layout before writing here.','Separa las celdas en Diseño antes de escribir aquí.'))
  const before=grid().cells.get(id)||''
  if(v!==before)changes.push([id,before,v])
 }
 for(const [id,format] of styles){
  point(id)
  const current=sheet().styles.get(id)||{}
  if(JSON.stringify(current)!==JSON.stringify(format))formats.push([id,current,format])
 }
 if(changes.some(([id])=>protectedCell(sheet(),id)))return protectedNotice()
 if(operation!=='unlock'){
  const locked=changes.find(([id])=>sheet().styles.get(id)?.locked)||formats.find(([,before])=>before.locked)
  if(locked)return notice(t('Locked cell','Celda bloqueada'),locked[0]+' · '+t('Unlock the selection in Review to continue.','Desbloquea la selección en Revisar para continuar.'))
 }
 const metadata=(Object.keys(meta) as (keyof Sheet)[]).map((k):Command['metadata'][number]=>[k,(k==='iteration'?sheets[0]:sheet())[k],meta[k]])
 if(!changes.length&&!formats.length&&!metadata.length)return
 const ruleFor=(id:string)=>sheet().styles.get(id)??styles.get(id)
 const guarded=changes.filter(([id,,v])=>v&&(ruleFor(id)?.rule||ruleFor(id)?.choices))
 if(guarded.length){
  const trial=new Grid(grid().cells)
  link(sheets.map((s,i)=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:i===active&&meta.tables||s.tables,grid:i===active?trial:new Grid(s.grid.cells)})))
  for(const [id,,v] of changes)trial.set(id,v)
  for(const [id] of guarded){
   const v=trial.show(id),rule=ruleFor(id)!
   if(rule.choices?!rule.choices.includes(String(v)):typeof v!=='number'||rule.rule==='positive'&&v<=0)
    return notice(t('Invalid value','Valor no válido'),id+' · '+t('Check the validation rule under Data.','Revisa la regla de validación en Datos.'))
  }
 }
 const command:Command={active,changes,formats,metadata}
 remember(command)
 if(app.recording){
  if(operation&&!['unlock','unprotect'].includes(operation))app.recorded.push(operation)
  else for(const [id,,v] of changes)
   app.recorded.push(v.startsWith('=')?'FORMULA '+id+' = '+v.slice(1):!v?'CLEAR '+id:'SET '+id+' = '+(Number.isFinite(+v)&&v.trim()?v:'"'+v.replace(/^'/,'').replaceAll('"','""')+'"'))
 }
 commit(command,2)
 return true
}
function setPart<K extends keyof Sheet>(target:Sheet,name:K,value:unknown){target[name]=value as Sheet[K]}
function commit(command:Command,index:1|2){
 const {sheets}=app
 for(const change of command.changes)grid().set(change[0],change[index])
 for(const format of command.formats){
  const style=format[index]
  if(Object.keys(style).length)sheet().styles.set(format[0],style);else sheet().styles.delete(format[0])
 }
 for(const change of command.metadata)setPart(change[3]!==undefined?sheets[change[3]]:change[0]==='iteration'?sheets[0]:sheet(),change[0],change[index])
 for(const edit of command.renamed||[])sheets[edit[0]].grid.set(edit[1],edit[index===1?2:3])
 if(command.renamed||command.metadata.some(([k])=>['tables','merges','iteration'].includes(k))){link(sheets);discardWorker()}
 else if(command.changes.length)sendPatch(command.changes.map(c=>[c[0],c[index]]))
 if(command.formats.length&&grid().arrayState.count)grid().arrayState.dirty=true
 for(const s of sheets)for(const id of s.grid.volatile)s.grid.invalidate(id)
 app.clip=null
 app.revision++;app.dirty=true;queueRecovery();sync()
}
function step(from:Command[],to:Command[],index:1|2){
 const command=from.pop()
 if(!command)return
 if(command.renamed&&command.metadata[0]?.[0]==='name'&&app.sheets.some((s,i)=>i!==command.active&&s.name.toUpperCase()===String(command.metadata[0][index]).toUpperCase())){
  from.push(command);modal(t('Name already used','Nombre en uso'),t('Rename the conflicting sheet first.','Cambia primero el nombre de la hoja en conflicto.'));return
 }
 to.push(command);app.active=command.active;commit(command,index)
 select(...point(command.changes[0]?.[0]||command.formats[0]?.[0]||key()))
}
export const undo=()=>step(app.undo,app.redo,1)
export const redo=()=>step(app.redo,app.undo,2)
export function formatSelection(style:CellStyle,operation=''){
 return apply([],new Map(selected().map(id=>[id,{...sheet().styles.get(id),...style}])),{},operation)
}
export const updateSheet=(meta:Metadata,operation='')=>apply([],new Map(),meta,operation)

// The active cell
function cellStats(){
 if(single()||app.dragging)return ''
 try{
  const [l,top,r,b]=limits(range())
  if((r-l+1)*(b-top+1)>5000)return ''
  const numbers=selected().map(id=>grid().show(id)).filter(isNumber)
  if(!numbers.length)return ''
  const sum=numbers.reduce((a,b)=>a+b,0)
  return 'Σ '+Number(sum.toPrecision(10))+'   ·   '+t('Avg ','Media ')+Number((sum/numbers.length).toPrecision(8))+'   ·   n '+numbers.length
 }catch{return ''}
}
/** What to show while a cell is edited: a date rather than its day number, and 50% rather than 0.5. */
function editText(raw:string,style?:CellStyle){
 const v=Number(raw)
 if(!raw||!Number.isFinite(v)||v<0)return raw
 if(style?.format==='percent')return Number((v*100).toPrecision(15))+'%'
 const text=style?.format==='date'||style?.format==='datetime'||style?.format==='time'?display(v,style,false):raw
 // Only if typing the same text gives the same value back.
 return text!==raw&&Number(readEntry(text,spanish()).raw)===v?text:raw
}
/** Reads the active cell again after a change and redraws everything that shows it. */
export function sync(){
 const g=grid(),cell=key(),style=sheet().styles.get(cell)
 if(g.arrayState.dirty)g.show(cell)
 const spill=g.spills.get(cell),readOnly=!!spill&&spill.root!==cell
 const value:Value=g.cells.size>1500?screenValue(cell):g.show(cell)
 app.view={
  cell,value,readOnly,raw:readOnly?g.cells.get(spill.root)||'':editText(g.cells.get(cell)||'',style),
  locked:readOnly||!!style?.locked||protectedCell(sheet(),cell),
  choices:style?.choices||null,picked:style?.choices?String(g.show(cell)):'',
  stats:cellStats(),status:(single()?cell:anchorKey()+':'+cell)+'   ·   '+g.cells.size+t(' cells',' celdas')
 }
 app.stamp++
 if(!app.dragging)app.panelStamp++
 emit();redraw()
}
onResults(ids=>{
 const cell=key()
 if(ids.includes(cell)&&painted.has(cell)){app.view={...app.view,value:painted.get(cell)!};emit()}
 redraw()
})
export function select(u:number,v:number,extend=false){
 const {activeElement}=document
 if(activeElement===dom.edit||activeElement===dom.raw)(activeElement as HTMLInputElement).blur()
 scrollToCell(u,v,extend)
 dom.scroll.focus({preventScroll:true});sync()
}
/** Opens the editor over the active cell. */
export function begin(text:string){
 const spill=grid().spills.get(key())
 if(spill&&spill.root!==key()){select(...point(spill.root));dom.raw.focus();return}
 select(app.x,app.y)
 const place=cellBox()
 if(!place)return
 app.editing=place
 flushSync(emit)
 const {edit}=dom
 edit.value=text;edit.focus();edit.setSelectionRange(text.length,text.length)
}
export function sumSelection(){
 const {x,y,anchor:[a,b]}=app
 if(a!==x||b!==y){
  if(Math.max(b,y)===maxRows||grid().cells.has(column(Math.min(x,a))+(Math.max(y,b)+1)))return problem(Error('#REF!'))
  const text='=SUM('+range()+')'
  select(Math.min(x,a),Math.max(y,b)+1);begin(text)
 }else begin(y>1?'=SUM('+column(x)+'1:'+column(x)+(y-1)+')':'=SUM()')
}
/** Selects whole columns or rows, down to the last cell in use. */
export function selectLines(vertical:boolean,from:number,to:number){
 const [w,h]=grid().extent()
 app.anchor=vertical?[1,from]:[from,1]
 select(vertical?w:to,vertical?to:h,true)
}
export function selectAll(){
 const [w,h]=grid().extent()
 app.anchor=[1,1];select(w,h,true)
}
export function clearSelection(){apply([...area(anchorKey(),key())].map(id=>[id,'']))}
export function selectRange(ref:string){
 const [l,top,r,b]=limits(ref)
 app.anchor=[l,top];select(r,b,true)
}

// Panels
export function hidePanel(){app.section='';emit()}
export function togglePanel(id:Section){
 if(app.focus)focusMode()
 if(narrow())app.leftClosed=true
 const same=app.section===id
 hidePanel()
 if(same)return
 app.rightClosed=false;app.lastSection=id;app.section=id;app.opens++
 if(id!=='script'&&id!=='find')select(app.x,app.y,true)
 flushSync(emit)
}
export function focusMode(){
 hidePanel();app.focus=!app.focus;emit()
 dom.scroll.focus()
}
export function toggleTheme(){app.dark=!app.dark;emit();redraw()}
export function toggleLines(){app.lines=!app.lines;emit();redraw()}

// Recording
export function record(){
 if(!app.recording){app.recorded=[];app.recording=true;emit();return}
 app.recording=false
 hidePanel()
 app.script=[app.script,...app.recorded].filter(Boolean).join('\n')
 togglePanel('script')
}

// Encrypted recovery copies
export function stopRecovery(){
 if(!app.recovery)return
 clearTimeout(app.recovery.timer);app.recovery.password='';app.recovery=null;emit()
}
function queueRecovery(){
 touch()
 const state=app.recovery
 if(!state)return
 clearTimeout(state.timer)
 state.timer=setTimeout(()=>void writeRecovery(state),1200)
}
async function writeRecovery(state:Recovery){
 const serial=++state.serial
 try{
  const copy=await entry(app.title||'Calc',pack(app.sheets),'book',state.password)
  if(state!==app.recovery||serial!==state.serial)return false
  await store('put',{...copy,id:state.id,recovery:true})
  if(state!==app.recovery)return false
  emit()
  return true
 }catch{
  if(state===app.recovery&&serial===state.serial){
   stopRecovery()
   const title=t('Recovery stopped','Recuperación detenida'),advice=t('Save a copy now.','Guarda una copia ahora.')
   if(app.dialog)updateDialog({alert:title+'. '+advice})
   else modal(title,advice)
  }
  return false
 }
}
export async function startRecovery(password:string){
 const state:Recovery={id:crypto.randomUUID(),password,serial:0}
 app.recovery=state
 const started=await writeRecovery(state)
 // The workbook now has a protected copy, so the readable one goes.
 if(started)seal()
 return started
}
export const locale=()=>spanish()?'es-MX':'en-US'
