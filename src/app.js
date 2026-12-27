import {examples} from './catalog.js'
import {nextPeriod,dashboardTemplate,boardLayout,arrangeBoard,reportRegion,reportSuggestions,insights,aggregations,compareSelections} from './insights.js'
import {chartSeries,drawSeries,compareSeries} from './charts.js'
import {business} from './business.js'
import {flowSpec,runFlow,previewFormula,joinTables,filterRecords,distribution,model,seek,transform,dashboard,changes} from './analysis.js'
import {formulaGaps,diagnostic,compare,repeats,extendTable} from './review.js'
import {importPanel} from './importer.js'
import {pivot,pivotWrites,measures} from './pivot.js'
import {icon} from './icons.js'
import {functions,link,indexMerges,inSpan} from './engine.js'
import {privateWorkspace} from './private.js'
import {setOutputGuard,protectedCell,renamePlan,prepare,pack,unpack,display,matrix,summarize,graph,report,download} from './workbook.js'
import {readReport,reportCode,reportOps,run,limits,tableMap,shift} from './language.js'
import {store,entry,recover,seal,unseal} from './library.js'
import {studio} from './studio.js'
import {rows,cols,column,point,Grid,program,area} from './engine.js'
import {adapt,separate,inputValue,csvOut,xlsx,ods,readOffice} from './files.js'
const $=s=>document.querySelector(s), el=t=>document.createElement(t)
const canvas=$('canvas'),ctx=canvas.getContext('2d'),sc=$('#scroll'),raw=$('#raw'),addr=$('#address'),edit=$('#edit'),title=$('#title'),dialog=$('dialog'),content=$('#content')
let es=navigator.language.startsWith('es')
const t=(en,spa)=>es?spa:en
let recovery=null
const privacy=privateWorkspace({app:'calc',t,close,started:stopRecovery,
 capture:()=>JSON.stringify([title.value,pack(sheets)]),
 restore:text=>{const [name,data]=JSON.parse(text);reset(name,unpack(data))}
})
setOutputGuard(action=>privacy.warn(action))
let sheets=[],active=0,dirty=false,script=null,undo=[],redo=[],x=1,y=1,anchor=[1,1],left=0,topRow=0,frame=0
let width=120,height=29,gutter=56,head=30
let revision=0,section='',cleanup,recording=false,recorded=[],zoom=1,dark=false,lines=true
const range=()=>column(anchor[0])+anchor[1]+':'+key()
const selected=()=>[...area(column(anchor[0])+anchor[1],key())]
const sheet=()=>sheets[active],grid=()=>sheet().grid,key=()=>column(x)+y
function button(parent,label,fn,cls=''){
 const b=el('button');b.textContent=label;b.className=cls;b.onclick=fn;parent.append(b);return b
}
function say(s){const p=el('p');p.textContent=s;content.append(p)}
function modal(name,text){
 dialog.classList.remove('fileDrawer','gallery','reportStudio','biPresent','joinStudio','flowStudio','visualStudio','catalogStudio','templateStudio')
 $('#heading').textContent=name;content.replaceChildren()
 if(text)say(text)
 if(!dialog.open)dialog.showModal()
}
function close(){dialog.close();sc.focus()}
$('#close').onclick=close
function problem(e){modal(t('Could not complete','No se pudo completar'),e.message==='#XML!'?t('Some text cannot be exported to Excel or OpenDocument. Save a .pcalc copy to keep it intact.','Hay texto que no se puede exportar a Excel u OpenDocument. Guarda una copia .pcalc para conservarlo.'):e.message.startsWith('#')?e.message:t('Check the file format, cell addresses and size. No changes applied.','Revisa el formato, las celdas y el tamaño. No se aplicaron cambios.'))}
function replace(fn){
 if(!dirty)return fn()
 modal(t('Replace workbook?','¿Reemplazar el libro?'),t('Unsaved edits will be lost.','Se perderán los cambios sin guardar.'))
 button(content,t('Cancel','Cancelar'),close)
 button(content,t('Replace','Reemplazar'),()=>{close();fn()},'primary')
}
function reset(name,data){
 if(!data.length||data.length>256||data.some(s=>!s.name||s.name.length>31))throw Error()
 sheets=prepare(data);privacy.reset();stopRecovery();revision++;recording=false;recorded=[];hidePanel();updateRecord();active=0;title.value=name;dirty=false;undo=[];redo=[];script=null
 switchTo(0)
}
function fresh(){reset(t('Untitled','Sin título'),[{name:t('Sheet 1','Hoja 1'),grid:new Grid()}])}
function sample(){
 const data=[[t('Material','Material'),t('Quantity','Cantidad'),t('Unit cost','Costo unitario'),t('Total','Total')],
 [t('Notebooks','Cuadernos'),24,18],[t('Pencils','Lápices'),48,4],[t('Folders','Carpetas'),24,7],[t('Paint sets','Pinturas'),6,55],[t('Paper','Papel'),3,92]]
 const g=new Grid()
 data.forEach((r,i)=>{r.forEach((v,j)=>g.set(column(j+1)+(i+1),String(v)));if(i)g.set('D'+(i+1),'=B'+(i+1)+'*C'+(i+1))})
 g.set('A7','Total');g.set('D7','=SUM(D2:D6)')
 reset(t('Classroom supplies','Material escolar'),[{name:t('Budget','Presupuesto'),grid:g,example:true,tables:{Supplies:"A1:D6"}}])
}
function tabs(){
 const div=$('#tabs');div.replaceChildren()
 sheets.forEach(({name},i)=>{
  const b=button(div,name,()=>i===active?rename():switchTo(i),i===active?'current':'')
  b.classList.toggle('protectedSheet',!!sheets[i].protection)
  b.title=i===active?t('Rename sheet','Renombrar hoja'):name
 })
 div.querySelector('.current').scrollIntoView({block:'nearest',inline:'nearest'})
}
function switchTo(i){
 if(recording&&i!==active)record()
 // Reuse the worker across tabs until the workbook structure changes.
 if(workerGrids&&(workerGrids.length!==sheets.length||sheets.some((s,i)=>s.grid!==workerGrids[i])))discardWorker()
 revision++;active=i;sc.scrollTop=sc.scrollLeft=0;left=topRow=0;tabs();select(1,1)
}
function protectedNotice(){
 sync()
 modal(t('Protected sheet','Hoja protegida'),t('Use Review to turn off sheet protection before changing this area.','Desactiva la protección de la hoja en Revisar antes de cambiar esta zona.'))
 return false
}
function rename(){
 if(sheet().protection)return protectedNotice()
 modal(t('Rename sheet','Renombrar hoja'))
 const input=el('input');input.value=sheet().name;input.maxLength=31;content.append(input)
 button(content,t('Apply','Aplicar'),()=>{
  const n=input.value.trim()
  if(!n||n.startsWith("'")||n.endsWith("'")||/[\\/?*:\[\]]/.test(n)||sheets.some((s,i)=>i!==active&&s.name.toLowerCase()===n.toLowerCase()))return problem(Error())
  
  if(n===sheet().name)return close()
  try{
   const renamed=renamePlan(sheets,active,n)
   const cmd={active,changes:[],formats:[],metadata:[['name',sheet().name,n]],renamed}
   undo.push(cmd);if(undo.length>80)undo.shift();redo=[]
   commit(cmd,2);tabs();close()
  }catch(e){
   if(e.message==='#LOCKED!')modal(t('Locked reference','Referencia bloqueada'),t('Unlock formulas referring to this sheet before renaming.','Desbloquea las fórmulas que hacen referencia a esta hoja antes de cambiar su nombre.'))
   else problem(e)
  }
 },'primary')
 input.select()
}
$('#add').onclick=()=>{
 if(sheets.length>=256)return problem(Error('#LIMIT!'))
 let n=sheets.length+1,name
 do{name=t('Sheet ','Hoja ')+n++}while(sheets.some(s=>s.name.toLowerCase()===name.toLowerCase()))
 sheets.push({name,grid:new Grid()});prepare(sheets);dirty=true;redo=[];queueRecovery();switchTo(sheets.length-1)
}
function enter(entries){
 const expanded=extendTable(sheet(),entries)
 return expanded?apply(expanded.writes,expanded.styles,{tables:expanded.tables}):apply(entries)
}
function apply(entries=[],styles=new Map(),meta={},operation=''){
 if(sheet().protection&&operation!=='unprotect'&&(styles.size||Object.keys(meta).length))return protectedNotice()
 const changes=[],formats=[]
 for(const [id,v] of entries){
  point(id)
  if(typeof v!=='string'||v.length>32767)throw Error('#LIMIT!')
  const spill=grid().spills.get(id)
  if(spill&&spill.root!==id&&v){
   sync();modal(t('Array result','Resultado de matriz'),t('Edit the formula in ','Edita la fórmula en ')+spill.root);return false
  }
  const merged=grid().merged.get(id)
  if(v&&merged&&merged.root!==id){
   sync();modal(t('Merged range','Rango combinado'),merged.ref+' · '+t('Unmerge in Layout before writing here.','Separa las celdas en Diseño antes de escribir aquí.'));return false
  }
  const before=grid().cells.get(id)||''
  if(v!==before)changes.push([id,before,v])
 }
 for(const [id,fmt] of styles){
  point(id);const current=sheet().styles.get(id)||{}
  if(JSON.stringify(current)!==JSON.stringify(fmt))formats.push([id,current,fmt])
 }
 if(changes.some(([id])=>protectedCell(sheet(),id)))return protectedNotice()
 if(operation!=='unlock'){
  const locked=changes.find(([id])=>sheet().styles.get(id)?.locked)||formats.find(([,prev])=>prev.locked)
  if(locked){
   sync()
   modal(t('Locked cell','Celda bloqueada'),locked[0]+' · '+t('Unlock the selection in Review to continue.','Desbloquea la selección en Revisar para continuar.'))
   return false
  }
 }
 const metadata=Object.entries(meta).map(([k,v])=>[k,(k==='iteration'?sheets[0]:sheet())[k],v])
 if(!changes.length&&!formats.length&&!metadata.length)return
 const ruleFor=k=>sheet().styles.get(k)??styles.get(k)
 const guarded=changes.filter(([id,,v])=>v&&(ruleFor(id)?.rule||ruleFor(id)?.choices))
 if(guarded.length){
  const temp=new Grid(grid().cells)
  link(sheets.map((s,i)=>i===active?{name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:meta.tables||s.tables,grid:temp}:{name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.grid.cells)}))
  for(const [k,,v] of changes)temp.set(k,v)
  for(const [k] of guarded){
   const v=temp.show(k)
   const fmt=ruleFor(k)
   if(fmt.choices?!fmt.choices.includes(String(v)):typeof v!=='number'||(fmt.rule==='positive'&&v<=0)){
    sync();modal(t('Invalid value','Valor no válido'),k+' · '+t('Check the validation rule under Data.','Revisa la regla de validación en Datos.'));return false
   }
  }
 }
 const cmd={active,changes,formats,metadata}
 undo.push(cmd);if(undo.length>80)undo.shift();redo=[]
 if(recording){
  if(operation&&!['unlock','unprotect'].includes(operation))recorded.push(operation)
  else for(const [k,,v] of changes){
   const rhs=v.startsWith('=')?'FORMULA '+k+' = '+v.slice(1):!v?'CLEAR '+k:'SET '+k+' = '+(Number.isFinite(+v)&&v.trim()?v:'"'+v.replace(/^'/,'').replaceAll('"','""')+'"')
   recorded.push(rhs)
  }
 }
 commit(cmd,2)
 return true
}
function commit(cmd,index){
 for(const change of cmd.changes)grid().set(change[0],change[index])
 for(const [id,...formats] of cmd.formats){
  const style=formats[index-1]
  if(Object.keys(style).length)sheet().styles.set(id,style);else sheet().styles.delete(id)
 }
 for(const change of cmd.metadata)(change[0]==='iteration'?sheets[0]:sheet())[change[0]]=change[index]
 if(cmd.renamed)for(const edit of cmd.renamed)sheets[edit[0]].grid.set(edit[1],edit[index+1])
 if(cmd.renamed||cmd.metadata.some(([k])=>['tables','merges','iteration'].includes(k)))link(sheets)
 if(cmd.renamed||cmd.metadata.some(([k])=>['tables','merges','iteration'].includes(k)))discardWorker()
 else if(calcWorker&&cmd.changes.length)calcWorker.postMessage({active,patch:cmd.changes.map(c=>[c[0],c[index]])})
 if(cmd.formats.length&&grid().arrayState.count)grid().arrayState.dirty=true
 if(cmd.metadata.some(([k])=>k==='protection'))tabs()
 revision++;dirty=true;queueRecovery();sync()
}
function history(from,to,index){
 const cmd=from.pop();if(!cmd)return
 if(cmd.renamed&&sheets.some((s,i)=>i!==cmd.active&&s.name.toUpperCase()===cmd.metadata[0][index].toUpperCase())){
  from.push(cmd);modal(t('Name already used','Nombre en uso'),t('Rename the conflicting sheet first.','Cambia primero el nombre de la hoja en conflicto.'));return
 }
 to.push(cmd);active=cmd.active;commit(cmd,index);tabs()
 select(...point(cmd.changes[0]?.[0]||cmd.formats[0]?.[0]||key()))
}
let chartVersion=-1
function floatingChart(){
 const lang=document.documentElement.lang
 if(chartVersion===revision&&chartLanguage===lang)return
 document.querySelectorAll('.floatingChart').forEach(box=>box.remove())
 chartVersion=revision;chartLanguage=lang
 allCharts().forEach((chart,index)=>{
  if(chart.pos)drawChart(chart,index)
 })
}
let chartLanguage=''
function allCharts(){return sheet().chart?[sheet().chart,...sheet().extraCharts]:[]}
function drawChart(chart,index){
 const box=node('div',$('main'),'','floatingChart')
 box.id=index?'floating'+index:'floating';box.lang=document.documentElement.lang
 function move(pos){
  if(allCharts()[index]!==chart)return
  const next={...chart,pos}
  apply([],new Map(),index?{extraCharts:sheet().extraCharts.map((c,i)=>i===index-1?next:c)}:{chart:next})
 }
 const grip=node('div',box,'')
 const handle=button(grip,'⠿  '+(chart.caption||chart.range),()=>{})
 handle.ariaLabel=t('Move chart with arrow keys','Mover gráfico con las flechas')
 button(grip,'×',()=>move(null)).ariaLabel=t('Unpin chart','Desanclar gráfico')
 const c=node('canvas',box,'')
 paintChart(c,chart)
 const clamp=v=>Math.min(1,Math.max(0,v))
 function place([u,v]){
  box.style.left=u*100+'%';box.style.top=v*100+'%'
  box.style.transform='translate('+(-u*100)+'%,'+(-v*100)+'%)'
 }
 place(chart.pos)
 handle.onkeydown=e=>{
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key]
  if(!dir)return
  e.preventDefault()
  move(chart.pos.map((v,i)=>clamp(v+.05*dir[i])))
  $('#'+box.id+' button')?.focus()
 }
 handle.onpointerdown=e=>{
  if(e.button!==0)return
  handle.setPointerCapture(e.pointerId)
  const dx=Math.max(1,box.parentElement.clientWidth-box.offsetWidth),dy=Math.max(1,box.parentElement.clientHeight-box.offsetHeight)
  let pos=chart.pos
  handle.onpointermove=move=>{
   pos=[clamp(chart.pos[0]+(move.clientX-e.clientX)/dx),clamp(chart.pos[1]+(move.clientY-e.clientY)/dy)]
   place(pos)
  }
  handle.onpointercancel=()=>{place(chart.pos);handle.onpointermove=null;handle.onpointerup=null}
  handle.onpointerup=()=>{
   handle.onpointermove=null;handle.onpointerup=null
   if(pos!==chart.pos)move(pos)
  }
 }
}
function describeCell(value){
 const row=sc.querySelector('.activeRow'),cell=row.firstElementChild
 const label=key()+' '+value
 row.setAttribute('aria-rowindex',y)
 cell.setAttribute('aria-colindex',x)
 cell.id='active-'+key()
 cell.textContent=label
 cell.setAttribute('aria-readonly',String(!!raw.readOnly||!!sheet().styles.get(key())?.locked||protectedCell(sheet(),key())))
 sc.setAttribute('aria-activedescendant',cell.id)
 sc.setAttribute('aria-label',label)
}
function sync(){
 floatingChart()
 if(grid().arrayState.dirty)grid().show(key())
 document.title=(title.value||'Penko Calc')+' · Penko Calc'
 const options=sheet().styles.get(key())?.choices,picker=$('#picker')
 picker.hidden=!options
 picker.replaceChildren()
 if(options){
  picker.ariaLabel=t('Choose a value','Elegir un valor')
  picker.add(new Option(picker.ariaLabel,''))
  for(const value of options)picker.add(new Option(value,value))
  picker.value=String(grid().show(key()))
  picker.onchange=()=>enter([[key(),picker.value?"'"+picker.value:'']])
 }
 const spill=grid().spills.get(key())
 raw.readOnly=!!spill&&spill.root!==key()
 addr.value=key();raw.value=raw.readOnly?grid().cells.get(spill.root):grid().cells.get(key())||''
 describeCell(grid().cells.size>1500?screenValue(key()):grid().show(key()))
 $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length
 const a=column(anchor[0])+anchor[1]
 const total=$('#stats')
 total.textContent=''
 if(a!==key()&&!dragging){
  try{
   const [l,t0,r,b]=limits(range())
   if((r-l+1)*(b-t0+1)<=5000){
    const nums=selected().map(k=>grid().show(k)).filter(v=>typeof v==='number')
    const sum=nums.reduce((v,w)=>v+w,0)
    if(nums.length)total.textContent='Σ '+Number(sum.toPrecision(10))+'   ·   '+t('Avg ','Media ')+Number((sum/nums.length).toPrecision(8))+'   ·   n '+nums.length
   }
  }catch{}
 }
 if(!dragging&&section&&section!=='script'&&section!=='find')renderPanel()
 $('output').textContent=(dirty?'● ':'')+(a===key()?key():a+':'+key())+'   ·   '+grid().cells.size+t(' cells',' celdas')
 request()
}
// Only visible formulas are queued. A revision change discards in-flight results.
let calcWorker,workerGrids,calcRevision=-1,queued=new Set(),painted=new Map(),pending=new Set(),flushPending=false
function discardWorker(){
 calcWorker?.terminate();calcWorker=null;workerGrids=null;calcRevision=-1;pending.clear();queued.clear();painted.clear()
}
let workerFailed=false
function screenValue(id){
 const g=grid(),value=g.cells.get(id)
 if(!value?.startsWith('=')||g.cache.has(id)||!window.Worker||workerFailed||g.arrayState.count)return g.show(id)
 if(calcRevision!==revision){
  calcRevision=revision;painted.clear();queued.clear();pending.clear()
 }
 if(!calcWorker){
  calcWorker=new Worker('./calculate.js',{type:'module'})
  calcWorker.onmessage=({data})=>{
   if(data.version!==revision)return
   for(const [k,v] of data.results){painted.set(k,v);pending.delete(k)}
   if(data.results.some(([k])=>k===key()))describeCell(painted.get(key()))
   request()
  }
  calcWorker.onerror=()=>{workerFailed=true;discardWorker();request()}
  workerGrids=sheets.map(s=>s.grid)
  calcWorker.postMessage({sheets:sheets.map(s=>({name:s.name,iteration:s.iteration,tables:s.tables,cells:s.grid.cells})),active,version:revision,keys:[]})
 }
 if(painted.has(id))return painted.get(id)
 if(!pending.has(id))queued.add(id)
 if(!flushPending){
  flushPending=true
  queueMicrotask(()=>{
   flushPending=false
   if(!calcWorker||calcRevision!==revision||!queued.size)return
   const keys=[...queued];queued.clear()
   for(const k of keys)pending.add(k)
   calcWorker.postMessage({keys,version:revision,active})
  })
 }
 return '…'
}
function request(){if(!frame)frame=requestAnimationFrame(draw)}
// Scroll positions count logical cells. Only materialise the visible stripes.
function axis(horizontal){
 const size=horizontal?sc.clientWidth:sc.clientHeight
 const start=horizontal?gutter:head,skip=horizontal?left:topRow
 const map=horizontal?sheet().widths:sheet().heights
 const pin=horizontal?sheet().freezeCol:sheet().freezeRow
 const max=horizontal?cols:rows
 const stripes=[[0,0,start]]
 let pos=start
 for(let i=1;pos<size;i++){
  const id=i===1&&pin?1:i+skip
  if(id>max)break
  const requested=Math.round((map?.[id]??(horizontal?120:29))*zoom)
  const span=Math.min(requested,Math.max(1,Math.floor((size-start)*(pin&&id===1?.6:1))))
  stripes.push([id,pos,span]);pos+=span
 }
 return stripes
}
function page(horizontal){
 const list=axis(horizontal)
 return Math.max(1,list.length-2)
}
function reveal(horizontal,id,skip){
 const list=axis(horizontal),size=horizontal?sc.clientWidth:sc.clientHeight
 const frozen=horizontal?sheet().freezeCol:sheet().freezeRow
 if(frozen&&id===1)return skip
 const cell=list.find(a=>a[0]===id)
 if(cell&&cell[1]+cell[2]<=size)return skip
 const first=Math.max(0,id-1-Number(!!frozen))
 if(id<=skip+1)return first
 let next=Math.max(0,id-Math.max(1,list.length-2))
 // Avoid covering the active cell with a wider-than-default neighbour.
 for(;next<first;next++){
  const old=horizontal?left:topRow
  if(horizontal)left=next;else topRow=next
  const candidate=axis(horizontal).find(a=>a[0]===id)
  if(horizontal)left=old;else topRow=old
  if(candidate&&candidate[1]+candidate[2]<=size)return next
 }
 return first
}
const maxSkip=h=>h?cols-1-Number(!!sheet().freezeCol):rows-1-Number(!!sheet().freezeRow)
function select(u,v,extend=false){
 if(document.activeElement===edit||document.activeElement===raw)document.activeElement.blur()
 x=Math.min(cols,Math.max(1,u));y=Math.min(rows,Math.max(1,v))
 if(!extend){
  const rect=grid().merged.get(key())
  if(rect){x=rect.l;y=rect.t}
  anchor=[x,y]
 }
 left=reveal(true,x,left);topRow=reveal(false,y,topRow)
 sc.scrollLeft=Math.round(left*(sc.scrollWidth-sc.clientWidth)/maxSkip(true))
 sc.scrollTop=Math.round(topRow*(sc.scrollHeight-sc.clientHeight)/maxSkip(false))
 sc.focus({preventScroll:true});sync()
}
let visualVersion=-1
const visualGroups=new Map()
function visualStyle(fmt,v){
 if(!fmt.visual||v==='')return {}
 if(visualVersion!==revision){
  visualVersion=revision
  visualGroups.clear()
  for(const [id,f] of sheet().styles){
   if(!f.visual)continue
   const key=f.visual+f.scope
   if(!visualGroups.has(key))visualGroups.set(key,{min:Infinity,max:-Infinity,sum:0,n:0,counts:new Map()})
   const g=visualGroups.get(key),a=grid().show(id)
   if(f.visual==='duplicates')g.counts.set(a,(g.counts.get(a)||0)+1)
   else if(Number.isFinite(a)){g.min=Math.min(g.min,a);g.max=Math.max(g.max,a);g.n++;g.sum+=a}
  }
 }
 const g=visualGroups.get(fmt.visual+fmt.scope)
 if(!g)return {}
 if(fmt.visual==='duplicates')return g.counts.get(v)>1?{bg:'#ffdfb3'}:{}
 if(!Number.isFinite(v))return {}
 if(fmt.visual==='average')return v>g.sum/g.n?{bg:'#c3e7fb'}:{}
 if(fmt.visual==='scale'){
  const f=g.max===g.min ? 0.5 :(v-g.min)/(g.max-g.min)
  return {bg:'hsl('+Math.round(155*f)+' 72% 83%)'}
 }
 const lo=Math.min(0,g.min),width=Math.max(0,g.max)-lo||1
 return {start:(Math.min(0,v)-lo)/width,bar:Math.abs(v)/width}
}
function draw(){
 frame=0
 const w=sc.clientWidth,h=sc.clientHeight,d=Math.min(2,devicePixelRatio)
 if(!w||!h)return
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 }
 canvas.style.width=w+'px';canvas.style.height=h+'px'
 ctx.setTransform(d,0,0,d,0,0)
 const fill=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 fill(0,0,w,h,lines?(dark?'#394553':'#dfe6eb'):(dark?'#1a2531':'white'))
 const line=dark?'#243448':'#f3f6f8',green='#09795f'
 const [ax,ay]=anchor
 const inside=(a,b,c)=>a>=Math.min(b,c)&&a<=Math.max(b,c)
 let count=0
 const across=axis(true),down=axis(false)
 const paintedMerges=new Set()
 let mergedSelection
 for(const [ry,sy,sh] of down){
  for(const [cx,sx,sw] of across){
   let c=cx,r=ry,px=sx,py=sy,ww=sw,hh=sh
   const rect=c&&r&&grid().merged.get(column(c)+r)
   if(rect){
    if(paintedMerges.has(rect))continue
    paintedMerges.add(rect);c=rect.l;r=rect.t
    ww=across.reduce((n,[i,,span])=>n+(i>=c&&i<=rect.r?span:0),0)
    hh=down.reduce((n,[i,,span])=>n+(i>=r&&i<=rect.b?span:0),0)
    if(c===x&&r===y)mergedSelection=[px,py,ww,hh]
   }
   const header=!c||!r,chosen=inside(c,x,ax)&&inside(r,y,ay)
   const hot=header&&(c===x||r===y)
   const band=sheet().example&&!header&&c<=4&&(r===1||r===7)
   const id=column(c)+r,fmt=sheet().styles.get(id)||{},v=header?(r||column(c)):screenValue(id)
   const visual=visualStyle(fmt,v)
   const flagged=typeof v==='number'&&((Number.isFinite(fmt.below)&&v<fmt.below)||(Number.isFinite(fmt.above)&&v>fmt.above))
   fill(px,py,ww-1,hh-1,hot?'#c3efdf':header?line:chosen?'#c8eee3':flagged?'#ffe2df':visual.bg||fmt.bg|| (band?r===1?'#166956':'#d9eee9':dark?'#1a2531':'white'))
   if(visual.bar)fill(px+2+visual.start*(ww-4),py+hh-6,visual.bar*(ww-4),4,v<0?'#dc634d':'#159975')
   if(fmt.locked)fill(px,py,4,hh-1,'#9364c8')
   if(grid().spills.has(id))fill(px,py+hh-3,ww-1,2,'#509dd2')
   if(fmt.note)fill(px+ww-6,py,5,5,'#db8220')
   count++
   if(v==='')continue
   ctx.save();ctx.beginPath();ctx.rect(px+3,py,ww-6,hh);ctx.clip()
   ctx.font=(fmt.italic?'italic ':'')+(band||hot||fmt.bold?'bold ':'')+Math.round((header?12:fmt.size||14)*zoom)+'px system-ui'
   ctx.fillStyle=hot?green:header?(dark?'#cbd6df':'#536575'):flagged?'#982d28':visual.bg?'#182f42':fmt.color||(band&&r===1&&!chosen&&!fmt.bg?'white':String(v).startsWith('#')?'#d84843':dark&&!chosen&&!fmt.bg&&!band?'#eee':'#182f42')
   const right=typeof v==='number'
   ctx.textAlign=header?'center':fmt.align||(right?'right':'left');ctx.textBaseline='middle'
   const text=display(v,fmt,es).slice(0,160)
   ctx.fillText(text,px+(ctx.textAlign==='center'?ww/2:ctx.textAlign==='right'?ww-9:9),py+hh/2)
   if(fmt.underline)fill(px+8,py+hh-5,ww-16,1,ctx.fillStyle)
   ctx.restore()
  }
 }
 canvas.dataset.painted=count
 const col=across.find(a=>a[0]===x),row=down.find(a=>a[0]===y)
 if(sheet().freezeCol&&across[1])fill(gutter+across[1][2]-2,0,2,h,green)
 if(sheet().freezeRow&&down[1])fill(0,head+down[1][2]-2,w,2,green)
 if(mergedSelection||col&&row){
  const [px,py,cw,rh]=mergedSelection||[col[1],row[1],col[2],row[2]]
  ctx.strokeStyle=green;ctx.lineWidth=2;ctx.strokeRect(px+1,py+1,cw-2,rh-2)
  fill(px+cw-6,py+rh-6,7,7,green)
 }
}
new ResizeObserver(request).observe(sc)
sc.onscroll=()=>{
 if(!edit.hidden)edit.blur()
 left=Math.round(sc.scrollLeft*maxSkip(true)/(sc.scrollWidth-sc.clientWidth))
 topRow=Math.round(sc.scrollTop*maxSkip(false)/(sc.scrollHeight-sc.clientHeight))
 request()
}
sc.onwheel=e=>{
 if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
 e.preventDefault()
 sc.scrollTop+=e.deltaY*(e.deltaMode?3:.27)
}
function hit(e){
 const rect=sc.getBoundingClientRect(),u=e.clientX-rect.left,v=e.clientY-rect.top
 const cols=axis(true),rows=axis(false)
 const col=cols.find(([,p,w])=>u>=p&&u<p+w),row=rows.find(([,p,h])=>v>=p&&v<p+h)
 const edge=(list,n)=>list.find(([id,p,w])=>id&&Math.abs(p+w-n)<5)
 const horizontal=v<head,resize=horizontal?edge(cols,u):u<gutter?edge(rows,v):null
 const handle=col?.[0]===x&&row?.[0]===y&&u>=col[1]+col[2]-7&&v>=row[1]+row[2]-7
 return {a:col?.[0],b:row?.[0],resize,horizontal,handle}
}
let dragging=false,gesture=null
function fitColumns(l=Math.min(x,anchor[0]),r=Math.max(x,anchor[0])){
 const measured=new Map(),widths={...sheet().widths}
 ctx.save()
 try{
  for(const id of grid().cells.keys()){
   const [i,j]=point(id)
   if(i<l||i>r||measured.get(i)===600)continue
   const fmt=sheet().styles.get(id)||{}
   ctx.font=(fmt.italic?'italic ':'')+(fmt.bold||sheet().example&&j===1?'bold ':'')+(fmt.size||14)+'px system-ui'
   const value=display(grid().show(id),fmt,es)
   const span=Math.ceil(ctx.measureText(value.slice(0,160)).width)+24
   measured.set(i,Math.min(600,Math.max(measured.get(i)||42,span)))
  }
 }finally{ctx.restore()}
 for(const [i,w] of measured)widths[i]=w
 if(measured.size)apply([],new Map(),{widths})
}
function resizeAxis(horizontal,id,value){
 const prop=horizontal?'widths':'heights'
 const span=Math.min(horizontal?600:200,Math.max(horizontal?42:20,Math.round(value)))
 apply([],new Map(),{[prop]:{...sheet()[prop],[id]:span}})
}
sc.onpointerdown=e=>{
 if(e.target===sc||e.pointerType==='touch'||e.button!==0)return
 const {a,b,resize,horizontal,handle}=hit(e)
 if(resize){
  e.preventDefault();gesture={resize,horizontal,start:horizontal?e.clientX:e.clientY}
  return
 }
 if(!a||!b)return
 e.preventDefault();gesture=handle?{x,y}:null
 select(a,b,e.shiftKey&&!handle);dragging=true
}
window.addEventListener('pointerup',e=>{
 const g=gesture;gesture=null
 if(g?.resize){
  const delta=(g.horizontal?e.clientX:e.clientY)-g.start
  if(delta)resizeAxis(g.horizontal,g.resize[0],(g.resize[2]+delta)/zoom)
 }
 if(dragging){
  dragging=false;sync()
  if(g&&(x>g.x||y>g.y))fillRange(y>g.y)
 }
})
window.addEventListener('pointercancel',()=>{gesture=null;if(dragging){dragging=false;sync()}})
sc.onpointermove=e=>{
 const {a,b,resize,horizontal,handle}=hit(e)
 sc.style.cursor=resize?(horizontal?'col-resize':'row-resize'):handle?'crosshair':'cell'
 if(!dragging||!e.buttons||!a||!b)return
 let u=a,v=b
 if(gesture){
  if(a-gesture.x>b-gesture.y){u=Math.max(gesture.x,a);v=gesture.y}
  else{u=gesture.x;v=Math.max(gesture.y,b)}
 }
 if(u!==x||v!==y)select(u,v,true)
}
sc.onclick=e=>{if(e.pointerType==='touch'){const {a,b}=hit(e);if(a&&b)select(a,b)}}
sc.ondblclick=e=>{
 const {a,b,horizontal,resize}=hit(e)
 if(horizontal&&resize)fitColumns(resize[0],resize[0])
 else if(a&&b)begin(raw.value)
}
sc.oncontextmenu=e=>{
 const {a,b}=hit(e);if(!a||!b)return
 e.preventDefault()
 if(a<Math.min(x,anchor[0])||a>Math.max(x,anchor[0])||b<Math.min(y,anchor[1])||b>Math.max(y,anchor[1]))select(a,b)
 modal(range())
 for(const [id,,name] of sections().filter(([id])=>['home','insert','data','layout','review'].includes(id)))
  button(content,name,()=>{close();hidePanel();toggle(id)})
 button(content,t('Fill down','Rellenar abajo'),()=>{close();fillRange(true)})
 button(content,t('Fill right','Rellenar a la derecha'),()=>{close();fillRange(false)})
}
function begin(s){
 const spill=grid().spills.get(key())
 if(spill&&spill.root!==key()){
  select(...point(spill.root));raw.focus();return
 }
 select(x,y)
 const col=axis(true).find(a=>a[0]===x),row=axis(false).find(a=>a[0]===y)
 if(!col||!row)return
 edit.style.left=col[1]+'px';edit.style.top=row[1]+'px'
 edit.style.width=Math.min(sc.clientWidth-col[1],Math.max(col[2],220))+'px';edit.style.height=row[2]+'px'
 edit.hidden=false;edit.value=s;edit.focus();edit.setSelectionRange(s.length,s.length)
}
for(const input of [raw,edit]){
 input.maxLength=32767
 input.onblur=()=>{
  if(input.readOnly)return
  if(input===edit)edit.hidden=true
  const old=grid().cells.get(key())||''
  if(old.replace(/[\r\n]/g,'')===input.value)return
  try{enter([[key(),input.value.startsWith("'")?input.value:inputValue(input.value,'formula')]])}
  catch(e){sync();problem(e)}
 }
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){input.value=grid().cells.get(key())||'';sc.focus()}
  if(['Enter','Tab'].includes(e.key)){
   e.preventDefault();input.blur();const d=e.shiftKey?-1:1;select(x+(e.key==='Tab'?d:0),y+(e.key==='Enter'?d:0))
  }
 }
}
addr.onkeydown=e=>{
 if(e.key==='Enter'){try{ 
  const points=addr.value.trim().toUpperCase().split(':').map(a=>point(a.trim()))
  if(points.length>2)throw Error()
  select(...points[0])
  if(points.length===2)select(...points[1],true)
 }catch{addr.select()}}
}
function fillRange(down){
 try{
  const [l,top,r,b]=limits(range())
  if(down?top===b:l===r){
   modal(t('Select a range','Selecciona un rango'),down?t('Include the source row and at least one row below it.','Incluye la fila de origen y otra debajo.'):t('Include the source column and at least one column to its right.','Incluye la columna de origen y otra a la derecha.'))
   return
  }
  const writes=[]
  let replaced=0
  for(let row=top;row<=b;row++)for(let col=l;col<=r;col++){
   const a=down?col:l,h=down?top:row
   if(a===col&&h===row)continue
   const source=grid().cells.get(column(a)+h)
   if(!source)continue
   const dest=column(col)+row,value=shift(source,col-a,row-h)
   if(grid().cells.get(dest)===value)continue
   if(grid().cells.has(dest))replaced++
   writes.push([dest,value])
  }
  if(!writes.length)return modal(t('Nothing to fill','Nada que rellenar'),t('Empty source cells are skipped. Matching cells stay unchanged.','Se omiten las celdas vacías de origen y las que ya coinciden.'))
  if(!replaced)return apply(writes)
  const rev=revision
  modal(t('Replace existing cells?','¿Reemplazar las celdas existentes?'),range()+' · '+t('Cells to change','Celdas por cambiar')+' '+writes.length+' · '+t('Already filled','Con datos')+' '+replaced)
  button(content,t('Cancel','Cancelar'),close)
  button(content,t('Replace cells','Reemplazar celdas'),()=>{close();if(rev===revision)apply(writes)},'primary')
 }catch(e){problem(e)}
}
sc.onkeydown=e=>{
 const k=e.key
 if(e.ctrlKey||e.metaKey){
  if(['d','r'].includes(k)&&!e.shiftKey&&!e.altKey&&(x!==anchor[0]||y!==anchor[1])){e.preventDefault();fillRange(k==='d');return}
  if(['b','i','u'].includes(k)){
   e.preventDefault()
   const prop={b:'bold',i:'italic',u:'underline'}[k]
   try{formatSelection({[prop]:!sheet().styles.get(key())?.[prop]})}catch(err){problem(err)}
   return
  }
  if(k==='z'||k==='y'){e.preventDefault();$('#'+(k==='y'||e.shiftKey?'redo':'undo')).click()}
  return
 }
 const moves={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1],Enter:[0,1],Tab:[1,0],PageDown:[0,page(false)],PageUp:[0,-page(false)]}
 if(moves[k]){
  e.preventDefault()
  const rect=!e.shiftKey&&grid().merged.get(key()),[dx,dy]=moves[k]
  select((rect&&dx>0?rect.r:x)+dx,(rect&&dy>0?rect.b:y)+dy,e.shiftKey)
 }
 else if(k==='F2')begin(raw.value)
 else if(k==='Delete'||k==='Backspace'){
  try{apply([...area(column(anchor[0])+anchor[1],key())].map(id=>[id,'']))}catch(e){problem(e)}
 }else if(k.length===1&&!e.altKey){e.preventDefault();begin(k)}
}
sc.oncopy=e=>{
 e.preventDefault()
 try{
  const lines=[]
  for(const id of area(column(anchor[0])+anchor[1],key())){
   if(point(id)[0]===Math.min(anchor[0],x))lines.push([])
   lines.at(-1).push(grid().show(id))
  }
  e.clipboardData.setData('text/plain',lines.map(l=>l.map(v=>/["\t\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':v).join('\t')).join('\n'))
 }catch(e){problem(e)}
}
function previewImport(text,filename){
 const clipboard=!filename
 modal(clipboard?t('Paste special','Pegado especial'):filename)
 importPanel({text,filename,clipboard,x:clipboard?x:1,y:clipboard?y:1,grid:grid(),t,host:content,button,commit:writes=>{
  try{
   close()
   if(clipboard)enter(writes)
   else reset(filename.replace(/\.[^.]+$/,''),[{name:t('Data','Datos'),grid:new Grid(writes)}])
  }catch(error){problem(error)}
 }})
}
sc.onpaste=e=>{
 e.preventDefault()
 try{
  const text=e.clipboardData.getData('text/plain')
  if(!text)return
  if(text.length>16000000)throw Error('#LIMIT!')
  if(!/[\t\r\n]/.test(text)&&!text.startsWith('=')&&!grid().cells.has(key()))enter([[key(),inputValue(text)]])
  else previewImport(text)
 }catch(e){problem(e)}
}

const nativeLimit=128*1024*1024
const warning=()=>t('XLSX transfers plain cells and basic formulas. Basic formatting transfers. Dates, charts, comments, validation and macros may be lost. ODS transfers stored values only. CSV uses one sheet. Keep your original.','XLSX transfiere celdas y fórmulas básicas. Conserva estilos básicos. Se pueden perder fechas, gráficos, notas, reglas y macros. ODS solo transfiere valores guardados. CSV usa una hoja. Conserva el original.')
function save(){
 modal(t('Save a copy','Guardar una copia'),warning()+' '+t('Saved version passwords do not encrypt downloads.','Las contraseñas de las versiones guardadas no cifran las descargas.'))
 compatibilitySummary(sheets,false)
 button(content,t('Encrypted workbook','Libro cifrado')+' · .pcalcx',()=>encryptedCopy())
 for(const [ext,label] of [['pcalc','Penko Calc'],['xlsx','Excel'],['ods','OpenDocument'],['csv','CSV']]){
  button(content,label+' · .'+ext,()=>privacy.warn(()=>{
   try{
    const blob=ext==='xlsx'?xlsx(sheets):ext==='ods'?ods(sheets):ext==='csv'?new Blob([csvOut(grid())]):new Blob([pack(sheets)])
    if(ext==='pcalc'&&blob.size>nativeLimit)throw Error('#LIMIT!')
    const a=el('a');a.href=URL.createObjectURL(blob);a.download=(title.value||'Calc')+'.'+ext;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    if(ext==='pcalc'&&dirty){
     modal(t('Check your download','Comprueba la descarga'),t('Confirm that the .pcalc file was saved before closing this workbook.','Confirma que se guardó el archivo .pcalc antes de cerrar este libro.'))
     button(content,t('File saved','Archivo guardado'),()=>{dirty=false;sync();close()},'primary')
     button(content,t('Try again','Volver a intentar'),save)
    }else{sync();close()}
   }catch(e){problem(e)}
  }),ext==='pcalc'?'primary':'')
 }
}
$('#file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 const ext=file.name.split('.').pop().toLowerCase()
 modal(t('Opening…','Abriendo…'));$('#close').disabled=true;dialog.oncancel=e=>e.preventDefault()
 try{
  if(file.size>(ext==='pcalc'?nativeLimit:16000000))throw Error()
  let data
  if(ext==='pcalcx')return encryptedCopy(file)
  if(ext==='pcalc'){
   data=unpack(await file.text())
  }else if(['csv','tsv'].includes(ext))return previewImport(await file.text(),file.name)
  else if(['xlsx','ods'].includes(ext))data=await readOffice(new Uint8Array(await file.arrayBuffer()),ext==='ods',(name,n,total)=>{
   $('#heading').textContent=t('Opening','Abriendo')+' · '+name+' · '+Math.floor(100*n/total)+'%'
  })
  else throw Error()
  if(data.some(s=>typeof s.name!=='string'))throw Error()
  reset(file.name.replace(/\.[^.]+$/,''),data);close()
  if(ext!=='pcalc'){
   modal(t('Import summary','Resumen de importación'),warning())
   if(ext==='xlsx')compatibilitySummary(data,true)
   if(sheet().chart)button(content,t('Chart gallery','Galería de gráficos'),gallery,'primary')
  }
 }catch(e){problem(e)}
 finally{$('#close').disabled=false;dialog.oncancel=null;e.target.value=''}
}
function renameField(host){
 const name=field(host,t('Workbook title','Título del libro'),title.value)
 name.className='bookName'
 name.oninput=()=>{
  title.value=name.value;dirty=true;queueRecovery()
  if(!$('output').textContent.startsWith('●'))$('output').prepend('● ')
  document.title=(name.value||'Penko Calc')+' · Penko Calc'
  for(const other of document.querySelectorAll('.bookName'))if(other!==name)other.value=name.value
 }
 name.onkeydown=e=>{if(e.key==='Enter')name.blur()}
}
function workbookStats(){
 const img=$('.brand img')
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  img.animate([{transform:'translateY(0)'},{transform:'translateY(-8px) rotate(-12deg)'},{transform:'translateY(0) rotate(8deg)'},{transform:'none'}],600)
 modal(t('Workbook statistics','Estadísticas del libro'),title.value)
 let cells=0,formulas=0,charts=0
 for(const s of sheets){
  cells+=s.grid.cells.size
  for(const raw of s.grid.cells.values())if(raw.startsWith('='))formulas++
  charts+=Number(!!s.chart)+(s.extraCharts?.length||0)
 }
 for(const [label,n] of [[t('Sheets','Hojas'),sheets.length],[t('Populated cells','Celdas con datos'),cells],[t('Formulas','Fórmulas'),formulas],[t('Charts','Gráficos'),charts]]){
  const line=node('div',content,label,'statLine')
  node('strong',line,n.toLocaleString(es?'es-MX':'en-US'))
 }
 button(content,t('Help','Ayuda'),()=>$('#help').click())
}
dialog.addEventListener('click',e=>{
 if(e.target!==dialog||!dialog.classList.contains('fileDrawer'))return
 const r=dialog.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right)close()
})
function filesMenu(){
 modal(t('Files','Archivos'))
 dialog.classList.add('fileDrawer')
 renameField(content)
 button(content,t('New','Nuevo'),()=>{close();replace(fresh)})
 button(content,t('Open','Abrir'),()=>{close();$('#open').click()})
 button(content,t('Templates','Plantillas'),templates)
 button(content,t('Workbook library','Biblioteca de libros'),()=>library('book'))
 button(content,t('Save a copy','Guardar una copia'),save,'primary')
 if(location.protocol!=='file:')button(content,t('Download offline Calc','Descargar Calc sin conexión'),()=>{
  const file=el('a');file.href='./Penko-Calc.html';file.download='Penko-Calc.html';file.click()
 })
 button(content,t('History','Historial'),()=>library('book',null,true))
 button(content,t('Example','Ejemplo'),()=>{close();replace(sample)})
 button(content,t('Workbook statistics','Estadísticas del libro'),workbookStats)
 button(content,t('Help','Ayuda'),()=>$('#help').click())
 const recent=node('div',content,'','recentBooks')
 store('getAll').then(rows=>{
  if(!recent.isConnected||!dialog.open)return
  const books=rows.filter(r=>r.type==='book').sort((a,b)=>b.created-a.created).slice(0,5)
  if(!books.length)return
  node('h3',recent,t('Recent versions','Versiones recientes'))
  const pass=books.some(b=>b.cipher)?field(recent,t('Passphrase','Contraseña'),'','password'):null
  const status=node('p',recent);status.setAttribute('role','status')
  for(const row of books){
   const b=button(recent,(row.cipher?'🔒 ':'')+row.name,async()=>{
    try{
     const data=unpack(await recover(row,pass?.value||''))
     if(!recent.isConnected||!dialog.open)return
     close();replace(()=>reset(row.name,data))
    }catch{status.textContent=t('Cannot open this copy. Check the file and passphrase.','No se puede abrir esta copia. Revisa el archivo y la contraseña.')}
   })
   node('small',b,new Date(row.created).toLocaleString(es?'es-MX':'en-US'))
  }
 }).catch(()=>{recent.textContent=t('Library unavailable','Biblioteca no disponible')})
}
function settings(){
 modal(t('Settings','Ajustes'))
 button(content,es?'English':'Español',()=>{close();$('#language').click()})
 button(content,t('Gridlines','Cuadrícula'),()=>{lines=!lines;request();close()})
 button(content,t('Focus','Enfoque'),()=>{close();focusMode()})
 button(content,t('Help','Ayuda'),()=>$('#help').click())
}
function theme(){
 dark=!dark;document.body.classList.toggle('dark',dark)
 $('#theme').lastChild.textContent=dark?t('Light mode','Modo claro'):t('Dark mode','Modo oscuro')
 request()
}
function toolbar(){
 document.documentElement.lang=es?'es':'en'
 $('#language').textContent=es?'EN':'ES'
 $('#save').textContent=t('Save','Guardar');$('#save').onclick=save
 title.ariaLabel=t('Workbook','Libro');addr.ariaLabel=t('Cell','Celda');raw.ariaLabel=edit.ariaLabel=t('Formula','Fórmula')
 $('#fx').ariaLabel=t('Formula tools','Herramientas de fórmulas')
 $('#help').ariaLabel=t('Help','Ayuda')
 $('#language').ariaLabel=es?'English':'Español'
 $('#add').ariaLabel=t('Add sheet','Añadir hoja');$('#close').ariaLabel=t('Close','Cerrar')
 if(!$('#record')){const b=el('button');b.id='record';b.onclick=record;title.after(b)}
 updateRecord()
 const tools=$('#tools');tools.replaceChildren()
 const brand=button(tools,'',workbookStats,'brand')
 brand.ariaLabel=t('Workbook statistics','Estadísticas del libro')
 const logo=el('img');logo.src='icon.svg';logo.alt='';brand.append(logo)
 tools.ariaLabel=t('Workbook actions','Acciones del libro')
 rail.ariaLabel=t('Editing tools','Herramientas de edición')
 function tool(id,name,fn){
  const b=button(tools,name,fn);b.id=id
  b.prepend(icon(id))
  return b
 }
 tool('files',t('Files','Archivos'),filesMenu).setAttribute('aria-expanded',String(dialog.open&&dialog.classList.contains('fileDrawer')))
 tool('new',t('New','Nuevo'),()=>replace(fresh))
 tool('open',t('Open','Abrir'),()=>replace(()=>$('#file').click()))
 tool('desktopSave',t('Save','Guardar'),save)
 tool('templates',t('Templates','Plantillas'),templates)
 tool('library',t('Library','Biblioteca'),()=>library('book')).classList.toggle('recovering',!!recovery)
 tools.append(el('hr'))
 tool('undo',t('Undo','Deshacer'),()=>history(undo,redo,1))
 tool('redo',t('Redo','Rehacer'),()=>history(redo,undo,2))
 tools.append(el('hr'))
 tool('sum',t('Sum','Suma'),()=>{
  const [a,b]=anchor
  if(a!==x||b!==y){
   if(Math.max(b,y)===rows||grid().cells.has(column(Math.min(x,a))+(Math.max(y,b)+1)))return problem(Error('#REF!'))
   const range=column(a)+b+':'+key()
   select(Math.min(x,a),Math.max(y,b)+1);begin('=SUM('+range+')')
  }else begin(y>1?'=SUM('+column(x)+'1:'+column(x)+(y-1)+')':'=SUM()')
 })
 tool('desktopRecord',t('Record','Grabar'),record)
 updateRecord()
 tool('focus',t('Focus','Enfoque'),focusMode)
 tool('theme',dark?t('Light mode','Modo claro'):t('Dark mode','Modo oscuro'),theme)
 tool('settings',t('Settings','Ajustes'),settings)
 rails()
}
$('#help').onclick=()=>{
 modal('Penko Calc',t('Type to enter a value. Double-click or use F2 to edit. Drag to select a range. Use the address box to jump to XFD1048576. Click the current sheet tab to rename it.','Escribe un valor. Usa doble clic o F2 para editar. Arrastra para seleccionar. Usa el cuadro de dirección para ir a XFD1048576. Pulsa la pestaña activa para cambiar su nombre.'))
 say('=SUM(A1:A5)   ·   =IF(B2>0,B2*2,0)\nSUM · AVERAGE · MIN · MAX · COUNT · IF · ABS · ROUND')
 say(t('Use English function names, decimal points and commas. Use Budget!A1 for a sheet reference. Save a .pcalc copy to keep all sheets.','Usa funciones en inglés, punto decimal y comas. Usa Presupuesto!A1 para otra hoja. Guarda una copia .pcalc para conservar todas las hojas.'))
 say(t('Select a range such as A1:D7. Ctrl+D fills down and Ctrl+R fills right. Ctrl+B, I or U changes text formatting.','Selecciona un rango como A1:D7. Ctrl+D rellena hacia abajo y Ctrl+R hacia la derecha. Ctrl+B, I o U cambia el formato del texto.'))
 say(warning())
}
$('#language').onclick=()=>{hidePanel();es=!es;toolbar();tabs();sync()}
title.oninput=()=>{dirty=true;queueRecovery();sync()}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();if(!dialog.open){document.activeElement.blur();save()}}})

if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')

let lastPanel='home'
const panel=$('#panel'),rail=$('#ribbon')
const sections=()=>[
 ['home','Aa',t('Home','Inicio')],['insert','⊞',t('Insert','Insertar')],['layout','▥',t('Layout','Diseño')],
 ['formulas','ƒx',t('Formulas','Fórmulas')],['data','▦',t('Data','Datos')],['review','✓',t('Review','Revisar')],
 ['find','⌕',t('Find','Buscar')],['view','◫',t('View','Vista')],['script','‹/›',t('Automate','Automatizar')]
]
function rails(){
 rail.replaceChildren()
 for(const [id,ico,name] of sections()){
  const b=button(rail,name,()=>toggle(id))
  b.prepend(icon(id));b.id=id
  b.setAttribute('aria-expanded','false')
 }
 const collapse=button(rail,'',()=>section?hidePanel():toggle(lastPanel))
 collapse.id='collapse';collapse.append(icon('collapse'))
 collapse.ariaLabel=t('Toggle panel','Alternar panel')
 $('#left').ariaLabel=document.body.classList.contains('focus')?t('Exit focus','Salir del enfoque'):t('File tools','Archivo')
 $('#right').ariaLabel=t('Show tools','Mostrar herramientas')
 const search=$('#commands')
 search.replaceChildren(icon('find'),document.createTextNode(t('Tools','Herramientas')))
 search.title=t('Find a tool','Buscar herramienta')+' · Ctrl+K'
 search.ariaLabel=search.title
 search.onclick=commandsMenu
 $('#fx').onclick=()=>toggle('formulas')
 $('#zoom').onclick=()=>scale(zoom>=1.5?.75:zoom+.25)
}
function scale(z){
 zoom=z;width=Math.round(120*z);height=Math.round(29*z)
 $('#spacer').style.width=cols*width+gutter+'px'
 $('#zoom').textContent=Math.round(z*100)+'%';select(x,y)
}
$('#exitFocus').onclick=focusMode
$('#left').onclick=()=>{
 if(document.body.classList.contains('focus'))return focusMode()
 if(narrow.matches)hidePanel()
 document.body.classList.toggle('leftClosed')
}
$('#right').onclick=()=>{if(document.body.classList.contains('focus'))return focusMode();if(section)hidePanel();document.body.classList.toggle('rightClosed')}
function focusMode(){
 hidePanel()
 const active=document.body.classList.toggle('focus')
 $('#exitFocus').textContent=t('Exit focus','Salir del enfoque')
 $('#left').textContent=active?'⤢':'☰'
 $('#left').ariaLabel=active?t('Exit focus','Salir del enfoque'):t('File tools','Archivo')
 sc.focus()
}
window.addEventListener('keydown',e=>{
 if(dialog.open)return
 if(e.key==='Escape'){if(section)hidePanel();else if(document.body.classList.contains('focus'))focusMode();else if(narrow.matches)document.body.classList.add('leftClosed')}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
  e.preventDefault();document.activeElement.blur();if(!dialog.open)commandsMenu();return
 }
 if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();toggle('find')}
})
function hidePanel(){
 cleanup?.();cleanup=null
 if(section)$('#'+section)?.setAttribute('aria-expanded','false')
 $('#collapse')?.setAttribute('aria-expanded','false')
 section='';panel.hidden=true;panel.replaceChildren();panel.style.width=''
}
function toggle(id){
 if(document.body.classList.contains('focus'))focusMode()
 if(matchMedia('(max-width:690px)').matches)document.body.classList.add('leftClosed')
 const same=section===id;hidePanel()
 if(same)return
 document.body.classList.remove('rightClosed')
 lastPanel=id;section=id;$('#'+id).setAttribute('aria-expanded','true')
 $('#collapse').setAttribute('aria-expanded','true')
 panel.hidden=false;panel.className=id
 if(id==='script'||id==='find')renderPanel()
 else select(x,y,true)
}
function node(tag,parent,text,cls=''){
 const e=el(tag);e.className=cls;e.textContent=text||'';parent.append(e);return e
}
function field(parent,label,value='',type='text'){
 const input=el('input');input.type=type;input.placeholder=label;input.ariaLabel=label;input.value=value;parent.append(input);return input
}
const formatSelection=(obj,op='')=>apply([],new Map(selected().map(k=>[k,{...sheet().styles.get(k),...obj}])),{},op)
function renderPanel(){
 panel.replaceChildren()
 const top=node('div',panel,'','head')
 if(section!=='script')top.prepend(icon(section))
 node('strong',top,section==='script'?'Penko Script':sections().find(a=>a[0]===section)[2])
 button(top,'×',hidePanel).ariaLabel=t('Close','Cerrar')
 const body=node('div',panel,'','body')
 const label=s=>node('h3',body,s)
 const hint=s=>node('p',body,s)
 const actions=()=>node('div',body,'','actions')
 const act=(parent,text,fn,cls='')=>button(parent,text,()=>{try{fn()}catch(e){problem(e)}},cls)
 const format=formatSelection
 const style=sheet().styles.get(key())||{}
 const reset=()=>apply([],new Map(selected().map(k=>[k,{}])))
 const rangeLabel=anchor[0]===x&&anchor[1]===y?key():range()
 if(section==='script'){
  if(narrow.matches)act(body,$('#record').textContent,()=>{if(!recording)hidePanel();record()})
  act(body,'Penko Script Visual',visualDialog,'primary')
  cleanup=studio(body,{output:reportOutput,t,button,source:script,onEdit:v=>script=v,save:v=>library('script',v),revision:()=>revision,
   snapshot:()=>({sheets:sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,cells:s.grid.cells})),active,styles:sheet().styles,tables:sheet().tables}),
   commit:r=>{if(apply(r.writes,r.styles,r.chart?{chart:r.chart}:{})===false)throw Error('#VALUE!')}
  })
  return
 }
 if(section==='home'){
  if(!narrow.matches){
   label(t('Workbook title','Título del libro'))
   renameField(body)
  }
  label(t('Fill values and formulas','Rellenar valores y fórmulas'))
  const fill=actions()
  act(fill,t('↓ Down','↓ Abajo'),()=>fillRange(true)).title='Ctrl+D'
  act(fill,t('→ Right','→ Derecha'),()=>fillRange(false)).title='Ctrl+R'
  label(t('Text','Texto')+' · '+rangeLabel)
  const a=actions()
  for(const [prop,name] of [['bold',t('Bold','Negrita')],['italic',t('Italic','Cursiva')],['underline',t('Underline','Subrayado')]]){
   const b=act(a,name,()=>format({[prop]:!style[prop]},prop==='bold'?'BOLD '+range()+(style.bold?' OFF':''):''))
   b.setAttribute('aria-pressed',!!style[prop])
  }
  const sizes=actions()
  for(const size of [11,12,14,16,18,20])act(sizes,String(size),()=>format({size})).setAttribute('aria-pressed',style.size===size)
  label(t('Alignment','Alineación'))
  const al=actions()
  for(const [align,name] of [['left',t('Left','Izquierda')],['center',t('Center','Centro')],['right',t('Right','Derecha')]])act(al,name,()=>format({align})).setAttribute('aria-pressed',style.align===align)
  for(const [prop,name] of [['color',t('Text colour','Color del texto')],['bg',t('Fill','Relleno')]]){
   label(name)
   const colors=actions()
   for(const color of ['#192e43','#08765d','#2b65bd','#bc3950','#ffce58','#ccf2e5','#ffe2de','#ffffff']){
    const swatch=act(colors,'',()=>format({[prop]:color},(prop==='bg'?'FILL ':'COLOR ')+range()+' '+color),'swatch')
    swatch.style.background=color;swatch.ariaLabel=name+' '+color
   }
  }
  label(t('Number','Número'))
  const f=actions();f.classList.add('numberFormats')
  for(const [formatName,name] of [['',t('General','General')],['integer',t('Integer','Entero')],['decimal','0.00'],['percent','%'],['currency','$'],['euro','€'],['sterling','£'],['date',t('Date','Fecha')]])act(f,name,()=>format({format:formatName},'FORMAT '+range()+' '+(formatName||'general').toUpperCase())).setAttribute('aria-pressed',(style.format||'')===formatName)
  act(body,t('Clear cell settings','Quitar ajustes de celda'),reset)
 }
 if(section==='insert'){
  label(t('Chart','Gráfico')+' · '+rangeLabel).classList.add('chartStart')
  act(body,t('Compare columns','Comparar columnas'),()=>{
   const [l,top,r,b]=limits(range())
   if(r<=l||r-l>12||b===top||allCharts().length>=12)throw Error('#LIMIT!')
   const series=[]
   for(let x=l+1;x<=r;x++){
    const label={sheet:active,ref:column(x)+top}
    const src=i=>({sheet:active,ref:column(i)+(top+1)+':'+column(i)+b})
    if(!matrix(grid(),src(x).ref).some(row=>Number.isFinite(row[0])))throw Error('#VALUE!')
    series.push({label,categories:src(l),values:src(x)})
   }
   apply([],new Map(),{chart:{type:'bar',range:range(),series},extraCharts:allCharts()})
  })
  hint(t('Compare up to 12 numeric columns. Include headings and labels in the first column.','Compara hasta 12 columnas numéricas. Incluye encabezados y etiquetas en la primera columna.'))
  if(sheet().chart)act(body,t('Chart gallery','Galería de gráficos'),gallery,'primary')
  hint(t('Select labels in the first column and numbers in the last. Up to 40 points. Scatter uses all numeric pairs and fits a line.','Selecciona etiquetas en la primera columna y números en la última. Hasta 40 puntos. Dispersión usa todos los pares numéricos y ajusta una recta.'))
  const a=actions()
  for(const [type,name] of [['bar',t('Bars','Barras')],['line',t('Line','Línea')],['area',t('Area','Área')],['dots',t('Dots','Puntos')],['scatter',t('Scatter','Dispersión')]])act(a,name,()=>{
   if(sheet().chart?.series){
    if(!['bar','line'].includes(type))return modal(t('Multiple series','Varias series'),t('Use bars or lines for linked series. Add a chart to use a new range.','Usa barras o líneas para series vinculadas. Añade un gráfico para usar un rango nuevo.'))
    return apply([],new Map(),{chart:{...sheet().chart,type}})
   }
   const values=matrix(grid(),range())
   if(type==='scatter'&&(values[0].length<2||!values.some(r=>Number.isFinite(r[0])&&Number.isFinite(r.at(-1)))))return modal(t('Scatter','Dispersión'),t('Select two numeric columns for X and Y.','Selecciona dos columnas numéricas para X e Y.'))
   if(!values.some(r=>typeof r.at(-1)==='number'))throw Error('#VALUE!')
   apply([],new Map(),{chart:{...sheet().chart,series:undefined,range:range(),type}},'CHART '+range()+' '+type.toUpperCase())
  })
  if(sheet().chart){
   const charts=allCharts()
   const chart=sheet().chart
   label(t('Charts on this sheet','Gráficos en esta hoja')+' · '+charts.length+'/12')
   if(charts.length<12)act(body,t('Add chart from selection','Añadir gráfico de la selección'),()=>{
    if(!matrix(grid(),range()).some(r=>Number.isFinite(r.at(-1))))throw Error('#VALUE!')
    apply([],new Map(),{chart:{range:range(),type:'bar'},extraCharts:charts})
   })
   if(charts.length>1){
    const picker=node('select',body,'')
    picker.ariaLabel=t('Active chart','Gráfico activo')
    charts.forEach((item,i)=>picker.add(new Option((i+1)+' · '+(item.caption||item.range),i)))
    picker.onchange=()=>{
     const i=picker.selectedIndex
     apply([],new Map(),{chart:charts[i],extraCharts:charts.filter((_,j)=>j!==i)})
    }
   }
   const c=node('canvas',body)
   const caption=field(body,t('Chart title','Título del gráfico'),chart.caption||'')
   caption.maxLength=80
   const ink=field(body,t('Chart colour','Color del gráfico'),chart.ink||'#03856c','color')
   act(body,t('Update chart','Actualizar gráfico'),()=>apply([],new Map(),{chart:{...chart,caption:caption.value,ink:ink.value}}))
   paintChart(c,chart)
   hint(chart.series?chart.series.map(s=>sheets[s.values.sheet].name+' · '+s.values.ref).join(' / '):chart.range)
   if(chart.series)act(body,t('Inspect chart data','Inspeccionar datos del gráfico'),()=>chartReport(chart))
   act(body,t('Save chart as PNG','Guardar gráfico como PNG'),()=>c.toBlob(blob=>{if(blob)download('Penko-Calc.png',blob)}))
   act(body,chart.pos?t('Unpin chart','Desanclar gráfico'):t('Pin over grid','Fijar sobre la cuadrícula'),()=>apply([],new Map(),{chart:{...chart,pos:chart.pos?null:[[.9,.2],[.1,.2],[.9,.9],[.1,.9]][charts.filter(c=>c.pos).length%4]}}))
   act(body,t('Remove chart','Quitar gráfico'),()=>apply([],new Map(),{chart:charts[1]||null,extraCharts:charts.slice(2)}))
  }
  label(t('Sheet','Hoja'))
  act(body,t('Add sheet','Añadir hoja'),()=>$('#add').click())
  act(body,t('Rename','Renombrar'),rename)
  act(body,t('Duplicate','Duplicar'),()=>{
   if(sheets.length>=256)throw Error('#LIMIT!')
   const clone=unpack(pack([{...sheet(),chart:null,extraCharts:[]}]))[0]
   const charts=structuredClone(allCharts())
   for(const chart of charts)for(const series of chart.series||[]){
    for(const src of [series.categories,series.values,series.label])if(src?.sheet===active)src.sheet=sheets.length
   }
   clone.chart=charts.shift()||null;clone.extraCharts=charts
   $('#add').click();clone.name=sheet().name;sheets[active]=clone;prepare(sheets);switchTo(active)
  })
 }
 if(section==='formulas'){
  act(body,t('Iterative calculation','Cálculo iterativo'),iterationDialog)
  act(body,t('Formula catalogue','Catálogo de fórmulas'),catalogDialog,'primary')
  act(body,t('Formula editor','Editor de fórmulas'),()=>formulaDialog())
  if(grid().cells.get(key())?.startsWith('='))act(body,t('Explain formula','Explicar fórmula'),()=>formulaDialog(true))
  hint(t('XLOOKUP and XMATCH support exact (0), next smaller (−1) and next larger (1). Use −1 for reverse search in the final argument.','XLOOKUP y XMATCH admiten coincidencia exacta (0), menor (−1) y mayor (1). Usa −1 como último argumento para buscar desde el final.'))
  label(t('Array formulas','Fórmulas matriciales'))
  hint(t('Results fill nearby empty cells. Edit the first cell.','Los resultados ocupan celdas vacías cercanas. Edita la primera celda.'))
  const spill=grid().spills.get(key())
  if(spill)act(body,t('Go to source','Ir al origen')+' · '+spill.root,()=>select(...point(spill.root)))
  label(t('Insert function','Insertar función'))
  const input=field(body,t('Filter','Filtrar'))
  const options=actions()
  const refresh=()=>{
   options.replaceChildren()
   for(const f of functions.filter(k=>k.includes(input.value.toUpperCase())))act(options,f,()=>{
    const [l,t0,r,b]=limits(range())
    if(l!==r||t0!==b){
     if(b===rows||grid().cells.has(column(l)+(b+1)))throw Error('#REF!')
     const ref=range();select(l,b+1);begin('='+f+'('+ref+')')
    }else begin('='+f+'(')
   })
  }
  input.oninput=refresh;refresh()
  label(t('Trace references','Rastrear referencias'))
  hint(key()+'  '+raw.value+'  →  '+grid().show(key()))
  for(const ref of [...grid().refs.get(key())||[]].slice(0,75))act(body,ref,()=>{
   const i=ref.lastIndexOf('!')
   if(i>=0){
    const target=sheets.findIndex(s=>s.name.toUpperCase()===ref.slice(0,i).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase())
    if(target<0)return problem(Error('#REF!'))
    switchTo(target)
   }
   select(...point(ref.slice(i+1)))
  })
 }
 if(section==='data'){
  label(t('Analysis','Análisis'))
  act(body,t('Interactive report','Informe interactivo'),()=>reportStudio(),'primary')
  for(const view of sheet().views||[]){
   const line=actions()
   act(line,view.name,()=>reportStudio(view))
   act(line,'×',()=>apply([],new Map(),{views:sheet().views.filter(v=>v!==view)})).ariaLabel=t('Remove view','Quitar vista')+' '+view.name
  }
  act(body,t('Column statistics','Estadísticas por columna'),statistics)
  act(body,t('What-if analysis','Análisis de hipótesis'),whatIf)
  act(body,t('Dashboard','Panel de indicadores'),()=>explore(false))
  act(body,'Penko Script Visual',visualDialog)
  act(body,t('Relationship canvas','Lienzo de relaciones'),flowDialog)
  act(body,t('Join tables','Combinar tablas'),()=>joinDialog())
  if(sheet().relationship){
   act(body,t('Run saved join','Ejecutar combinación guardada'),()=>joinDialog(sheet().relationship))
   act(body,t('Refresh join to new sheet','Actualizar combinación en hoja nueva'),refreshJoin)
   act(body,t('Forget join','Olvidar combinación'),()=>apply([],new Map(),{relationship:null}))
  }
  act(body,t('Advanced filter','Filtro avanzado'),filterDialog)
  act(body,t('Build query','Crear consulta'),()=>explore(true))
  if(sheet().query){
   act(body,t('Run saved query','Ejecutar consulta guardada'),()=>explore(true,sheet().query))
   act(body,t('Forget query','Quitar consulta'),()=>apply([],new Map(),{query:null}))
  }
  label(t('Check records','Verificar registros'))
  act(body,t('Compare records','Comparar registros'),()=>reviewRecords(true))
  act(body,t('Review duplicates','Revisar duplicados'),()=>reviewRecords(false))
  label(t('Clean selection','Limpiar selección'))
  act(body,t('Trim extra spaces','Quitar espacios sobrantes'),()=>{
   const changes=[]
   for(const id of selected()){
    const raw=grid().cells.get(id)
    if(!raw||raw.startsWith('='))continue
    const text=grid().show(id)
    if(typeof text!=='string')continue
    const clean=text.trim().replace(/[\s\u00a0]+/gu,' ')
    if(clean!==text)changes.push([id,inputValue(clean,'text')])
   }
   apply(changes)
  })
  act(body,t('Split into columns','Separar en columnas'),()=>{
   const [l,a,r,b]=limits(range())
   if(l!==r)return modal(t('Select one column','Selecciona una columna'))
   modal(t('Split into a new sheet','Separar en una hoja nueva'))
   const sep=field(content,t('Separator','Separador'),',')
   sep.maxLength=5
   button(content,t('Create sheet','Crear hoja'),()=>{
    try{
     if(!sep.value)return
     const data=matrix(grid(),range()).map(row=>String(row[0]).split(sep.value))
     if(data.reduce((n,row)=>n+row.length,0)>100000)throw Error('#LIMIT!')
     close();newRows(data)
    }catch(e){problem(e)}
   },'primary')
  })

  label(t('Pivot table','Tabla dinámica'))
  if(sheet().pivot){
   const p=sheet().pivot
   hint((sheets[p.source]?.name||'#REF!')+' · '+(p.table?sheets[p.source]?.tables[p.table]||'#TABLE!':p.range))
   act(body,t('Refresh or edit','Actualizar o editar'),()=>pivotDialog(p))
   act(body,t('Go to source','Ir al origen'),()=>{
    if(!sheets[p.source])throw Error('#REF!')
    const [l,a,r,b]=limits(p.table?sheets[p.source].tables[p.table]:p.range)
    switchTo(p.source);anchor=[l,a];select(r,b,true)
   })
  }
  act(body,t('Create pivot table','Crear tabla dinámica'),()=>pivotDialog())

  label(t('Name a table','Nombrar tabla')+' · '+rangeLabel)
  hint(t('Include a header row. Use one unique heading per column.','Incluye una fila de encabezados únicos.'))
  const name=field(body,t('Table name','Nombre de tabla'))
  act(body,t('Define','Definir'),()=>{
   const id=name.value.trim();if(!id||id.includes('"')||Object.keys(sheet().tables).some(k=>k.toLowerCase()===id.toLowerCase()))throw Error('#NAME?')
   tableMap(grid(),range());apply([],new Map(),{tables:{...sheet().tables,[id]:range()}})
  })
  for(const [k,v] of Object.entries(sheet().tables)){
   const a=actions()
   act(a,k+' · '+v,()=>{const [l,y1,r,y2]=limits(v);anchor=[l,y1];select(r,y2,true)})
   act(a,'×',()=>{const tables={...sheet().tables};delete tables[k];apply([],new Map(),{tables,grow:sheet().grow===k?null:sheet().grow})})
   act(a,t('Table tools','Herramientas de tabla'),()=>tableTools(k,v))
   act(a,t('Auto-expand','Ampliar automáticamente'),()=>apply([],new Map(),{grow:sheet().grow===k?null:k})).setAttribute('aria-pressed',sheet().grow===k)
   if(sheet().grow===k)hint(t('Type or paste below the last row to extend formulas and styles. Leave the next row empty first.','Escribe o pega bajo la última fila para extender fórmulas y estilos. La siguiente fila debe estar vacía.'))
  }
  label(t('First column · keep header','Primera columna · conservar encabezado'))
  const a=actions()
  for(const [name,op] of [['A → Z','SORT '+range()],['Z → A','SORT '+range()+' DESC']]){
   act(a,name,()=>{const m=run(op,grid(),{styles:sheet().styles});apply(m.writes,m.styles,{},op)})
  }
  label(t('Filter into a new sheet','Filtrar en una hoja nueva'))
  const query=field(body,t('Contains','Contiene'))
  const filterColumn=node('select',body,'')
  filterColumn.ariaLabel=t('Filter column','Columna de filtro')
  filterColumn.add(new Option(t('Any column','Cualquier columna'),'-1'))
  const first=Math.min(x,anchor[0]),last=Math.max(x,anchor[0])
  for(let i=first;i<=Math.min(first+255,last);i++)filterColumn.add(new Option(column(i)+' · '+String(grid().show(column(i)+Math.min(y,anchor[1]))).slice(0,32),i-first))
  const comparison=node('select',body,'')
  comparison.ariaLabel=t('Comparison','Comparación')
  for(const op of [t('Contains','Contiene'),'=','<>','>','>=','<','<='])comparison.add(new Option(op))
  act(body,t('Copy matches','Copiar coincidencias'),()=>{
   const data=matrix(grid(),range())
   const op=comparison.selectedIndex,q=query.value.toLowerCase(),idx=+filterColumn.value
   const matches=v=>{
    const text=String(v).toLowerCase()
    if(op===0)return text.includes(q)
    if(op===1)return text===q
    if(op===2)return text!==q
    if(!q.trim()||!Number.isFinite(+q))throw Error('#VALUE!')
    return typeof v==='number'&&(op===3?v>+q:op===4?v>=+q:op===5?v<+q:v<=+q)
   }
   newRows(data.filter((r,i)=>!i||(idx<0?r.some(matches):matches(r[idx]))))
  })
  act(body,t('Group first · sum last','Agrupar primera · sumar última'),()=>{
   const data=matrix(grid(),range())
   newRows([[data[0][0],'Σ '+data[0].at(-1)],...summarize(data)])
  })
  label(t('Validation','Validación'))
  const checks=actions()
  for(const [rule,name] of [['number',t('Number','Número')],['positive','> 0'],['',t('None','Ninguna')]])act(checks,name,()=>format({rule,choices:null}))
  const list=field(body,t('Options separated by ;','Opciones separadas por ;'),style.choices?.join('; ')||'')
  act(body,t('Set dropdown','Crear lista'),()=>{
   const choices=[...new Set(list.value.split(';').map(v=>v.trim()).filter(Boolean))]
   if(!choices.length||choices.length>100||choices.some(v=>v.length>120))throw Error('#VALUE!')
   format({rule:'',choices})
  })
  label(t('Conditional formatting','Formato condicional')).classList.add('conditionalStart')
  const visualActions=actions()
  for(const [visual,name] of [['bars',t('Data bars','Barras de datos')],['scale',t('Colour scale','Escala de colores')],['duplicates',t('Duplicates','Duplicados')],['average',t('Above average','Sobre la media')]]){
   act(visualActions,name,()=>format({visual,scope:range()}))
  }
  act(body,t('Clear conditional rules','Borrar reglas condicionales'),()=>format({visual:null,scope:null,above:null,below:null}))
  const above=field(body,t('Highlight above','Destacar por encima de'),style.above??'','number')
  act(body,t('Highlight above','Destacar por encima de'),()=>format({above:above.value?+above.value:null}))
  const threshold=field(body,t('Highlight below','Destacar por debajo de'),style.below??'','number')
  act(body,t('Highlight below','Destacar por debajo de'),()=>format({below:threshold.value?+threshold.value:null}))
 }
 if(section==='review'){
  label(t('Sheet protection','Protección de hoja'))
  if(sheet().protection){
   hint(sheet().protection===true?t('All cells protected','Todas las celdas protegidas'):t('Editable area · ','Área editable · ')+sheet().protection)
   act(body,t('Unprotect sheet','Desproteger hoja'),()=>apply([],new Map(),{protection:false},'unprotect'))
  }else{
   hint(t('Prevent accidental edits. Anyone can turn this off. Existing cell locks still apply.','Evita cambios accidentales. Cualquiera puede desactivarla. Se mantienen los bloqueos de celdas.'))
   act(body,t('Protect sheet','Proteger hoja'),()=>apply([],new Map(),{protection:true}))
   act(body,t('Allow edits only in selection','Permitir cambios solo en la selección'),()=>{limits(range());apply([],new Map(),{protection:range()})})
  }
  label(t('Cell editing','Edición de celdas'))
  act(body,t('Lock selection','Bloquear selección'),()=>format({locked:true}))
  act(body,t('Unlock selection','Desbloquear selección'),()=>apply([],new Map(selected().map(k=>[k,{...sheet().styles.get(k),locked:false}])),{},'unlock'))
  label(t('Audit','Auditoría'))
  act(body,t('Dependency map','Mapa de dependencias'),dependencyMap)
  act(body,t('Compare workbook','Comparar libro'),compareBook)
  label(t('Cell note','Nota de celda')+' · '+key())
  const note=field(body,t('Note','Nota'),style.note);note.maxLength=1000
  act(body,t('Apply','Aplicar'),()=>format({note:note.value}))
  label(t('Check formulas','Verificar fórmulas'))
  const issue=diagnostic(grid(),key(),t)
  if(issue){
   hint(key()+' · '+issue.code+' '+issue.message)
   act(body,t('Edit formula','Editar fórmula'),()=>begin(raw.value))
   act(body,t('Trace references','Rastrear referencias'),()=>toggle('formulas'))
  }
  act(body,t('Check formula patterns','Revisar patrones de fórmulas'),()=>{
   modal(t('Check formula patterns','Revisar patrones de fórmulas'),t('Up to 100 cells that differ from the formulas on either side. Exceptions may be intentional.','Hasta 100 celdas que difieren de las fórmulas vecinas. Las excepciones pueden ser intencionales.'))
   const gaps=formulaGaps(grid())
   for(const {id,expected,actual} of gaps){
    button(content,id+' · '+(actual||t('Blank','Vacía')),()=>{close();select(...point(id))})
    say(t('Expected pattern','Patrón esperado')+' · '+expected)
   }
   if(!gaps.length)say(t('No breaks found.','No se detectaron interrupciones.'))
  })
  act(body,t('Scan workbook','Revisar libro'),()=>{
   modal(t('Workbook errors','Errores del libro'),t('First 100 formula errors across all sheets.','Primeros 100 errores de fórmulas en todas las hojas.'))
   let count=0
   for(const [index,s] of sheets.entries())for(const [id,raw] of s.grid.cells){
    if(!raw.startsWith('='))continue
    const result=diagnostic(s.grid,id,t)
    if(!result)continue
    button(content,s.name+' · '+id+' '+result.code,()=>{close();switchTo(index);select(...point(id))})
    say(result.message)
    if(++count===100)return
   }
   if(!count)say(t('No formula errors found.','No se encontraron errores de fórmulas.'))
  })
  act(body,t('Scan sheet','Revisar hoja'),()=>{
   modal(t('Formula check','Revisión de fórmulas'))
   let n=0
   for(const [k,v] of grid().cells)if(v.startsWith('=')){
    const result=diagnostic(grid(),k,t)
    if(result){button(content,k+' '+result.code,()=>{close();select(...point(k))});say(result.message);if(++n===100)break}
   }
   say(t('Errors shown · ','Errores mostrados · ')+n+(n===100?'+':''))
  })
  act(body,t('Edit history','Historial de cambios'),editLog)
  label(t('Recent edits','Cambios recientes'))
  for(const cmd of undo.slice(-8).reverse())hint(sheets[cmd.active].name+' · '+(cmd.changes[0]?.[0]||cmd.formats[0]?.[0]||'●')+' × '+(cmd.changes.length+cmd.formats.length+cmd.metadata.length))
  act(body,t('Saved versions','Versiones guardadas'),()=>library('book',null,true))
 }
 if(section==='find'){
  const q=field(body,t('Find text','Buscar texto')),replacement=field(body,t('Replace with','Sustituir por'))
  const results=node('div',body)
  function matches(){
   return [...grid().cells].filter(([k,v])=>q.value&&(v.includes(q.value)||String(grid().show(k)).includes(q.value)))
  }
  q.oninput=()=>{
   results.replaceChildren()
   for(const [k,v] of matches().slice(0,60))act(results,k+' · '+v.slice(0,30),()=>select(...point(k)))
  }
  act(body,t('Replace all in source','Sustituir todo en el origen'),()=>{
   apply(matches().map(([k,v])=>[k,v.replaceAll(q.value,()=>replacement.value)]));q.oninput()
  })
  q.focus()
 }
 if(section==='view'){
  label(t('Workspace','Espacio de trabajo'))
  act(body,t('Toggle dark mode','Alternar modo oscuro'),theme)
  act(body,t('Gridlines','Cuadrícula'),()=>{lines=!lines;request()})
  act(body,t('Focus · Esc','Enfoque · Esc'),focusMode)
  const scales=actions()
  for(const z of [.75,1,1.25,1.5])act(scales,z*100+'%',()=>scale(z))
  label(t('Keyboard','Teclado'))
  hint(t('F2 edit · Ctrl+F find · Ctrl+S save · Shift + arrows select · Ctrl+Z undo · Ctrl+Y redo','F2 editar · Ctrl+F buscar · Ctrl+S guardar · Mayús + flechas seleccionar · Ctrl+Z deshacer · Ctrl+Y rehacer'))
 }
 if(section==='layout'){
  label(t('Merge cells','Combinar celdas'))
  const actionsMerge=actions()
  act(actionsMerge,t('Merge selection','Combinar selección'),()=>{
   const [l,top,r,b]=limits(range())
   if(l===r&&top===b)return
   const ref=column(l)+top+':'+column(r)+b
   const merges=[...sheet().merges,ref]
   try{
    indexMerges(merges,grid().cells)
    if(selected().some(k=>sheet().styles.get(k)?.locked||grid().spills?.has(k)))throw Error()
   }catch{return modal(t('Cannot merge','No se puede combinar'),t('Only the top-left cell can contain data. Check for locked, spilled or overlapping cells.','Solo la celda superior izquierda puede tener datos. Revisa si hay celdas bloqueadas, desbordadas o superpuestas.'))}
   apply([],new Map(),{merges});select(l,top)
  })
  act(actionsMerge,t('Unmerge','Separar celdas'),()=>{
   const hits=new Set(selected().map(k=>grid().merged.get(k)?.ref).filter(Boolean))
   if(hits.size)apply([],new Map(),{merges:sheet().merges.filter(ref=>!hits.has(ref))})
  })

  label(t('Freeze panes','Inmovilizar paneles'))
  for(const [k,name] of [['freezeRow',t('First row','Primera fila')],['freezeCol',t('First column','Primera columna')]]){
   act(body,name,()=>{apply([],new Map(),{[k]:!sheet()[k]});select(x,y,true)}).setAttribute('aria-pressed',!!sheet()[k])
  }
  label(t('Dimensions','Dimensiones'))
  act(body,t('AutoFit columns','Autoajustar columnas'),()=>fitColumns())
  for(const [horizontal,id,size,name] of [[true,x,sheet().widths?.[x]??120,t('Column width','Ancho de columna')],[false,y,sheet().heights?.[y]??29,t('Row height','Altura de fila')]]){
   const input=field(body,name,size,'number')
   act(body,name,()=>resizeAxis(horizontal,id,+input.value||size))
  }
  act(body,t('Reset all sizes','Restablecer tamaños'),()=>apply([],new Map(),{widths:{},heights:{}}))

  label(t('Selection','Selección')+' · '+rangeLabel)
  hint(t('Select cells to print or send to Writer. A single cell exports the used area.','Selecciona celdas para imprimir o enviar a Writer. Con una celda se exporta el área usada.'))
  act(body,t('Print / PDF','Imprimir / PDF'),()=>printReport(false))
  act(body,'Penko Writer · HTML',()=>printReport(true))
  act(body,'CSV · '+t('Mail merge','Correspondencia'),()=>download(title.value+'.csv',new Blob([csvOut(grid())])))
  hint(warning())
 }
}

function pivotDialog(old){
 const source=old?.source??active
 const tables=sheets[source]?.tables||{}
 const table=old?old.table:Object.keys(tables).find(name=>tables[name]===range())||
  (x===anchor[0]&&y===anchor[1]?Object.keys(tables).find(name=>{
   const [l,a,r,b]=limits(tables[name])
   return x>=l&&x<=r&&y>=a&&y<=b
  }):undefined)
 if(table&&!Object.hasOwn(tables,table))throw Error('#TABLE!')
 const ref=table?tables[table]:old?.range??range()
 if(!sheets[source]||old&&source===active)throw Error('#REF!')
 const [l,top,r,b]=limits(ref)
 if(top===b){
  modal(t('Select your data','Selecciona los datos'),t('Select headings and at least one row of records. Leave out any totals.','Selecciona los encabezados y al menos una fila de datos. Excluye los totales.'))
  return
 }
 const data=matrix(sheets[source].grid,ref)
 const headers=data[0].map(String)
 if(headers.some(h=>!h.trim())||new Set(headers.map(h=>h.trim().toUpperCase())).size!==headers.length)throw Error('#HEADER!')
 if(old&&JSON.stringify(old.headers)!==JSON.stringify(headers)){
  modal(t('Headings changed','Cambiaron los encabezados'),t('Create a new pivot table from the updated range.','Crea una tabla dinámica a partir del rango actualizado.'))
  return
 }
 modal(t('Pivot table','Tabla dinámica'),sheets[source].name+' · '+ref)
 const box=node('div',content,'','pivotFields')
 function choose(label,items,index){
  const host=node('label',box,label)
  const input=node('select',host,'')
  items.forEach((item,i)=>node('option',input,item).value=String(i))
  input.selectedIndex=index;input.onchange=preview
  return input
 }
 const rows=choose(t('Rows','Filas'),headers,old?.row??0)
 const cols=choose(t('Columns','Columnas'),[t('None','Ninguna'),...headers],(old?.col??-1)+1)
 const values=choose(t('Values','Valores'),headers,old?.value??r-l)
 const op=choose(t('Summarize by','Resumir por'),[t('Sum','Suma'),t('Count filled','Contar con datos'),t('Average','Promedio'),t('Minimum','Mínimo'),t('Maximum','Máximo'),t('Median','Mediana')],old?measures.indexOf(old.op):0)
 const orders=['source','desc','asc'],shares=['raw','grand','row','column']
 const order=choose(t('Sort rows','Ordenar filas'),[t('Source order','Orden original'),t('Largest first','Mayor primero'),t('Smallest first','Menor primero')],orders.indexOf(old?.order??'source'))
 const share=choose(t('Show values as','Mostrar valores como'),[t('Values','Valores'),t('% of grand total','% del total general'),t('% of row','% de la fila'),t('% of column','% de la columna')],shares.indexOf(old?.share??'raw'))
 const report=node('div',content,'','pivotPreview')
 const note=node('p',content,'')
 const submit=button(content,old?t('Replace summary','Reemplazar resumen'):t('Create on new sheet','Crear en hoja nueva'),()=>{},'primary')
 button(content,t('Cancel','Cancelar'),close)
 function preview(){
  report.replaceChildren();submit.disabled=true
  const p={source,table,range:ref,headers,row:rows.selectedIndex,col:cols.selectedIndex-1,value:values.selectedIndex,op:measures[op.selectedIndex],order:orders[order.selectedIndex],share:shares[share.selectedIndex]}
  share.disabled=!['sum','count'].includes(p.op)
  if(share.disabled)p.share='raw'
  const percent=p.share!=='raw'
  if(p.row===p.col){note.textContent=t('Choose different row and column fields.','Elige campos diferentes para filas y columnas.');return}
  try{
   const result=pivot(data,p,'Total',t('(blank)','(vacío)'))
   const out=result.rows
   p.width=out[0].length;p.height=out.length
   const table=node('table',report,'')
   for(const line of out.length>8?[...out.slice(0,6),['…'],out.at(-1)]:out){
    const tr=node('tr',table,'')
    line.forEach((v,j)=>node('td',tr,percent&&j?display(v,{format:'percent'},es):String(v)))
   }
   const extent=q=>'A1:'+column(q.width)+q.height
   note.textContent=extent(p)+' · '+t('Skipped blank or nonnumeric values','Valores vacíos o no numéricos omitidos')+' '+result.skipped
   if(old)note.textContent+=' · '+t('Replaces values and formatting in both areas, including manual edits. Previous area','Reemplaza datos y formatos en ambas áreas, incluidos los cambios manuales. Área anterior')+' '+extent(old)
   else note.textContent+=' · '+t('Save as .pcalc to refresh later.','Guarda como .pcalc para actualizar después.')
   submit.disabled=false
   submit.onclick=()=>{
    try{
     if(!old&&sheets.length>=256)throw Error('#LIMIT!')
     const {writes,styles}=pivotWrites(out,old,percent)
     if(writes.some(([,v])=>v.length>32767))throw Error('#LIMIT!')
     close()
     if(!old)$('#add').click()
     apply(writes,styles,{pivot:p})
    }catch(e){problem(e)}
   }
  }catch(e){
   note.textContent=e.message==='#DATA!'?t('No matching values. Choose a numeric field or count filled cells.','Sin valores compatibles. Elige un campo numérico o cuenta celdas con datos.'):e.message
  }
 }
 preview()
}
function newRows(data){
 if(sheets.length>=256)throw Error('#LIMIT!')
 const g=new Grid()
 data.forEach((r,i)=>r.forEach((v,j)=>g.set(column(j+1)+(i+1),typeof v==='string'&&v?"'"+v:String(v))))
 $('#add').click();sheet().grid=g;prepare(sheets);switchTo(active)
}
function printReport(writer,approved=false){
 if(!writer&&privacy.enabled()&&approved!==true)return privacy.warn(()=>printReport(writer,true))
 let ref=range()
 if(x===anchor[0]&&y===anchor[1]){
  let w=1,h=1
  for(const k of [...grid().used(),...grid().merged.keys()]){const [i,j]=point(k);w=Math.max(w,i);h=Math.max(h,j)}
  ref='A1:'+column(w)+h
 }
 const data=matrix(grid(),ref)
 if(writer)return download(title.value+'.html',new Blob([report(data,title.value)],{type:'text/html'}))
 const page=node('div',document.body);page.id='paper'
 node('h1',page,title.value);node('p',page,sheet().name+' · '+ref)
 const table=node('table',page)
 const [l,top]=limits(ref)
 for(const [i,r] of data.entries()){
  const row=node('tr',table)
  for(const [j,cell] of r.entries()){
   const address=column(l+j)+(top+i),merged=grid().merged.get(address)
   if(merged&&merged.root!==address&&merged.l>=l&&merged.t>=top)continue
   const fmt=sheet().styles.get(address)
   const td=node('td',row,display(cell,fmt,es))
   if(merged?.root===address){td.colSpan=Math.min(r.length-j,merged.r-merged.l+1);td.rowSpan=Math.min(data.length-i,merged.b-merged.t+1)}
   if(fmt?.bold)td.style.fontWeight='bold'
   if(fmt?.bg){td.style.backgroundColor=fmt.bg;td.style.color=fmt.color||'#17314a'}
   td.style.textAlign=fmt?.align||(typeof cell==='number'?'right':'left')
  }
 }
 for(const chart of allCharts())paintChart(node('canvas',page),chart)
 try{window.print()}finally{page.remove()}
}
function salesExample(){
 const name=t('Sales tracker','Registro de ventas')
 const grid=new Grid(),styles=new Map()
 const headers=[t('Month','Mes'),t('Region','Región'),t('Product','Producto'),t('Sales','Ventas'),t('Cost','Costo'),t('Profit','Ganancia')]
 const regions=[t('North','Norte'),t('South','Sur'),t('West','Oeste')]
 const products=[t('Notebooks','Cuadernos'),t('Pencils','Lápices'),t('Folders','Carpetas')]
 function write(r,row){
  row.forEach((v,i)=>{
   const id=column(i+1)+r
   grid.set(id,String(v))
   styles.set(id,r===1?{bg:'#105949',color:'#ffffff',bold:true}:i===5?{format:'decimal',visual:'bars',scope:'F2:F37'}:{...(r%2?{bg:'#eef7f5'}:{}),...(i>2?{format:'decimal'}:{})})
  })
 }
 write(1,headers)
 for(let i=0;i<36;i++){
  const month=1+Math.floor(i/3),r=i+2
  write(r,[month,regions[i%3],products[(month+i)%3],1200+month*90+i%3*210,850+(i*79)%430,'=D'+r+'-E'+r])
 }
 const ref='A1:F37',table=t('Sales','Ventas')
 const view={name:t('Monthly overview','Resumen mensual'),table,range:ref,headers,measure:3,op:'sum',dims:[1,2],denominator:3,filters:[],shift:0,period:0,board:dashboardTemplate(2)}
 reset(name,[{name,grid,styles,tables:{[table]:ref},views:[view],freezeRow:true,widths:{1:92,2:135,3:175,4:120,5:120,6:128}}])
 modal(name,t('These 36 fictional sales are ready to edit. Change D2 and watch F2 recalculate. Pick a tool to try now.','Estas 36 ventas ficticias están listas para editar. Cambia D2 y observa el nuevo resultado en F2. Elige una herramienta para probarla.'))
 button(content,t('Explore the dashboard','Explorar el panel'),()=>reportStudio(view),'primary')
 button(content,t('Explain profit','Explicar la ganancia'),()=>{close();select(6,2);formulaDialog(true)})
 button(content,'Penko Script Visual',()=>{
  script=reportCode({table,steps:[{op:'BRANCH',field:headers[5],name:t('Status','Estado'),sign:'<',value:'500',yes:t('Review','Revisar'),no:'OK'}],output:'SHEET'})
  visualDialog()
 })
 button(content,t('Edit sales','Editar ventas'),()=>{close();select(4,2)})
}
function templates(){
 modal(t('Templates','Plantillas'))
 dialog.classList.add('templateStudio')
 const intro=node('div',content,'','templateIntro')
 node('strong',intro,t('Learn with a working spreadsheet','Aprende con una hoja de cálculo'))
 node('p',intro,t('Explore a year of sample sales. Follow a formula, filter a dashboard or build a rule.','Explora un año de ventas de ejemplo. Sigue una fórmula, filtra un panel o crea una regla.'))
 button(intro,t('Sales tracker','Registro de ventas'),()=>{close();replace(salesExample)},'primary')
 const gallery=node('div',content,'','templateGrid')
 function card(name,desc,fn){
  const b=button(gallery,'',()=>{close();replace(fn)})
  b.ariaLabel=name
  node('strong',b,name)
  node('span',b,desc)
 }
 for(const [kind,name,desc] of [
  ['invoice',t('Invoice','Factura'),t('Items, quantities and totals','Artículos, cantidades y totales')],
  ['income',t('Income statement','Estado de resultados'),t('Compare revenue and expenses','Compara ingresos y gastos')],
  ['cash',t('Cash flow','Flujo de efectivo'),t('Track cash in and out','Controla entradas y salidas de efectivo')]
 ])card(name,desc,()=>reset(name,[business(kind,name,t)]))
 card(t('Classroom budget','Presupuesto escolar'),t('Price a list of school supplies','Calcula el costo del material escolar'),sample)
 for(const [name,headers,formula,desc] of [
  [t('Gradebook','Calificaciones'),[t('Student','Estudiante'),'1','2','3',t('Average','Media')],'=IF(COUNT(B2:D2)=0,"",AVERAGE(B2:D2))',t('Average three assignments','Promedia tres tareas')],
  [t('Inventory','Inventario'),[t('Item','Artículo'),t('Opening','Inicial'),t('In','Entradas'),t('Out','Salidas'),t('Balance','Saldo')],'=B2+C2-D2',t('Calculate remaining stock','Calcula las existencias')],
  [t('Monthly budget','Presupuesto mensual'),[t('Category','Categoría'),t('Planned','Plan'),t('Spent','Gastos'),t('Balance','Saldo')],'=B2-C2',t('Compare plans with spending','Compara gastos y presupuesto')]
 ])card(name,desc,()=>{
  const g=new Grid(),styles=new Map()
  headers.forEach((v,i)=>{const k=column(i+1)+'1';g.set(k,v);styles.set(k,{bold:true,bg:'#106452',color:'#ffffff'})})
  for(let r=2;r<=31;r++)g.set(column(headers.length)+r,shift(formula,0,r-2))
  reset(name,[{name,grid:g,styles,freezeRow:true,widths:{1:190}}])
 })
}
async function library(type,source=null,historyOnly=false){
 const isBook=type==='book'
 modal(historyOnly?t('Saved versions','Versiones guardadas'):isBook?t('Workbook library','Biblioteca de libros'):t('Script library','Biblioteca de programas'),
 t('Optional copies stay in this browser. Other people using it can see names and dates and open unprotected copies. Each save adds a version. Delete versions separately. Downloads remain. A lost passphrase cannot be recovered.','Las copias opcionales quedan en este navegador. Quien lo use puede ver nombres y fechas y abrir copias sin protección. Cada guardado añade una versión. Elimina cada versión por separado. Las descargas permanecen. Una contraseña perdida no se puede recuperar.'))
 const host=node('div',content)
 const name=field(host,t('Name','Nombre'),isBook?title.value:'Penko Script')
 const pass=field(host,t('Optional passphrase','Contraseña opcional'),'','password')
 const status=node('p',host)
 const error=()=>status.textContent=t('Cannot save or open this copy. Check storage and passphrase.','No se puede guardar o abrir esta copia. Revisa el almacenamiento y la contraseña.')
 if(isBook){
  privacy.entry(host)
  const toggle=button(host,recovery?t('Stop recovery copies','Detener copias de recuperación'):t('Start encrypted recovery','Iniciar recuperación cifrada'),async()=>{
   if(recovery){stopRecovery();library(type,source,historyOnly);return}
   if(!pass.value.trim()){status.textContent=t('Enter a passphrase first.','Primero escribe una contraseña.');return}
   toggle.disabled=true
   const state={id:crypto.randomUUID(),password:pass.value,serial:0}
   recovery=state
   if(await writeRecovery(state)&&host.isConnected&&dialog.open)library(type,source,historyOnly)
   else if(host.isConnected){toggle.disabled=false;error()}
  })
 }
 const saveButton=button(host,t('Save version','Guardar versión'),async()=>{
  if(privacy.enabled()&&!pass.value.trim()){
   status.textContent=t('Enter a passphrase for a private version. The library name remains visible.','Escribe una contraseña para la versión privada. El nombre de la biblioteca seguirá visible.')
   return
  }
  saveButton.disabled=true
  try{
   if(!name.value.trim())throw Error()
   const text=isBook?pack(sheets):source
   const copy=await entry(name.value.trim(),text,type,pass.value)
   await store('add',copy)
   if(isBook&&pack(sheets)===text&&title.value===copy.name){dirty=false;sync()}
   if(host.isConnected&&dialog.open)library(type,source,historyOnly)
  }catch{error();saveButton.disabled=false}
 },'primary')
 try{
  const rows=await store('getAll')
  for(const row of rows.filter(r=>r.type===type&&(!historyOnly||r.name===title.value)).sort((a,b)=>b.created-a.created)){
   const line=node('div',host,'','version')
   if(row.recovery)node('small',line,t('Recovery copy','Copia de recuperación'))
   node('strong',line,(row.cipher?'🔒 ':'')+row.name)
   node('small',line,new Date(row.created).toLocaleString(es?'es-MX':'en-US'))
   button(line,t('Open copy','Abrir copia'),async()=>{
    try{
     const text=await recover(row,pass.value)
     if(!host.isConnected||!dialog.open)return
     if(isBook){const data=unpack(text);close();replace(()=>reset(row.name,data))}
     else{close();hidePanel();script=text;toggle('script')}
    }catch{error()}
   })
   button(line,t('Delete','Eliminar'),()=>{
    modal(t('Delete this version?','¿Eliminar esta versión?'),row.name+' · '+new Date(row.created).toLocaleString())
    button(content,t('Cancel','Cancelar'),()=>library(type,source,historyOnly))
    button(content,t('Delete','Eliminar'),async()=>{try{if(recovery?.id===row.id)stopRecovery();await store('delete',row.id);library(type,source,historyOnly)}catch(e){problem(e)}})
   })
  }
 }catch{error()}
}
function record(){
 if(!recording){
  recorded=[];recording=true
 }else{
  recording=false
  hidePanel();script=[script,...recorded].filter(Boolean).join('\n');toggle('script')
 }
 updateRecord()
}
function updateRecord(){
 const b=$('#record')
 b.textContent=recording?t('■ Stop','■ Parar'):t('● Record','● Grabar')
 b.title=t('Record cell writes, bold, colours, sorts and charts on one sheet. Stop appends code to Studio.','Graba cambios de celda, negrita, colores, orden y gráficos en una hoja. Parar añade el código al editor.')
 b.classList.toggle('recording',recording)
 const desktop=$('#desktopRecord')
 if(desktop){
  desktop.lastChild.textContent=recording?t('Stop','Parar'):t('Record','Grabar')
  desktop.classList.toggle('recording',recording);desktop.title=b.title
 }
}
const narrow=matchMedia('(max-width:690px)')
document.body.classList.toggle('leftClosed',narrow.matches)
narrow.onchange=()=>{
 document.body.classList.toggle('leftClosed',narrow.matches)
 document.body.classList.remove('rightClosed')
 if(section==='home')renderPanel()
}
$('#tools').addEventListener('click',()=>{if(narrow.matches)document.body.classList.add('leftClosed')})
document.addEventListener('pointerdown',e=>{
 if(narrow.matches&&!e.target.closest('#tools,#left'))document.body.classList.add('leftClosed')
})
toolbar();sample()
if(matchMedia('(min-width:981px)').matches)toggle('home')

function reviewRecords(compareMode){
 const ref=range(),[,top,,bottom]=limits(ref)
 if(top===bottom)return modal(t('Select records','Selecciona registros'),t('Include a header row and the records below it.','Incluye los encabezados y las filas de datos.'))
 const data=matrix(grid(),ref)
 modal(compareMode?t('Compare records','Comparar registros'):t('Review duplicates','Revisar duplicados'),sheet().name+' · '+ref)
 const group=node('div',content,'','pivotFields')
 const dropdown=label=>node('select',node('label',group,label),'')
 const key=dropdown(t('Match by','Comparar por'))
 if(!compareMode)key.add(new Option(t('Entire row','Fila completa'),'-1'))
 data[0].forEach((name,i)=>key.add(new Option(String(name)||'—',i)))
 let book=sheets,other,region
 if(compareMode){
  other=dropdown(t('Other sheet','Otra hoja'))
  const refresh=()=>{
   other.replaceChildren()
   book.forEach((s,i)=>other.add(new Option(s.name,i)))
   other.selectedIndex=book===sheets&&book.length>1?(active+1)%book.length:0
  }
  refresh()
  region=field(node('label',group,t('Other range','Otro rango')),t('Other range','Otro rango'),ref)
  region.className='bookName'
  const label=node('label',group,t('Or open a copy','O abrir una copia'))
  const file=field(label,t('Compare file','Archivo para comparar'),'','file')
  file.accept='.xlsx,.ods,.csv,.tsv,.pcalc';file.style.width='100%'
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return
   const ext=f.name.split('.').pop().toLowerCase()
   go.disabled=true;results.replaceChildren()
   try{
    if(f.size>16000000)throw Error()
    if(ext==='pcalc')book=unpack(await f.text())
    else if(['xlsx','ods'].includes(ext))book=prepare(await readOffice(new Uint8Array(await f.arrayBuffer()),ext==='ods'))
    else if(['csv','tsv'].includes(ext))book=[{name:f.name,grid:new Grid(adapt(separate(await f.text(),ext==='tsv'?'\t':undefined)))}]
    else throw Error()
    refresh()
   }catch{book=sheets;refresh();file.value='';results.textContent=t('Could not open this file.','No se pudo abrir el archivo.')}
   finally{go.disabled=false}
  }
 }
 const go=button(content,t('Run check','Verificar'),check,'primary')
 const results=node('div',content,'')
 group.oninput=()=>results.replaceChildren()
 function show(rows){
  const box=node('div',results,'','pivotPreview')
  const table=node('table',box,'')
  for(const row of rows.slice(0,51)){
   const tr=node('tr',table,'')
   for(const value of row)node('td',tr,String(value))
  }
  if(rows.length>51)node('p',results,t('Showing the first 50.','Se muestran los primeros 50.'))
 }
 function output(label,rows){
  button(results,label,()=>{try{close();newRows(rows)}catch(e){problem(e)}})
 }
 function check(){
  results.replaceChildren()
  try{
   const index=+key.value
   if(compareMode){
    const target=book[other.selectedIndex],source=region.value.trim().toUpperCase()
    const [,start,,end]=limits(source)
    if(start===end)throw Error('#REF!')
    const {matched,changes}=compare(data,matrix(target.grid,source),index)
    const terms={left:t('Only here','Solo aquí'),right:t('Only there','Solo allí'),changed:t('Changed','Cambio'),blank:t('Blank key','Clave vacía'),ambiguous:t('Repeated key','Clave repetida'),newField:t('Added column','Columna nueva'),lostField:t('Missing column','Falta columna')}
    node('p',results,t('Identical records','Registros idénticos')+' · '+matched+'  /  '+t('Differences','Diferencias')+' · '+changes.length)
    if(!changes.length)return
    const report=[[t('Status','Estado'),data[0][index],sheet().name+' · '+ref,target.name+' · '+source,t('Field','Campo'),t('Here','Aquí'),t('There','Allí')],...changes.map(([kind,id,a,b,...rest])=>[terms[kind],id,a?top+a:'',b?start+b:'',...rest])]
    show(report);output(t('Copy report to new sheet','Copiar informe a otra hoja'),report)
   }else{
    const groups=repeats(data,index)
    const duplicates=new Set(groups.flatMap(ids=>ids.slice(1)))
    node('p',results,t('Repeated groups','Grupos repetidos')+' · '+groups.length+'  /  '+t('Extra records','Registros sobrantes')+' · '+duplicates.size)
    if(!duplicates.size)return
    const report=[[t('Group','Grupo'),t('Row','Fila'),...data[0]],...groups.flatMap((ids,g)=>ids.map(i=>[g+1,top+i,...data[i]]))]
    show(report)
    output(t('Copy flagged rows','Copiar filas señaladas'),report)
    output(t('New sheet · keep first','Hoja nueva · conservar primera'),data.filter((_,i)=>!duplicates.has(i)))
    if(index===-1)button(results,t('Remove repeats in selection','Quitar repeticiones de la selección'),()=>{
     try{
      const op='UNIQUE '+ref,m=run(op,grid(),{styles:sheet().styles})
      close();apply(m.writes,m.styles,{},op)
     }catch(e){problem(e)}
    })
   }
  }catch(e){results.textContent=e.message==='#HEADER!'?t('Use unique headings and include the key on both sides.','Usa encabezados únicos e incluye la clave en ambas hojas.'):t('Check the range and size.','Revisa el rango y su tamaño.')}
 }
}

function analysisTable(parent,rows){
 const holder=node('div',parent,'','pivotPreview')
 const table=node('table',holder,'')
 for(const row of rows.slice(0,41)){
  const tr=node('tr',table,'')
  for(const v of row.slice(0,40))node('td',tr,String(v))
 }
 if(rows.length>41||rows[0]?.length>40)node('p',parent,t('Preview limited to 40 rows and columns.','Vista previa limitada a 40 filas y columnas.'))
}
function reportButton(host,rows){
 button(host,t('Results to new sheet','Resultados en hoja nueva'),()=>{
  try{close();newRows(rows)}catch(e){problem(e)}
 },'primary')
}
function statistics(){
 const data=matrix(grid(),range()),[left]=limits(range())
 const rows=[[t('Column','Columna'),t('Numbers','Números'),t('Excluded','Excluidos'),t('Minimum','Mínimo'),'Q1',t('Median','Mediana'),t('Mean','Media'),'Q3',t('Maximum','Máximo'),t('Sample SD','Desv. estándar muestral'),t('Outliers','Atípicos')]]
 const series=[]
 for(let i=0;i<data[0].length;i++){
  const d=distribution(data.map(r=>r[i]))
  if(!d)continue
  series.push(d.bins)
  rows.push([column(left+i),...d.stats])
 }
 if(!series.length)return modal(t('Column statistics','Estadísticas por columna'),t('Select numeric data.','Selecciona datos numéricos.'))
 modal(t('Column statistics','Estadísticas por columna'),t('Only columns with numbers appear. Text, blanks and errors are excluded. Outliers lie more than 1.5 interquartile ranges beyond Q1 or Q3.','Solo aparecen columnas con números. Se excluyen texto, vacíos y errores. Los valores atípicos quedan a más de 1,5 rangos intercuartílicos de Q1 o Q3.'))
 analysisTable(content,rows)
 const host=node('div',content,'','analysisResults')
 const label=node('label',host,t('Histogram column ','Columna del histograma '))
 const picker=node('select',label,'')
 for(const [name] of rows.slice(1))node('option',picker,name)
 const plot=node('canvas',host)
 picker.onchange=()=>graph(plot,series[picker.selectedIndex].map(([x,n])=>[+x.toPrecision(5),n]),'bar',{caption:picker.value+' · '+t('Frequency by lower bound','Frecuencia por límite inferior')})
 picker.onchange()
 reportButton(content,rows)
}
function whatIf(){
 modal(t('What-if analysis','Análisis de hipótesis'),t('Use a formula and one numeric input on this sheet. Test a range that spans your target.','Usa una fórmula y una entrada numérica de esta hoja. Prueba un intervalo que incluya el objetivo.'))
 const form=node('div',content,'','pivotFields')
 function parameter(label,value){
  const input=field(node('label',form,label),label,value)
  input.className='bookName';return input
 }
 const output=parameter(t('Formula cell','Celda con fórmula'),key()),input=parameter(t('Changing cell','Celda variable'),'')
 const goal=parameter(t('Target','Objetivo'),''),values=parameter(t('Scenarios · 1, 2, 3','Escenarios · 1, 2, 3'),'')
 const min=parameter(t('Lower bound','Límite inferior'),'0'),max=parameter(t('Upper bound','Límite superior'),'1000')
 button(content,t('Goal Seek','Buscar objetivo'),()=>runTest(true),'primary')
 button(content,t('Compare scenarios','Comparar escenarios'),()=>runTest(false))
 const result=node('div',content,'')
 form.oninput=()=>result.replaceChildren()
 function runTest(solve){
  result.replaceChildren()
  try{
   const id=input.value.trim().toUpperCase(),dest=output.value.trim().toUpperCase()
   const f=model(sheets,active,id,dest)
   const number=s=>{if(!s.trim()||!Number.isFinite(+s))throw Error('#NUM!');return +s}
   const tests=solve?[seek(f,number(goal.value),number(min.value),number(max.value))]:values.value.split(/[,;]/).map(number)
   if(tests.length>100)throw Error('#LIMIT!')
   const rows=[[id,dest],[grid().value(id),grid().value(dest)],...tests.map(v=>[v,f(v)])]
   node('p',result,t('Current values first, then proposed values.','Primero los valores actuales, después las propuestas.'))
   analysisTable(result,rows)
   if(solve)button(result,t('Apply input','Aplicar entrada')+' · '+id,()=>{close();apply([[id,String(tests[0])]])},'primary')
   reportButton(result,rows)
  }catch(e){
   result.textContent=['#BOUNDS!','#CONVERGENCE!'].includes(e.message)?t('Choose bounds with results on opposite sides of the target. Check that the input affects the formula.','Elige límites con resultados a ambos lados del objetivo. Verifica que la entrada afecte a la fórmula.'):t('Check both addresses and numeric inputs. Use up to 100 scenarios.','Revisa las direcciones y los valores numéricos. Usa hasta 100 escenarios.')+' '+e.message
  }
 }
}
function explore(query,saved){
 const ref=saved?.range||range(),data=matrix(grid(),ref)
 if(data.length<2)return modal(t('Select a range','Selecciona un rango'),t('Include headings and data. Leave out totals.','Incluye encabezados y datos. Excluye totales.'))
 modal(query?t('Build query','Crear consulta'):t('Dashboard','Panel de indicadores'),sheet().name+' · '+ref)
 const form=node('div',content,'','pivotFields')
 function pick(label,names,index=0){
  const select=node('select',node('label',form,label),'')
  names.forEach((name,i)=>select.add(new Option(name,i)))
  select.selectedIndex=index
  return select
 }
 const headers=data[0].map(String)
 const col=pick(query?t('Column','Columna'):t('Group by','Agrupar por'),headers)
 if(!query){
  const measure=pick(t('Measure','Medida'),headers,headers.length-1)
  const category=pick(t('Filter column','Filtrar columna'),headers)
  const choice=pick(t('Filter value','Filtrar valor'),[])
  const results=node('div',content,'','analysisResults')
  let options
  function update(){
   options=[...new Set(data.slice(1).map(row=>row[category.selectedIndex]))]
   choice.replaceChildren(new Option(t('All','Todos')))
   for(const option of options.slice(0,1000))choice.add(new Option(option===''?t('(blank)','(vacío)'):String(option)))
   refresh()
  }
  function refresh(){
   results.replaceChildren()
   if(options.length>1000)node('p',results,t('Showing the first 1,000 filter values.','Se muestran los primeros 1000 valores del filtro.'))
   const {sum,count,rows}=dashboard(data,col.selectedIndex,measure.selectedIndex,choice.selectedIndex?category.selectedIndex:-1,options[choice.selectedIndex-1])
   if(!count)return node('p',results,t('Choose a column with numbers.','Selecciona una columna numérica.'))
   const countName=t('Count','Cantidad'),sumName=t('Sum','Suma')
   const stats=node('div',results,'','metrics')
   for(const [label,v] of [[sumName,sum],[countName,count],[t('Average','Promedio'),sum/count]]){
    const card=node('div',stats,label);node('strong',card,v.toLocaleString(es?'es-MX':'en-US',{maximumFractionDigits:4}))
   }
   graph(node('canvas',results),rows,'bar',{caption:sumName+' · '+measure.selectedOptions[0].text})
   graph(node('canvas',results),rows.map(([k,n])=>[k,n]),'line',{ink:'#4858ad',caption:countName})
   if(rows.length>40)node('p',results,t('Charts show the first 40 groups.','Los gráficos muestran los primeros 40 grupos.'))
   const report=[[col.selectedOptions[0].text,countName,sumName],...rows]
   analysisTable(results,report);reportButton(results,report)
   button(results,t('Print dashboard / PDF','Imprimir panel / PDF'),()=>privacy.warn(()=>{
    const page=node('div',document.body);page.id='paper'
    node('h1',page,title.value)
    node('p',page,[sheet().name,ref,category.selectedOptions[0].text+' · '+choice.selectedOptions[0].text].join(' · '))
    page.append(stats.cloneNode(true))
    for(const source of results.querySelectorAll('canvas')){
     const copy=node('canvas',page);copy.width=source.width;copy.height=source.height;copy.getContext('2d').drawImage(source,0,0)
    }
    const table=node('table',page)
    for(const [i,row] of report.entries()){
     const tr=node('tr',table)
     for(const cell of row)node(i?'td':'th',tr,String(cell))
    }
    dialog.close()
    try{window.print()}finally{page.remove();dialog.showModal()}
   }))
  }
  category.onchange=update;choice.onchange=col.onchange=measure.onchange=refresh
  update();return
 }
 cleanupEditor(content,data,ref,saved,form,col)
}
function cleanupEditor(host,data,ref,saved,form,col,done,changed){
 const headers=data[0].map(String)
 const names={trim:t('Trim spaces','Quitar espacios'),upper:t('Uppercase','Mayúsculas'),lower:t('Lowercase','Minúsculas'),filled:t('Keep filled','Solo con datos'),contains:t('Contains','Contiene'),equal:t('Equals','Igual a'),min:'≥',max:'≤',unique:t('Keep first per value','Primero por valor'),asc:'A → Z',desc:'Z → A',down:t('Fill down','Rellenar hacia abajo'),up:t('Fill up','Rellenar hacia arriba'),blank:t('Fill blanks with text','Rellenar vacíos con texto'),number:t('Convert text to numbers','Convertir texto en números'),rename:t('Rename column','Renombrar columna'),split:t('Split at first delimiter','Separar en el primer delimitador')}
 const op=choiceField(form,t('Operation','Operación'),Object.values(names))
 const arg=field(host,t('Filter value','Valor del filtro'));arg.className='bookName';arg.maxLength=500
 const help=node('p',host,'')
 op.onchange=()=>{
  const name=Object.keys(names)[op.selectedIndex]
  help.textContent=({number:t('Use a decimal point. Conversion removes leading zeros.','Usa punto decimal. La conversión elimina ceros iniciales.'),split:t('Enter a separator. The remainder becomes a new final column. Steps target original columns only.','Escribe un separador. El resto pasa a una nueva columna final. Los pasos solo usan columnas originales.'),rename:t('Enter a unique heading.','Escribe un encabezado único.'),blank:t('Enter replacement text.','Escribe el texto de reemplazo.')})[name]||''
  arg.hidden=!['contains','equal','min','max','rename','split','blank'].includes(name)
 }
 op.onchange()
 const steps=saved?saved.steps.slice():[]
 const addStep=button(host,t('Add step','Añadir paso'),()=>{
  if(steps.length>=32)return
  const name=Object.keys(names)[op.selectedIndex]
  steps.push({op:name,index:col.selectedIndex,arg:arg.hidden?'':arg.value})
  arg.value='';preview()
 })
 const result=node('div',host,'')
 function preview(){
  result.replaceChildren()
  addStep.disabled=steps.length>=32
  if(changed)changed(steps)
  const q={range:ref,headers:saved?.headers||headers,steps}
  steps.forEach((step,i)=>{
   const line=node('div',result,'','actions')
   node('span',line,(i+1)+'. '+headers[step.index]+' · '+names[step.op]+' '+step.arg)
   if(i)button(line,'↑',()=>{steps.splice(i-1,0,...steps.splice(i,1));preview()}).ariaLabel=t('Move up','Subir')
   button(line,'×',()=>{steps.splice(i,1);preview()}).ariaLabel=t('Remove step','Quitar paso')
  })
  try{
   const out=transform(data,q)
   node('p',result,t('Records','Registros')+' · '+(data.length-1)+' → '+(out.length-1))
   analysisTable(result,out)
   if(done)return done(result,out,q)
   if(steps.length)button(result,sheet().query?t('Replace saved query','Reemplazar consulta guardada'):t('Save query','Guardar consulta'),()=>{
    close();apply([],new Map(),{query:q})
   })
   reportButton(result,out)
  }catch(e){node('p',result,e.message==='#HEADER!'?t('Source headings changed. Rebuild the query.','Los encabezados cambiaron. Vuelve a crear la consulta.'):t('Check the step values, separator and numeric formats.','Revisa los valores, el separador y los formatos numéricos.'))}
 }
 preview()
}

function dependencyMap(){
 const root=key(),here=sheet()
 modal(t('Dependency map','Mapa de dependencias'),t('Shows references used by the current calculation. Select a cell to inspect it.','Muestra referencias del cálculo actual. Selecciona una celda para inspeccionarla.'))
 function resolve(s,ref){
  const end=ref.lastIndexOf('!')
  if(end<0)return [s,ref]
  const name=ref.slice(0,end).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase()
  return [sheets.find(item=>item.name.toUpperCase()===name),ref.slice(end+1)]
 }
 const label=(s,k)=>s.name+'!'+k+' · '+s.grid.show(k)
 const headings=[t('Inputs','Entradas'),label(here,root),t('Used by','Usada por')]
 const flow=node('div',content,'','flow')
 const boxes=headings.map((h,i)=>{
  const box=node('div',flow)
  node('strong',box,(i?'↓  ':'')+h)
  return box
 })
 node('div',boxes[1],here.grid.cells.get(root)||'')
 const jump=(host,s,k)=>button(host,label(s,k),()=>{close();switchTo(sheets.indexOf(s));select(...point(k))})
 const refs=here.grid.refs.get(root)||new Set()
 for(const ref of [...refs].slice(0,75)){
  const [s,k]=resolve(here,ref)
  if(s)jump(boxes[0],s,k)
  else node('div',boxes[0],ref+' #REF!')
 }
 const span=here.grid.longRanges.get(root)
 if(span)button(boxes[0],span.col+span.start+':'+span.col+span.end,()=>{close();select(...point(span.col+span.start))})
 if(!refs.size&&!span)node('span',boxes[0],' —')
 if(refs.size>75)node('p',boxes[0],'75 / '+refs.size)
 let found=0,scanned=0
 scan:for(const s of sheets)for(const [k,v] of s.grid.cells){
  if(!v.startsWith('='))continue
  if(++scanned>10000||found>=75){node('p',boxes[2],t('Partial scan · limit reached','Revisión parcial · límite alcanzado'));break scan}
  s.grid.show(k)
  if(s===here&&inSpan(s.grid.longRanges.get(k),root)){jump(boxes[2],s,k);found++;continue}
  for(const ref of s.grid.refs.get(k)||[]){
   const [source,id]=resolve(s,ref)
   if(source===here&&id===root){jump(boxes[2],s,k);found++;break}
  }
 }
 if(!found)node('span',boxes[2],' —')
}
function compareBook(){
 modal(t('Compare workbook','Comparar libro'),t('Choose a previous .pcalc file to compare cell contents and formula text by sheet name and address. Formatting is excluded.','Elige un archivo .pcalc anterior para comparar contenido y fórmulas por hoja y dirección. Se excluyen los formatos.'))
 const file=field(content,t('Previous workbook','Libro anterior'),'','file')
 file.accept='.pcalc'
 const result=node('div',content,'')
 file.onchange=async()=>{
  const previous=file.files[0]
  if(!previous)return
  file.disabled=true;result.replaceChildren()
  try{
   if(previous.size>nativeLimit)throw Error('#LIMIT!')
   const rows=changes(unpack(await previous.text()),sheets)
   node('p',result,t('Changes','Cambios')+' · '+rows.length)
   if(!rows.length)return
   const report=[[t('Sheet','Hoja'),t('Cell','Celda'),t('Previous','Anterior'),t('Current','Actual')],...rows]
   analysisTable(result,report);reportButton(result,report)
  }catch{node('p',result,t('Check the file or reduce the number of differences.','Revisa el archivo o reduce el número de diferencias.'))}
  finally{file.disabled=false}
 }
}

function tableTools(name,ref){
 const [l,top,r,end]=limits(ref)
 const data=matrix(grid(),ref),headers=data[0].map(String)
 modal(name+' · '+ref,t('Calculated columns and subtotals','Columnas calculadas y subtotales'))
 const form=node('div',content,'','pivotFields')
 function pick(label,i){
  const select=node('select',node('label',form,label),'')
  headers.forEach((h,j)=>select.add(new Option(h,j)))
  select.selectedIndex=i
  return select
 }
 const group=pick(t('Slice by','Segmentar por'),0),measure=pick(t('Value column','Columna de valores'),r-l)
 const filters=node('div',content,'','actions')
 const summary=node('div',content,'')
 let chosen=new Set()
 function summarizeRows(){
  summary.replaceChildren()
  const rows=data.slice(1).filter(row=>!chosen.size||chosen.has(row[group.selectedIndex]))
  const nums=rows.map(row=>row[measure.selectedIndex]).filter(v=>typeof v==='number')
  const sum=nums.reduce((a,b)=>a+b,0)
  node('p',summary,t('Rows','Filas')+' '+rows.length+' · Σ '+sum.toLocaleString(es?'es-MX':'en-US')+' · '+t('Average','Promedio')+' '+(nums.length?(sum/nums.length).toLocaleString(es?'es-MX':'en-US'):'—'))
  analysisTable(summary,[headers,...rows])
  const output=headers.map((_,i)=>i===measure.selectedIndex?sum:i===0?t('Subtotal','Subtotal'):'')
  reportButton(summary,[headers,...rows,output])
 }
 function slice(){
  filters.replaceChildren();chosen.clear()
  const keys=[...new Set(data.slice(1).map(row=>row[group.selectedIndex]))]
  button(filters,t('All','Todos'),slice)
  for(const value of keys.slice(0,80)){
   const b=button(filters,value===''?t('(blank)','(vacío)'):String(value),()=>{
    if(!chosen.delete(value))chosen.add(value)
    b.setAttribute('aria-pressed',chosen.has(value));summarizeRows()
   })
   b.setAttribute('aria-pressed','false')
  }
  if(keys.length>80)node('small',filters,t('First 80 options shown.','Se muestran las primeras 80 opciones.'))
  summarizeRows()
 }
 group.onchange=slice;measure.onchange=summarizeRows;slice()
 node('h3',content,t('Calculated column','Columna calculada'))
 const target=pick(t('Write to','Escribir en'),r-l)
 content.append(target.parentElement)
 const entry=field(content,t('First row formula','Fórmula de la primera fila'),grid().cells.get(column(r)+(top+1))||'')
 entry.className='bookName'
 const preview=node('div',content,'')
 target.onchange=()=>{entry.value=grid().cells.get(column(l+target.selectedIndex)+(top+1))||'';preview.replaceChildren()}
 entry.oninput=()=>preview.replaceChildren()
 button(content,t('Preview column','Vista previa de columna'),()=>{
  preview.replaceChildren()
  try{
   const formula=entry.value.trim()
   if(!formula.startsWith('=')||formula.length<2)throw Error('#VALUE!')
   const copies=sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.grid.cells)}))
   link(copies)
   const g=copies[active].grid,writes=[]
   for(let i=top+1;i<=end;i++){
    const k=column(l+target.selectedIndex)+i,v=shift(formula,0,i-top-1)
    g.set(k,v);writes.push([k,v])
   }
   const report=writes.map(([k])=>[k,grid().show(k),g.value(k)])
   analysisTable(preview,[[t('Cell','Celda'),t('Before','Antes'),t('After','Después')],...report])
   button(preview,t('Replace column','Reemplazar columna')+' · '+writes.length,()=>{close();apply(writes)},'primary')
  }catch(e){node('p',preview,e.message)}
 })
}
function editLog(){
 modal(t('Edit history','Historial de cambios'),t('Current session · newest first','Sesión actual · más recientes primero'))
 const rows=[[t('Sheet','Hoja'),t('Cell','Celda'),t('Before','Antes'),t('After','Después')]]
 for(const cmd of undo.slice().reverse()){
  const name=sheets[cmd.active].name
  for(const [i,id,a,b] of cmd.renamed||[])if(rows.length<=10000)rows.push([sheets[i].name,id,a,b])
  for(const [id,a,b] of cmd.changes)if(rows.length<=10000)rows.push([name,id,a,b])
  if(cmd.formats.length)rows.push([name,t('Formatting','Formato'),'',cmd.formats.length])
  for(const [key] of cmd.metadata)rows.push([name,key,'','✓'])
  if(rows.length>10000)break
 }
 analysisTable(content,rows)
 if(rows.length>10000)say(t('Limited to 10,000 edits.','Límite de 10 000 cambios.'))
 if(rows.length>1)reportButton(content,rows)
}

function stopRecovery(){
 if(recovery){clearTimeout(recovery.timer);recovery.password='';recovery=null}
 $('#library')?.classList.remove('recovering')
}
function queueRecovery(){
 if(!recovery)return
 const state=recovery
 clearTimeout(state.timer)
 state.timer=setTimeout(()=>writeRecovery(state),1200)
}
async function writeRecovery(state){
 const serial=++state.serial
 try{
  const row=await entry(title.value||'Calc',pack(sheets),'book',state.password)
  if(state!==recovery||serial!==state.serial)return false
  await store('put',{...row,id:state.id,recovery:true})
  if(state!==recovery)return false
  $('#library')?.classList.add('recovering')
  return true
 }catch{
  if(state===recovery&&serial===state.serial){
   stopRecovery()
   const heading=t('Recovery stopped','Recuperación detenida'),advice=t('Save a copy now.','Guarda una copia ahora.')
   if(!dialog.open)modal(heading,advice)
   else{
    const alert=el('p')
    alert.setAttribute('role','alert')
    content.before(alert)
    alert.textContent=heading+'. '+advice
    dialog.addEventListener('close',()=>alert.remove(),{once:true})
   }
  }
  return false
 }
}
function encryptedCopy(file){
 modal(t('Encrypted workbook','Libro cifrado'),t('A lost passphrase cannot be recovered.','Una contraseña perdida no se puede recuperar.'))
 const form=node('div',content,'','pivotFields')
 const pass=field(form,t('Passphrase','Contraseña'),'','password')
 pass.autocomplete=file?'current-password':'new-password'
 const again=file?null:field(form,t('Repeat passphrase','Repite la contraseña'),'','password')
 if(again)again.autocomplete='new-password'
 const status=node('p',content);status.setAttribute('role','status')
 const go=button(content,file?t('Unlock workbook','Desbloquear libro'):t('Download encrypted copy','Descargar copia cifrada'),async()=>{
  const password=pass.value
  if(!password.trim()||again&&password!==again.value){
   status.textContent=t('Check the passphrase fields.','Revisa los campos de contraseña.');return
  }
  go.disabled=true;status.textContent='…'
  try{
   if(file){
    const data=unpack(await unseal(new Uint8Array(await file.arrayBuffer()),password))
    if(!dialog.open||!go.isConnected)return
    reset(file.name.replace(/\.pcalcx$/i,''),data)
   }else{
    const blob=await seal(pack(sheets),password)
    if(!dialog.open||!go.isConnected)return
    download((title.value||'Calc')+'.pcalcx',blob)
   }
   close()
  }catch(e){
   status.textContent=e.message==='#LIMIT!'?'#LIMIT!':t('Check the file and passphrase.','Revisa el archivo y la contraseña.')
   go.disabled=false
  }finally{pass.value='';if(again)again.value=''}
 },'primary')
 for(const input of [pass,again].filter(Boolean))input.onkeydown=e=>{if(e.key==='Enter')go.click()}
 pass.focus()
}

function compatibilitySummary(book,opening){
 const messages=[]
 if(opening){
  const labels={
   tables:t('Named tables imported without Excel filters or table styling','Tablas con nombre importadas sin filtros ni estilos de tabla de Excel'),
   omittedTables:t('Table definitions skipped','Definiciones de tabla omitidas'),
   unknownErrors:t('Unrecognized errors loaded as text','Errores desconocidos cargados como texto'),
   unchecked:t('Formula results not compared with saved values','Resultados de fórmulas sin comparar con valores guardados'),
   shared:t('Shared formulas rebuilt','Fórmulas compartidas reconstruidas'),
   unresolved:t('Missing formulas · check cached values or blanks','Fórmulas ausentes · revisa los valores guardados o vacíos'),
   dates:t('Date values converted from 1904','Fechas convertidas desde 1904'),
   arrays:t('Array or data table formulas (saved values used when available)','Matrices o tablas de datos (se usan valores guardados si existen)'),
   hidden:t('Hidden items now visible','Elementos ocultos ahora visibles'),
   merges:t('Merged ranges shown separately','Rangos combinados mostrados por separado'),
   chartCount:t('Live charts rebuilt with simplified formatting','Gráficos vinculados con formato simplificado'),
   drawings:t('Drawing layers partially or fully omitted','Capas de dibujo omitidas total o parcialmente'),
   conditional:t('Conditional rules rebuilt with simplified colours and thresholds','Reglas condicionales reconstruidas con colores y límites simplificados'),
   skippedRules:t('Unsupported or overlapping conditional rules skipped','Reglas condicionales incompatibles o superpuestas omitidas'),
   validations:t('Rules omitted or incomplete','Reglas omitidas o incompletas'),
   panes:t('Pane splits simplified','Divisiones de paneles simplificadas')
  }
  for(const s of book){
   for(const [key,label] of Object.entries(labels))if(s.info?.[key])messages.push(s.name+' · '+label+' × '+s.info[key])
   if(s.info?.differences?.length)messages.push(s.name+' · '+t('Recalculation differs from the saved result. Check these cells','El recálculo difiere del resultado guardado. Revisa estas celdas')+' · '+s.info.differences.join(', '))
   if(s.info?.iterative)messages.unshift(t('Iterative calculation is on. Review circular results under Formulas. Keep the original file.','Cálculo iterativo activo. Revisa los resultados circulares en Fórmulas. Conserva el archivo original.'))
   if(s.info?.oldDates)messages.push(t('Check formula dates from the 1904 calendar.','Revisa fechas de fórmulas del calendario de 1904.'))
  }
 }else{
  const counts=new Map()
  function add(label){counts.set(label,(counts.get(label)||0)+1)}
  for(const s of book){
   if(s.grid.arrays.size)add(t('Sheets with array results exported as values','Hojas con matrices exportadas como valores'))
   if(s.chart)add(t('Charts rebuilt with simplified layout','Gráficos con diseño simplificado'))
   if(s.pivot)add(t('Pivot settings','Ajustes de tabla dinámica'))
   if(s.protection)add(t('Sheet protection','Protección de hoja'))
   if(s.flow)add(t('Relationship canvas','Lienzo de relaciones'))
   if(s.relationship)add(t('Table relationship','Relación entre tablas'))
   if(s.views?.length)add(t('Interactive reports','Informes interactivos'))
   if(s.query)add(t('Saved query','Consulta guardada'))
   if(Object.keys(s.tables||{}).length)add(t('Sheets with named tables','Hojas con tablas nombradas'))
   for(const fmt of s.styles.values()){
    if(fmt.note)add(t('Note','Nota'))
    if(fmt.locked)add(t('Cell lock','Bloqueo de celda'))
    if(fmt.visual||Number.isFinite(fmt.above)||Number.isFinite(fmt.below))add(t('Conditional highlight','Resaltado condicional'))
    if(fmt.rule==='number'||fmt.choices&&(fmt.choices.some(v=>/[,"\n\r]/.test(v))||fmt.choices.join(',').length>253))add(t('Validation rule','Regla de validación'))
   }
  }
  if(counts.size)messages.push(t('Keep a native copy. XLSX omits or simplifies these features.','Conserva una copia nativa. XLSX omite o simplifica estas funciones.'))
  for(const [label,n] of counts)messages.push(label+' × '+n)
 }
 if(messages.length){
  const summary=node('div',content,'','compatibility')
  for(const line of messages)node('div',summary,line)
 }
}
function commandsMenu(){
 modal(t('Find a tool','Buscar herramienta'))
 const q=field(content,t('Search tools or formulas','Buscar herramientas o fórmulas'))
 q.className='bookName'
 const results=node('div',content,'','commandList')
 const open=id=>{hidePanel();toggle(id)}
 const items=[
  [t('Open workbook','Abrir libro'),()=>$('#open').click(),'xlsx csv ods'],
  [t('Merge cells','Combinar celdas'),()=>open('layout'),'unmerge separar'],
  [t('AutoFit columns','Autoajustar columnas'),()=>fitColumns(),'width ancho'],
  [t('Save a copy','Guardar una copia'),save,'xlsx csv ods pcalcx'],
  [t('Templates','Plantillas'),templates,t('invoice budget cash income','factura presupuesto flujo resultados')],
  [t('Pivot table','Tabla dinámica'),()=>pivotDialog(),'pivot'],
  [t('Interactive report','Informe interactivo'),()=>reportStudio(),'power bi tableau dashboard insights filtros panel'],
  ...(sheet().views||[]).map(v=>[v.name,()=>reportStudio(v),t('Saved view','Vista guardada')]),
  [t('Dashboard','Panel de indicadores'),()=>explore(false),t('charts','gráficos')],
  [t('Goal Seek and scenarios','Buscar objetivo y escenarios'),whatIf,'what if'],
  [t('Review duplicates','Revisar duplicados'),()=>reviewRecords(false)],
  [t('Compare records','Comparar registros'),()=>reviewRecords(true)],
  [t('Compare workbook','Comparar libro'),compareBook],
  [t('Build query','Crear consulta'),()=>explore(true)],
  ['Penko Script Visual',visualDialog,'automation nodes workflow automatizar nodos flujo'],
  [t('Relationship canvas','Lienzo de relaciones'),flowDialog,'blueprints nodes nodos model modelo'],
  [t('Join tables','Combinar tablas'),()=>joinDialog(),t('relationships merge','relaciones unir')],
  [t('Advanced filter','Filtro avanzado'),filterDialog],
  [t('Formula catalogue','Catálogo de fórmulas'),catalogDialog,'functions examples funciones ejemplos'],
  [t('Formula editor','Editor de fórmulas'),formulaDialog,'F4'],
  [t('Explain formula','Explicar fórmula'),()=>formulaDialog(true)],
  [t('Iterative calculation','Cálculo iterativo'),iterationDialog,t('circular convergence','circular convergencia')],
  [t('Chart gallery','Galería de gráficos'),gallery,t('dashboard','panel')],
  [t('Column statistics','Estadísticas por columna'),statistics,t('histogram','histograma')],
  [t('Sheet protection','Protección de hoja'),()=>open('review'),t('protect unprotect lock','proteger desproteger bloquear')],
  [t('Conditional formatting','Formato condicional'),()=>{open('data');$('#panel .conditionalStart')?.scrollIntoView({block:'start'})},t('bars colour duplicates','barras colores duplicados')],
  [t('Scatter','Dispersión'),()=>{open('insert');$('#panel .chartStart')?.scrollIntoView({block:'start'})},t('chart trend','gráfico tendencia')],
  [t('Dependency map','Mapa de dependencias'),dependencyMap],
  [t('Edit history','Historial de cambios'),editLog],
  [t('Print / PDF','Imprimir / PDF'),()=>printReport(false)],
  [t('Library','Biblioteca'),()=>library('book'),t('recovery versions','recuperación versiones')],
  [t('Settings','Ajustes'),settings,t('language','idioma')],
  ...Object.entries(sheet().tables).map(([k,v])=>[t('Table tools','Herramientas de tabla')+' · '+k,()=>tableTools(k,v),'subtotal']),
  ...sections().map(([id,,label])=>[label,()=>open(id),({layout:t('freeze width height','inmovilizar ancho altura'),data:t('validation filter sort','validación filtro ordenar'),review:t('lock errors','bloquear errores'),insert:t('chart','gráfico'),script:'penko script'})[id]]),
  ...functions.map(f=>[f+'(…)',()=>{open('formulas');const field=$('#panel input');field.value=f;field.oninput();field.focus()}])
 ]
 const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 function show(){
  results.replaceChildren()
  const words=norm(q.value).trim().split(/\s+/)
  for(const [label,fn,aliases=''] of items){
   if(!words.every(w=>norm(label+' '+aliases).includes(w)))continue
   button(results,label,()=>{close();try{fn()}catch(e){problem(e)}})
  }
  if(!results.children.length)node('p',results,t('No matching tools','Sin coincidencias'))
 }
 content.onkeydown=e=>{
  if(!results.isConnected)return
  const buttons=[q,...results.querySelectorAll('button')]
  if(e.key==='Enter'&&e.target===q){e.preventDefault();buttons[1]?.click()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   buttons[(buttons.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()
  }
 }
 q.oninput=show;show();q.focus()
}

function choiceField(parent,label,items,index=0){
 const input=node('select',node('label',parent,label),'')
 input.ariaLabel=label
 items.forEach((name,i)=>input.add(new Option(name,i)))
 input.selectedIndex=index
 return input
}
function refreshJoin(){
 const spec=sheet().relationship
 const read=side=>{
  const src=sheets[side.sheet]
  if(!src||!Object.hasOwn(src.tables,side.table))throw Error('#REF!')
  return matrix(src.grid,src.tables[side.table])
 }
 try{
  const {rows}=joinTables(read(spec.left),read(spec.right),spec)
  newRows(spec.cleanup?transform(rows,spec.cleanup):rows)
 }catch(e){
  modal(t('Refresh stopped','Actualización detenida'),t('Open Run saved join to check the tables, headings, cleanup steps and output size.','Abre Ejecutar combinación guardada para revisar tablas, encabezados, pasos de limpieza y tamaño del resultado.')+' '+e.message)
 }
}
function joinDialog(saved){
 const sources=sheets.flatMap((s,i)=>Object.entries(s.tables).map(([table,ref])=>({sheet:i,table,ref})))
 const title=t('Join tables','Combinar tablas')
 const stale=()=>modal(title,t('Create two named tables under Data. If a saved table or key changed, create a new join.','Crea dos tablas con nombre en Datos. Si cambió una tabla o clave guardada, crea otra combinación.'))
 if(sources.length<2)return stale()
 modal(title,t('Match keys across named tables. Blank keys never match. Each matching pair produces a row.','Une tablas con nombre por clave. Las claves vacías no coinciden. Cada par coincidente genera una fila.'))
 const box=node('div',content,'','pivotFields')
 const names=sources.map(s=>sheets[s.sheet].name+' · '+s.table)
 dialog.classList.add('joinStudio')
 const modes=['left','inner','anti','full','append']
 let cleanup=saved?.cleanup
 const keys=[]
 function side(n,old){
  const index=old?sources.findIndex(s=>s.sheet===old.sheet&&s.table===old.table):n
  if(index<0)return
  const table=choiceField(box,n?t('Right table','Tabla derecha'):t('Left table','Tabla izquierda'),names,index)
  const key=choiceField(box,n?t('Right key','Clave derecha'):t('Left key','Clave izquierda'),[])
  keys.push(key)
  let data
  function load(){
   const src=sources[table.selectedIndex]
   data=matrix(sheets[src.sheet].grid,src.ref)
   key.replaceChildren()
   data[0].forEach((v,i)=>key.add(new Option(String(v),i)))
  }
  load()
  if(old){
   key.selectedIndex=data[0].map(String).indexOf(old.heading)
   if(key.selectedIndex<0)return
  }
  table.onchange=()=>{load();suggest();preview()}
  key.onchange=preview
  return ()=>({data,spec:{sheet:sources[table.selectedIndex].sheet,table:sources[table.selectedIndex].table,heading:String(data[0][key.selectedIndex])}})
 }
 const left=side(0,saved?.left),right=side(1,saved?.right)
 if(!left||!right)return stale()
 const mode=choiceField(box,t('Keep','Conservar'),[t('All left rows','Toda la izquierda'),t('Matches only','Solo coincidencias'),t('Unmatched left rows','Izquierda sin pareja'),t('Both tables','Ambas tablas'),t('Stack rows by heading','Apilar filas por encabezado')],saved?modes.indexOf(saved.mode):0)
 const fold=choiceField(box,t('Text matching','Comparación de texto'),[t('Exact','Exacta'),t('Ignore case and outer spaces','Ignorar mayúsculas y espacios externos')],saved?.fold?1:0)
 function suggest(){
  const norm=v=>String(v).trim().toLowerCase()
  const rightNames=new Map(right().data[0].map((h,i)=>[norm(h),i]))
  const common=left().data[0].map(norm).map((h,i)=>({h,i})).filter(c=>rightNames.has(c.h))
  const best=common.find(c=>/(^id$|id$|code|código|sku|clave)/.test(c.h))||common[0]
  if(best){keys[0].selectedIndex=best.i;keys[1].selectedIndex=rightNames.get(best.h)}
 }
 if(!saved)suggest()
 const result=node('div',content,'')
 mode.onchange=fold.onchange=preview
 function preview(){
  result.replaceChildren()
  const a=left(),b=right(),spec={left:a.spec,right:b.spec,mode:modes[mode.selectedIndex],fold:!!fold.selectedIndex}
  const stack=spec.mode==='append'
  for(const key of [...keys,fold])key.parentElement.hidden=stack
  try{
   const {rows,missing,multiple,profiles,unmatchedRight}=joinTables(a.data,b.data,spec)
   const diagram=node('div',result,'','joinDiagram')
   for(const [i,source] of [a,b].entries()){
    if(i)node('strong',diagram,stack?'+':'↔')
    const card=node('div',diagram)
    node('strong',card,source.spec.table+(stack?'':' · '+source.spec.heading))
    node('div',card,(source.data.length-1)+t(' rows',' filas'))
    if(profiles){
     const p=profiles[i]
     node('small',card,p.distinct+t(' unique · ',' únicos · ')+p.blanks+t(' blank · ',' vacíos · ')+p.duplicates+t(' repeats',' repetidos'))
    }
   }
   node('p',result,t('Output rows','Filas resultantes')+' '+(rows.length-1)+(stack?'':t(' · Unmatched left / right ',' · Sin pareja izquierda / derecha ')+missing+' / '+unmatchedRight))
   if(multiple&&!stack)node('p',result,multiple+t(' left rows have several matches. Check for repeated amounts before summing.',' filas izquierdas tienen varias coincidencias. Revisa los importes repetidos antes de sumar.'),'joinWarning')
   const headers=rows[0].map(String)
   if(cleanup&&cleanup.steps.length&&JSON.stringify(cleanup.headers)!==JSON.stringify(headers)){
    node('p',result,t('Headings changed. Restore the previous choices or reset the cleanup steps.','Cambiaron los encabezados. Restaura las opciones anteriores o reinicia los pasos de limpieza.'))
    button(result,t('Reset steps','Reiniciar pasos'),()=>{cleanup=null;preview()})
    return
   }
   const save=(target,out,q)=>{
    const plan=q?.steps.length?{...spec,cleanup:q}:spec
    button(target,sheet().relationship?t('Replace saved join','Reemplazar combinación'):t('Save join','Guardar combinación'),()=>{close();apply([],new Map(),{relationship:plan})})
    reportButton(target,out)
    if(out.length>1&&out[0].length>1)button(target,t('New sheet and interactive report','Hoja nueva e informe interactivo'),()=>{
     try{close();newRows(out);select(out[0].length,out.length,true);reportStudio()}catch(e){problem(e)}
    })
   }
   if(rows.length<2){
    node('p',result,t('No records. Try another key or matching option.','Sin registros. Prueba otra clave u opción de comparación.'))
    analysisTable(result,rows);save(result,rows,cleanup);return
   }
   const ref='A1:'+column(headers.length)+rows.length
   const form=node('div',result,'','pivotFields')
   const col=choiceField(form,t('Clean column','Limpiar columna'),headers)
   cleanupEditor(result,rows,ref,cleanup?.steps.length?cleanup:null,form,col,save,steps=>{cleanup={range:ref,headers,steps}})
  }catch(e){node('p',result,e.message==='#LIMIT!'?t('Result exceeds 100,000 cells or the column limit.','El resultado supera 100 000 celdas o el límite de columnas.'):stack?t('Both tables need the same unique headings, in any order.','Ambas tablas necesitan los mismos encabezados únicos, en cualquier orden.'):t('Check the column names. Each must be unique and filled.','Comprueba los nombres de columna. Deben ser únicos y no estar vacíos.'))}
 }
 preview()
}
function filterDialog(){
 const data=matrix(grid(),range())
 const title=t('Advanced filter','Filtro avanzado')
 if(data.length<2)return modal(title,t('Select headings and records.','Selecciona encabezados y registros.'))
 modal(title,t('Combine up to eight conditions. The source stays unchanged.','Combina hasta ocho condiciones. El origen no cambia.'))
 const form=node('div',content,'','pivotFields')
 const logic=choiceField(form,t('Match','Cumplir'),[t('All conditions','Todas las condiciones'),t('Any condition','Cualquier condición')])
 const fields=node('div',content,''),rules=[]
 const ops={contains:t('Contains','Contiene'),excludes:t('Does not contain','No contiene'),prefix:t('Starts with','Empieza por'),suffix:t('Ends with','Termina en'),eq:'=',ne:'<>',gt:'>',ge:'>=',lt:'<',le:'<=',empty:t('Blank','Vacío'),filled:t('Not blank','No vacío')}
 const add=button(content,t('Add condition','Añadir condición'),addRule)
 const result=node('div',content,'')
 function addRule(){
  const line=node('div',fields,'','pivotFields')
  const col=choiceField(line,t('Column','Columna'),data[0].map(String))
  const op=choiceField(line,t('Comparison','Comparación'),Object.values(ops))
  const input=field(line,t('Filter value','Valor del filtro'))
  const rule=()=>({index:col.selectedIndex,op:Object.keys(ops)[op.selectedIndex],arg:input.value})
  rules.push(rule)
  button(line,t('Remove condition','Quitar condición'),()=>{rules.splice(rules.indexOf(rule),1);line.remove();preview()})
  col.onchange=preview
  op.onchange=()=>{input.hidden=['empty','filled'].includes(rule().op);preview()}
  input.oninput=preview
  preview()
 }
 function preview(){
  result.replaceChildren();add.disabled=rules.length>=8
  try{
   const out=filterRecords(data,rules.map(r=>r()),logic.selectedIndex===1)
   node('p',result,t('Matching records','Registros coincidentes')+' · '+(out.length-1)+' / '+(data.length-1))
   analysisTable(result,out);reportButton(result,out)
  }catch{node('p',result,t('Enter a number for the comparison.','Introduce un número para la comparación.'))}
 }
 logic.onchange=preview;addRule()
}


function formulaDialog(explain=false,draft){
 const id=grid().spills.get(key())?.root||key()
 modal(t('Formula editor','Editor de fórmulas')+' · '+id,t('Preview evaluates a copy. F4 cycles reference locks. Ctrl + Enter applies the formula.','La vista previa calcula una copia. F4 alterna las referencias fijas. Ctrl + Intro aplica la fórmula.'))
 const editor=node('textarea',content,'','formulaDraft')
 editor.ariaLabel=t('Formula draft','Borrador de fórmula')
 editor.spellcheck=false;editor.maxLength=32767
 const original=grid().cells.get(id)||''
 editor.value=draft??(original.startsWith('=')?original:'=')
 const tools=node('div',content,'','actions')
 const list=node('select',tools,'')
 list.ariaLabel=t('Function','Función')
 for(const f of functions.slice().sort())list.add(new Option(f))
 const result=node('div',content,'','draftResult')
 result.setAttribute('aria-live','polite')
 const clear=()=>result.replaceChildren()
 editor.oninput=clear
 button(tools,t('Insert function','Insertar función'),()=>{
  const selected=editor.value.slice(editor.selectionStart,editor.selectionEnd)
  editor.setRangeText(list.value+'('+selected+')',editor.selectionStart,editor.selectionEnd,'end')
  if(!selected)editor.selectionEnd=editor.selectionStart=editor.selectionStart-1
  clear();editor.focus()
 })
 function cycle(){
  const caret=editor.selectionStart
  for(const m of editor.value.matchAll(/"(?:""|[^"])*"|'(?:''|[^'])*'!|\[[^\]]*\]|(?<![\w.])(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)(?![\w(!])/g)){
   if(!m[2]||caret<m.index||caret>m.index+m[0].length)continue
   const [,col,x,row,y]=m
   const text=(!col&&!row?'$'+x+'$'+y:col&&row?x+'$'+y:row?'$'+x+y:x+y)
   editor.setRangeText(text,m.index,m.index+m[0].length,'end')
   clear();editor.focus();return
  }
  result.textContent=t('Place the cursor on a cell reference.','Coloca el cursor en una referencia de celda.')
 }
 button(tools,'F4 · $',cycle)
 function evaluate(save){
  clear()
  const formula=editor.value.trim().replace(/[\r\n]+/g,' ')
  if(!formula.startsWith('=')||formula.length<2){result.textContent=t('Start with = and enter a formula.','Empieza con = y escribe una fórmula.');return}
  try{
   if(save){close();enter([[id,formula]]);return}
   const {value,refs,size,steps}=previewFormula(sheets,active,id,formula)
   node('strong',result,id+' → '+String(value))
   if(size>1)node('p',result,t('Result cells','Celdas resultantes')+' · '+size)
   if(steps.length){
    const rows=[[t('Expression','Expresión'),t('Result','Resultado')],...steps]
    analysisTable(result,rows)
    if(steps.length>40)node('p',result,t('Up to 100 steps in the exported sheet.','Hasta 100 pasos en la hoja exportada.'))
    reportButton(result,[[sheet().name,id],["ƒx",formula],...rows,[t('Final value','Valor final'),value]])
   }
   if(formula===original&&id===key())button(result,t('Dependency map','Mapa de dependencias'),dependencyMap)
   if(refs.length)node('p',result,t('References','Referencias')+' · '+refs.slice(0,25).join(', ')+(refs.length>25?' …':''))
  }catch(e){if(save)problem(e);else result.textContent=e.message}
 }
 button(content,t('Preview formula','Vista previa de fórmula'),()=>evaluate(false))
 button(content,t('Apply formula','Aplicar fórmula'),()=>evaluate(true),'primary')
 editor.onkeydown=e=>{
  if(e.key==='F4'){e.preventDefault();cycle()}
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();evaluate(true)}
 }
 if(explain===true)evaluate(false)
 editor.focus();editor.selectionStart=editor.selectionEnd=editor.value.length
}


function paintChart(canvas,chart){
 canvas.ariaLabel=chart.caption||chart.range
 if(!chart.series)return graph(canvas,matrix(grid(),chart.range),chart.type,chart)
 const data=chartSeries(sheets,active,chart)
 if(chart.type==='scatter'||chart.type==='area'&&data.length===1){
  const s=data[0]
  return graph(canvas,s.labels.map((v,i)=>[v,s.valuesData[i]]),chart.type,chart)
 }
 drawSeries(canvas,data,chart.type,chart.caption||'',chart.ink)
}
function gallery(){
 modal(t('Chart gallery','Galería de gráficos'),sheet().name+' · '+t('Inspect a series to review its values and open the source cells.','Inspecciona una serie para revisar sus valores y abrir las celdas de origen.'))
 if(!sheet().chart)return say(t('Create a chart under Insert.','Crea un gráfico en Insertar.'))
 dialog.classList.add('gallery')
 const cards=node('div',content,'','chartCards')
 for(const chart of allCharts()){
  const card=node('section',cards,'')
  const canvas=node('canvas',card)
  paintChart(canvas,chart)
  if(chart.series?.some(s=>{const [l,t,r,b]=limits(s.values.ref);return (r-l+1)*(b-t+1)>40}))node('p',card,t('Showing the first 40 points.','Se muestran los primeros 40 puntos.'))
  button(card,t('Inspect chart data','Inspeccionar datos del gráfico'),()=>chartReport(chart))
  button(card,'PNG',()=>canvas.toBlob(b=>{if(b)download('Penko-Calc.png',b)}))
 }
}
function chartReport(chart){
 modal(chart.caption||chart.range)
 button(content,t('Chart gallery','Galería de gráficos'),gallery)
 const series=chartSeries(sheets,active,chart)
 const picker=choiceField(content,t('Series','Serie'),series.map(s=>s.name))
 const compare=series.length>1?choiceField(content,t('Compare with','Comparar con'),[t('None','Ninguna'),...series.map(s=>s.name)]):null
 const host=node('div',content,'','analysisResults')
 function refresh(){
  host.replaceChildren()
  const s=series[picker.selectedIndex],numbers=s.valuesData.filter(Number.isFinite)
  const fmt=v=>v.toLocaleString(es?'es-MX':'en-US',{maximumFractionDigits:6})
  if(numbers.length){
   const sum=numbers.reduce((a,b)=>a+b,0)
   node('p',host,t('Count','Cantidad')+' '+numbers.length+' · Σ '+fmt(sum)+' · '+t('Mean','Media')+' '+fmt(sum/numbers.length))
  }
  button(host,t('Open source','Abrir origen')+' · '+sheets[s.values.sheet].name+' '+s.values.ref,()=>{
   close();switchTo(s.values.sheet)
   const [l,top,r,b]=limits(s.values.ref);anchor=[l,top];select(r,b,true)
  })
  if(compare&&compare.selectedIndex>0){
   const other=compare.selectedIndex-1
   try{
    const diff=compareSeries(series,picker.selectedIndex,other)
    const rows=[[t('Category','Categoría'),s.name,series[other].name,t('Difference','Diferencia'),'Δ %'],...diff]
    node('p',host,t('Second minus first. Percent uses the absolute first value. Blank if the base is zero.','Segundo menos primero. El porcentaje usa el valor absoluto del primero. Vacío si la base es cero.'))
    graph(node('canvas',host),diff.map(r=>[r[0],r[3]]),'bar',{caption:t('Difference','Diferencia')})
    analysisTable(host,rows);reportButton(host,rows)
   }catch{node('p',host,t('Choose different series with matching categories.','Elige series distintas con categorías coincidentes.'))}
   return
  }
  const data=[[t('Category','Categoría'),s.name],...s.valuesData.map((v,i)=>[s.labels[i]??'',v])]
  analysisTable(host,data)
  reportButton(host,data)
 }
 if(compare)compare.onchange=refresh
 picker.onchange=refresh;refresh()
}
function iterationDialog(){
 const current=sheets[0].iteration
 const root=grid().spills.get(key())?.root||key()
 const value=grid().show(root)
 const stats=grid().iterations.get(root)
 modal(t('Iterative calculation','Cálculo iterativo'),t('Workbook setting for circular numeric formulas. Starts at 1 and refines the result within a fixed work limit. Check the answer with different inputs.','Ajuste del libro para fórmulas numéricas circulares. Empieza en 1 y refina el resultado con un límite de trabajo. Comprueba el resultado con entradas distintas.'))
 say((current?t('On','Activo'):t('Off','Inactivo'))+' · '+sheet().name+' '+root+' → '+value)
 if(stats?.trace?.length){
  const host=node('div',content,'','analysisResults')
  graph(node('canvas',host),stats.trace,'line',{caption:t('Change per pass','Cambio por iteración')})
  analysisTable(host,[[t('Pass','Iteración'),'Δ'],...stats.trace])
 }
 if(stats)say((stats.ok?t('Converged','Convergió'):t('Did not converge','No convergió'))+' · '+stats.pass+' '+t('passes','iteraciones')+' · Δ '+stats.peak.toPrecision(4))
 const form=node('div',content,'','pivotFields')
 const a=t('Maximum passes (1–500)','Máximo de iteraciones (1–500)'),b=t('Maximum change','Cambio máximo')
 const passes=field(node('label',form,a),a,current?.passes??100,'number')
 const delta=field(node('label',form,b),b,current?.delta??0.000001,'number')
 delta.step='any'
 const status=node('p',content)
 const update=iteration=>{close();apply([],new Map(),{iteration})}
 button(content,current?t('Apply','Aplicar'):t('Enable','Activar'),()=>{
  const n=passes.valueAsNumber,d=delta.valueAsNumber
  if(!Number.isInteger(n)||n<1||n>500||!Number.isFinite(d)||d<0){
   status.textContent=t('Choose 1–500 passes and a nonnegative change.','Elige entre 1 y 500 iteraciones y un cambio no negativo.');return
  }
  update({passes:n,delta:d})
 },'primary')
 if(current)button(content,t('Disable','Desactivar'),()=>update(null))
}

function reportStudio(saved){
 const title=t('Interactive report','Informe interactivo')
 const tables=Object.keys(sheet().tables)
 const single=x===anchor[0]&&y===anchor[1]
 const inside=single&&tables.find(n=>{
  const [l,a,r,b]=limits(sheet().tables[n])
  return x>=l&&x<=r&&y>=a&&y<=b
 })
 const name=saved?saved.table:inside||tables.find(n=>sheet().tables[n]===range())||
  (x===anchor[0]&&y===anchor[1]&&tables.length===1?tables[0]:'')
 let ref=name?Object.hasOwn(sheet().tables,name)&&sheet().tables[name]:saved?.range||range()
 const invalid=()=>modal(title,t('Select a table with unique headings and at least two columns. Exclude totals. If headings changed, create a new view.','Selecciona una tabla con encabezados únicos y al menos dos columnas. Excluye los totales. Si cambiaron los encabezados, crea una vista nueva.'))
 if(single&&!saved&&!name){
  const g=grid()
  const box=reportRegion(x,y,(i,j)=>{const id=column(i)+j;return g.cells.has(id)||g.spills.has(id)})
  if(box){
   const [left,a,right,bottom]=box
   ref=column(left)+a+':'+column(right)+bottom
  }
 }
 if(!ref)return invalid()
 const [l,top,r,b]=limits(ref)
 if(l===r||top===b)return invalid()
 const data=matrix(grid(),ref),headers=data[0].map(String)
 const names=headers.map(h=>h.trim().toLowerCase())
 if(names.includes('')||new Set(names).size!==headers.length||saved&&JSON.stringify(saved.headers)!==JSON.stringify(headers))return invalid()
 const numbers=headers.map((_,i)=>i).filter(i=>data.some(row=>Number.isFinite(row[i])))
 const measure=numbers.find(i=>/^(sales|ventas|amount|importe|total)$/.test(names[i]))??numbers.at(-1)??0
 const fields=headers.map((_,i)=>i).sort((i,j)=>Number(i===measure)-Number(j===measure))
 const ideas=reportSuggestions(data)
 const view=saved?structuredClone(saved):{name:'',table:name,range:ref,headers,measure,op:numbers.length?'sum':'count',dims:fields.slice(0,2),filters:[],denominator:numbers.find(i=>i!==measure)??0,shift:0}
 if(!saved&&!name&&ideas.length)Object.assign(view,ideas[0])
 view.range=ref
 modal(title);dialog.classList.add('reportStudio')
 const origin=sheet().name+' · '+(name?name+' · ':'')+ref
 const bar=node('div',content,'','biTop')
 node('strong',bar,origin)
 const viewName=field(bar,t('View name','Nombre de vista'),view.name)
 viewName.maxLength=80
 const status=node('span',bar)
 status.setAttribute('role','status')
 const saveView=button(bar,'',()=>{
  const label=viewName.value.trim()
  const views=sheet().views||[],existing=views.find(v=>v.name===label)
  if(!label||!existing&&views.length>=16){status.textContent=t('Enter a name. Up to 16 views per sheet.','Escribe un nombre. Hasta 16 vistas por hoja.');return}
  const copy=structuredClone({...view,name:label})
  if(apply([],new Map(),{views:existing?views.map(v=>v===existing?copy:v):[...views,copy]})===false)return
  status.textContent=t('Saved in workbook · .pcalc','Guardada en el libro · .pcalc')
  updateSave()
 },'primary')
 function updateSave(){saveView.textContent=(sheet().views||[]).some(v=>v.name===viewName.value.trim())?t('Replace view','Reemplazar vista'):t('Save view','Guardar vista')}
 viewName.oninput=()=>{status.textContent='';updateSave()};updateSave()
 const guide=node('div',content,'','biGuide')
 if(ideas.length)node('strong',guide,t('Ask your data','Pregúntale a tus datos'))
 for(const idea of ideas){
  const h=headers[idea.measure],d=headers[idea.dims[0]]
  const question=idea.op==='count'?t('How many rows per ','¿Cuántas filas por ')+d+'?':
   idea.op==='ratio'?t('Profit margin by ','Margen de ganancia por ')+d:
   (idea.op==='sum'?t('Total ','Total de '):t('Average ','Promedio de '))+h+t(' by ',' por ')+d
  button(guide,question,()=>{
   Object.assign(view,structuredClone(idea),{shift:0})
   syncControls();refresh()
  })
 }
 const toolsBar=node('div',content,'','biTop')
 const summary=node('strong',toolsBar,'')
 summary.setAttribute('aria-live','polite')
 const customize=button(toolsBar,t('Customize','Personalizar'),()=>{
  settings.hidden=!settings.hidden
  customize.setAttribute('aria-expanded',String(!settings.hidden))
 })
 customize.setAttribute('aria-expanded','false')
 const settings=node('div',content,'','biSettings')
 settings.hidden=true
 const controls=node('div',settings,'','biControls')
 const namesOp=[t('Sum','Suma'),t('Average','Promedio'),t('Count filled','Contar con datos'),t('Distinct count','Valores únicos'),t('Minimum','Mínimo'),t('Maximum','Máximo'),t('Ratio of sums','Razón de sumas')]
 const metric=choiceField(controls,t('Measure','Medida'),headers,view.measure)
 const op=choiceField(controls,t('Calculate','Calcular'),namesOp,aggregations.indexOf(view.op))
 const divisor=choiceField(controls,t('Divide by','Dividir por'),headers,view.denominator)
 const axes=view.dims.map((n,i)=>choiceField(controls,i?t('Break down by','Desglosar por'):t('Group by','Agrupar por'),headers,n))
 const shift=field(node('label',controls,t('Scenario Δ %','Escenario Δ %')),t('Scenario change','Cambio del escenario'),view.shift,'number')
 shift.min=-10000;shift.max=10000;shift.step='any'
 const slicers=node('div',settings,'','biFilters')
 const layouts=choiceField(controls,t('Layout','Diseño'),[t('Equal width','Ancho igual'),t('Wider first','Primero más ancho'),t('Wider second','Segundo más ancho'),t('Stacked','En columna')],view.layout??0)
 layouts.onchange=()=>{view.layout=layouts.selectedIndex;refresh()}
 function syncControls(){
  metric.selectedIndex=view.measure;op.selectedIndex=aggregations.indexOf(view.op)
  divisor.selectedIndex=view.denominator;shift.value=view.shift
  axes.forEach((a,i)=>a.selectedIndex=view.dims[i])
 }
 function swap(){
  view.dims.reverse();syncControls();refresh()
 }
 let designing=false
 const history=[]
 const design=button(toolsBar,t('Design dashboard','Diseñar panel'),()=>{
  designing=!designing
  if(designing&&!view.board)view.board=boardLayout(view.layout)
  refresh()
 })
 const shelf=node('div',content,'','boardShelf')
 const lat=names.findIndex(h=>['latitude','lat','latitud'].includes(h))
 const lon=names.findIndex(h=>['longitude','lon','lng','longitud'].includes(h))
 function changeBoard(next){
  if(next===view.board||next.some(b=>b.y+b.h>120)){
   status.textContent=t('Move a tile higher to make room.','Sube un elemento para hacer espacio.')
   return
  }
  history.push(structuredClone(view.board))
  if(history.length>24)history.shift()
  if(next.some(b=>b.kind==='forecast')&&view.period==null){
   const period=names.findIndex(h=>/^(fecha|date|period|período|periodo|week|semana)$/.test(h))
   if(period>=0)view.period=period
  }
  view.board=next;refresh()
 }
 function boardTools(){
  design.textContent=designing?t('Finish design','Terminar diseño'):t('Design dashboard','Diseñar panel')
  layouts.parentElement.hidden=!!view.board
  shelf.hidden=!designing
  shelf.replaceChildren()
  if(!designing)return
  const templates=node('div',shelf,'','templateRow')
  node('strong',templates,t('Replace layout','Reemplazar diseño'))
  const options=[t('Category explorer','Explorar categorías'),t('Contribution breakdown','Análisis de contribuciones'),t('Trend outlook','Tendencias')]
  options.forEach((name,i)=>button(templates,['▦  ','◩  ','↗  '][i]+name,()=>changeBoard(dashboardTemplate(i))))
  if(view.board.some(b=>b.kind==='forecast')){
   const select=choiceField(shelf,t('Period','Período'),headers,view.period??view.dims[0])
   select.onchange=()=>{view.period=select.selectedIndex;refresh()}
  }
  const palette=choiceField(shelf,t('Palette','Paleta'),[t('Lagoon','Laguna'),t('Orchard','Huerto'),t('Twilight','Crepúsculo')],view.palette??0)
  palette.onchange=()=>{view.palette=palette.selectedIndex;results.querySelector('.calcBoard').dataset.palette=view.palette}
  const add=(kind,label)=>{
   const btn=button(shelf,'+ '+label,()=>{
    const y=Math.max(...view.board.map(b=>b.y+b.h))
    changeBoard([...view.board,{kind,x:0,y,w:kind==='note'?6:8,h:kind==='note'?3:5,text:''}])
    const tile=results.querySelector('.boardTile:last-child')
    tile?.scrollIntoView({block:'nearest'})
    tile?.querySelector('textarea')?.focus()
   })
   btn.disabled=view.board.length>=18
   return btn
  }
  for(const [kind,label] of Object.entries(visuals))add(kind,label)
  add('note',t('Text','Texto'))
  add('table',t('Table','Tabla'))
  const map=add('map',t('Coordinate map','Mapa de coordenadas'))
  if(lat<0||lon<0){
   map.disabled=true
   map.textContent=t('Map needs Latitude and Longitude','El mapa requiere Latitud y Longitud')
  }
  const defaults=boardLayout(view.layout)
  for(const b of defaults)if(!view.board.some(a=>a.kind===b.kind)){
   add(b.kind,b.kind[0]==='k'?t('Indicator ','Indicador ')+(+b.kind[1]+1):headers[view.dims[+b.kind.at(-1)]])
  }
  button(shelf,t('Undo layout','Deshacer diseño'),()=>{view.board=history.pop();refresh()}).disabled=!history.length
  button(shelf,t('Tidy up','Ordenar'),()=>{
   const next=[]
   for(const b of [...view.board].sort((a,b)=>a.y-b.y||a.x-b.x)){
    let x=0,y=0
    while(next.some(a=>a.x<x+b.w&&x<a.x+a.w&&a.y<y+b.h&&y<a.y+a.h)){
     if(++x+b.w>12){x=0;y++}
    }
    next.push({...b,x,y})
   }
   changeBoard(next)
  })
  node('small',shelf,t('Drag a title or corner. Keyboard: arrows move, Shift + arrows resize.','Arrastra un título o esquina. Usa flechas para mover y Mayús + flechas para cambiar el tamaño.'))
 }
 const visuals={
  heat:t('Heatmap','Mapa de calor'),flow:t('Waterfall','Cascada'),
  funnel:t('Funnel','Embudo'),forecast:t('Forecast','Pronóstico')
 }
 function visualTile(tile,kind,info,cache){
  const block=node('div',tile,'','vizBody')
  const [a,b]=view.dims
  const period=view.period??a
  const axis=kind==='forecast'?period:a
  const heading=node('strong',block,visuals[kind]+' · '+headers[axis]+(kind==='heat'?' × '+headers[b]:''))
  const hint=msg=>node('small',block,msg)
  const get=(i,j)=>cache[i+':'+j]??=info.breakdown(i,j)
  if(!info.selected.length)return
  if(kind==='heat'){
   const cells=get(a,b)
   const cols=[...new Set(info.selected.map(i=>data[i][b]))]
   const rows=[...cells.keys()]
   const matrix=node('table',block,'','heatGrid')
   const head=node('tr',matrix)
   node('th',head,headers[a])
   for(const key of cols.slice(0,20))node('th',head,shown(key))
   let max=0
   for(const entries of cells.values())for(const v of entries.values())max=Math.max(max,Math.abs(v||0))
   for(const key of rows.slice(0,40)){
    const tr=node('tr',matrix)
    node('th',tr,shown(key))
    for(const col of cols.slice(0,20)){
     const v=cells.get(key).get(col),td=node('td',tr)
     if(v==null){td.textContent='—';continue}
     const pick=button(td,fmt(v),()=>{
      const filters=view.filters.filter(f=>f.i!==a&&f.i!==b)
      if(filters.length>14){status.textContent=t('Remove a filter first.','Primero quita un filtro.');return}
      remember();view.filters=[...filters,{i:a,value:key},{i:b,value:col}];refresh()
     })
     pick.title=shown(key)+' · '+shown(col)
     const strength=max?Math.abs(v)/max:0
     pick.style.background='color-mix(in srgb, '+(v<0?'#a63729':'var(--tone)')+' '+(9+91*strength)+'%, white)'
     pick.style.color=strength>.58?'white':'#172739'
    }
   }
   hint(t('Click a cell to select both groups.','Pulsa una celda para seleccionar ambos grupos.')+' '+Math.min(40,rows.length)+' / '+rows.length+' × '+Math.min(20,cols.length)+' / '+cols.length)
   return
  }
  const series=Array.from(get(axis),([key,map])=>[key,map.get(null)])
  if(kind==='forecast'){
   const dates=/^(date|fecha|month|mes)$/.test(names[axis])&&series.some(([x])=>typeof x==='string'||x>366)
   const fit=axis===view.measure?null:nextPeriod(series,dates)
   if(!fit)return hint(t('Choose a separate period field in Design dashboard. Use at least three evenly spaced numbers or monthly dates, with one result per period.','Elige otro campo de período en Diseñar panel. Usa al menos tres números a intervalos iguales o fechas mensuales, con un resultado por período.'))
   node('div',block,fit.label+'   ≈   '+fmt(fit.estimate),'estimate')
   hint(t('Linear estimate from ','Estimación lineal a partir de ')+fit.points.length+t(' periods. No seasonality.',' períodos. Sin estacionalidad.')+(Number.isFinite(fit.r2)?'   R² '+fmt(fit.r2):''))
   const points=[...fit.points.slice(-24),[fit.label,fit.estimate]]
   const max=Math.max(...points.map(p=>Math.abs(p[1])))||1
   const mixed=points.some(p=>p[1]<0)
   const plot=node('div',block,'','forecastPlot')
   if(!mixed)plot.style.background='linear-gradient(transparent 99%,#bbcbca 100%)'
   for(const [label,v] of points){
    const col=node('div',plot)
    col.ariaLabel=col.title=label+' · '+fmt(v);col.tabIndex=0;col.setAttribute('role','img')
    const bar=node('i',col)
    bar.style.height=Math.abs(v)/max*(mixed?49:95)+'%'
    bar.style.bottom=!mixed?'0':v>=0?'50%':50+v/max*49+'%'
   }
   if(fit.r2!=null&&fit.r2<0.5)hint(t('The line explains less than half the historical variation. Treat the estimate cautiously.','La recta explica menos de la mitad de la variación histórica. Interpreta la estimación con cautela.'))
   hint(points[0][0]+' → '+fit.label+t(' · Striped bar is the estimate.',' · La barra rayada es la estimación.'))
   return
  }
  const waterfall=kind==='flow'
  if(waterfall&&!['sum','count'].includes(view.op))return hint(t('Choose Sum or Count filled for additive steps.','Elige Suma o Contar con datos para sumar los pasos.'))
  if(series.some(([,v])=>!Number.isFinite(v)||!waterfall&&v<0))return hint(t('Each group needs a value. Funnels require nonnegative values.','Cada grupo necesita un valor. Los embudos requieren valores no negativos.'))
  if(series.length>100)return hint(t('Filter to 100 groups or fewer.','Filtra hasta tener 100 grupos o menos.'))
  hint(waterfall?t('Running total in source order','Total acumulado en orden de origen'):t('Ranked by size, not conversion rates','Ordenado por tamaño, sin tasas de conversión'))
  if(!waterfall)series.sort((a,b)=>b[1]-a[1])
  let total=0
  const steps=series.map(([key,v])=>{
   const start=waterfall?total:0
   total=start+v
   return {key,v,start,end:total}
  })
  if(waterfall)steps.push({v:total,start:0,end:total,last:true})
  const lo=Math.min(0,...steps.map(s=>s.end)),hi=Math.max(0,...steps.map(s=>s.end)),scale=hi-lo||1
  for(const s of steps){
   const row=button(block,'',()=>toggleFilter(a,s.key),'vizStep')
   row.disabled=!!s.last
   node('span',row,s.last?t('Total','Total'):shown(s.key))
   const bar=node('i',node('div',row))
   const width=Math.abs(s.v)/scale*100
   bar.style.width=width+'%'
   bar.style.left=(waterfall?(Math.min(s.start,s.end)-lo)/scale*100:(100-width)/2)+'%'
   if(s.v<0)bar.style.background='#ad4835'
   if(s.last)bar.style.background='#20344b'
   node('b',row,fmt(s.v))
  }
 }

 function drawBoard(cards,charts,info){
  const cache={}
  const tiles=[...cards.children,...charts.children]
  const board=node('div',results,'','calcBoard')
  board.dataset.palette=view.palette??0
  board.classList.toggle('editing',designing)
  const position=(el,b)=>{
   el.style.gridColumn=(b.x+1)+' / span '+b.w
   el.style.gridRow=(b.y+1)+' / span '+b.h
   el.style.order=b.y*12+b.x
  }
  view.board.forEach((b,i)=>{
   const tile=node('div',board,'','boardTile '+b.kind)
   position(tile,b)
   const chart=b.kind.startsWith('chart')
   const k=+b.kind.at(-1)
   const title=visuals[b.kind]|| (chart?headers[view.dims[k]]:b.kind==='note'?t('Text','Texto'):b.kind==='table'?t('Records','Registros'):b.kind==='map'?t('Coordinates','Coordenadas'):tiles[k].firstChild.textContent)
   const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
   function move(dx,dy,size){
    return arrangeBoard(view.board,i,size?{w:clamp(b.w+dx,2,12-b.x),h:clamp(b.h+dy,2,12)}:{x:clamp(b.x+dx,0,12-b.w),y:clamp(b.y+dy,0,120-b.h)})
   }
   function handle(el,size){
    el.onkeydown=e=>{
     if(!e.key.startsWith('Arrow'))return
     e.preventDefault();e.stopPropagation()
     changeBoard(move(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'),size||e.shiftKey))
     boardFocus(i,size)
    }
    el.onpointerdown=e=>{
     if(e.button!==0||matchMedia('(max-width:780px)').matches)return
     el.setPointerCapture(e.pointerId)
     const start=e.clientY-dialog.scrollTop
     let next=view.board
     el.onpointermove=ev=>{
      const dx=Math.round((ev.clientX-e.clientX)*12/(board.clientWidth+12))
      const dy=Math.round((ev.clientY-dialog.scrollTop-start)/64)
      next=move(dx,dy,size)
      next.forEach((a,j)=>position(board.children[j],a))
     }
     el.onlostpointercapture=ev=>{
      el.onpointermove=el.onlostpointercapture=null
      if(next!==view.board)changeBoard(next)
     }
     el.onpointercancel=()=>{next=view.board;view.board.forEach((a,j)=>position(board.children[j],a))}
    }
   }
   if(designing){
    const strip=node('div',tile,'','tileStrip')
    handle(button(strip,'⠿  '+title,()=>{},'tileMove'),false)
    button(strip,'×',()=>changeBoard(view.board.filter((_,j)=>j!==i))).disabled=view.board.length===1
    strip.lastChild.ariaLabel=t('Remove ','Quitar ')+title
    const resize=button(tile,'◢',()=>{},'tileResize')
    resize.ariaLabel=t('Resize ','Cambiar tamaño de ')+title
    handle(resize,true)
   }
   if(visuals[b.kind])visualTile(tile,b.kind,info,cache)
   else if(chart||b.kind.startsWith('k')){
    const child=tiles[chart?4+k:k]
    if(chart){child.firstChild.draggable=false;child.firstChild.removeAttribute('title');child.firstChild.style.cursor='default'}
    child.classList.add(chart?'tilePlot':'tileNumber')
    tile.append(child)
   }else if(b.kind==='note'){
    if(designing){
     const input=node('textarea',tile,'')
     input.ariaLabel=t('Dashboard text','Texto del panel')
     input.placeholder=t('What should readers notice?','¿Qué deben observar los lectores?')
     input.value=b.text;input.maxLength=1500
     input.oninput=()=>{b.text=input.value}
    }
    const copy=node('div',tile,b.text,'tileCopy')
    if(designing)tile.querySelector('textarea').addEventListener('input',()=>{copy.textContent=b.text})
   }else if(b.kind==='table'){
    const wrap=node('div',tile,'','tileData')
    const table=node('table',wrap)
    const cols=[...new Set([...view.dims,view.measure,...headers.keys()])].slice(0,20)
    const head=node('tr',table)
    for(const j of cols)node('th',head,headers[j])
    for(const id of info.selected.slice(0,100)){
     const row=node('tr',table)
     for(const j of cols)node('td',row,shown(data[id][j]))
    }
    node('small',wrap,Math.min(100,info.selected.length)+' / '+info.selected.length)
   }else{
    const plot=node('div',tile,'','tileMap')
    const points=info.selected.filter(id=>Number.isFinite(data[id][lat])&&Math.abs(data[id][lat])<=90&&Number.isFinite(data[id][lon])&&Math.abs(data[id][lon])<=180)
    for(const id of points.slice(0,500)){
     const row=data[id],dim=view.dims[0]
     const dot=button(plot,'',()=>toggleFilter(dim,row[dim]))
     dot.style.left=(row[lon]+180)/3.6+'%'
     dot.style.top=(90-row[lat])/1.8+'%'
     dot.ariaLabel=dot.title=shown(row[dim])+' · '+row[lat]+', '+row[lon]
    }
    node('small',tile,t('Latitude × longitude','Latitud × longitud')+' · '+Math.min(500,points.length)+' / '+info.selected.length)
   }
  })
  cards.remove();charts.remove()
 }
 function boardFocus(i,size){
  results.querySelectorAll('.boardTile')[i]?.querySelector(size?'.tileResize':'.tileMove')?.focus()
 }

 const quick=node('div',content,'','biTop biQuick')
 button(toolsBar,t('Swap charts','Intercambiar gráficos'),swap)
 const present=button(toolsBar,'',()=>{
  const on=dialog.classList.toggle('biPresent')
  $('#heading').textContent=on?(viewName.value.trim()||origin):title
  present.textContent=on?t('Back to editing','Volver a editar'):t('Present','Presentar')
  dialog.scrollTop=0
 })
 present.className='boardShow'
 present.textContent=t('Present','Presentar')
 const columnPicker=choiceField(slicers,t('Filter','Filtrar'),headers,view.dims[0])
 const search=field(slicers,t('Find a value','Buscar un valor'))
 const options=choiceField(slicers,t('Value','Valor'),[])
 const blank=t('(blank)','(vacío)')
 const shown=v=>v===''?blank:String(v)
 let choices=[]
 function find(){
  const i=columnPicker.selectedIndex,q=search.value.toLowerCase()
  choices=[...new Set(data.slice(1).map(row=>row[i]))].filter(v=>shown(v).toLowerCase().includes(q))
  options.replaceChildren()
  for(const [j,v] of choices.slice(0,500).entries())options.add(new Option(shown(v),j))
  count.textContent=choices.length>500?'500 / '+choices.length:String(choices.length)
 }
 const count=node('span',slicers,'')
 search.oninput=find;columnPicker.onchange=()=>{search.value='';find()};find()
 button(slicers,t('Add filter','Añadir filtro'),()=>{
  if(options.selectedIndex>=0)toggleFilter(columnPicker.selectedIndex,choices[options.selectedIndex],true)
 })
 const past=[]
 function remember(){
  past.push(view.filters.slice())
  if(past.length>30)past.shift()
 }
 const undoFilter=button(quick,t('Undo filter','Deshacer filtro'),()=>{view.filters=past.pop();refresh()})
 const clearFilters=button(quick,t('Clear filters','Borrar filtros'),()=>{remember();view.filters=[];refresh()})
 const chips=node('div',content,'','biChips')
 let baseline=view.baseline??null
 const pin=button(quick,'',()=>{
  baseline=baseline?null:structuredClone(view.filters)
  view.baseline=baseline;refresh()
 })
 const results=node('div',content,'','biResults')
 const num=new Intl.NumberFormat(es?'es-MX':'en-US',{maximumFractionDigits:4})
 const pct=new Intl.NumberFormat(es?'es-MX':'en-US',{style:'percent',maximumFractionDigits:2})
 const fmt=v=>v==null?'—':(view.op==='ratio'?pct:num).format(v)
 function toggleFilter(i,value,add=false){
  const match=f=>f.i===i&&f.value===value
  if(view.filters.some(match)){
   if(!add){remember();view.filters=view.filters.filter(f=>!match(f))}
  }else if(view.filters.length<16){remember();view.filters.push({i,value})}
  else{status.textContent=t('Up to 16 filter values.','Hasta 16 valores de filtro.');return}
  refresh()
 }
 axes.forEach((axis,i)=>axis.onchange=()=>{
  if(axis.selectedIndex===view.dims[1-i])axes[1-i].selectedIndex=view.dims[i]
  view.dims=axes.map(s=>s.selectedIndex);refresh()
 })
 metric.onchange=op.onchange=divisor.onchange=shift.onchange=()=>{
  view.measure=metric.selectedIndex;view.op=aggregations[op.selectedIndex];view.denominator=divisor.selectedIndex
  view.shift=Math.max(-10000,Math.min(10000,shift.valueAsNumber||0));shift.value=view.shift
  refresh()
 }
 function refresh(){
  status.textContent='';results.replaceChildren();chips.replaceChildren()
  boardTools()
  undoFilter.hidden=!past.length;clearFilters.hidden=!view.filters.length
  pin.textContent=baseline?t('Remove baseline','Quitar referencia'):t('Pin baseline','Fijar referencia')
  divisor.parentElement.hidden=view.op!=='ratio'
  const filters=view.filters.map(f=>headers[f.i]+' = '+shown(f.value))
  view.filters.forEach((f,j)=>button(chips,filters[j]+' ×',()=>toggleFilter(f.i,f.value)))
  node('small',chips,t('Click a bar to filter the other chart. Click again to remove it.','Pulsa una barra para filtrar el otro gráfico. Vuelve a pulsarla para quitar el filtro.'))
  let info,previous
  try{info=insights(data,view);if(baseline)previous=insights(data,{...view,filters:baseline})}catch(e){results.textContent=e.message;return}
  const {selected,value,base,projected,groups,flags,bounds,included}=info
  summary.textContent=(view.op==='count'&&included===selected.length?t('Rows','Filas'):namesOp[op.selectedIndex]+' · '+headers[view.measure]+(view.op==='ratio'?' / '+headers[view.denominator]:''))+'  ·  '+selected.length+' / '+(data.length-1)+' '+t('rows','filas')
  if(!selected.length)node('p',results,t('No rows match. Remove a filter or clear them all.','No hay filas que coincidan. Quita un filtro o bórralos todos.'),'biEmpty')
  const cards=node('div',results,'','biCards')
  const caption=namesOp[op.selectedIndex]+' · '+headers[view.measure]+(view.op==='ratio'?' / '+headers[view.denominator]:'')
  const extra=view.shift?[t('Scenario','Escenario')+' '+view.shift+'%',fmt(projected)]:
   previous?[t('Change from baseline','Cambio desde la referencia'),fmt(previous.value==null||value==null?null:value-previous.value)]:
   [t('Share of rows','Porcentaje de filas'),pct.format(selected.length/(data.length-1))]
  for(const [title,v] of [[caption,fmt(value)],[t('All records','Todos los registros'),fmt(base)],[t('Values used / rows selected','Valores usados / filas seleccionadas'),included+' / '+selected.length],extra]){
   const card=node('div',cards,title)
   node('strong',card,v)
  }
  if(view.shift)node('small',results,t('Scenario applies the percentage change to the selected result only. Source cells stay unchanged.','El escenario aplica el cambio porcentual solo al resultado seleccionado. No cambia las celdas de origen.'))
  const charts=node('div',results,'','biCharts')
  charts.dataset.layout=view.layout??0
  groups.forEach((group,j)=>{
   const dim=view.dims[j],host=node('div',charts,'','biChart')
   const grip=node('strong',host,headers[dim]+' · '+group.length)
   grip.draggable=true
   grip.title=t('Drag to swap charts','Arrastra para intercambiar gráficos')
   grip.ondragstart=e=>{charts.dataset.drag=j;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',headers[dim])}
   grip.ondragend=()=>delete charts.dataset.drag
   host.ondragover=e=>{if(charts.dataset.drag===String(1-j))e.preventDefault()}
   host.ondrop=e=>{e.preventDefault();if(charts.dataset.drag===String(1-j))swap()}
   const max=group.reduce((a,row)=>Math.max(a,Math.abs(row.value||0)),0)||1
   const list=node('div',host)
   function more(offset){
    for(const item of group.slice(offset,offset+25)){
     const bar=button(list,'',()=>toggleFilter(dim,item.key),'biBar')
     bar.setAttribute('aria-pressed',view.filters.some(f=>f.i===dim&&f.value===item.key))
     node('span',bar,shown(item.key)).title=shown(item.key)
     const track=node('i',bar)
     const fill=node('i',track)
     fill.style.width=100*Math.abs(item.value||0)/max+'%'
     if(item.value<0)fill.className='negative'
     node('b',bar,fmt(item.value))
    }
    if(group.length>offset+25){
     const next=button(list,t('More groups','Más grupos'),()=>{next.remove();more(offset+25)})
    }
   }
   more(0)
  })
  if(view.board)drawBoard(cards,charts,info)
  let comparison=[]
  if(baseline){
   const delta=previous.value==null||value==null?null:value-previous.value
   const baseLabel=baseline.map(f=>headers[f.i]+' = '+shown(f.value)).join(' · ')||t('All records','Todos los registros')
   const card=node('div',results,'','biCompare')
   node('strong',card,t('Baseline','Referencia')+' · '+baseLabel+' · '+fmt(previous.value)+' → '+fmt(value)+'   Δ '+fmt(delta))
   node('small',card,t('Largest changes first. Each group uses the same calculation for both selections.','Los mayores cambios aparecen primero. Cada grupo usa el mismo cálculo en ambas selecciones.'))
   const diffs=compareSelections(info,previous,view,baseline)
   const head=[headers[view.dims[0]],t('Baseline','Referencia'),t('Selection','Selección'),'Δ']
   analysisTable(card,[head,...diffs.slice(0,40).map(([k,...values])=>[shown(k),...values.map(fmt)])])
   if(diffs.length>40)node('small',card,t('Top 40 shown. Export the report for every group.','Se muestran 40. Exporta el informe para ver todos los grupos.'))
   comparison=[[],[t('Baseline','Referencia'),baseLabel,previous.value??'',delta??''],head,...diffs.map(row=>row.map(v=>v??''))]
  }
  const tools=node('div',results,'','biTop')
  node('strong',tools,t('Source rows','Filas de origen')+' · '+selected.length+' / '+(data.length-1))
  let onlyFlags=false,page=0
  if(bounds){
   const mark=button(tools,t('Outliers','Atípicos')+' · '+flags.size,()=>{
    onlyFlags=!onlyFlags;mark.setAttribute('aria-pressed',onlyFlags);page=0;records()
   })
   mark.disabled=!flags.size
   node('small',tools,t('1.5 × IQR · outside','1,5 × RIC · fuera de')+' '+fmt(bounds[0])+' … '+fmt(bounds[1]))
  }
  button(tools,t('Report to new sheet','Informe en hoja nueva'),()=>{
   const rows=[[title,origin],[t('Measure','Medida'),caption],[t('Selection','Selección'),value??''],[t('All records','Todos los registros'),base??''],[t('Scenario Δ %','Escenario Δ %'),view.shift,projected??''],[t('Included','Incluidos'),included,selected.length],...filters.map(f=>[t('Filter','Filtro'),f])]
   for(const line of comparison)rows.push(line)
   for(const [j,group] of groups.entries()){
    rows.push([], [headers[view.dims[j]],caption,t('Included','Incluidos')])
    for(const g of group)if(!view.filters.some(f=>f.i===view.dims[j])||view.filters.some(f=>f.i===view.dims[j]&&f.value===g.key))rows.push([g.key,g.value??'',g.n])
   }
   try{close();newRows(rows)}catch(e){problem(e)}
  })
  button(tools,t('Rows to new sheet','Filas en hoja nueva'),()=>{
   try{close();newRows([headers,...(onlyFlags?[...flags]:selected).map(i=>data[i])])}catch(e){problem(e)}
  })
  const source=node('div',results)
  function records(){
   source.replaceChildren()
   const ids=onlyFlags?[...flags]:selected
   const nav=node('div',source,'','biTop')
   button(nav,'←',()=>{page--;records()}).disabled=page===0
   node('span',nav,(page+1)+' / '+Math.max(1,Math.ceil(ids.length/20)))
   button(nav,'→',()=>{page++;records()}).disabled=(page+1)*20>=ids.length
   const table=node('table',node('div',source,'','pivotPreview'))
   const tr=node('tr',table)
   node('th',tr,t('Row','Fila'))
   const cols=[...new Set([view.measure,...view.dims,...(view.op==='ratio'?[view.denominator]:[]),...headers.map((_,i)=>i)])].slice(0,40)
   for(const j of cols)node('th',tr,headers[j])
   for(const i of ids.slice(page*20,page*20+20)){
    const row=node('tr',table)
    button(node('td',row),(flags.has(i)?'◆ ':'')+(top+i),()=>{close();select(l+view.measure,top+i)})
    for(const j of cols)node('td',row,shown(data[i][j]))
   }
  }
  records()
 }
 refresh()
}

function flowDialog(){
 const sources=sheets.flatMap((s,sheet)=>Object.keys(s.tables).map(table=>({sheet,table})))
 const title=t('Relationship canvas','Lienzo de relaciones')
 if(!sources.length&&!sheet().flow)return modal(title,t('Select a range with headings, then use Data → Table name → Define. Create at least two tables in this workbook.','Selecciona un rango con encabezados y usa Datos → Nombre de tabla → Definir. Crea al menos dos tablas en este libro.'))
 modal(title)
 dialog.classList.add('flowStudio')
 const place=(n,i)=>({...n,x:24+i%3*320,y:26+Math.floor(i/3)*320})
 let flow=structuredClone(sheet().flow||{nodes:sources.slice(0,3).map(place),edges:[]})
 const history=[],cache=new Map()
 const label=n=>(sheets[n.sheet]?.name||'?')+' · '+n.table
 const toolbar=node('div',content,'','flowTools')
 const hint=node('div',content,'','flowHint')
 hint.setAttribute('role','status')
 const viewport=node('div',content,'','flowView')
 const stage=node('div',viewport,'','flowStage')
 const details=node('div',content,'','flowDetails')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('aria-hidden','true')
 let pins=[],start=null
 function read(n){
  const s=sheets[n.sheet]
  if(!s||!Object.hasOwn(s.tables,n.table))throw Error('#REF!')
  const id=n.sheet+':'+n.table
  if(!cache.has(id))cache.set(id,matrix(s.grid,s.tables[n.table]))
  return cache.get(id)
 }
 function change(fn){
  const next=structuredClone(flow)
  fn(next)
  try{flowSpec(next)}catch{
   hint.textContent=t('Use one incoming link per table and avoid loops.','Usa una entrada por tabla y evita ciclos.')
   return
  }
  history.push(flow);if(history.length>32)history.shift()
  flow=next;render()
 }
 function wire(out,input){
  change(f=>f.edges.push({from:out.index,key:out.key,to:input.index,target:input.key,mode:'left',fold:false}))
 }
 function choose(pin){
  if(!start||start.side===pin.side){
   start=pin
   for(const p of pins)p.el.setAttribute('aria-pressed',p===start)
   hint.textContent=label(flow.nodes[pin.index])+' · '+pin.key+' → '+t('Choose a column on the opposite side of another table.','Elige una columna en el lado opuesto de otra tabla.')
  }else{
   const a=start;start=null
   pins.forEach(p=>p.el.removeAttribute('aria-pressed'))
   if(a.side==='out')wire(a,pin);else wire(pin,a)
  }
 }
 function center(pin){
  const rect=pin.el.getBoundingClientRect(),base=stage.getBoundingClientRect()
  const list=pin.el.closest('.flowFields').getBoundingClientRect()
  return [rect.left-base.left+rect.width/2,Math.max(list.top,Math.min(list.bottom,rect.top+rect.height/2))-base.top]
 }
 function paint(ghost){
  svg.replaceChildren()
  function line([x,y],[u,v],color){
   const path=document.createElementNS(svg.namespaceURI,'path')
   const bend=Math.max(50,Math.abs(u-x)*.48)
   path.setAttribute('d','M '+x+' '+y+' C '+(x+bend)+' '+y+' '+(u-bend)+' '+v+' '+u+' '+v)
   path.setAttribute('stroke',color);svg.append(path)
  }
  for(const e of flow.edges){
   const a=pins.find(p=>p.index===e.from&&p.side==='out'&&p.key===e.key)
   const b=pins.find(p=>p.index===e.to&&p.side==='in'&&p.key===e.target)
   if(a&&b)line(center(a),center(b),e.mode==='left'?'#62e7c8':'#d3b3ff')
  }
  if(ghost&&start){
   const a=center(start)
   line(...(start.side==='out'?[a,ghost]:[ghost,a]),'#ffd486')
  }
 }
 function port(row,index,key,side){
  const pin={index,key,side}
  const el=pin.el=button(row,'',()=>choose(pin),'flowPort '+side)
  pins.push(pin)
  el.title=el.ariaLabel=(side==='out'?t('From ','Desde '):t('To ','Hasta '))+flow.nodes[index].table+' · '+key
  el.onpointerdown=e=>{
   if(e.button!==0)return
   el.setPointerCapture(e.pointerId)
   let drag=false
   el.onpointermove=ev=>{
    if(!drag&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<5)return
    drag=true;start=pin
    const r=stage.getBoundingClientRect()
    paint([ev.clientX-r.left,ev.clientY-r.top])
   }
   el.onpointerup=el.onpointercancel=ev=>{
    el.onpointermove=el.onpointerup=el.onpointercancel=null
    if(!drag)return
    el.onclick=null
    setTimeout(()=>{el.onclick=()=>choose(pin)},0)
    const target=pins.find(p=>p.el===document.elementFromPoint(ev.clientX,ev.clientY))
    start=null;paint()
    if(ev.type==='pointerup'&&target&&pin.side!==target.side)wire(...(side==='out'?[pin,target]:[target,pin]))
   }
  }
 }
 function render(){
  start=null;pins=[]
  toolbar.replaceChildren();stage.replaceChildren(svg);details.replaceChildren()
  hint.textContent=t('Drag from a right dot to a left dot, or click the two dots. Drag table titles to arrange.','Arrastra de un punto derecho a uno izquierdo o pulsa los dos puntos. Arrastra los títulos para ordenar.')
  const remaining=sources.filter(s=>!flow.nodes.some(n=>n.sheet===s.sheet&&n.table===s.table))
  if(remaining.length&&flow.nodes.length<12){
   const pick=choiceField(toolbar,t('Table','Tabla'),remaining.map(label))
   button(toolbar,t('Add table','Añadir tabla'),()=>change(f=>f.nodes.push(place(remaining[pick.selectedIndex],f.nodes.length))))
  }
  button(toolbar,t('Arrange','Ordenar'),()=>change(f=>{f.nodes=f.nodes.map(place)}))
  button(toolbar,t('Undo link or move','Deshacer enlace o movimiento'),()=>{flow=history.pop();render()}).disabled=!history.length
  button(toolbar,sheet().flow?t('Update model','Actualizar modelo'):t('Save model','Guardar modelo'),()=>{close();apply([],new Map(),{flow})},'primary')
  if(sheet().flow)button(toolbar,t('Forget model','Olvidar modelo'),()=>{close();apply([],new Map(),{flow:null})})
  stage.style.width=Math.max(960,...flow.nodes.map(n=>n.x+270))+'px'
  stage.style.height=Math.max(340,...flow.nodes.map(n=>n.y+315))+'px'
  flow.nodes.forEach((n,index)=>{
   const card=node('div',stage,'','flowNode')
   card.style.left=n.x+'px';card.style.top=n.y+'px'
   const top=node('div',card)
   const grip=button(top,label(n),()=>{},'flowGrip')
   grip.title=label(n)
   const move=(x,y)=>change(f=>Object.assign(f.nodes[index],{x,y}))
   const clamp=x=>Math.max(0,Math.min(5000,Math.round(x)))
   grip.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    move(clamp(n.x+16*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))),clamp(n.y+16*((e.key==='ArrowDown')-(e.key==='ArrowUp'))))
    stage.querySelectorAll('.flowGrip')[index].focus()
   }
   grip.onpointerdown=e=>{
    if(e.button!==0)return
    grip.setPointerCapture(e.pointerId)
    let x=n.x,y=n.y
    grip.onpointermove=ev=>{
     x=clamp(n.x+ev.clientX-e.clientX);y=clamp(n.y+ev.clientY-e.clientY)
     card.style.left=x+'px';card.style.top=y+'px';paint()
    }
    grip.onpointerup=grip.onpointercancel=ev=>{
     grip.onpointermove=grip.onpointerup=grip.onpointercancel=null
     if(ev.type==='pointercancel')render()
     else if(x!==n.x||y!==n.y)move(x,y)
    }
   }
   const remove=button(top,'×',()=>change(f=>{
    f.nodes.splice(index,1)
    f.edges=f.edges.filter(e=>e.from!==index&&e.to!==index)
    for(const e of f.edges){if(e.from>index)e.from--;if(e.to>index)e.to--}
   }))
   remove.disabled=flow.nodes.length===1;remove.ariaLabel=t('Remove ','Quitar ')+label(n)
   let data
   try{data=read(n)}catch{node('p',card,t('Table unavailable','Tabla no disponible'));return}
   node('small',card,(data.length-1)+t(' rows',' filas'))
   const fields=node('div',card,'','flowFields')
   fields.onscroll=()=>paint()
   for(const key of data[0].map(String)){
    const row=node('div',fields)
    port(row,index,key,'in');node('span',row,key).title=key;port(row,index,key,'out')
   }
  })
  for(const p of pins)p.el.classList.toggle('linked',flow.edges.some(e=>p.side==='out'?e.from===p.index&&e.key===p.key:e.to===p.index&&e.target===p.key))
  paint()
  const suggestions=node('div',details,'','flowTools')
  const lookup=new Map()
  for(const p of pins)if(p.side==='in'){
   const key=p.key.trim().toLowerCase()
   if(!lookup.has(key))lookup.set(key,[])
   lookup.get(key).push(p)
  }
  let count=0
  for(const p of pins){
   if(p.side!=='out'||count>=5)continue
   for(const q of lookup.get(p.key.trim().toLowerCase())||[]){
    if(p.index===q.index||count>=5||flow.edges.some(e=>e.to===q.index))continue
    if(q.index<p.index&&!flow.edges.some(e=>e.to===p.index))continue
    try{flowSpec({...flow,edges:[...flow.edges,{from:p.index,to:q.index,key:p.key,target:q.key,mode:'left',fold:false}]})}catch{continue}
    if(!count++)node('strong',suggestions,t('Same heading','Mismo encabezado'))
    button(suggestions,flow.nodes[p.index].table+' → '+flow.nodes[q.index].table+' · '+p.key,()=>wire(p,q))
   }
  }
  if(!count)suggestions.remove()
  let result,error
  try{result=runFlow(flow,read)}catch(e){error=e.message}
  for(const [i,e] of flow.edges.entries()){
   const row=node('div',details,'','flowEdge')
   node('strong',row,flow.nodes[e.from].table+'.'+e.key+' → '+flow.nodes[e.to].table+'.'+e.target)
   const keep=choiceField(row,t('Keep','Conservar'),[t('All incoming rows','Todas las filas entrantes'),t('Matches only','Solo coincidencias')],Number(e.mode==='inner'))
   keep.onchange=()=>change(f=>{f.edges[i].mode=keep.selectedIndex?'inner':'left'})
   const fold=button(row,t('Ignore case and outer spaces','Ignorar mayúsculas y espacios externos'),()=>change(f=>{f.edges[i].fold=!e.fold}))
   fold.setAttribute('aria-pressed',e.fold)
   button(row,t('Disconnect','Desconectar'),()=>change(f=>f.edges.splice(i,1)))
   const c=result?.checks.find(c=>c.edge===e)
   if(c){
    const cardinality=c.profiles.map(p=>p.duplicates?t('many','varios'):'1').join(' → ')
    const msg=cardinality+'   ·   '+c.input+' → '+c.output+t(' rows · No match ',' filas · Sin pareja ')+c.missing+t(' · Multiple matches ',' · Varias parejas ')+c.multiple
    node('span',row,msg+(c.multiple?t(' · Check repeated totals',' · Revisa los totales repetidos'):''),c.multiple||c.missing?'flowWarn':'')
   }
  }
  if(error){
   node('p',details,error==='#DISCONNECTED!'?t('Connect all tables to preview the result. Remove unused tables.','Conecta todas las tablas para ver el resultado. Quita las que no uses.'):error==='#LIMIT!'?t('The result exceeds 100,000 cells or the column limit.','El resultado supera 100 000 celdas o el límite de columnas.'):t('Check missing tables and changed or duplicate headings.','Revisa tablas ausentes y encabezados modificados o duplicados.'))
   return
  }
  const actions=node('div',details,'','flowTools')
  node('strong',actions,t('Preview','Vista previa')+' · '+(result.rows.length-1)+t(' rows',' filas'))
  reportButton(actions,result.rows)
  if(result.rows.length>1)button(actions,t('New sheet and interactive report','Hoja nueva e informe interactivo'),()=>{
   try{close();newRows(result.rows);select(result.rows[0].length,result.rows.length,true);reportStudio()}catch(e){problem(e)}
  })
  analysisTable(details,result.rows)
 }
 render()
}


function reportOutput({report,output}){
 if(output==='CSV'){
  const copy=new Grid()
  report.forEach((row,j)=>row.forEach((v,i)=>copy.set(column(i+1)+(j+1),typeof v==='string'&&v?"'"+v:String(v))))
  download(title.value+'.csv',new Blob([csvOut(copy)]))
  return
 }
 if(dialog.open)close()
 newRows(report)
 if(output==='DASHBOARD'){select(report[0].length,report.length,true);reportStudio()}
}
function visualDialog(){
 modal('Penko Script Visual')
 dialog.classList.add('visualStudio')
 const tables=Object.keys(sheet().tables)
 const chosen=x!==anchor[0]||y!==anchor[1]
 let plan={steps:[],output:'SHEET',...(tables.length&&!chosen?{table:tables[0]}:{range:range()})}
 let loaded=false
 try{plan=readReport(script||'');loaded=true}catch{}
 const titles=[t('Trim spaces','Quitar espacios'),t('Uppercase','Mayúsculas'),t('Lowercase','Minúsculas'),t('Keep filled','Solo con datos'),t('Filter','Filtrar'),t('Calculate','Calcular'),t('Keep first per value','Primero por valor'),t('Sort ascending','Orden ascendente'),t('Sort descending','Orden descendente'),t('If / otherwise','Si / si no')]
 const outputs=['SHEET','DASHBOARD','CSV']
 const outputLabels=[t('New sheet','Hoja nueva'),t('Dashboard','Panel de indicadores'),'CSV']
 const header=node('div',content,'','flowTools')
 const pick=choiceField(header,t('Add a step','Añadir un paso'),titles)
 const stack=node('div',content,'','visualStack')
 const side=node('div',content,'','visualSide')
 const code=node('pre',side)
 const actions=node('div',side,'','flowTools')
 const status=node('p',side)
 status.setAttribute('role','status')
 const sample=node('div',side)
 const versions=[]
 const add=button(header,t('Add step','Añadir paso'),()=>{
  const op=reportOps[pick.selectedIndex]
  const fields=available()
  const first=fields[0]||''
  const step={op,field:first}
  if(op==='BRANCH')Object.assign(step,{name:t('Status','Estado'),sign:'=',value:'',yes:t('Review','Revisar'),no:'OK'})
  if(op==='KEEP')Object.assign(step,{sign:'=',value:''})
  if(op==='CALC')Object.assign(step,{name:t('Result','Resultado'),field:fields[1]||first,sign:'-',other:fields[2]||first})
  edit(()=>plan.steps.push(step))
  stack.querySelectorAll('.visualStep')[plan.steps.length-1]?.scrollIntoView({block:'nearest'})
 })
 const undo=button(header,t('Undo step','Deshacer paso'),()=>{plan=versions.pop();render()})
 button(header,t('Start over','Empezar de nuevo'),()=>edit(()=>{plan={steps:[],output:'SHEET',...(tables.length&&!chosen?{table:tables[0]}:{range:range()})}}))
 let appendSteps=false
 const file=el('input');file.type='file';file.accept='.pks,.txt'
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return
  try{
   if(f.size>131068)throw Error()
   const parsed=readReport(await f.text())
   if(appendSteps){
    if(parsed.steps.length+plan.steps.length>32){status.textContent=t('Up to 32 steps per report.','Hasta 32 pasos por informe.');return}
    edit(()=>plan.steps.push(...parsed.steps))
   }else edit(()=>{plan=parsed})
  }catch{status.textContent=t('Choose a Penko Script REPORT program.','Elige un programa REPORT de Penko Script.')}
  file.value=''
 }
 button(header,t('Open .pks','Abrir .pks'),()=>{appendSteps=false;file.click()})
 button(header,t('Append steps','Añadir pasos de archivo'),()=>{appendSteps=true;file.click()}).title=t('Reuse the steps from another .pks file with this source and output.','Reutiliza los pasos de otro archivo .pks con este origen y salida.')
 if(loaded)node('small',header,t('From the script editor','Desde el editor de programas'))
 function edit(fn){
  versions.push(structuredClone(plan));if(versions.length>40)versions.shift()
  fn();render()
 }
 function available(end=plan.steps.length){
  let heads=[]
  try{
   const ref=plan.table?sheet().tables[plan.table]:plan.range
   const [l,a,r]=limits(ref)
   for(let i=l;i<=r;i++)heads.push(String(grid().show(column(i)+a)))
  }catch{}
  for(const step of plan.steps.slice(0,end))if(step.op==='CALC'||step.op==='BRANCH')heads.push(step.name)
  return heads
 }
 function selectValue(card,label,items,obj,key){
  const values=items.includes(obj[key])?items:[obj[key],...items]
  const sel=choiceField(card,label,values,values.indexOf(obj[key]))
  if(key==='field'||key==='other')sel.dataset.columns='1'
  sel.onchange=()=>edit(()=>{obj[key]=sel.dataset.columns?sel.selectedOptions[0].textContent:values[sel.selectedIndex]})
 }
 function textInput(card,label,obj,key){
  const box=field(node('label',card,label),label,obj[key])
  box.maxLength=500
  let first=true
  box.oninput=()=>{
   if(first){versions.push(structuredClone(plan));if(versions.length>40)versions.shift();undo.disabled=false;first=false}
   if(key==='name'){
    const old=obj.name
    const from=plan.steps.indexOf(obj)+1
    if(old&&!available(from-1).includes(old)){
     for(const step of plan.steps.slice(from)){
      if(step.field===old)step.field=box.value
      if(step.other===old)step.other=box.value
     }
     for(const row of [...stack.querySelectorAll('.visualStep')].slice(from)){
      for(const sel of row.querySelectorAll('select[data-columns]')){
       for(const option of sel.options)if(option.text===old)option.text=box.value
      }
     }
    }
   }
   obj[key]=box.value;preview()
  }
  box.onblur=()=>{first=true}
 }
 function render(){
  stack.replaceChildren();undo.disabled=!versions.length;add.disabled=plan.steps.length>=32
  const source=node('div',stack,'','visualSource')
  node('strong',source,t('Source','Origen')+' · '+sheet().name)
  const names=tables.slice()
  if(plan.table&&!names.includes(plan.table))names.push(plan.table)
  const src=choiceField(source,t('Read from','Leer de'),[t('Cell range','Rango de celdas'),...names],plan.table?names.indexOf(plan.table)+1:0)
  src.onchange=()=>edit(()=>{
   if(src.selectedIndex){plan.table=names[src.selectedIndex-1];delete plan.range}
   else{delete plan.table;plan.range=range()}
  })
  if(!plan.table){
   const ref=field(source,t('Range','Rango'),plan.range)
   ref.onchange=()=>edit(()=>{plan.range=ref.value.toUpperCase().trim()})
  }
  let dragging
  for(const [i,s] of plan.steps.entries()){
   const card=node('div',stack,'','visualStep')
   card.dataset.op=s.op
   const bar=node('div',card,'','visualHead')
   const grip=node('strong',bar,'⠿ '+(i+1)+'  '+titles[reportOps.indexOf(s.op)])
   grip.draggable=true
   grip.ondragstart=e=>{dragging=i;e.dataTransfer.setData('text/plain',String(i))}
   grip.ondragend=()=>{dragging=undefined}
   card.ondragover=e=>{if(dragging!=null)e.preventDefault()}
   card.ondrop=e=>{e.preventDefault();if(dragging!=null)edit(()=>plan.steps.splice(i,0,...plan.steps.splice(dragging,1)))}
   node('small',bar,'','stepCount')
   button(bar,'⧉',()=>edit(()=>{
    const copy=structuredClone(s)
    if(copy.name){
     const existing=available()
     let j=2
     while(existing.includes(copy.name))copy.name=s.name+' '+j++
    }
    plan.steps.splice(i+1,0,copy)
   })).disabled=plan.steps.length>=32
   bar.lastChild.ariaLabel=t('Duplicate step','Duplicar paso')
   const move=d=>edit(()=>plan.steps.splice(i+d,0,...plan.steps.splice(i,1)))
   button(bar,'↑',()=>move(-1)).disabled=i===0
   bar.lastChild.ariaLabel=t('Move up','Subir')
   button(bar,'↓',()=>move(1)).disabled=i===plan.steps.length-1
   bar.lastChild.ariaLabel=t('Move down','Bajar')
   button(bar,'×',()=>edit(()=>plan.steps.splice(i,1))).ariaLabel=t('Remove step','Quitar paso')
   const cols=available(i)
   selectValue(card,t('Column','Columna'),cols,s,'field')
   if(s.op==='KEEP'||s.op==='BRANCH'){
    selectValue(card,t('Compare','Comparar'),['=','<>','>','>=','<','<='],s,'sign')
    textInput(card,t('Value','Valor'),s,'value')
   }
   if(s.op==='BRANCH'){
    textInput(card,t('New heading','Nuevo encabezado'),s,'name')
    const paths=node('div',card,'','branchPaths')
    textInput(paths,t('If true','Si se cumple'),s,'yes')
    textInput(paths,t('Otherwise','Si no'),s,'no')
   }
   if(s.op==='CALC'){
    selectValue(card,t('Operation','Operación'),['+','-','*','/'],s,'sign')
    selectValue(card,t('Second column','Segunda columna'),cols,s,'other')
    textInput(card,t('New heading','Nuevo encabezado'),s,'name')
   }
  }
  const end=node('div',stack,'','visualEnd')
  node('strong',end,t('Output','Salida'))
  const dest=choiceField(end,t('Send to','Enviar a'),outputLabels,outputs.indexOf(plan.output))
  dest.onchange=()=>edit(()=>{plan.output=outputs[dest.selectedIndex]})
  preview()
 }
 function preview(){
  sample.replaceChildren();actions.replaceChildren()
  const counts=stack.querySelectorAll('.stepCount')
  counts.forEach(c=>{c.textContent=''})
  const source=code.textContent=reportCode(plan)
  if(source.length>32767){status.textContent='#LIMIT!';return}
  button(actions,'↓ .pks',()=>download('Report.pks',new Blob([source])))
  button(actions,t('Replace editor code','Reemplazar código del editor'),()=>{close();hidePanel();script=source;toggle('script')})
  try{
   const result=run(source,grid(),{tables:sheet().tables})
   counts.forEach((c,i)=>{c.textContent=result.counts[i]+t(' rows',' filas')})
   status.textContent=(result.report.length-1)+t(' rows in preview · Source unchanged',' filas en vista previa · Origen sin cambios')
   analysisTable(sample,result.report)
   button(actions,plan.output==='CSV'?t('Download CSV','Descargar CSV'):plan.output==='DASHBOARD'?t('Create dashboard','Crear panel'):t('Results to new sheet','Resultados en hoja nueva'),()=>{
    try{reportOutput(result)}catch(e){problem(e)}
   },'primary')
  }catch(e){
   const hints={'#COLUMN!':t('Check for missing or duplicate headings.','Revisa encabezados ausentes o duplicados.'),'#REF!':t('Include a header and data rows.','Incluye encabezados y filas de datos.'),'#VALUE!':t('Use numeric values for this operation.','Usa valores numéricos para esta operación.'),'#EMPTY!':t('A dashboard needs records and two columns.','Un panel necesita registros y dos columnas.'),'#TABLE!':t('Select an available table.','Selecciona una tabla disponible.')}
   status.textContent=(e.line?t('Line ','Línea ')+e.line+' · ':'')+(hints[e.message]||e.message)
  }
 }
 render()
}


function catalogDialog(){
 modal(t('Formula catalogue','Catálogo de fórmulas'))
 dialog.classList.add('catalogStudio')
 const families=[
  [t('Totals and statistics','Totales y estadísticas'),'SUM AVERAGE MIN MAX COUNT COUNTA MEDIAN SUMSQ COUNTIF COUNTIFS SUMIF SUMIFS MINIFS MAXIFS AVERAGEIF AVERAGEIFS COUNTBLANK LARGE SMALL RANK STDEV STDEVP VAR VARP PERCENTILE CORREL NORMDIST NORMSDIST SUMPRODUCT'],
  [t('Text and cleaning','Texto y limpieza'),'LEN LOWER UPPER TRIM LEFT RIGHT MID CONCAT CONCATENATE EXACT VALUE TEXTJOIN CLEAN PROPER FIND SUBSTITUTE REPLACE REPT UNICHAR UNICODE'],
  [t('Lookups and arrays','Búsquedas y matrices'),'INDEX MATCH VLOOKUP HLOOKUP XMATCH XLOOKUP ROWS COLUMNS SEQUENCE TRANSPOSE SORT UNIQUE FILTER'],
  [t('Logic and errors','Lógica y errores'),'IF TRUE FALSE AND OR NOT NA ISNUMBER ISTEXT IFERROR IFNA ISERROR ISERR ISNA ISEVEN ISODD'],
  [t('Dates and time','Fechas y horas'),'DATE YEAR MONTH DAY EDATE EOMONTH DAYS WEEKDAY TIME HOUR MINUTE SECOND'],
  [t('Finance','Finanzas'),'PV FV PMT NPV EFFECT NOMINAL SYD IPMT PPMT XNPV NPER SLN'],
  [t('Math','Matemáticas'),'']
 ]
 const tags=new Map()
 families.forEach(([label,names])=>names.split(' ').forEach(n=>tags.set(n,label)))
 const browser=node('div',content,'','catBrowser')
 const search=field(browser,t('Search functions','Buscar funciones'))
 const category=choiceField(browser,t('Category','Categoría'),[t('All functions','Todas las funciones'),...families.map(f=>f[0])])
 const list=node('div',browser,'','catList')
 const lab=node('div',content,'','catLab')
 const name=node('strong',lab)
 node('p',lab,t('Try a formula with sample cells. Your sheet stays unchanged.','Prueba una fórmula con celdas de ejemplo. Tu hoja se conserva sin cambios.'))
 const row=node('div',lab,'','catCells')
 const cells=['1','4','7'].map((v,i)=>field(node('label',row,'A'+(i+1)),'A'+(i+1),v))
 const draft=field(lab,t('Example formula','Fórmula de ejemplo'))
 draft.maxLength=2048
 const result=node('div',lab,'','catResult')
 result.setAttribute('aria-live','polite')
 const send=button(lab,t('Preview on my sheet','Probar en mi hoja'),()=>formulaDialog(true,draft.value),'primary')
 button(lab,t('Reset example','Restablecer ejemplo'),()=>choose(activeExample))
 node('small',lab,t('The next preview uses actual cell references. Check them before applying.','La siguiente vista previa usa referencias reales. Compruébalas antes de aplicar.'))
 let activeExample
 function preview(){
  result.replaceChildren()
  send.disabled=!draft.value.startsWith('=')
  if(send.disabled){result.textContent=t('Start with =','Empieza con =');return}
  const g=new Grid(cells.map((input,i)=>['A'+(i+1),input.value.startsWith('=')?"'"+input.value:input.value]))
  g.set('B1',draft.value)
  const value=g.show('B1')
  node('strong',result,String(value))
  const other=[...g.spills].filter(([id,v])=>id!=='B1'&&v.root==='B1')
  if(other.length)node('div',result,other.slice(0,12).map(([id,v])=>id+'  '+v.v).join('   ·   ')+(other.length>12?' …':''))
 }
 function choose(example){
  activeExample=example
  const f=example.split('(')[0]
  name.textContent=f+'   ·   '+(tags.get(f)||families.at(-1)[0])
  cells.forEach((input,i)=>input.value=1+i*3)
  draft.value='='+example
  for(const b of list.children)b.setAttribute('aria-pressed',String(b.textContent===f))
  preview()
 }
 function filter(){
  list.replaceChildren()
  const q=search.value.trim().toUpperCase()
  for(const example of examples){
   const f=example.split('(')[0],label=tags.get(f)||families.at(-1)[0]
   if(category.selectedIndex&&label!==category.value&&label!==category.selectedOptions[0].text)continue
   if(!f.includes(q)&&!label.toUpperCase().includes(q))continue
   button(list,f,()=>choose(example))
  }
  lab.hidden=!list.children.length
  if(lab.hidden)list.textContent=t('No matches','Sin coincidencias')
  else{list.firstChild.click();list.scrollTop=0}
 }
 for(const input of [...cells,draft])input.oninput=preview
 search.oninput=category.onchange=filter
 filter();choose('SUM(A1:A3)');search.focus()
}

new MutationObserver(()=>{
 $('#files')?.setAttribute('aria-expanded',String(dialog.open&&dialog.classList.contains('fileDrawer')))
}).observe(dialog,{attributes:true,attributeFilter:['open','class']})
