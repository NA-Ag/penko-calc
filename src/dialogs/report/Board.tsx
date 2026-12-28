import {useRef,useState,type KeyboardEvent,type PointerEvent,type ReactNode} from 'react'
import {Button} from '../../components/ui'
import {arrangeBoard,type Tile} from '../../core/insights'
import {isNumber} from '../../core/types'
import {t} from '../../language'
import {isVisual,shown,visuals,VisualTile,type ReportContext} from './visuals'

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi))
function RecordsTile({view,data,headers,info}:ReportContext){
 const cols=[...new Set([...view.dims,view.measure,...headers.keys()])].slice(0,20)
 return <div className="tileData">
  <table><tbody><tr>{cols.map(j=><th key={j}>{headers[j]}</th>)}</tr>
   {info.selected.slice(0,100).map(id=><tr key={id}>{cols.map(j=><td key={j}>{shown(data[id][j])}</td>)}</tr>)}
  </tbody></table>
  <small>{Math.min(100,info.selected.length)+' / '+info.selected.length}</small>
 </div>
}
function MapTile({view,data,info,toggleFilter,lat,lon}:ReportContext&{lat:number;lon:number}){
 const [dim]=view.dims,points:[id:number,lat:number,lon:number][]=[]
 for(const id of info.selected){
  const u=data[id][lat],v=data[id][lon]
  if(isNumber(u)&&Math.abs(u)<=90&&isNumber(v)&&Math.abs(v)<=180)points.push([id,u,v])
 }
 return <>
  <div className="tileMap">{points.slice(0,500).map(([id,u,v])=>{
   const name=shown(data[id][dim])+' · '+u+', '+v
   return <Button key={id} title={name} aria-label={name} style={{left:(v+180)/3.6+'%',top:(90-u)/1.8+'%'}} onClick={()=>toggleFilter(dim,data[id][dim])}/>
  })}</div>
  <small>{t('Latitude × longitude','Latitud × longitud')+' · '+Math.min(500,points.length)+' / '+info.selected.length}</small>
 </>
}
/** The dashboard: twelve columns of tiles that can be moved and resized while designing. */
export function Board({context,designing,cards,plots,lat,lon,onChange,onText}:{
 context:ReportContext;designing:boolean;cards:{title:string;body:ReactNode}[];plots:ReactNode[];lat:number;lon:number
 onChange:(next:Tile[])=>void;onText:(index:number,text:string)=>void
}){
 const {view,headers}=context,board=view.board!,host=useRef<HTMLDivElement>(null)
 const [moving,setMoving]=useState<Tile[]|null>(null),drag=useRef<{x:number;y:number;next:Tile[]}|null>(null)
 function move(i:number,dx:number,dy:number,size:boolean){
  const b=board[i]
  return arrangeBoard(board,i,size?{w:clamp(b.w+dx,2,12-b.x),h:clamp(b.h+dy,2,12)}:{x:clamp(b.x+dx,0,12-b.w),y:clamp(b.y+dy,0,120-b.h)})
 }
 const scrolled=()=>host.current!.closest('dialog')!.scrollTop
 const handles=(i:number,size:boolean)=>({
  onKeyDown:(e:KeyboardEvent)=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault();e.stopPropagation()
   onChange(move(i,Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'),size||e.shiftKey))
  },
  onPointerDown:(e:PointerEvent)=>{
   if(e.button!==0||matchMedia('(max-width:780px)').matches)return
   e.currentTarget.setPointerCapture(e.pointerId)
   drag.current={x:e.clientX,y:e.clientY-scrolled(),next:board}
  },
  onPointerMove:(e:PointerEvent)=>{
   const from=drag.current
   if(!from)return
   from.next=move(i,Math.round((e.clientX-from.x)*12/(host.current!.clientWidth+12)),Math.round((e.clientY-scrolled()-from.y)/64),size)
   setMoving(from.next)
  },
  onPointerCancel:()=>{if(drag.current)drag.current.next=board},
  onLostPointerCapture:()=>{
   const from=drag.current
   drag.current=null;setMoving(null)
   if(from&&from.next!==board)onChange(from.next)
  }
 })
 const titleOf=(b:Tile)=>isVisual(b.kind)?visuals()[b.kind]:b.kind.startsWith('chart')?headers[view.dims[+b.kind.at(-1)!]]:b.kind==='note'?t('Text','Texto'):b.kind==='table'?t('Records','Registros'):b.kind==='map'?t('Coordinates','Coordenadas'):cards[+b.kind.at(-1)!].title
 const body=(b:Tile,i:number)=>isVisual(b.kind)?<VisualTile {...context} kind={b.kind}/>
  :b.kind.startsWith('chart')?plots[+b.kind.at(-1)!]
  :b.kind.startsWith('k')?<div className="tileNumber">{cards[+b.kind.at(-1)!].body}</div>
  :b.kind==='note'?<>
   {designing&&<textarea aria-label={t('Dashboard text','Texto del panel')} placeholder={t('What should readers notice?','¿Qué deben observar los lectores?')} maxLength={1500} value={b.text||''} onChange={e=>onText(i,e.target.value)}/>}
   <div className="tileCopy">{b.text}</div>
  </>:b.kind==='table'?<RecordsTile {...context}/>:<MapTile {...context} lat={lat} lon={lon}/>
 return <div ref={host} className={'calcBoard'+(designing?' editing':'')} data-palette={view.palette??0}>{(moving||board).map((b,i)=>{
  const title=titleOf(b)
  return <div key={i} className={'boardTile '+b.kind} style={{gridColumn:b.x+1+' / span '+b.w,gridRow:b.y+1+' / span '+b.h,order:b.y*12+b.x}}>
   {designing&&<>
    <div className="tileStrip">
     <Button className="tileMove" {...handles(i,false)}>{'⠿  '+title}</Button>
     <Button aria-label={t('Remove ','Quitar ')+title} disabled={board.length===1} onClick={()=>onChange(board.filter((_,j)=>j!==i))}>×</Button>
    </div>
    <Button className="tileResize" aria-label={t('Resize ','Cambiar tamaño de ')+title} {...handles(i,true)}>◢</Button>
   </>}
   {body(b,i)}
  </div>
 })}</div>
}
