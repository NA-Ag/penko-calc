import {useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react'
import {modal,openDialog,updateSheet} from '../calc/book'
import {app,sheet} from '../calc/state'
import {Leave,ResultButton} from '../components/actions'
import {Button,Choice,RowsTable} from '../components/ui'
import {flowSpec,runFlow,type FlowNode,type FlowSpec} from '../core/analysis'
import {errorText,type Rows} from '../core/types'
import {matrix} from '../core/workbook'
import {t} from '../language'
import {ReportOnRows} from './joins'

type Direction='in'|'out'
interface Pin{index:number;key:string;side:Direction}
type Spot=[x:number,y:number]
type Source=Pick<FlowNode,'sheet'|'table'>
const place=(n:Source,i:number):FlowNode=>({sheet:n.sheet,table:n.table,x:24+i%3*320,y:26+Math.floor(i/3)*320})
const nodeName=(n:Source)=>(app.sheets[n.sheet]?.name||'?')+' · '+n.table
const pinId=(p:Pin)=>p.index+p.side+p.key
const within=(v:number)=>Math.max(0,Math.min(5000,Math.round(v)))
function curve([x,y]:Spot,[u,v]:Spot){
 const bend=Math.max(50,Math.abs(u-x)*.48)
 return 'M '+x+' '+y+' C '+(x+bend)+' '+y+' '+(u-bend)+' '+v+' '+u+' '+v
}
function FlowEditor({sources,initial}:{sources:Source[];initial:FlowSpec}){
 const [flow,setFlow]=useState(initial),[history,setHistory]=useState<FlowSpec[]>([]),[start,setStart]=useState<Pin|null>(null),[message,setMessage]=useState(''),[adding,setAdding]=useState(0)
 const [moving,setMoving]=useState<{index:number;x:number;y:number}|null>(null),[ghost,setGhost]=useState<{pin:Pin;to:Spot}|null>(null),[lines,setLines]=useState<{path:string;color:string}[]>([])
 const stage=useRef<HTMLDivElement>(null),ports=useRef(new Map<string,HTMLButtonElement>())
 const drag=useRef<{x:number;y:number;moved:boolean;at:Spot}|null>(null),dragged=useRef(false)
 const cache=useMemo(()=>new Map<string,Rows>(),[])
 function read(n:Source){
  const s=app.sheets[n.sheet]
  if(!s||!Object.hasOwn(s.tables,n.table))throw Error('#REF!')
  const id=n.sheet+':'+n.table
  if(!cache.has(id))cache.set(id,matrix(s.grid,s.tables[n.table]))
  return cache.get(id)!
 }
 const columns=flow.nodes.map(n=>{try{return read(n)[0].map(String)}catch{return null}})
 function change(edit:(f:FlowSpec)=>void){
  const next=structuredClone(flow)
  edit(next);setStart(null)
  try{flowSpec(next)}catch{return setMessage(t('Use one incoming link per table and avoid loops.','Usa una entrada por tabla y evita ciclos.'))}
  setHistory([...history,flow].slice(-32));setFlow(next);setMessage('')
 }
 const wire=(from:Pin,to:Pin)=>change(f=>{f.edges.push({from:from.index,key:from.key,to:to.index,target:to.key,mode:'left',fold:false})})
 function choose(pin:Pin){
  if(!start||start.side===pin.side){
   setStart(pin)
   setMessage(nodeName(flow.nodes[pin.index])+' · '+pin.key+' → '+t('Choose a column on the opposite side of another table.','Elige una columna en el lado opuesto de otra tabla.'))
  }else if(start.side==='out')wire(start,pin)
  else wire(pin,start)
 }
 /** The middle of a dot. A dot scrolled out of its list stays at the edge of the list. */
 function center(pin:Pin):Spot|null{
  const el=ports.current.get(pinId(pin))
  if(!el)return null
  const rect=el.getBoundingClientRect(),base=stage.current!.getBoundingClientRect(),list=el.closest('.flowFields')!.getBoundingClientRect()
  return [rect.left-base.left+rect.width/2,Math.max(list.top,Math.min(list.bottom,rect.top+rect.height/2))-base.top]
 }
 function measure(){
  const next:typeof lines=[]
  const add=(a:Spot|null,b:Spot|null,color:string)=>{if(a&&b)next.push({path:curve(a,b),color})}
  for(const e of flow.edges)add(center({index:e.from,key:e.key,side:'out'}),center({index:e.to,key:e.target,side:'in'}),e.mode==='left'?'#62e7c8':'#d3b3ff')
  if(ghost){
   const from=center(ghost.pin)
   if(ghost.pin.side==='out')add(from,ghost.to,'#ffd486');else add(ghost.to,from,'#ffd486')
  }
  setLines(next)
 }
 useLayoutEffect(measure,[flow,ghost,moving])

 const remaining=sources.filter(s=>!flow.nodes.some(n=>n.sheet===s.sheet&&n.table===s.table)),chosen=Math.min(adding,remaining.length-1)
 const linked=(p:Pin)=>flow.edges.some(e=>p.side==='out'?e.from===p.index&&e.key===p.key:e.to===p.index&&e.target===p.key)
 function port(pin:Pin){
  const name=(pin.side==='out'?t('From ','Desde '):t('To ','Hasta '))+flow.nodes[pin.index].table+' · '+pin.key
  const end=(e:PointerEvent)=>{
   const from=drag.current;drag.current=null;setGhost(null)
   if(!from?.moved)return
   dragged.current=true
   setTimeout(()=>{dragged.current=false},0)
   const under=document.elementFromPoint(e.clientX,e.clientY)
   const target=[...ports.current].find(([,el])=>el===under)?.[0]
   const other=pins.find(p=>pinId(p)===target)
   if(e.type==='pointerup'&&other&&other.side!==pin.side){if(pin.side==='out')wire(pin,other);else wire(other,pin)}
  }
  return <Button key={pin.side} ref={el=>{if(el)ports.current.set(pinId(pin),el);else ports.current.delete(pinId(pin))}} className={'flowPort '+pin.side+(linked(pin)?' linked':'')}
   title={name} aria-label={name} aria-pressed={start?pinId(start)===pinId(pin):undefined}
   onClick={()=>{if(!dragged.current)choose(pin)}}
   onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,moved:false,at:[0,0]}}}}
   onPointerMove={e=>{
    const from=drag.current
    if(!from||!from.moved&&Math.hypot(e.clientX-from.x,e.clientY-from.y)<5)return
    from.moved=true
    const r=stage.current!.getBoundingClientRect()
    setGhost({pin,to:[e.clientX-r.left,e.clientY-r.top]})
   }} onPointerUp={end} onPointerCancel={end}/>
 }
 const pins=columns.flatMap((names,index)=>(names||[]).flatMap((key):Pin[]=>[{index,key,side:'in'},{index,key,side:'out'}]))
 const moveNode=(index:number,x:number,y:number)=>change(f=>{Object.assign(f.nodes[index],{x,y})})
 function nodeCard(n:FlowNode,index:number){
  const at=moving?.index===index?moving:n,name=nodeName(n)
  const end=(e:PointerEvent)=>{
   const from=drag.current;drag.current=null;setMoving(null)
   if(from&&e.type==='pointerup'&&(from.at[0]!==n.x||from.at[1]!==n.y))moveNode(index,...from.at)
  }
  return <div key={n.sheet+':'+n.table} className="flowNode" style={{left:at.x,top:at.y}}>
   <div>
    <Button className="flowGrip" title={name}
     onKeyDown={e=>{
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault()
      moveNode(index,within(n.x+16*(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))),within(n.y+16*(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))))
     }}
     onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,moved:false,at:[n.x,n.y]}}}}
     onPointerMove={e=>{
      const from=drag.current
      if(!from)return
      from.at=[within(n.x+e.clientX-from.x),within(n.y+e.clientY-from.y)]
      setMoving({index,x:from.at[0],y:from.at[1]})
     }} onPointerUp={end} onPointerCancel={end}>{name}</Button>
    <Button disabled={flow.nodes.length===1} aria-label={t('Remove ','Quitar ')+name} onClick={()=>change(f=>{
     f.nodes.splice(index,1)
     f.edges=f.edges.filter(e=>e.from!==index&&e.to!==index)
     for(const e of f.edges){if(e.from>index)e.from--;if(e.to>index)e.to--}
    })}>×</Button>
   </div>
   {columns[index]?<>
    <small>{read(n).length-1+t(' rows',' filas')}</small>
    <div className="flowFields" onScroll={measure}>{columns[index].map(key=><div key={key}>{port({index,key,side:'in'})}<span title={key}>{key}</span>{port({index,key,side:'out'})}</div>)}</div>
   </>:<p>{t('Table unavailable','Tabla no disponible')}</p>}
  </div>
 }
 /** Up to five pairs of columns with the same heading that could be linked. */
 function suggestions(){
  const lookup=new Map<string,Pin[]>(),found:[Pin,Pin][]=[]
  for(const p of pins)if(p.side==='in'){const key=p.key.trim().toLowerCase();lookup.set(key,[...lookup.get(key)||[],p])}
  for(const p of pins)if(p.side==='out')for(const q of lookup.get(p.key.trim().toLowerCase())||[]){
   if(found.length>=5||p.index===q.index||flow.edges.some(e=>e.to===q.index))continue
   if(q.index<p.index&&!flow.edges.some(e=>e.to===p.index))continue
   try{flowSpec({...flow,edges:[...flow.edges,{from:p.index,to:q.index,key:p.key,target:q.key,mode:'left',fold:false}]})}catch{continue}
   found.push([p,q])
  }
  return found
 }
 let result:ReturnType<typeof runFlow>|null=null,error=''
 try{result=runFlow(flow,read)}catch(e){error=errorText(e)}
 const pairs=suggestions(),saved=sheet().flow
 return <>
  <div className="flowTools">
   {!!remaining.length&&flow.nodes.length<12&&<>
    <Choice label={t('Table','Tabla')} items={remaining.map(nodeName)} index={chosen} onChange={setAdding}/>
    <Button onClick={()=>change(f=>{f.nodes.push(place(remaining[chosen],f.nodes.length))})}>{t('Add table','Añadir tabla')}</Button>
   </>}
   <Button onClick={()=>change(f=>{f.nodes=f.nodes.map(place)})}>{t('Arrange','Ordenar')}</Button>
   <Button disabled={!history.length} onClick={()=>{setFlow(history.at(-1)!);setHistory(history.slice(0,-1));setStart(null);setMessage('')}}>{t('Undo link or move','Deshacer enlace o movimiento')}</Button>
   <Leave primary run={()=>updateSheet({flow})}>{saved?t('Update model','Actualizar modelo'):t('Save model','Guardar modelo')}</Leave>
   {saved&&<Leave run={()=>updateSheet({flow:null})}>{t('Forget model','Olvidar modelo')}</Leave>}
  </div>
  <div className="flowHint" role="status">{message||t('Drag from a right dot to a left dot, or click the two dots. Drag table titles to arrange.','Arrastra de un punto derecho a uno izquierdo o pulsa los dos puntos. Arrastra los títulos para ordenar.')}</div>
  <div className="flowView"><div ref={stage} className="flowStage" style={{width:Math.max(960,...flow.nodes.map(n=>n.x+270)),height:Math.max(340,...flow.nodes.map(n=>n.y+315))}}>
   <svg aria-hidden="true">{lines.map((line,i)=><path key={i} d={line.path} stroke={line.color}/>)}</svg>
   {flow.nodes.map(nodeCard)}
  </div></div>
  <div className="flowDetails">
   {!!pairs.length&&<div className="flowTools"><strong>{t('Same heading','Mismo encabezado')}</strong>{pairs.map(([p,q],i)=><Button key={i} onClick={()=>wire(p,q)}>{flow.nodes[p.index].table+' → '+flow.nodes[q.index].table+' · '+p.key}</Button>)}</div>}
   {flow.edges.map((e,i)=>{
    const check=result?.checks.find(c=>c.edge===e)
    return <div key={i} className="flowEdge">
     <strong>{flow.nodes[e.from].table+'.'+e.key+' → '+flow.nodes[e.to].table+'.'+e.target}</strong>
     <Choice label={t('Keep','Conservar')} items={[t('All incoming rows','Todas las filas entrantes'),t('Matches only','Solo coincidencias')]} index={Number(e.mode==='inner')} onChange={n=>change(f=>{f.edges[i].mode=n?'inner':'left'})}/>
     <Button aria-pressed={e.fold} onClick={()=>change(f=>{f.edges[i].fold=!e.fold})}>{t('Ignore case and outer spaces','Ignorar mayúsculas y espacios externos')}</Button>
     <Button onClick={()=>change(f=>{f.edges.splice(i,1)})}>{t('Disconnect','Desconectar')}</Button>
     {check&&<span className={check.multiple||check.missing?'flowWarn':undefined}>{(check.profiles||[]).map(p=>p.duplicates?t('many','varios'):'1').join(' → ')+'   ·   '+check.input+' → '+check.output+t(' rows · No match ',' filas · Sin pareja ')+check.missing+t(' · Multiple matches ',' · Varias parejas ')+check.multiple+(check.multiple?t(' · Check repeated totals',' · Revisa los totales repetidos'):'')}</span>}
    </div>
   })}
   {!result?<p>{error==='#DISCONNECTED!'?t('Connect all tables to preview the result. Remove unused tables.','Conecta todas las tablas para ver el resultado. Quita las que no uses.'):error==='#LIMIT!'?t('The result exceeds 100,000 cells or the column limit.','El resultado supera 100 000 celdas o el límite de columnas.'):t('Check missing tables and changed or duplicate headings.','Revisa tablas ausentes y encabezados modificados o duplicados.')}</p>:<>
    <div className="flowTools"><strong>{t('Preview','Vista previa')+' · '+(result.rows.length-1)+t(' rows',' filas')}</strong><ResultButton rows={result.rows}/>{result.rows.length>1&&<ReportOnRows rows={result.rows}/>}</div>
    <RowsTable rows={result.rows}/>
   </>}
  </div>
 </>
}
export function flowDialog(){
 const sources=app.sheets.flatMap((s,sheet)=>Object.keys(s.tables).map((table):Source=>({sheet,table}))),title=t('Relationship canvas','Lienzo de relaciones'),saved=sheet().flow
 if(!sources.length&&!saved)return modal(title,t('Select a range with headings, then use Data → Table name → Define. Create at least two tables in this workbook.','Selecciona un rango con encabezados y usa Datos → Nombre de tabla → Definir. Crea al menos dos tablas en este libro.'))
 openDialog({title,className:'flowStudio',body:<FlowEditor sources={sources} initial={structuredClone(saved||{nodes:sources.slice(0,3).map(place),edges:[]})}/>})
}
