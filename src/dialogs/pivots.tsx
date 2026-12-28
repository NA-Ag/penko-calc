import {useState} from 'react'
import {addSheet,apply,closeDialog,modal,openDialog} from '../calc/book'
import {app,range,single} from '../calc/state'
import {Act} from '../components/actions'
import {Button,Choice} from '../components/ui'
import {column} from '../core/engine'
import {limits} from '../core/language'
import {measures,pivot,pivotWrites,type PivotSpec} from '../core/pivot'
import {errorText,type Rows} from '../core/types'
import {display,matrix} from '../core/workbook'
import {spanish,t} from '../language'

const orders=['source','desc','asc'] as const,shares=['raw','grand','row','column'] as const
const extent=(p:{width:number;height:number})=>'A1:'+column(p.width)+p.height
function PivotEditor({data,headers,base,old}:{data:Rows;headers:string[];base:Pick<PivotSpec,'source'|'table'|'range'>;old?:PivotSpec|null}){
 const [row,setRow]=useState(old?.row??0),[col,setCol]=useState((old?.col??-1)+1),[value,setValue]=useState(old?.value??headers.length-1)
 const [op,setOp]=useState(old?measures.indexOf(old.op):0),[order,setOrder]=useState(orders.indexOf(old?.order??'source')),[share,setShare]=useState(shares.indexOf(old?.share??'raw'))
 const additive=['sum','count'].includes(measures[op]),spec:PivotSpec={...base,headers,row,col:col-1,value,op:measures[op],order:orders[order],share:additive?shares[share]:'raw',width:0,height:0}
 const percent=spec.share!=='raw'
 let rows:Rows|null=null,note=''
 if(spec.row===spec.col)note=t('Choose different row and column fields.','Elige campos diferentes para filas y columnas.')
 else try{
  const result=pivot(data,spec,'Total',t('(blank)','(vacío)'))
  rows=result.rows
  spec.width=rows[0].length;spec.height=rows.length
  note=extent(spec)+' · '+t('Skipped blank or nonnumeric values','Valores vacíos o no numéricos omitidos')+' '+result.skipped+' · '+(old
   ?t('Replaces values and formatting in both areas, including manual edits. Previous area','Reemplaza datos y formatos en ambas áreas, incluidos los cambios manuales. Área anterior')+' '+extent(old)
   :t('Save as .pcalc to refresh later.','Guarda como .pcalc para actualizar después.'))
 }catch(e){note=errorText(e)==='#DATA!'?t('No matching values. Choose a numeric field or count filled cells.','Sin valores compatibles. Elige un campo numérico o cuenta celdas con datos.'):errorText(e)}
 function create(){
  if(!old&&app.sheets.length>=256)throw Error('#LIMIT!')
  const {writes,styles}=pivotWrites(rows!,old,percent)
  if(writes.some(([,v])=>v.length>32767))throw Error('#LIMIT!')
  closeDialog()
  if(!old)addSheet()
  apply(writes,styles,{pivot:spec})
 }
 return <>
  <div className="pivotFields">
   <Choice label={t('Rows','Filas')} items={headers} index={row} onChange={setRow}/>
   <Choice label={t('Columns','Columnas')} items={[t('None','Ninguna'),...headers]} index={col} onChange={setCol}/>
   <Choice label={t('Values','Valores')} items={headers} index={value} onChange={setValue}/>
   <Choice label={t('Summarize by','Resumir por')} items={[t('Sum','Suma'),t('Count filled','Contar con datos'),t('Average','Promedio'),t('Minimum','Mínimo'),t('Maximum','Máximo'),t('Median','Mediana')]} index={op} onChange={setOp}/>
   <Choice label={t('Sort rows','Ordenar filas')} items={[t('Source order','Orden original'),t('Largest first','Mayor primero'),t('Smallest first','Menor primero')]} index={order} onChange={setOrder}/>
   <Choice label={t('Show values as','Mostrar valores como')} disabled={!additive} items={[t('Values','Valores'),t('% of grand total','% del total general'),t('% of row','% de la fila'),t('% of column','% de la columna')]} index={share} onChange={setShare}/>
  </div>
  <div className="pivotPreview">{rows&&<table><tbody>{(rows.length>8?[...rows.slice(0,6),['…'],rows.at(-1)!]:rows).map((line,i)=><tr key={i}>{line.map((v,j)=><td key={j}>{percent&&j?display(v,{format:'percent'},spanish()):String(v)}</td>)}</tr>)}</tbody></table>}</div>
  <p>{note}</p>
  <Act primary disabled={!rows} run={create}>{old?t('Replace summary','Reemplazar resumen'):t('Create on new sheet','Crear en hoja nueva')}</Act>
  <Button onClick={closeDialog}>{t('Cancel','Cancelar')}</Button>
 </>
}
/** Creates a pivot table from the selection, or edits the one on this sheet. */
export function pivotDialog(old?:PivotSpec|null){
 const {x,y,active,sheets}=app,source=old?.source??active,tables=sheets[source]?.tables||{}
 const table=old?old.table:Object.keys(tables).find(name=>tables[name]===range())||(single()?Object.keys(tables).find(name=>{
  const [l,a,r,b]=limits(tables[name])
  return x>=l&&x<=r&&y>=a&&y<=b
 }):undefined)
 if(table&&!Object.hasOwn(tables,table))throw Error('#TABLE!')
 const ref=table?tables[table]:old?.range??range()
 if(!sheets[source]||old&&source===active)throw Error('#REF!')
 const [,top,,b]=limits(ref)
 if(top===b)return modal(t('Select your data','Selecciona los datos'),t('Select headings and at least one row of records. Leave out any totals.','Selecciona los encabezados y al menos una fila de datos. Excluye los totales.'))
 const data=matrix(sheets[source].grid,ref),headers=data[0].map(String)
 if(headers.some(h=>!h.trim())||new Set(headers.map(h=>h.trim().toUpperCase())).size!==headers.length)throw Error('#HEADER!')
 if(old&&JSON.stringify(old.headers)!==JSON.stringify(headers))return modal(t('Headings changed','Cambiaron los encabezados'),t('Create a new pivot table from the updated range.','Crea una tabla dinámica a partir del rango actualizado.'))
 openDialog({title:t('Pivot table','Tabla dinámica'),text:sheets[source].name+' · '+ref,body:<PivotEditor data={data} headers={headers} base={{source,table,range:ref}} old={old}/>})
}
