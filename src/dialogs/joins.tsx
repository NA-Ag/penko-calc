import {Fragment,useState} from 'react'
import {modal,newRows,openDialog,select,updateSheet} from '../calc/book'
import {app,sheet} from '../calc/state'
import {Leave,ResultButton} from '../components/actions'
import {Button,Choice,RowsTable} from '../components/ui'
import {joinTables,transform,type JoinSide,type JoinSpec,type Recipe} from '../core/analysis'
import {column} from '../core/engine'
import {errorText,type Rows} from '../core/types'
import {matrix} from '../core/workbook'
import {t} from '../language'
import {CleanupEditor} from './analysis'
import {reportStudio} from './report/ReportStudio'

interface Source{sheet:number;table:string;ref:string}
interface Side{source:number;key:number}
const modes:JoinSpec['mode'][]=['left','inner','anti','full','append']
const readSource=(s:Source)=>matrix(app.sheets[s.sheet].grid,s.ref)
export function ReportOnRows({rows}:{rows:Rows}){
 return <Leave run={()=>{newRows(rows);select(rows[0].length,rows.length,true);reportStudio()}}>{t('New sheet and interactive report','Hoja nueva e informe interactivo')}</Leave>
}
/** Picks the columns that share a heading, preferring the ones that look like a code. */
function suggestKeys(left:Rows,right:Rows):[number,number]|null{
 const clean=(v:unknown)=>String(v).trim().toLowerCase()
 const names=new Map(right[0].map((h,i)=>[clean(h),i])),common=left[0].map((h,i)=>({name:clean(h),i})).filter(c=>names.has(c.name))
 const best=common.find(c=>/(^id$|id$|code|código|sku|clave)/.test(c.name))||common[0]
 return best?[best.i,names.get(best.name)!]:null
}
function JoinEditor({sources,saved,start}:{sources:Source[];saved?:JoinSpec|null;start:[Side,Side]}){
 const [sides,setSides]=useState(start),[mode,setMode]=useState(saved?modes.indexOf(saved.mode):0),[fold,setFold]=useState(saved?.fold?1:0),[cleanup,setCleanup]=useState<Recipe|null>(saved?.cleanup||null)
 const [version,setVersion]=useState(0),stack=modes[mode]==='append'
 const names=sources.map(s=>app.sheets[s.sheet].name+' · '+s.table)
 const parts=sides.map(({source,key})=>{
  const data=readSource(sources[source]),headers=data[0].map(String)
  return {data,headers,spec:{sheet:sources[source].sheet,table:sources[source].table,heading:headers[key]} as JoinSide}
 })
 const [a,b]=parts,spec:JoinSpec={left:a.spec,right:b.spec,mode:modes[mode],fold:!!fold}
 function pickTable(i:0|1,source:number){
  const next:[Side,Side]=[...sides]
  next[i]={source,key:0}
  const keys=suggestKeys(readSource(sources[next[0].source]),readSource(sources[next[1].source]))
  setSides(keys?[{...next[0],key:keys[0]},{...next[1],key:keys[1]}]:next)
 }
 const pickKey=(i:0|1,key:number)=>setSides(i?[sides[0],{...sides[1],key}]:[{...sides[0],key},sides[1]])
 function buttons(rows:Rows,recipe?:Recipe|null){
  const relationship:JoinSpec=recipe?.steps.length?{...spec,cleanup:recipe}:spec
  return <>
   <Leave run={()=>updateSheet({relationship})}>{sheet().relationship?t('Replace saved join','Reemplazar combinación'):t('Save join','Guardar combinación')}</Leave>
   <ResultButton rows={rows}/>
   {rows.length>1&&rows[0].length>1&&<ReportOnRows rows={rows}/>}
  </>
 }
 function result(){
  try{
   const {rows,missing,multiple,profiles,unmatchedRight}=joinTables(a.data,b.data,spec),headers=rows[0].map(String),same=JSON.stringify(headers)
   const source='A1:'+column(headers.length)+rows.length
   return <>
    <div className="joinDiagram">{parts.map((part,i)=>{
     const p=profiles?.[i]
     return <Fragment key={i}>{i>0&&<strong>{stack?'+':'↔'}</strong>}<div>
      <strong>{part.spec.table+(stack?'':' · '+part.spec.heading)}</strong>
      <div>{part.data.length-1+t(' rows',' filas')}</div>
      {p&&<small>{p.distinct+t(' unique · ',' únicos · ')+p.blanks+t(' blank · ',' vacíos · ')+p.duplicates+t(' repeats',' repetidos')}</small>}
     </div></Fragment>
    })}</div>
    <p>{t('Output rows','Filas resultantes')+' '+(rows.length-1)+(stack?'':t(' · Unmatched left / right ',' · Sin pareja izquierda / derecha ')+missing+' / '+unmatchedRight)}</p>
    {!!multiple&&!stack&&<p className="joinWarning">{multiple+t(' left rows have several matches. Check for repeated amounts before summing.',' filas izquierdas tienen varias coincidencias. Revisa los importes repetidos antes de sumar.')}</p>}
    {cleanup?.steps.length&&JSON.stringify(cleanup.headers)!==same?<>
     <p>{t('Headings changed. Restore the previous choices or reset the cleanup steps.','Cambiaron los encabezados. Restaura las opciones anteriores o reinicia los pasos de limpieza.')}</p>
     <Button onClick={()=>{setCleanup(null);setVersion(version+1)}}>{t('Reset steps','Reiniciar pasos')}</Button>
    </>:rows.length<2?<>
     <p>{t('No records. Try another key or matching option.','Sin registros. Prueba otra clave u opción de comparación.')}</p>
     <RowsTable rows={rows}/>{buttons(rows,cleanup)}
    </>:<CleanupEditor key={version+same} data={rows} source={source} saved={cleanup?.steps.length?cleanup:null} columnLabel={t('Clean column','Limpiar columna')} actions={buttons} onSteps={steps=>setCleanup({range:source,headers,steps})}/>}
   </>
  }catch(e){return <p>{errorText(e)==='#LIMIT!'?t('Result exceeds 100,000 cells or the column limit.','El resultado supera 100 000 celdas o el límite de columnas.'):stack?t('Both tables need the same unique headings, in any order.','Ambas tablas necesitan los mismos encabezados únicos, en cualquier orden.'):t('Check the column names. Each must be unique and filled.','Comprueba los nombres de columna. Deben ser únicos y no estar vacíos.')}</p>}
 }
 return <>
  <div className="pivotFields">
   {([0,1] as const).map(i=><Fragment key={i}>
    <Choice label={i?t('Right table','Tabla derecha'):t('Left table','Tabla izquierda')} items={names} index={sides[i].source} onChange={n=>pickTable(i,n)}/>
    <Choice label={i?t('Right key','Clave derecha'):t('Left key','Clave izquierda')} items={parts[i].headers} index={sides[i].key} hidden={stack} onChange={n=>pickKey(i,n)}/>
   </Fragment>)}
   <Choice label={t('Keep','Conservar')} items={[t('All left rows','Toda la izquierda'),t('Matches only','Solo coincidencias'),t('Unmatched left rows','Izquierda sin pareja'),t('Both tables','Ambas tablas'),t('Stack rows by heading','Apilar filas por encabezado')]} index={mode} onChange={setMode}/>
   <Choice label={t('Text matching','Comparación de texto')} items={[t('Exact','Exacta'),t('Ignore case and outer spaces','Ignorar mayúsculas y espacios externos')]} index={fold} hidden={stack} onChange={setFold}/>
  </div>
  <div>{result()}</div>
 </>
}
export function joinDialog(saved?:JoinSpec|null){
 const title=t('Join tables','Combinar tablas')
 const sources=app.sheets.flatMap((s,sheet):Source[]=>Object.entries(s.tables).map(([table,ref])=>({sheet,table,ref})))
 function locate(side:JoinSide):Side|null{
  const source=sources.findIndex(s=>s.sheet===side.sheet&&s.table===side.table)
  if(source<0)return null
  const key=readSource(sources[source])[0].map(String).indexOf(side.heading)
  return key<0?null:{source,key}
 }
 let start:[Side|null,Side|null]|null=null
 if(sources.length>1){
  if(saved)start=[locate(saved.left),locate(saved.right)]
  else{
   const keys=suggestKeys(readSource(sources[0]),readSource(sources[1]))||[0,0]
   start=[{source:0,key:keys[0]},{source:1,key:keys[1]}]
  }
 }
 if(!start?.[0]||!start[1])return modal(title,t('Create two named tables under Data. If a saved table or key changed, create a new join.','Crea dos tablas con nombre en Datos. Si cambió una tabla o clave guardada, crea otra combinación.'))
 openDialog({title,className:'joinStudio',text:t('Match keys across named tables. Blank keys never match. Each matching pair produces a row.','Une tablas con nombre por clave. Las claves vacías no coinciden. Cada par coincidente genera una fila.'),body:<JoinEditor sources={sources} saved={saved} start={[start[0],start[1]]}/>})
}
export function refreshJoin(){
 const spec=sheet().relationship!
 const read=(side:JoinSide)=>{
  const source=app.sheets[side.sheet]
  if(!source||!Object.hasOwn(source.tables,side.table))throw Error('#REF!')
  return matrix(source.grid,source.tables[side.table])
 }
 try{
  const {rows}=joinTables(read(spec.left),read(spec.right),spec)
  newRows(spec.cleanup?transform(rows,spec.cleanup):rows)
 }catch(e){
  modal(t('Refresh stopped','Actualización detenida'),t('Open Run saved join to check the tables, headings, cleanup steps and output size.','Abre Ejecutar combinación guardada para revisar tablas, encabezados, pasos de limpieza y tamaño del resultado.')+' '+errorText(e))
 }
}
