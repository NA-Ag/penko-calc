import {flushSync} from 'react-dom'
import {column,indexMerges,point} from '../core/engine'
import {limits,shift} from '../core/language'
import {t} from '../language'
import {apply,attempt,closeDialog,modal,problem,select,updateSheet} from './book'
import {app,emit,grid,range,selected,sheet} from './state'
import {fittingWidths} from './viewport'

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
