import {useRef} from 'react'
import {addSheet,modal,replaceSheet,updateSheet} from '../calc/book'
import {paintChart} from '../calc/charts'
import {allCharts,app,grid,range,sheet} from '../calc/state'
import {Act} from '../components/actions'
import {Field,Plot,useDraft} from '../components/ui'
import type {Chart,ChartKind,SeriesSource} from '../core/charts'
import {column} from '../core/engine'
import {limits} from '../core/language'
import {isNumber} from '../core/types'
import {matrix,pack,unpack} from '../core/workbook'
import {chartReport,gallery,savePicture} from '../dialogs/charts'
import {renameDialog} from '../dialogs/rename'
import {t} from '../language'
import {Actions,rangeLabel} from './parts'

/** One series for each numeric column. The first column holds the labels. */
function compareColumns(){
 const [l,top,r,b]=limits(range()),{active}=app
 if(r<=l||r-l>12||b===top||allCharts().length>=12)throw Error('#LIMIT!')
 const series:SeriesSource[]=[]
 for(let x=l+1;x<=r;x++){
  const source=(i:number)=>({sheet:active,ref:column(i)+(top+1)+':'+column(i)+b})
  if(!matrix(grid(),source(x).ref).some(row=>isNumber(row[0])))throw Error('#VALUE!')
  series.push({label:{sheet:active,ref:column(x)+top},categories:source(l),values:source(x)})
 }
 updateSheet({chart:{type:'bar',range:range(),series},extraCharts:allCharts()})
}
function setKind(type:ChartKind){
 const {chart}=sheet()
 if(chart?.series){
  if(type!=='bar'&&type!=='line')return modal(t('Multiple series','Varias series'),t('Use bars or lines for linked series. Add a chart to use a new range.','Usa barras o líneas para series vinculadas. Añade un gráfico para usar un rango nuevo.'))
  return updateSheet({chart:{...chart,type}})
 }
 const values=matrix(grid(),range())
 if(type==='scatter'&&(values[0].length<2||!values.some(r=>isNumber(r[0])&&isNumber(r.at(-1)))))return modal(t('Scatter','Dispersión'),t('Select two numeric columns for X and Y.','Selecciona dos columnas numéricas para X e Y.'))
 if(!values.some(r=>typeof r.at(-1)==='number'))throw Error('#VALUE!')
 updateSheet({chart:{...chart,series:undefined,range:range(),type}},'CHART '+range()+' '+type.toUpperCase())
}
function duplicateSheet(){
 const {active,sheets}=app
 if(sheets.length>=256)throw Error('#LIMIT!')
 const [clone]=unpack(pack([{...sheet(),chart:null,extraCharts:[]}])),charts=structuredClone(allCharts())
 // Charts of this sheet should point at the copy.
 for(const chart of charts)for(const s of chart.series||[])for(const source of [s.categories,s.values,s.label])if(source?.sheet===active)source.sheet=sheets.length
 addSheet()
 replaceSheet({...clone,name:sheet().name,chart:charts.shift()||null,extraCharts:charts})
}
function ChartSettings({chart,charts}:{chart:Chart;charts:Chart[]}){
 const canvas=useRef<HTMLCanvasElement>(null),[caption,setCaption]=useDraft(chart.caption||''),[ink,setInk]=useDraft(chart.ink||'#03856c')
 const corners:[number,number][]=[[.9,.2],[.1,.2],[.9,.9],[.1,.9]]
 return <>
  <h3>{t('Charts on this sheet','Gráficos en esta hoja')+' · '+charts.length+'/12'}</h3>
  {charts.length<12&&<Act run={()=>{
   if(!matrix(grid(),range()).some(r=>isNumber(r.at(-1))))throw Error('#VALUE!')
   updateSheet({chart:{range:range(),type:'bar'},extraCharts:charts})
  }}>{t('Add chart from selection','Añadir gráfico de la selección')}</Act>}
  {charts.length>1&&<select aria-label={t('Active chart','Gráfico activo')} value={0} onChange={e=>{
   const i=e.target.selectedIndex
   updateSheet({chart:charts[i],extraCharts:charts.filter((_,j)=>j!==i)})
  }}>{charts.map((item,i)=><option key={i} value={i}>{i+1+' · '+(item.caption||item.range)}</option>)}</select>}
  <Plot canvasRef={el=>{canvas.current=el}} draw={c=>paintChart(c,chart)} label={chart.caption||chart.range}/>
  <Field label={t('Chart title','Título del gráfico')} maxLength={80} value={caption} onChange={setCaption}/>
  <Field label={t('Chart colour','Color del gráfico')} type="color" value={ink} onChange={setInk}/>
  <Act run={()=>updateSheet({chart:{...chart,caption,ink}})}>{t('Update chart','Actualizar gráfico')}</Act>
  <p>{chart.series?chart.series.map(s=>app.sheets[s.values.sheet].name+' · '+s.values.ref).join(' / '):chart.range}</p>
  {chart.series&&<Act run={()=>chartReport(chart)}>{t('Inspect chart data','Inspeccionar datos del gráfico')}</Act>}
  <Act run={()=>savePicture(canvas.current)}>{t('Save chart as PNG','Guardar gráfico como PNG')}</Act>
  <Act run={()=>updateSheet({chart:{...chart,pos:chart.pos?null:corners[charts.filter(c=>c.pos).length%4]}})}>{chart.pos?t('Unpin chart','Desanclar gráfico'):t('Pin over grid','Fijar sobre la cuadrícula')}</Act>
  <Act run={()=>updateSheet({chart:charts[1]||null,extraCharts:charts.slice(2)})}>{t('Remove chart','Quitar gráfico')}</Act>
 </>
}
export function InsertPanel(){
 const {chart}=sheet(),kinds:[ChartKind,string][]=[['bar',t('Bars','Barras')],['line',t('Line','Línea')],['area',t('Area','Área')],['dots',t('Dots','Puntos')],['scatter',t('Scatter','Dispersión')]]
 return <>
  <h3 className="chartStart">{t('Chart','Gráfico')+' · '+rangeLabel()}</h3>
  <Act run={compareColumns}>{t('Compare columns','Comparar columnas')}</Act>
  <p>{t('Compare up to 12 numeric columns. Include headings and labels in the first column.','Compara hasta 12 columnas numéricas. Incluye encabezados y etiquetas en la primera columna.')}</p>
  {chart&&<Act primary run={gallery}>{t('Chart gallery','Galería de gráficos')}</Act>}
  <p>{t('Select labels in the first column and numbers in the last. Up to 40 points. Scatter uses all numeric pairs and fits a line.','Selecciona etiquetas en la primera columna y números en la última. Hasta 40 puntos. Dispersión usa todos los pares numéricos y ajusta una recta.')}</p>
  <Actions>{kinds.map(([type,name])=><Act key={type} run={()=>setKind(type)}>{name}</Act>)}</Actions>
  {chart&&<ChartSettings chart={chart} charts={allCharts()}/>}
  <h3>{t('Sheet','Hoja')}</h3>
  <Act run={addSheet}>{t('Add sheet','Añadir hoja')}</Act>
  <Act run={renameDialog}>{t('Rename','Renombrar')}</Act>
  <Act run={duplicateSheet}>{t('Duplicate','Duplicar')}</Act>
 </>
}
