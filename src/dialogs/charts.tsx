import {useRef,useState} from 'react'
import {locale,openDialog,selectRange,switchTo} from '../calc/book'
import {paintChart} from '../calc/charts'
import {allCharts,app,sheet} from '../calc/state'
import {Act,Leave,ResultButton} from '../components/actions'
import {Choice,Plot,RowsTable} from '../components/ui'
import {chartSeries,compareSeries,type Chart,type Series} from '../core/charts'
import {limits} from '../core/language'
import {isNumber,type Rows} from '../core/types'
import {download,graph} from '../core/workbook'
import {t} from '../language'

export const savePicture=(canvas:HTMLCanvasElement|null)=>canvas?.toBlob(blob=>{if(blob)download('Penko-Calc.png',blob)})
function ChartCard({chart}:{chart:Chart}){
 const canvas=useRef<HTMLCanvasElement>(null)
 return <section>
  <Plot canvasRef={el=>{canvas.current=el}} draw={c=>paintChart(c,chart)} label={chart.caption||chart.range}/>
  {chart.series?.some(s=>{const [l,t,r,b]=limits(s.values.ref);return (r-l+1)*(b-t+1)>40})&&<p>{t('Showing the first 40 points.','Se muestran los primeros 40 puntos.')}</p>}
  <Act run={()=>chartReport(chart)}>{t('Inspect chart data','Inspeccionar datos del gráfico')}</Act>
  <Act run={()=>savePicture(canvas.current)}>PNG</Act>
 </section>
}
export function gallery(){
 const title=t('Chart gallery','Galería de gráficos'),text=sheet().name+' · '+t('Inspect a series to review its values and open the source cells.','Inspecciona una serie para revisar sus valores y abrir las celdas de origen.')
 if(!sheet().chart)return openDialog({title,text,body:<p>{t('Create a chart under Insert.','Crea un gráfico en Insertar.')}</p>})
 openDialog({title,text,className:'gallery',body:<div className="chartCards">{allCharts().map((chart,i)=><ChartCard key={i} chart={chart}/>)}</div>})
}
function Comparison({series,first,second}:{series:Series[];first:number;second:number}){
 try{
  const diff=compareSeries(series,first,second)
  const rows:Rows=[[t('Category','Categoría'),series[first].name,series[second].name,t('Difference','Diferencia'),'Δ %'],...diff]
  return <>
   <p>{t('Second minus first. Percent uses the absolute first value. Blank if the base is zero.','Segundo menos primero. El porcentaje usa el valor absoluto del primero. Vacío si la base es cero.')}</p>
   <Plot draw={c=>graph(c,diff.map(r=>[r[0],r[3]]),'bar',{caption:t('Difference','Diferencia')})}/>
   <RowsTable rows={rows}/><ResultButton rows={rows}/>
  </>
 }catch{return <p>{t('Choose different series with matching categories.','Elige series distintas con categorías coincidentes.')}</p>}
}
function ChartReport({series}:{series:Series[]}){
 const [index,setIndex]=useState(0),[other,setOther]=useState(0)
 const s=series[index],numbers=s.valuesData.filter(isNumber),sum=numbers.reduce((a,b)=>a+b,0)
 const format=(v:number)=>v.toLocaleString(locale(),{maximumFractionDigits:6})
 const rows:Rows=[[t('Category','Categoría'),s.name],...s.valuesData.map((v,i)=>[s.labels[i]??'',v])]
 return <>
  <Act run={gallery}>{t('Chart gallery','Galería de gráficos')}</Act>
  <Choice label={t('Series','Serie')} items={series.map(s=>String(s.name))} index={index} onChange={setIndex}/>
  {series.length>1&&<Choice label={t('Compare with','Comparar con')} items={[t('None','Ninguna'),...series.map(s=>String(s.name))]} index={other} onChange={setOther}/>}
  <div className="analysisResults">
   {!!numbers.length&&<p>{t('Count','Cantidad')+' '+numbers.length+' · Σ '+format(sum)+' · '+t('Mean','Media')+' '+format(sum/numbers.length)}</p>}
   <Leave run={()=>{switchTo(s.values.sheet);selectRange(s.values.ref)}}>{t('Open source','Abrir origen')+' · '+app.sheets[s.values.sheet].name+' '+s.values.ref}</Leave>
   {other>0?<Comparison series={series} first={index} second={other-1}/>:<><RowsTable rows={rows}/><ResultButton rows={rows}/></>}
  </div>
 </>
}
export function chartReport(chart:Chart){
 openDialog({title:chart.caption||chart.range,body:<ChartReport series={chartSeries(app.sheets,app.active,chart)}/>})
}
