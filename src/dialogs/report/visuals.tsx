import type {CSSProperties} from 'react'
import {Button} from '../../components/ui'
import {nextPeriod,type Insights,type TileKind,type View} from '../../core/insights'
import {isNumber,type Rows,type Value} from '../../core/types'
import {t} from '../../language'

export type VisualKind='heat'|'flow'|'funnel'|'forecast'
export const visuals=():Record<VisualKind,string>=>({heat:t('Heatmap','Mapa de calor'),flow:t('Waterfall','Cascada'),funnel:t('Funnel','Embudo'),forecast:t('Forecast','Pronóstico')})
export const isVisual=(kind:TileKind):kind is VisualKind=>['heat','flow','funnel','forecast'].includes(kind)
export const shown=(v:Value|null)=>v===''||v===null?t('(blank)','(vacío)'):String(v)
/** What the parts of a report need to draw and filter. */
export interface ReportContext{
 view:View;data:Rows;headers:string[];names:string[];info:Insights
 format:(v:number|null)=>string
 toggleFilter:(i:number,value:Value)=>void
 pickBoth:(a:Value,b:Value)=>void
}
const Hint=({children}:{children:string})=><small>{children}</small>

function Heatmap({view,data,headers,info,format,pickBoth}:ReportContext){
 const [a,b]=view.dims,cells=info.breakdown(a,b)
 const cols=[...new Set(info.selected.map(i=>data[i][b]))],rows=[...cells.keys()]
 let max=0
 for(const entries of cells.values())for(const v of entries.values())max=Math.max(max,Math.abs(v||0))
 return <>
  <table className="heatGrid"><tbody>
   <tr><th>{headers[a]}</th>{cols.slice(0,20).map((key,i)=><th key={i}>{shown(key)}</th>)}</tr>
   {rows.slice(0,40).map((key,i)=><tr key={i}><th>{shown(key)}</th>{cols.slice(0,20).map((col,j)=>{
    const v=cells.get(key)!.get(col)
    if(v==null)return <td key={j}>—</td>
    const strength=max?Math.abs(v)/max:0
    return <td key={j}><Button title={shown(key)+' · '+shown(col)} onClick={()=>pickBoth(key,col)}
     style={{background:'color-mix(in srgb, '+(v<0?'#a63729':'var(--tone)')+' '+(9+91*strength)+'%, white)',color:strength>.58?'white':'#172739'}}>{format(v)}</Button></td>
   })}</tr>)}
  </tbody></table>
  <Hint>{t('Click a cell to select both groups.','Pulsa una celda para seleccionar ambos grupos.')+' '+Math.min(40,rows.length)+' / '+rows.length+' × '+Math.min(20,cols.length)+' / '+cols.length}</Hint>
 </>
}
function Forecast({view,names,info,format,axis}:ReportContext&{axis:number}){
 const series=Array.from(info.breakdown(axis),([key,cells]):[Value,number|null]=>[key,cells.get(null)??null])
 const dates=/^(date|fecha|month|mes)$/.test(names[axis])&&series.some(([x])=>typeof x==='string'||isNumber(x)&&x>366)
 const fit=axis===view.measure?null:nextPeriod(series,dates)
 if(!fit)return <Hint>{t('Choose a separate period field in Design dashboard. Use at least three evenly spaced numbers or monthly dates, with one result per period.','Elige otro campo de período en Diseñar panel. Usa al menos tres números a intervalos iguales o fechas mensuales, con un resultado por período.')}</Hint>
 const points:[string,number][]=[...fit.points.slice(-24).map(([x,v]):[string,number]=>[String(x),Number(v)]),[fit.label,fit.estimate]]
 const max=Math.max(...points.map(p=>Math.abs(p[1])))||1,mixed=points.some(p=>p[1]<0)
 return <>
  <div className="estimate">{fit.label+'   ≈   '+format(fit.estimate)}</div>
  <Hint>{t('Linear estimate from ','Estimación lineal a partir de ')+fit.points.length+t(' periods. No seasonality.',' períodos. Sin estacionalidad.')+(isNumber(fit.r2)?'   R² '+format(fit.r2):'')}</Hint>
  <div className="forecastPlot" style={mixed?undefined:{background:'linear-gradient(transparent 99%,#bbcbca 100%)'}}>{points.map(([label,v],i)=>{
   const name=label+' · '+format(v)
   return <div key={i} role="img" tabIndex={0} title={name} aria-label={name}><i style={{height:Math.abs(v)/max*(mixed?49:95)+'%',bottom:!mixed?'0':v>=0?'50%':50+v/max*49+'%'}}/></div>
  })}</div>
  {fit.r2!=null&&fit.r2<.5&&<Hint>{t('The line explains less than half the historical variation. Treat the estimate cautiously.','La recta explica menos de la mitad de la variación histórica. Interpreta la estimación con cautela.')}</Hint>}
  <Hint>{points[0][0]+' → '+fit.label+t(' · Striped bar is the estimate.',' · La barra rayada es la estimación.')}</Hint>
 </>
}
interface Step{key:Value;v:number;start:number;end:number;last?:boolean}
function Steps({view,info,format,toggleFilter,waterfall}:ReportContext&{waterfall:boolean}){
 const [a]=view.dims,series=Array.from(info.breakdown(a),([key,cells]):[Value,number|null]=>[key,cells.get(null)??null])
 if(waterfall&&!['sum','count'].includes(view.op))return <Hint>{t('Choose Sum or Count filled for additive steps.','Elige Suma o Contar con datos para sumar los pasos.')}</Hint>
 const values=series.filter((item):item is [Value,number]=>isNumber(item[1])&&(waterfall||item[1]>=0))
 if(values.length<series.length)return <Hint>{t('Each group needs a value. Funnels require nonnegative values.','Cada grupo necesita un valor. Los embudos requieren valores no negativos.')}</Hint>
 if(series.length>100)return <Hint>{t('Filter to 100 groups or fewer.','Filtra hasta tener 100 grupos o menos.')}</Hint>
 if(!waterfall)values.sort((a,b)=>b[1]-a[1])
 let total=0
 const steps=values.map(([key,v]):Step=>{
  const start=waterfall?total:0
  total=start+v
  return {key,v,start,end:total}
 })
 if(waterfall)steps.push({key:'',v:total,start:0,end:total,last:true})
 const lo=Math.min(0,...steps.map(s=>s.end)),hi=Math.max(0,...steps.map(s=>s.end)),scale=hi-lo||1
 return <>
  <Hint>{waterfall?t('Running total in source order','Total acumulado en orden de origen'):t('Ranked by size, not conversion rates','Ordenado por tamaño, sin tasas de conversión')}</Hint>
  {steps.map((s,i)=>{
   const width=Math.abs(s.v)/scale*100
   const style:CSSProperties={width:width+'%',left:(waterfall?(Math.min(s.start,s.end)-lo)/scale*100:(100-width)/2)+'%',background:s.last?'#20344b':s.v<0?'#ad4835':undefined}
   return <Button key={i} className="vizStep" disabled={s.last} onClick={()=>toggleFilter(a,s.key)}><span>{s.last?t('Total','Total'):shown(s.key)}</span><div><i style={style}/></div><b>{format(s.v)}</b></Button>
  })}
 </>
}
export function VisualTile({kind,...context}:ReportContext&{kind:VisualKind}){
 const {view,headers,info}=context,[a,b]=view.dims,axis=kind==='forecast'?view.period??a:a
 return <div className="vizBody">
  <strong>{visuals()[kind]+' · '+headers[axis]+(kind==='heat'?' × '+headers[b]:'')}</strong>
  {!!info.selected.length&&(kind==='heat'?<Heatmap {...context}/>:kind==='forecast'?<Forecast {...context} axis={axis}/>:<Steps {...context} waterfall={kind==='flow'}/>)}
 </div>
}
