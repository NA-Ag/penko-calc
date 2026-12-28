import {useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react'
import type {Chart} from '../core/charts'
import {cols,column,rows} from '../core/engine'
import {limits} from '../core/language'
import {attempt,begin,clearSelection,closeDialog,enterText,formatSelection,modal,problem,redo,select,selectAll,selectLines,sumSelection,sync,togglePanel,undo,updateSheet} from '../calc/book'
import {copyCells,dropClip,menuCopy,menuPaste,paste} from '../calc/clipboard'
import {acceptHint,cycleReference,moveHint,pointAt,pointTo,stopPointing,suggest} from '../calc/typing'
import {paintChart} from '../calc/charts'
import {allCharts,app,emit,grid,key,range,sheet,useApp} from '../calc/state'
import {dragFill,fillRange,fitColumns,lineTools,resizeAxis} from '../calc/tools'
import {dom,gutter,hit,page,readScroll,redraw} from '../calc/viewport'
import {spanish,t} from '../language'
import {sections} from './sections'
import {Plot} from './ui'

type Area=[number,number,number,number]
type Gesture={kind:'size';resize:NonNullable<ReturnType<typeof hit>['resize']>;horizontal:boolean;start:number}|{kind:'fill';from:Area}|{kind:'lines';vertical:boolean;from:number}|{kind:'point'}|null
let gesture:Gesture=null,special=false

/** The next filled or empty edge in a direction, as Ctrl and an arrow find it. */
function jump(dx:number,dy:number):[number,number]{
 const {cells,spills}=grid(),[w,h]=grid().extent(),filled=(x:number,y:number)=>{const id=column(x)+y;return cells.has(id)||spills.has(id)}
 let {x,y}=app
 const inside=(x:number,y:number)=>x>=1&&y>=1&&x<=(dx?w:cols)&&y<=(dy?h:rows)
 const edge=():[number,number]=>dx>0?[cols,y]:dx<0?[1,y]:dy>0?[x,rows]:[x,1]
 if(!inside(x+dx,y+dy))return edge()
 if(filled(x,y)&&filled(x+dx,y+dy)){
  while(inside(x+dx,y+dy)&&filled(x+dx,y+dy)){x+=dx;y+=dy}
  return [x,y]
 }
 do{x+=dx;y+=dy}while(inside(x,y)&&!filled(x,y))
 return inside(x,y)?[x,y]:edge()
}
const arrows:Record<string,[number,number]|undefined>={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
function onKeyDown(e:KeyboardEvent){
 const k=e.key,{x,y}=app,command=e.ctrlKey||e.metaKey
 special=command&&e.shiftKey&&k.toLowerCase()==='v'
 if(command&&!e.altKey){
  const arrow=arrows[k]
  if(arrow){e.preventDefault();select(...jump(...arrow),e.shiftKey);return}
  if(k==='Home'){e.preventDefault();select(1,1,e.shiftKey);return}
  if(k==='End'){e.preventDefault();select(...grid().extent(),e.shiftKey);return}
  if(k===' '){e.preventDefault();selectLines(false,Math.min(x,app.anchor[0]),Math.max(x,app.anchor[0]));return}
  if(k==='a'){e.preventDefault();selectAll();return}
  if(k===';'){e.preventDefault();attempt(()=>enterText([[key(),localDate()]]));return}
  if((k==='d'||k==='r')&&!e.shiftKey&&range()!==key()+':'+key()){e.preventDefault();fillRange(k==='d');return}
  if(k==='b'||k==='i'||k==='u'){
   e.preventDefault()
   const prop=({b:'bold',i:'italic',u:'underline'} as const)[k]
   try{formatSelection({[prop]:!sheet().styles.get(key())?.[prop]})}catch(err){problem(err)}
   return
  }
  if(k.toLowerCase()==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo()}
  return
 }
 if(command)return
 if(e.altKey&&k==='='){e.preventDefault();sumSelection();return}
 if(k===' '&&e.shiftKey){e.preventDefault();selectLines(true,Math.min(y,app.anchor[1]),Math.max(y,app.anchor[1]));return}
 const moves:typeof arrows={...arrows,Enter:[0,e.shiftKey?-1:1],Tab:[e.shiftKey?-1:1,0],PageDown:[0,page()],PageUp:[0,-page()],Home:[1-x,0]}
 const move=moves[k]
 if(move){
  e.preventDefault()
  const extend=e.shiftKey&&k!=='Enter'&&k!=='Tab',rect=extend?undefined:grid().merged?.get(key()),[dx,dy]=move
  select((rect&&dx>0?rect.r:x)+dx,(rect&&dy>0?rect.b:y)+dy,extend)
 }
 else if(k==='F2')begin(dom.raw.value)
 else if(k==='Escape'){if(dropClip())e.stopPropagation()}
 else if(k==='Delete'||k==='Backspace'){try{clearSelection()}catch(err){problem(err)}}
 else if(k.length===1&&!e.altKey){e.preventDefault();begin(k);suggest(dom.edit)}
}
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
// Firefox sends these to the page and not to the sheet, so the whole document is watched.
function onCopy(e:ClipboardEvent){
 if(document.activeElement!==dom.scroll||!e.clipboardData)return
 e.preventDefault()
 try{e.clipboardData.setData('text/plain',copyCells(e.type==='cut'))}catch(err){problem(err)}
}
function onPaste(e:ClipboardEvent){
 if(document.activeElement!==dom.scroll||!e.clipboardData)return
 e.preventDefault()
 paste(e.clipboardData.getData('text/plain'),special);special=false
}
function onPointerDown(e:PointerEvent<HTMLDivElement>){
 if(e.target===dom.scroll||e.pointerType==='touch'||e.button!==0)return
 const {a,b,resize,horizontal,handle}=hit(e)
 if(resize){
  e.preventDefault();gesture={kind:'size',resize,horizontal,start:horizontal?e.clientX:e.clientY}
  return
 }
 if(a&&b&&pointAt(a,b,e.shiftKey)){e.preventDefault();gesture={kind:'point'};return}
 // The first row and column of the drawing hold the headings.
 if(!a!==!b){
  const vertical=!a,id=(a||b)!,from=e.shiftKey?app.anchor[vertical?1:0]:id
  e.preventDefault();gesture={kind:'lines',vertical,from};selectLines(vertical,from,id);app.dragging=true
  return
 }
 if(!a&&!b&&hitCorner(e)){e.preventDefault();selectAll();return}
 if(!a||!b)return
 e.preventDefault()
 if(handle){gesture={kind:'fill',from:limits(range())};app.dragging=true;return}
 gesture=null
 select(a,b,e.shiftKey);app.dragging=true
}
const hitCorner=(e:{clientX:number;clientY:number})=>{const box=dom.scroll.getBoundingClientRect();return e.clientX-box.left<56&&e.clientY-box.top<30}
function onPointerMove(e:PointerEvent){
 const {a,b,resize,horizontal,handle}=hit(e)
 dom.scroll.style.cursor=resize?(horizontal?'col-resize':'row-resize'):handle?'crosshair':'cell'
 if(!e.buttons)return
 if(gesture?.kind==='point'){if(a&&b)pointTo(a,b);return}
 if(!app.dragging)return
 if(gesture?.kind==='lines'){
  const id=gesture.vertical?b:a
  if(id)selectLines(gesture.vertical,gesture.from,id)
  return
 }
 if(!a||!b)return
 if(gesture?.kind==='fill'){
  const [l,top,r,bottom]=gesture.from,past=[a-r,l-a,b-bottom,top-b],most=Math.max(...past)
  const next:Area=most<=0?[l,top,r,bottom]:most===past[2]?[l,top,r,b]:most===past[3]?[l,b,r,bottom]:most===past[0]?[l,top,a,bottom]:[a,top,r,bottom]
  app.anchor=[next[0],next[1]]
  if(next[2]!==app.x||next[3]!==app.y||a!==app.x)select(next[2],next[3],true)
  return
 }
 if(a!==app.x||b!==app.y)select(a,b,true)
}
function endDrag(e:globalThis.PointerEvent){
 const g=gesture;gesture=null
 if(g?.kind==='size'){
  const delta=(g.horizontal?e.clientX:e.clientY)-g.start
  if(delta)resizeAxis(g.horizontal,g.resize[0],(g.resize[2]+delta)/app.zoom)
 }
 if(app.dragging){
  app.dragging=false;sync()
  if(g?.kind==='fill'){
   const to=limits(range())
   dragFill(g.from,to)
  }
 }
}
function cancelDrag(){
 gesture=null
 if(app.dragging){app.dragging=false;sync()}
}
function openMenu(e:{clientX:number;clientY:number;preventDefault():void}){
 const {a,b}=hit(e),{x,y,anchor}=app
 if(!a&&!b)return
 e.preventDefault()
 const outside=(n:number,u:number,v:number)=>n<Math.min(u,v)||n>Math.max(u,v)
 if(!a){if(outside(b!,y,anchor[1])||range().split(':')[0]==='')selectLines(true,b!,b!)}
 else if(!b){if(outside(a,x,anchor[0]))selectLines(false,a,a)}
 else if(outside(a,x,anchor[0])||outside(b,y,anchor[1]))select(a,b)
 const act=(label:string,run:()=>unknown)=>({label,run:()=>{closeDialog();attempt(run)}})
 modal(range(),undefined,[
  act(t('Cut','Cortar'),()=>menuCopy(true)),act(t('Copy','Copiar'),()=>menuCopy(false)),
  act(t('Paste','Pegar'),()=>menuPaste()),act(t('Paste values only','Pegar solo valores'),()=>menuPaste(true)),
  act(t('Clear contents','Borrar contenido'),clearSelection),
  ...lineTools().map(([label,run])=>act(label,run)),
  ...sections().filter(s=>['home','data','review'].includes(s.id)).map(s=>({label:s.name+'…',run:()=>{closeDialog();app.section='';togglePanel(s.id)}}))
 ])
}
function onWheel(e:WheelEvent){
 if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
 e.preventDefault()
 dom.scroll.scrollTop+=e.deltaY*(e.deltaMode?3:.27)
}
/** Tells screen readers about the active cell, because the grid itself is a drawing. */
function ActiveCell(){
 const {view,x,y}=useApp()
 return <div className="activeRow" role="row" aria-rowindex={y}>
  <div role="gridcell" id={'active-'+view.cell} aria-selected="true" aria-colindex={x} aria-readonly={view.locked}>{view.cell+' '+view.value}</div>
 </div>
}
function FloatingChart({chart,index}:{chart:Chart;index:number}){
 const box=useRef<HTMLDivElement>(null),[moving,setMoving]=useState<[number,number]|null>(null)
 const start=chart.pos!,[u,v]=moving||start,clamp=(n:number)=>Math.min(1,Math.max(0,n))
 function move(pos:[number,number]|null){
  if(allCharts()[index]!==chart)return
  const next={...chart,pos:pos||undefined}
  updateSheet(index?{extraCharts:sheet().extraCharts.map((c,i)=>i===index-1?next:c)}:{chart:next})
 }
 const drag=useRef<{x:number;y:number;pos:[number,number]}|null>(null)
 return <div ref={box} id={'floating'+(index||'')} className="floatingChart" lang={spanish()?'es':'en'}
  style={{left:u*100+'%',top:v*100+'%',transform:'translate('+-u*100+'%,'+-v*100+'%)'}}>
  <div>
   <button type="button" aria-label={t('Move chart with arrow keys','Mover gráfico con las flechas')}
    onKeyDown={e=>{
     const dir=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]} as Record<string,[number,number]|undefined>)[e.key]
     if(!dir)return
     e.preventDefault()
     const {currentTarget}=e
     move([clamp(start[0]+.05*dir[0]),clamp(start[1]+.05*dir[1])])
     currentTarget.focus()
    }}
    onPointerDown={e=>{
     if(e.button!==0)return
     e.currentTarget.setPointerCapture(e.pointerId)
     drag.current={x:e.clientX,y:e.clientY,pos:start}
    }}
    onPointerMove={e=>{
     const from=drag.current,el=box.current!,space=el.parentElement!
     if(!from)return
     from.pos=[clamp(start[0]+(e.clientX-from.x)/Math.max(1,space.clientWidth-el.offsetWidth)),clamp(start[1]+(e.clientY-from.y)/Math.max(1,space.clientHeight-el.offsetHeight))]
     setMoving(from.pos)
    }}
    onPointerCancel={()=>{drag.current=null;setMoving(null)}}
    onPointerUp={()=>{
     const from=drag.current;drag.current=null
     if(from&&from.pos!==start)move(from.pos)
     setMoving(null)
    }}>{'⠿  '+(chart.caption||chart.range)}</button>
   <button type="button" aria-label={t('Unpin chart','Desanclar gráfico')} onClick={()=>move(null)}>×</button>
  </div>
  <Plot draw={c=>paintChart(c,chart)} label={chart.caption||chart.range}/>
 </div>
}
function Hints(){
 const {hints}=useApp()
 if(!hints)return null
 return <div id="hints" role="listbox" aria-label={t('Functions','Funciones')} style={{left:hints.left,top:Math.max(0,hints.top)}}>
  {hints.list.map(({name,example},i)=><button key={name} type="button" role="option" aria-selected={i===hints.at} onPointerDown={e=>e.preventDefault()} onClick={()=>acceptHint(i)}><b>{name}</b><span>{example}</span></button>)}
 </div>
}
/** The grid is a canvas over a scrolling area. Only the visible cells are drawn. */
export function SheetView(){
 const {zoom,editing,active,view}=useApp()
 const label=view.cell+' '+view.value
 useLayoutEffect(()=>{
  const {scroll}=dom,resize=new ResizeObserver(redraw)
  resize.observe(scroll)
  // React listens to the wheel passively, which would not allow slower scrolling.
  scroll.addEventListener('wheel',onWheel,{passive:false})
  return()=>{resize.disconnect();scroll.removeEventListener('wheel',onWheel)}
 },[])
 useEffect(()=>{
  document.addEventListener('copy',onCopy);document.addEventListener('cut',onCopy);document.addEventListener('paste',onPaste)
  addEventListener('pointerup',endDrag);addEventListener('pointercancel',cancelDrag)
  return()=>{
   document.removeEventListener('copy',onCopy);document.removeEventListener('cut',onCopy);document.removeEventListener('paste',onPaste)
   removeEventListener('pointerup',endDrag);removeEventListener('pointercancel',cancelDrag)}
 },[])
 return <main>
  <div id="scroll" ref={el=>{if(el)dom.scroll=el}} tabIndex={0} role="grid" aria-rowcount={1048576} aria-colcount={16384} aria-activedescendant={'active-'+view.cell} aria-label={label}
   onScroll={()=>{if(readScroll()&&app.editing)dom.edit.blur()}} onKeyDown={onKeyDown}
   onPointerDown={onPointerDown} onPointerMove={onPointerMove} onContextMenu={openMenu}
   onClick={e=>{if((e.nativeEvent as globalThis.PointerEvent).pointerType==='touch'){const {a,b}=hit(e);if(a&&b)select(a,b)}}}
   onDoubleClick={e=>{
    const {a,b,horizontal,resize}=hit(e)
    if(horizontal&&resize)fitColumns(resize[0],resize[0])
    else if(a&&b)begin(dom.raw.value)
   }}>
   <div id="spacer" aria-hidden="true" style={{width:cols*Math.round(120*zoom)+gutter}}/>
   <ActiveCell/>
  </div>
  <canvas ref={el=>{if(el)dom.canvas=el}}/>
  <input id="edit" ref={el=>{if(el)dom.edit=el}} hidden={!editing} aria-label={t('Formula','Fórmula')} autoComplete="off" spellCheck={false} maxLength={32767} style={editing||undefined}
   onInput={e=>{dom.raw.value=e.currentTarget.value;stopPointing();suggest(e.currentTarget)}} onBlur={e=>{app.editing=null;stopPointing();suggest(null);emit();commitText(e.currentTarget.value)}} onKeyDown={editKeys}/>
  <Hints/>
  {allCharts().map((chart,i)=>chart.pos&&<FloatingChart key={active+':'+i} chart={chart} index={i}/>)}
 </main>
}
/** Writes what was typed in the formula bar or in the cell. */
export function commitText(value:string){
 const before=grid().cells.get(key())||''
 if(before.replace(/[\r\n]/g,'')===value||value===app.view.raw)return
 try{enterText([[key(),value]])}
 catch(e){sync();problem(e)}
}
export function editKeys(e:KeyboardEvent<HTMLInputElement>){
 if(e.nativeEvent.isComposing)return
 const input=e.currentTarget
 if(app.hints){
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();suggest(null);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();moveHint(e.key==='ArrowDown'?1:-1);return}
  if(e.key==='Tab'){e.preventDefault();acceptHint();return}
 }
 if(e.key==='F4'){e.preventDefault();if(cycleReference(input)&&input===dom.edit)dom.raw.value=input.value;return}
 if(e.key==='Escape'){input.value=app.view.raw;stopPointing();suggest(null);dom.scroll.focus()}
 if(e.key==='Enter'||e.key==='Tab'){
  e.preventDefault();input.blur()
  if(app.dialog)return
  const d=e.shiftKey?-1:1
  select(app.x+(e.key==='Tab'?d:0),app.y+(e.key==='Enter'?d:0))
 }
}
