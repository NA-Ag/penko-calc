import {flushSync} from 'react-dom'
import {column,indexMerges,point} from '../core/engine'
import {limits,shift} from '../core/language'
import type {Styles} from '../core/types'
import {t} from '../language'
import {apply,attempt,closeDialog,modal,problem,resize,select,updateSheet} from './book'
import {app,emit,grid,range,selected,sheet} from './state'
import {continueSeries} from '../core/fill'
import {fittingWidths,wrappedHeights} from './viewport'

/** Copies the first row or column of the selection over the rest of it. */
export function fillRange(down:boolean){
 attempt(()=>{
  const [l,top,r,b]=limits(range())
  if(down?top===b:l===r)return modal(t('Select a range','Selecciona un rango'),down?t('Include the source row and at least one row below it.','Incluye la fila de origen y otra debajo.'):t('Include the source column and at least one column to its right.','Incluye la columna de origen y otra a la derecha.'))
  const writes:[string,string][]=[]
  let replaced=0
  for(let row=top;row<=b;row++)for(let col=l;col<=r;col++){
   const a=down?col:l,h=down?top:row
   if(a===col&&h===row)continue
   const source=grid().cells.get(column(a)+h)
   if(!source)continue
   const target=column(col)+row,value=shift(source,col-a,row-h)
   if(grid().cells.get(target)===value)continue
   if(grid().cells.has(target))replaced++
   writes.push([target,value])
  }
  if(!writes.length)return modal(t('Nothing to fill','Nada que rellenar'),t('Empty source cells are skipped. Matching cells stay unchanged.','Se omiten las celdas vacías de origen y las que ya coinciden.'))
  if(!replaced)return apply(writes)
  const {revision}=app
  modal(t('Replace existing cells?','¿Reemplazar las celdas existentes?'),range()+' · '+t('Cells to change','Celdas por cambiar')+' '+writes.length+' · '+t('Already filled','Con datos')+' '+replaced,[
   {label:t('Cancel','Cancelar'),run:closeDialog},
   {label:t('Replace cells','Reemplazar celdas'),run:()=>{closeDialog();if(revision===app.revision)attempt(()=>apply(writes))},primary:true}
  ])
 })
}
export function fitColumns(l=Math.min(app.x,app.anchor[0]),r=Math.max(app.x,app.anchor[0])){
 const measured=fittingWidths(l,r)
 if(measured.size)updateSheet({widths:{...sheet().widths,...Object.fromEntries(measured)}})
}
/** Continues the selection into the cells it was dragged over. */
export function dragFill(from:[number,number,number,number],to:[number,number,number,number]){
 attempt(()=>{
  const [l,top,r,b]=from,vertical=to[1]<top||to[3]>b,back=vertical?to[1]<top:to[0]<l
  const count=vertical?(back?top-to[1]:to[3]-b):(back?l-to[0]:to[2]-r)
  if(!count||count*(vertical?r-l+1:b-top+1)>100000)return count?problem(Error('#LIMIT!')):undefined
  const writes:[string,string][]=[],styles:Styles=new Map()
  for(let line=vertical?l:top;line<=(vertical?r:b);line++){
   const ids=Array.from({length:vertical?b-top+1:r-l+1},(_,i)=>vertical?column(line)+(top+i):column(l+i)+line)
   const looks=ids.map(id=>sheet().styles.get(id)||{}),dates=looks[0].format==='date'
   const next=continueSeries(ids.map(id=>grid().cells.get(id)||''),count,vertical,back,dates)
   next.forEach((raw,i)=>{
    const at=vertical?(back?top-1-i:b+1+i):(back?l-1-i:r+1+i),id=vertical?column(line)+at:column(at)+line
    writes.push([id,raw])
    const {note:_n,locked:_l,visual:_v,scope:_s,...style}=looks[back?(ids.length-1-i%ids.length):i%ids.length]
    styles.set(id,style)
   })
  }
  apply(writes,styles)
 })
}
export function resizeAxis(horizontal:boolean,id:number,value:number){
 const span=Math.min(horizontal?600:200,Math.max(horizontal?42:20,Math.round(value)))
 updateSheet(horizontal?{widths:{...sheet().widths,[id]:span}}:{heights:{...sheet().heights,[id]:span}})
}
export function setZoom(zoom:number){
 app.zoom=zoom
 flushSync(emit)
 select(app.x,app.y)
}
export function mergeSelection(){
 const [l,top,r,b]=limits(range())
 if(l===r&&top===b)return
 const merges=[...sheet().merges,column(l)+top+':'+column(r)+b]
 try{
  indexMerges(merges,grid().cells)
  if(selected().some(k=>sheet().styles.get(k)?.locked||grid().spills.has(k)))throw Error()
 }catch{return modal(t('Cannot merge','No se puede combinar'),t('Only the top-left cell can contain data. Check for locked, spilled or overlapping cells.','Solo la celda superior izquierda puede tener datos. Revisa si hay celdas bloqueadas, desbordadas o superpuestas.'))}
 updateSheet({merges});select(l,top)
}
export function unmergeSelection(){
 const hits=new Set(selected().map(k=>grid().merged?.get(k)?.ref).filter(Boolean))
 if(hits.size)updateSheet({merges:sheet().merges.filter(ref=>!hits.has(ref))})
}
/** Opens a reference such as B4 or Budget!B4. */
export function goTo(ref:string,open:(sheet:number)=>void){
 const i=ref.lastIndexOf('!')
 if(i>=0){
  const name=ref.slice(0,i).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase()
  const target=app.sheets.findIndex(s=>s.name.toUpperCase()===name)
  if(target<0)return problem(Error('#REF!'))
  open(target)
 }
 select(...point(ref.slice(i+1)))
}
/** Wraps text, and makes the rows tall enough to show it. */
export function wrapSelection(on:boolean){
 const ids=selected(),styles:Styles=new Map(ids.map(id=>{const {wrap:_,...style}=sheet().styles.get(id)||{};return [id,on?{...style,wrap:true}:style]}))
 if(!on)return apply([],styles)
 const heights={...sheet().heights}
 for(const [row,height] of wrappedHeights(ids,styles))heights[row]=Math.max(heights[row]||29,height)
 return apply([],styles,{heights})
}
/** Commands for whole rows and columns of the selection. */
export function lineTools():[label:string,run:()=>void,aliases:string][]{
 const [l,top,r,b]=limits(range()),w=r-l+1,h=b-top+1
 const named=(n:number,one:string,many:string)=>n>1?many.replace('#',String(n)):one
 return [
  [named(h,t('Insert row above','Insertar fila arriba'),t('Insert # rows above','Insertar # filas arriba')),()=>resize(true,top,h),'add new añadir agregar'],
  [named(h,t('Insert row below','Insertar fila abajo'),t('Insert # rows below','Insertar # filas abajo')),()=>resize(true,b+1,h),'add new añadir agregar'],
  [named(w,t('Insert column left','Insertar columna a la izquierda'),t('Insert # columns left','Insertar # columnas a la izquierda')),()=>resize(false,l,w),'add new añadir agregar'],
  [named(w,t('Insert column right','Insertar columna a la derecha'),t('Insert # columns right','Insertar # columnas a la derecha')),()=>resize(false,r+1,w),'add new añadir agregar'],
  [named(h,t('Delete row','Eliminar fila'),t('Delete # rows','Eliminar # filas')),()=>resize(true,top,-h),'remove quitar borrar'],
  [named(w,t('Delete column','Eliminar columna'),t('Delete # columns','Eliminar # columnas')),()=>resize(false,l,-w),'remove quitar borrar']
 ]
}
/** Draws lines around or inside the selection. */
export function setBorders(kind:'all'|'outside'|'top'|'bottom'|'none'){
 const [l,top,r,b]=limits(range())
 apply([],new Map(selected().map(id=>{
  const [x,y]=point(id),{border:old='',...style}=sheet().styles.get(id)||{}
  const sides=kind==='none'?'':kind==='all'?'trbl':kind==='outside'?(y===top?'t':'')+(x===r?'r':'')+(y===b?'b':'')+(x===l?'l':''):(kind==='top'?y===top:y===b)?kind[0]:''
  const border=kind==='none'?'':[...'trbl'].filter(s=>(old||'').includes(s)||sides.includes(s)).join('')
  return [id,border?{...style,border}:style]
 })))
}
