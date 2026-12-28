import type {ReactNode} from 'react'
import {flushSync} from 'react-dom'
import {paintChart} from '../calc/charts'
import {allCharts,app,emit,grid,range,sheet,single} from '../calc/state'
import {Plot} from '../components/ui'
import {column,point} from '../core/engine'
import {limits} from '../core/language'
import {display,download,matrix,report} from '../core/workbook'
import {spanish} from '../language'
import {isPrivate,warn} from '../private/workspace'

/** Shows a page that only the printer sees, and removes it afterwards. */
export function printPage(page:ReactNode){
 app.paper=page
 flushSync(emit)
 try{window.print()}finally{app.paper=null;emit()}
}
/** Prints the selection, or the used area when one cell is selected. */
export function printReport(){
 if(isPrivate())warn(print);else print()
}
function area(){
 if(!single())return range()
 let w=1,h=1
 for(const id of [...grid().used(),...(grid().merged?.keys()||[])]){const [i,j]=point(id);w=Math.max(w,i);h=Math.max(h,j)}
 return 'A1:'+column(w)+h
}
export function writerReport(){
 download(app.title+'.html',new Blob([report(matrix(grid(),area()),app.title)],{type:'text/html'}))
}
function print(){
 const ref=area(),data=matrix(grid(),ref),[l,top]=limits(ref),es=spanish()
 printPage(<>
  <h1>{app.title}</h1><p>{sheet().name+' · '+ref}</p>
  <table><tbody>{data.map((row,i)=><tr key={i}>{row.map((cell,j)=>{
   const id=column(l+j)+(top+i),merged=grid().merged?.get(id)
   if(merged&&merged.root!==id&&merged.l>=l&&merged.t>=top)return null
   const style=sheet().styles.get(id),root=merged?.root===id
   return <td key={j} colSpan={root?Math.min(row.length-j,merged.r-merged.l+1):undefined} rowSpan={root?Math.min(data.length-i,merged.b-merged.t+1):undefined}
    style={{fontWeight:style?.bold?'bold':undefined,...(style?.bg?{backgroundColor:style.bg,color:style.color||'#17314a'}:{}),textAlign:style?.align||(typeof cell==='number'?'right':'left')}}>{display(cell,style,es)}</td>
  })}</tr>)}</tbody></table>
  {allCharts().map((chart,i)=><Plot key={i} draw={c=>paintChart(c,chart)}/>)}
 </>)
}
