import {useLayoutEffect,useMemo,useRef,useState,type DragEvent,type ReactNode} from 'react'
import {locale,modal,openDialog,select,updateDialog,updateSheet,newRows} from '../../calc/book'
import {sheet} from '../../calc/state'
import {Leave} from '../../components/actions'
import {Button,Choice,Field,RowsTable} from '../../components/ui'
import {aggregations,boardLayout,compareSelections,dashboardTemplate,insights,type Bar,type Filter,type Idea,type Insights,type Tile,type TileKind,type View} from '../../core/insights'
import {errorText,type Rows,type Value} from '../../core/types'
import {t} from '../../language'
import {Board} from './Board'
import {prepareReport,type Report} from './setup'
import {shown,visuals,type ReportContext} from './visuals'

const reportTitle=()=>t('Interactive report','Informe interactivo')
const allRecords=()=>t('All records','Todos los registros')
function question(idea:Idea,headers:string[]){
 const measure=headers[idea.measure],group=headers[idea.dims[0]]
 return idea.op==='count'?t('How many rows per ','¿Cuántas filas por ')+group+'?'
  :idea.op==='ratio'?t('Profit margin by ','Margen de ganancia por ')+group
  :(idea.op==='sum'?t('Total ','Total de '):t('Average ','Promedio de '))+measure+t(' by ',' por ')+group
}
/** A bar chart whose bars filter the rest of the report. */
function BarChart({context,index,tile,onSwap,dragging}:{context:ReportContext;index:number;tile?:boolean;onSwap:()=>void;dragging:{current:number|null}}){
 const {view,headers,info,format,toggleFilter}=context,dim=view.dims[index],group=info.groups[index],[limit,setLimit]=useState(25)
 const max=group.reduce((a,row)=>Math.max(a,Math.abs(row.value||0)),0)||1,other=()=>dragging.current===1-index
 const bar=(item:Bar,i:number)=><Button key={i} className="biBar" aria-pressed={view.filters.some(f=>f.i===dim&&f.value===item.key)} onClick={()=>toggleFilter(dim,item.key)}>
  <span title={shown(item.key)}>{shown(item.key)}</span>
  <i><i className={item.value!==null&&item.value<0?'negative':undefined} style={{width:100*Math.abs(item.value||0)/max+'%'}}/></i>
  <b>{format(item.value)}</b>
 </Button>
 return <div className={'biChart'+(tile?' tilePlot':'')} onDragOver={e=>{if(other())e.preventDefault()}} onDrop={e=>{e.preventDefault();if(other())onSwap()}}>
  <strong draggable={!tile} title={tile?undefined:t('Drag to swap charts','Arrastra para intercambiar gráficos')} style={tile?{cursor:'default'}:undefined}
   onDragStart={(e:DragEvent)=>{dragging.current=index;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',headers[dim])}}
   onDragEnd={()=>{dragging.current=null}}>{headers[dim]+' · '+group.length}</strong>
  <div>
   {group.slice(0,limit).map(bar)}
   {group.length>limit&&<Button onClick={()=>setLimit(limit+25)}>{t('More groups','Más grupos')}</Button>}
  </div>
 </div>
}
/** The source rows behind the result, and the buttons that copy them. */
function Records({context,left,top,report}:{context:ReportContext;left:number;top:number;report:()=>Rows}){
 const {view,data,headers,info,format}=context,{selected,flags,bounds}=info
 const [onlyFlags,setOnlyFlags]=useState(false),[page,setPage]=useState(0),ids=onlyFlags?[...flags]:selected
 const cols=[...new Set([view.measure,...view.dims,...(view.op==='ratio'?[view.denominator]:[]),...headers.keys()])].slice(0,40)
 return <>
  <div className="biTop">
   <strong>{t('Source rows','Filas de origen')+' · '+selected.length+' / '+(data.length-1)}</strong>
   {bounds&&<>
    <Button disabled={!flags.size} aria-pressed={onlyFlags} onClick={()=>{setOnlyFlags(!onlyFlags);setPage(0)}}>{t('Outliers','Atípicos')+' · '+flags.size}</Button>
    <small>{t('1.5 × IQR · outside','1,5 × RIC · fuera de')+' '+format(bounds[0])+' … '+format(bounds[1])}</small>
   </>}
   <Leave run={()=>newRows(report())}>{t('Report to new sheet','Informe en hoja nueva')}</Leave>
   <Leave run={()=>newRows([headers,...ids.map(i=>data[i])])}>{t('Rows to new sheet','Filas en hoja nueva')}</Leave>
  </div>
  <div>
   <div className="biTop">
    <Button disabled={page===0} onClick={()=>setPage(page-1)}>←</Button>
    <span>{page+1+' / '+Math.max(1,Math.ceil(ids.length/20))}</span>
    <Button disabled={(page+1)*20>=ids.length} onClick={()=>setPage(page+1)}>→</Button>
   </div>
   <div className="pivotPreview"><table><tbody>
    <tr><th>{t('Row','Fila')}</th>{cols.map(j=><th key={j}>{headers[j]}</th>)}</tr>
    {ids.slice(page*20,page*20+20).map(i=><tr key={i}>
     <td><Leave run={()=>select(left+view.measure,top+i)}>{(flags.has(i)?'◆ ':'')+(top+i)}</Leave></td>
     {cols.map(j=><td key={j}>{shown(data[i][j])}</td>)}
    </tr>)}
   </tbody></table></div>
  </div>
 </>
}
function ReportStudio({report:{view:initial,data,headers,names,ideas,origin,left,top}}:{report:Report}){
 const [view,setView]=useState(initial),[turn,setTurn]=useState(0),[status,setStatus]=useState('')
 const [name,setName]=useState(initial.name),[scenario,setScenario]=useState(String(initial.shift))
 const [customizing,setCustomizing]=useState(false),[designing,setDesigning]=useState(false),[presenting,setPresenting]=useState(false)
 const [layouts,setLayouts]=useState<Tile[][]>([]),[past,setPast]=useState<Filter[][]>([])
 const [column,setColumn]=useState(view.dims[0]),[query,setQuery]=useState(''),[choice,setChoice]=useState(0)
 const dragging=useRef<number|null>(null),host=useRef<HTMLDivElement>(null),added=useRef(false)
 const {baseline=null,board}=view
 const lat=names.findIndex(h=>['latitude','lat','latitud'].includes(h)),lon=names.findIndex(h=>['longitude','lon','lng','longitud'].includes(h))
 function change(patch:Partial<View>){
  setView({...view,...patch});setStatus('');setTurn(turn+1)
 }
 const filterBy=(filters:Filter[],more:Partial<View>={})=>{setPast([...past,view.filters].slice(-30));change({...more,filters})}
 function toggleFilter(i:number,value:Value,add=false){
  const match=(f:Filter)=>f.i===i&&f.value===value
  if(view.filters.some(match)){if(!add)filterBy(view.filters.filter(f=>!match(f)))}
  else if(view.filters.length<16)filterBy([...view.filters,{i,value}])
  else setStatus(t('Up to 16 filter values.','Hasta 16 valores de filtro.'))
 }
 function pickBoth(a:Value,b:Value){
  const filters=view.filters.filter(f=>!view.dims.includes(f.i))
  if(filters.length>14)return setStatus(t('Remove a filter first.','Primero quita un filtro.'))
  filterBy([...filters,{i:view.dims[0],value:a},{i:view.dims[1],value:b}])
 }
 function changeBoard(next:Tile[]){
  if(next===board||next.some(b=>b.y+b.h>120))return setStatus(t('Move a tile higher to make room.','Sube un elemento para hacer espacio.'))
  setLayouts([...layouts,board!].slice(-24))
  const period=names.findIndex(h=>/^(fecha|date|period|período|periodo|week|semana)$/.test(h))
  change({board:next,...(next.some(b=>b.kind==='forecast')&&view.period==null&&period>=0?{period}:{})})
 }
 function addTile(kind:TileKind){
  added.current=true
  changeBoard([...board!,{kind,x:0,y:Math.max(...board!.map(b=>b.y+b.h)),w:kind==='note'?6:8,h:kind==='note'?3:5,text:''}])
 }
 useLayoutEffect(()=>{
  if(!added.current)return
  added.current=false
  const tile=host.current?.closest('dialog')?.querySelector('.boardTile:last-child')
  tile?.scrollIntoView({block:'nearest'});tile?.querySelector('textarea')?.focus()
 },[board])
 function tidy(){
  const next:Tile[]=[]
  for(const b of [...board!].sort((a,b)=>a.y-b.y||a.x-b.x)){
   let x=0,y=0
   while(next.some(a=>a.x<x+b.w&&x<a.x+a.w&&a.y<y+b.h&&y<a.y+a.h)){if(++x+b.w>12){x=0;y++}}
   next.push({...b,x,y})
  }
  changeBoard(next)
 }
 const swap=()=>change({dims:[view.dims[1],view.dims[0]]})
 function save(){
  const label=name.trim(),views=sheet().views||[],existing=views.find(v=>v.name===label)
  if(!label||!existing&&views.length>=16)return setStatus(t('Enter a name. Up to 16 views per sheet.','Escribe un nombre. Hasta 16 vistas por hoja.'))
  const copy=structuredClone({...view,name:label})
  if(updateSheet({views:existing?views.map(v=>v===existing?copy:v):[...views,copy]})===false)return
  setStatus(t('Saved in workbook · .pcalc','Guardada en el libro · .pcalc'))
 }
 function present(){
  const on=!presenting
  setPresenting(on)
  updateDialog({className:'reportStudio'+(on?' biPresent':''),title:on?name.trim()||origin:reportTitle()})
  host.current?.closest('dialog')?.scrollTo(0,0)
 }
 const {measure,op,denominator,shift,filters,dims}=view
 const result=useMemo(():{info:Insights;previous?:Insights}|{error:string}=>{
  try{return {info:insights(data,view),previous:baseline?insights(data,{...view,filters:baseline}):undefined}}catch(e){return {error:errorText(e)}}
 },[data,measure,op,denominator,shift,filters,dims,baseline])
 const operations=[t('Sum','Suma'),t('Average','Promedio'),t('Count filled','Contar con datos'),t('Distinct count','Valores únicos'),t('Minimum','Mínimo'),t('Maximum','Máximo'),t('Ratio of sums','Razón de sumas')]
 const caption=operations[aggregations.indexOf(op)]+' · '+headers[measure]+(op==='ratio'?' / '+headers[denominator]:'')
 const number=new Intl.NumberFormat(locale(),{maximumFractionDigits:4}),percent=new Intl.NumberFormat(locale(),{style:'percent',maximumFractionDigits:2})
 const format=(v:number|null)=>v==null?'—':(op==='ratio'?percent:number).format(v)
 const choices=useMemo(()=>[...new Set(data.slice(1).map(row=>row[column]))].filter(v=>shown(v).toLowerCase().includes(query.toLowerCase())),[data,column,query])
 const listed=choices.slice(0,500),describe=(f:Filter)=>headers[f.i]+' = '+shown(f.value)
 const info='info' in result?result.info:null

 return <>
  <div ref={host} className="biTop">
   <strong>{origin}</strong>
   <Field label={t('View name','Nombre de vista')} maxLength={80} value={name} onChange={v=>{setName(v);setStatus('')}}/>
   <span role="status">{status}</span>
   <Button primary onClick={save}>{(sheet().views||[]).some(v=>v.name===name.trim())?t('Replace view','Reemplazar vista'):t('Save view','Guardar vista')}</Button>
  </div>
  <div className="biGuide">{!!ideas.length&&<strong>{t('Ask your data','Pregúntale a tus datos')}</strong>}
   {ideas.map((idea,i)=><Button key={i} onClick={()=>{setScenario('0');change({...structuredClone(idea),shift:0})}}>{question(idea,headers)}</Button>)}
  </div>
  <div className="biTop">
   <strong aria-live="polite">{info&&(op==='count'&&info.included===info.selected.length?t('Rows','Filas'):caption)+'  ·  '+info.selected.length+' / '+(data.length-1)+' '+t('rows','filas')}</strong>
   <Button aria-expanded={customizing} onClick={()=>setCustomizing(!customizing)}>{t('Customize','Personalizar')}</Button>
   <Button onClick={()=>{if(!designing&&!board)change({board:boardLayout(view.layout??0)});setDesigning(!designing)}}>{designing?t('Finish design','Terminar diseño'):t('Design dashboard','Diseñar panel')}</Button>
   <Button onClick={swap}>{t('Swap charts','Intercambiar gráficos')}</Button>
   <Button className="boardShow" onClick={present}>{presenting?t('Back to editing','Volver a editar'):t('Present','Presentar')}</Button>
  </div>
  <div className="biSettings" hidden={!customizing}>
   <div className="biControls">
    <Choice label={t('Measure','Medida')} items={headers} index={measure} onChange={i=>change({measure:i})}/>
    <Choice label={t('Calculate','Calcular')} items={operations} index={aggregations.indexOf(op)} onChange={i=>change({op:aggregations[i]})}/>
    <Choice label={t('Divide by','Dividir por')} items={headers} index={denominator} hidden={op!=='ratio'} onChange={i=>change({denominator:i})}/>
    {([0,1] as const).map(i=><Choice key={i} label={i?t('Break down by','Desglosar por'):t('Group by','Agrupar por')} items={headers} index={dims[i]} onChange={n=>{
     const rest=n===dims[1-i]?dims[i]:dims[1-i]
     change({dims:i?[rest,n]:[n,rest]})
    }}/>)}
    <label>{t('Scenario Δ %','Escenario Δ %')}<Field label={t('Scenario change','Cambio del escenario')} type="number" min={-10000} max={10000} step="any" value={scenario}
     onChange={v=>{setScenario(v);change({shift:Math.max(-10000,Math.min(10000,Number(v)||0))})}} onBlur={()=>setScenario(String(shift))}/></label>
    <Choice label={t('Layout','Diseño')} hidden={!!board} items={[t('Equal width','Ancho igual'),t('Wider first','Primero más ancho'),t('Wider second','Segundo más ancho'),t('Stacked','En columna')]} index={view.layout??0} onChange={i=>change({layout:i})}/>
   </div>
   <div className="biFilters">
    <Choice label={t('Filter','Filtrar')} items={headers} index={column} onChange={i=>{setColumn(i);setQuery('');setChoice(0)}}/>
    <Field label={t('Find a value','Buscar un valor')} value={query} onChange={v=>{setQuery(v);setChoice(0)}}/>
    <Choice label={t('Value','Valor')} items={listed.map(shown)} index={choice} onChange={setChoice}/>
    <span>{choices.length>500?'500 / '+choices.length:choices.length}</span>
    <Button onClick={()=>{if(choice<listed.length)toggleFilter(column,listed[choice],true)}}>{t('Add filter','Añadir filtro')}</Button>
   </div>
  </div>
  <div className="boardShelf" hidden={!designing}>{designing&&board&&<>
   <div className="templateRow"><strong>{t('Replace layout','Reemplazar diseño')}</strong>
    {[t('Category explorer','Explorar categorías'),t('Contribution breakdown','Análisis de contribuciones'),t('Trend outlook','Tendencias')].map((label,i)=><Button key={i} onClick={()=>changeBoard(dashboardTemplate(i))}>{['▦  ','◩  ','↗  '][i]+label}</Button>)}
   </div>
   {board.some(b=>b.kind==='forecast')&&<Choice label={t('Period','Período')} items={headers} index={view.period??dims[0]} onChange={i=>change({period:i})}/>}
   <Choice label={t('Palette','Paleta')} items={[t('Lagoon','Laguna'),t('Orchard','Huerto'),t('Twilight','Crepúsculo')]} index={view.palette??0} onChange={i=>change({palette:i})}/>
   {([...Object.entries(visuals()),['note',t('Text','Texto')],['table',t('Table','Tabla')]] as [TileKind,string][]).map(([kind,label])=><Button key={kind} disabled={board.length>=18} onClick={()=>addTile(kind)}>{'+ '+label}</Button>)}
   <Button disabled={lat<0||lon<0||board.length>=18} onClick={()=>addTile('map')}>{lat<0||lon<0?t('Map needs Latitude and Longitude','El mapa requiere Latitud y Longitud'):'+ '+t('Coordinate map','Mapa de coordenadas')}</Button>
   {boardLayout(view.layout??0).filter(b=>!board.some(a=>a.kind===b.kind)).map(({kind})=><Button key={kind} disabled={board.length>=18} onClick={()=>addTile(kind)}>{'+ '+(kind[0]==='k'?t('Indicator ','Indicador ')+(+kind[1]+1):headers[dims[+kind.at(-1)!]])}</Button>)}
   <Button disabled={!layouts.length} onClick={()=>{change({board:layouts.at(-1)});setLayouts(layouts.slice(0,-1))}}>{t('Undo layout','Deshacer diseño')}</Button>
   <Button onClick={tidy}>{t('Tidy up','Ordenar')}</Button>
   <small>{t('Drag a title or corner. Keyboard: arrows move, Shift + arrows resize.','Arrastra un título o esquina. Usa flechas para mover y Mayús + flechas para cambiar el tamaño.')}</small>
  </>}</div>
  <div className="biTop biQuick">
   <Button hidden={!past.length} onClick={()=>{change({filters:past.at(-1)!});setPast(past.slice(0,-1))}}>{t('Undo filter','Deshacer filtro')}</Button>
   <Button hidden={!filters.length} onClick={()=>filterBy([])}>{t('Clear filters','Borrar filtros')}</Button>
   <Button onClick={()=>change({baseline:baseline?null:structuredClone(filters)})}>{baseline?t('Remove baseline','Quitar referencia'):t('Pin baseline','Fijar referencia')}</Button>
  </div>
  <div className="biChips">
   {filters.map((f,i)=><Button key={i} onClick={()=>toggleFilter(f.i,f.value)}>{describe(f)+' ×'}</Button>)}
   <small>{t('Click a bar to filter the other chart. Click again to remove it.','Pulsa una barra para filtrar el otro gráfico. Vuelve a pulsarla para quitar el filtro.')}</small>
  </div>
  <div className="biResults">{'error' in result?result.error:results(result.info,result.previous)}</div>
 </>

 function results(info:Insights,previous?:Insights):ReactNode{
  const {selected,value,base,projected,groups,included}=info
  const context:ReportContext={view,data,headers,names,info,format,toggleFilter,pickBoth}
  const delta=previous?.value==null||value==null?null:value-previous.value
  const extra:[string,string]=shift?[t('Scenario','Escenario')+' '+shift+'%',format(projected)]:previous?[t('Change from baseline','Cambio desde la referencia'),format(delta)]:[t('Share of rows','Porcentaje de filas'),percent.format(selected.length/(data.length-1))]
  const cards=([[caption,format(value)],[allRecords(),format(base)],[t('Values used / rows selected','Valores usados / filas seleccionadas'),included+' / '+selected.length],extra] as [string,string][]).map(([title,v])=>({title,body:<>{title}<strong>{v}</strong></>}))
  const chart=(i:number,tile?:boolean)=><BarChart key={i} context={context} index={i} tile={tile} onSwap={swap} dragging={dragging}/>
  const baseLabel=baseline?.map(describe).join(' · ')||allRecords()
  const differences=previous?compareSelections(info,previous,view,baseline!):[]
  const heading=[headers[dims[0]],t('Baseline','Referencia'),t('Selection','Selección'),'Δ']
  function report(){
   const rows:Rows=[[reportTitle(),origin],[t('Measure','Medida'),caption],[t('Selection','Selección'),value??''],[allRecords(),base??''],[t('Scenario Δ %','Escenario Δ %'),shift,projected??''],[t('Included','Incluidos'),included,selected.length],...filters.map(f=>[t('Filter','Filtro'),describe(f)])]
   if(previous)rows.push([],[t('Baseline','Referencia'),baseLabel,previous.value??'',delta??''],heading,...differences.map(row=>row.map(v=>v??'')))
   for(const [j,group] of groups.entries()){
    const chosen=filters.filter(f=>f.i===dims[j])
    rows.push([],[headers[dims[j]],caption,t('Included','Incluidos')])
    for(const g of group)if(!chosen.length||chosen.some(f=>f.value===g.key))rows.push([g.key,g.value??'',g.n])
   }
   return rows
  }
  return <>
   {!selected.length&&<p className="biEmpty">{t('No rows match. Remove a filter or clear them all.','No hay filas que coincidan. Quita un filtro o bórralos todos.')}</p>}
   {!board&&<div className="biCards">{cards.map((card,i)=><div key={i}>{card.body}</div>)}</div>}
   {!!shift&&<small>{t('Scenario applies the percentage change to the selected result only. Source cells stay unchanged.','El escenario aplica el cambio porcentual solo al resultado seleccionado. No cambia las celdas de origen.')}</small>}
   {board?<Board context={context} designing={designing} cards={cards} plots={[chart(0,true),chart(1,true)]} lat={lat} lon={lon} onChange={changeBoard} onText={(i,text)=>setView({...view,board:board.map((b,j)=>j===i?{...b,text}:b)})}/>
    :<div className="biCharts" data-layout={view.layout??0}>{chart(0)}{chart(1)}</div>}
   {previous&&<div className="biCompare">
    <strong>{t('Baseline','Referencia')+' · '+baseLabel+' · '+format(previous.value)+' → '+format(value)+'   Δ '+format(delta)}</strong>
    <small>{t('Largest changes first. Each group uses the same calculation for both selections.','Los mayores cambios aparecen primero. Cada grupo usa el mismo cálculo en ambas selecciones.')}</small>
    <RowsTable rows={[heading,...differences.slice(0,40).map(([key,...values])=>[shown(key),...values.map(format)])]}/>
    {differences.length>40&&<small>{t('Top 40 shown. Export the report for every group.','Se muestran 40. Exporta el informe para ver todos los grupos.')}</small>}
   </div>}
   <Records key={turn} context={context} left={left} top={top} report={report}/>
  </>
 }
}
/** Opens a report on the current table, or a saved view of it. */
export function reportStudio(saved?:View){
 const report=prepareReport(saved)
 if(!report)return modal(reportTitle(),t('Select a table with unique headings and at least two columns. Exclude totals. If headings changed, create a new view.','Selecciona una tabla con encabezados únicos y al menos dos columnas. Excluye los totales. Si cambiaron los encabezados, crea una vista nueva.'))
 openDialog({title:reportTitle(),className:'reportStudio',body:<ReportStudio report={report}/>})
}
