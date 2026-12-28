import {useEffect,useLayoutEffect,useRef,useState,type ClipboardEvent,type KeyboardEvent,type PointerEvent} from 'react'
import type {Chart} from '../core/charts'
import {area,cols,point} from '../core/engine'
import {inputValue} from '../core/files'
import {begin,clearSelection,closeDialog,enter,formatSelection,modal,problem,redo,select,sync,togglePanel,undo,updateSheet} from '../calc/book'
import {paintChart} from '../calc/charts'
import {allCharts,anchorKey,app,emit,grid,key,range,sheet,useApp} from '../calc/state'
import {fillRange,fitColumns,resizeAxis} from '../calc/tools'
import {dom,gutter,hit,page,readScroll,redraw} from '../calc/viewport'
import {spanish,t} from '../language'
import {previewImport} from '../dialogs/files'
import {sections} from './sections'
import {Plot} from './ui'

type Gesture={resize:NonNullable<ReturnType<typeof hit>['resize']>;horizontal:boolean;start:number}|{resize?:undefined;x:number;y:number}|null
let gesture:Gesture=null

function onKeyDown(e:KeyboardEvent){
 const k=e.key,{x,y}=app
 if(e.ctrlKey||e.metaKey){
  if((k==='d'||k==='r')&&!e.shiftKey&&!e.altKey&&range()!==key()+':'+key()){e.preventDefault();fillRange(k==='d');return}
  if(k==='b'||k==='i'||k==='u'){
   e.preventDefault()
   const prop=({b:'bold',i:'italic',u:'underline'} as const)[k]
   try{formatSelection({[prop]:!sheet().styles.get(key())?.[prop]})}catch(err){problem(err)}
   return
  }
  if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo()}
  return
 }
 const moves:Record<string,[number,number]|undefined>={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1],Enter:[0,1],Tab:[1,0],PageDown:[0,page()],PageUp:[0,-page()]}
 const move=moves[k]
 if(move){
  e.preventDefault()
  const rect=e.shiftKey?undefined:grid().merged?.get(key()),[dx,dy]=move
  select((rect&&dx>0?rect.r:x)+dx,(rect&&dy>0?rect.b:y)+dy,e.shiftKey)
 }
 else if(k==='F2')begin(dom.raw.value)
 else if(k==='Delete'||k==='Backspace'){try{clearSelection()}catch(err){problem(err)}}
 else if(k.length===1&&!e.altKey){e.preventDefault();begin(k)}
}
function onCopy(e:ClipboardEvent){
 e.preventDefault()
 try{
  const lines:string[][]=[],left=Math.min(app.anchor[0],app.x)
  for(const id of area(anchorKey(),key())){
   if(point(id)[0]===left)lines.push([])
   const text=String(grid().show(id))
   lines.at(-1)!.push(/["\t\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text)
  }
  e.clipboardData.setData('text/plain',lines.map(l=>l.join('\t')).join('\n'))
 }catch(err){problem(err)}
}
function onPaste(e:ClipboardEvent){
 e.preventDefault()
 try{
  const text=e.clipboardData.getData('text/plain')
  if(!text)return
  if(text.length>16000000)throw Error('#LIMIT!')
  if(!/[\t\r\n]/.test(text)&&!text.startsWith('=')&&!grid().cells.has(key()))enter([[key(),inputValue(text)]])
  else previewImport(text)
 }catch(err){problem(err)}
}
function onPointerDown(e:PointerEvent<HTMLDivElement>){
 if(e.target===dom.scroll||e.pointerType==='touch'||e.button!==0)return
 const {a,b,resize,horizontal,handle}=hit(e)
 if(resize){
  e.preventDefault();gesture={resize,horizontal,start:horizontal?e.clientX:e.clientY}
  return
 }
 if(!a||!b)return
 e.preventDefault();gesture=handle?{x:app.x,y:app.y}:null
 select(a,b,e.shiftKey&&!handle);app.dragging=true
}
function onPointerMove(e:PointerEvent){
 const {a,b,resize,horizontal,handle}=hit(e)
 dom.scroll.style.cursor=resize?(horizontal?'col-resize':'row-resize'):handle?'crosshair':'cell'
 if(!app.dragging||!e.buttons||!a||!b)return
 let u=a,v=b
 if(gesture&&!gesture.resize){
  if(a-gesture.x>b-gesture.y){u=Math.max(gesture.x,a);v=gesture.y}
  else{u=gesture.x;v=Math.max(gesture.y,b)}
 }
 if(u!==app.x||v!==app.y)select(u,v,true)
}
function endDrag(e:globalThis.PointerEvent){
 const g=gesture;gesture=null
 if(g?.resize){
  const delta=(g.horizontal?e.clientX:e.clientY)-g.start
  if(delta)resizeAxis(g.horizontal,g.resize[0],(g.resize[2]+delta)/app.zoom)
 }
 if(app.dragging){
  app.dragging=false;sync()
  if(g&&!g.resize&&(app.x>g.x||app.y>g.y))fillRange(app.y>g.y)
 }
}
function cancelDrag(){
 gesture=null
 if(app.dragging){app.dragging=false;sync()}
}
function openMenu(e:{clientX:number;clientY:number;preventDefault():void}){
 const {a,b}=hit(e),{x,y,anchor}=app
 if(!a||!b)return
 e.preventDefault()
 if(a<Math.min(x,anchor[0])||a>Math.max(x,anchor[0])||b<Math.min(y,anchor[1])||b>Math.max(y,anchor[1]))select(a,b)
 modal(range(),undefined,[
  ...sections().filter(s=>['home','insert','data','layout','review'].includes(s.id)).map(s=>({label:s.name,run:()=>{closeDialog();app.section='';togglePanel(s.id)}})),
  {label:t('Fill down','Rellenar abajo'),run:()=>{closeDialog();fillRange(true)}},
  {label:t('Fill right','Rellenar a la derecha'),run:()=>{closeDialog();fillRange(false)}}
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
  addEventListener('pointerup',endDrag);addEventListener('pointercancel',cancelDrag)
  return()=>{removeEventListener('pointerup',endDrag);removeEventListener('pointercancel',cancelDrag)}
 },[])
 return <main>
  <div id="scroll" ref={el=>{if(el)dom.scroll=el}} tabIndex={0} role="grid" aria-rowcount={1048576} aria-colcount={16384} aria-activedescendant={'active-'+view.cell} aria-label={label}
   onScroll={()=>{if(app.editing)dom.edit.blur();readScroll()}} onKeyDown={onKeyDown} onCopy={onCopy} onPasteCapture={onPaste}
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
   onBlur={e=>{app.editing=null;emit();commitText(e.currentTarget.value)}} onKeyDown={editKeys}/>
  {allCharts().map((chart,i)=>chart.pos&&<FloatingChart key={active+':'+i} chart={chart} index={i}/>)}
 </main>
}
/** Writes what was typed in the formula bar or in the cell. */
export function commitText(value:string){
 const before=grid().cells.get(key())||''
 if(before.replace(/[\r\n]/g,'')===value)return
 try{enter([[key(),value.startsWith("'")?value:inputValue(value,'formula')]])}
 catch(e){sync();problem(e)}
}
export function editKeys(e:KeyboardEvent<HTMLInputElement>){
 if(e.nativeEvent.isComposing)return
 const input=e.currentTarget
 if(e.key==='Escape'){input.value=grid().cells.get(key())||'';dom.scroll.focus()}
 if(e.key==='Enter'||e.key==='Tab'){
  e.preventDefault();input.blur()
  const d=e.shiftKey?-1:1
  select(app.x+(e.key==='Tab'?d:0),app.y+(e.key==='Enter'?d:0))
 }
}
