import {chartSeries,drawSeries,type Chart} from '../core/charts'
import {graph,matrix} from '../core/workbook'
import {app,grid} from './state'

/** Draws a chart from the current values of the active sheet. */
export function paintChart(canvas:HTMLCanvasElement,chart:Chart){
 if(!chart.series)return graph(canvas,matrix(grid(),chart.range),chart.type,chart)
 const data=chartSeries(app.sheets,app.active,chart)
 if(chart.type==='scatter'||chart.type==='area'&&data.length===1){
  const [s]=data
  return graph(canvas,s.labels.map((v,i)=>[v,s.valuesData[i]]),chart.type,chart)
 }
 drawSeries(canvas,data,chart.type,chart.caption||'',chart.ink)
}
