import {Fragment} from 'react'
import {apply,formatSelection,newRows,selectRange,switchTo,updateSheet} from '../calc/book'
import {app,grid,key,range,selected,sheet} from '../calc/state'
import {Act} from '../components/actions'
import {Field,useDraft} from '../components/ui'
import {column} from '../core/engine'
import {inputValue} from '../core/files'
import {limits,run,tableMap} from '../core/language'
import type {Value,Visual} from '../core/types'
import {matrix,summarize} from '../core/workbook'
import {explore,filterDialog,reviewRecords,splitColumn,statistics,tableTools,whatIf} from '../dialogs/analysis'
import {flowDialog} from '../dialogs/flow'
import {joinDialog,refreshJoin} from '../dialogs/joins'
import {pivotDialog} from '../dialogs/pivots'
import {reportStudio} from '../dialogs/report/ReportStudio'
import {visualDialog} from '../dialogs/visual'
import {t} from '../language'
import {Actions,rangeLabel} from './parts'

function trimSpaces(){
 const changes:[string,string][]=[]
 for(const id of selected()){
  const raw=grid().cells.get(id)
  if(!raw||raw.startsWith('='))continue
  const text=grid().show(id)
  if(typeof text!=='string')continue
  const clean=text.trim().replace(/[\s\u00a0]+/gu,' ')
  if(clean!==text)changes.push([id,inputValue(clean,'text')])
 }
 apply(changes)
}
function Pivots(){
 const {pivot:p}=sheet(),source=p&&app.sheets[p.source]
 return <>
  <h3>{t('Pivot table','Tabla dinámica')}</h3>
  {p&&<>
   <p>{(source?.name||'#REF!')+' · '+(p.table?source?.tables[p.table]||'#TABLE!':p.range)}</p>
   <Act run={()=>pivotDialog(p)}>{t('Refresh or edit','Actualizar o editar')}</Act>
   <Act run={()=>{
    if(!source)throw Error('#REF!')
    const ref=p.table?source.tables[p.table]:p.range
    limits(ref);switchTo(p.source);selectRange(ref)
   }}>{t('Go to source','Ir al origen')}</Act>
  </>}
  <Act run={()=>pivotDialog()}>{t('Create pivot table','Crear tabla dinámica')}</Act>
 </>
}
function Tables(){
 const [name,setName]=useDraft(''),{tables,grow}=sheet()
 return <>
  <h3>{t('Name a table','Nombrar tabla')+' · '+rangeLabel()}</h3>
  <p>{t('Include a header row. Use one unique heading per column.','Incluye una fila de encabezados únicos.')}</p>
  <Field label={t('Table name','Nombre de tabla')} value={name} onChange={setName}/>
  <Act run={()=>{
   const id=name.trim()
   if(!id||id.includes('"')||Object.keys(tables).some(k=>k.toLowerCase()===id.toLowerCase()))throw Error('#NAME?')
   tableMap(grid(),range());updateSheet({tables:{...tables,[id]:range()}})
  }}>{t('Define','Definir')}</Act>
  {Object.entries(tables).map(([id,ref])=><Fragment key={id}>
   <Actions>
    <Act run={()=>selectRange(ref)}>{id+' · '+ref}</Act>
    <Act run={()=>{const {[id]:_,...rest}=tables;updateSheet({tables:rest,grow:grow===id?null:grow})}}>×</Act>
    <Act run={()=>tableTools(id,ref)}>{t('Table tools','Herramientas de tabla')}</Act>
    <Act aria-pressed={grow===id} run={()=>updateSheet({grow:grow===id?null:id})}>{t('Auto-expand','Ampliar automáticamente')}</Act>
   </Actions>
   {grow===id&&<p>{t('Type or paste below the last row to extend formulas and styles. Leave the next row empty first.','Escribe o pega bajo la última fila para extender fórmulas y estilos. La siguiente fila debe estar vacía.')}</p>}
  </Fragment>)}
 </>
}
function QuickFilter(){
 const [query,setQuery]=useDraft(''),[index,setIndex]=useDraft('-1'),[operator,setOperator]=useDraft('0')
 const first=Math.min(app.x,app.anchor[0]),last=Math.max(app.x,app.anchor[0]),top=Math.min(app.y,app.anchor[1])
 const columns=Array.from({length:Math.min(first+255,last)-first+1},(_,i)=>column(first+i)+' · '+String(grid().show(column(first+i)+top)).slice(0,32))
 function copyMatches(){
  const q=query.toLowerCase(),op=+operator,i=+index
  const matches=(v:Value)=>{
   const text=String(v).toLowerCase()
   if(op===0)return text.includes(q)
   if(op===1)return text===q
   if(op===2)return text!==q
   if(!q.trim()||!Number.isFinite(+q))throw Error('#VALUE!')
   return typeof v==='number'&&(op===3?v>+q:op===4?v>=+q:op===5?v<+q:v<=+q)
  }
  newRows(matrix(grid(),range()).filter((r,n)=>!n||(i<0?r.some(matches):matches(r[i]))))
 }
 return <>
  <h3>{t('Filter into a new sheet','Filtrar en una hoja nueva')}</h3>
  <Field label={t('Contains','Contiene')} value={query} onChange={setQuery}/>
  <select aria-label={t('Filter column','Columna de filtro')} value={index} onChange={e=>setIndex(e.target.value)}><option value="-1">{t('Any column','Cualquier columna')}</option>{columns.map((name,i)=><option key={i} value={i}>{name}</option>)}</select>
  <select aria-label={t('Comparison','Comparación')} value={operator} onChange={e=>setOperator(e.target.value)}>{[t('Contains','Contiene'),'=','<>','>','>=','<','<='].map((name,i)=><option key={name} value={i}>{name}</option>)}</select>
  <Act run={copyMatches}>{t('Copy matches','Copiar coincidencias')}</Act>
  <Act run={()=>{
   const data=matrix(grid(),range())
   newRows([[data[0][0],'Σ '+data[0].at(-1)],...summarize(data)])
  }}>{t('Group first · sum last','Agrupar primera · sumar última')}</Act>
 </>
}
function Rules(){
 const style=sheet().styles.get(key())||{},[list,setList]=useDraft(style.choices?.join('; ')||''),[above,setAbove]=useDraft(String(style.above??'')),[below,setBelow]=useDraft(String(style.below??''))
 const rules:['number'|'positive'|null,string][]=[['number',t('Number','Número')],['positive','> 0'],[null,t('None','Ninguna')]]
 const visuals:[Visual,string][]=[['bars',t('Data bars','Barras de datos')],['scale',t('Colour scale','Escala de colores')],['duplicates',t('Duplicates','Duplicados')],['average',t('Above average','Sobre la media')]]
 return <>
  <h3>{t('Validation','Validación')}</h3>
  <Actions>{rules.map(([rule,name])=><Act key={name} run={()=>formatSelection({rule,choices:null})}>{name}</Act>)}</Actions>
  <Field label={t('Options separated by ;','Opciones separadas por ;')} value={list} onChange={setList}/>
  <Act run={()=>{
   const choices=[...new Set(list.split(';').map(v=>v.trim()).filter(Boolean))]
   if(!choices.length||choices.length>100||choices.some(v=>v.length>120))throw Error('#VALUE!')
   formatSelection({rule:null,choices})
  }}>{t('Set dropdown','Crear lista')}</Act>
  <h3 className="conditionalStart">{t('Conditional formatting','Formato condicional')}</h3>
  <Actions>{visuals.map(([visual,name])=><Act key={visual} run={()=>formatSelection({visual,scope:range()})}>{name}</Act>)}</Actions>
  <Act run={()=>formatSelection({visual:null,scope:null,above:null,below:null})}>{t('Clear conditional rules','Borrar reglas condicionales')}</Act>
  <Field label={t('Highlight above','Destacar por encima de')} type="number" value={above} onChange={setAbove}/>
  <Act run={()=>formatSelection({above:above?+above:null})}>{t('Highlight above','Destacar por encima de')}</Act>
  <Field label={t('Highlight below','Destacar por debajo de')} type="number" value={below} onChange={setBelow}/>
  <Act run={()=>formatSelection({below:below?+below:null})}>{t('Highlight below','Destacar por debajo de')}</Act>
 </>
}
export function DataPanel(){
 const {views=[],relationship,query}=sheet()
 const sort=(op:string)=>{const m=run(op,grid(),{styles:sheet().styles});apply(m.writes,m.styles,{},op)}
 return <>
  <h3>{t('Analysis','Análisis')}</h3>
  <Act primary run={()=>reportStudio()}>{t('Interactive report','Informe interactivo')}</Act>
  {views.map(view=><Actions key={view.name}>
   <Act run={()=>reportStudio(view)}>{view.name}</Act>
   <Act aria-label={t('Remove view','Quitar vista')+' '+view.name} run={()=>updateSheet({views:views.filter(v=>v!==view)})}>×</Act>
  </Actions>)}
  <Act run={statistics}>{t('Column statistics','Estadísticas por columna')}</Act>
  <Act run={whatIf}>{t('What-if analysis','Análisis de hipótesis')}</Act>
  <Act run={()=>explore(false)}>{t('Dashboard','Panel de indicadores')}</Act>
  <Act run={visualDialog}>Penko Script Visual</Act>
  <Act run={flowDialog}>{t('Relationship canvas','Lienzo de relaciones')}</Act>
  <Act run={()=>joinDialog()}>{t('Join tables','Combinar tablas')}</Act>
  {relationship&&<>
   <Act run={()=>joinDialog(relationship)}>{t('Run saved join','Ejecutar combinación guardada')}</Act>
   <Act run={refreshJoin}>{t('Refresh join to new sheet','Actualizar combinación en hoja nueva')}</Act>
   <Act run={()=>updateSheet({relationship:null})}>{t('Forget join','Olvidar combinación')}</Act>
  </>}
  <Act run={filterDialog}>{t('Advanced filter','Filtro avanzado')}</Act>
  <Act run={()=>explore(true)}>{t('Build query','Crear consulta')}</Act>
  {query&&<>
   <Act run={()=>explore(true,query)}>{t('Run saved query','Ejecutar consulta guardada')}</Act>
   <Act run={()=>updateSheet({query:null})}>{t('Forget query','Quitar consulta')}</Act>
  </>}
  <h3>{t('Check records','Verificar registros')}</h3>
  <Act run={()=>reviewRecords(true)}>{t('Compare records','Comparar registros')}</Act>
  <Act run={()=>reviewRecords(false)}>{t('Review duplicates','Revisar duplicados')}</Act>
  <h3>{t('Clean selection','Limpiar selección')}</h3>
  <Act run={trimSpaces}>{t('Trim extra spaces','Quitar espacios sobrantes')}</Act>
  <Act run={splitColumn}>{t('Split into columns','Separar en columnas')}</Act>
  <Pivots/>
  <Tables/>
  <h3>{t('First column · keep header','Primera columna · conservar encabezado')}</h3>
  <Actions><Act run={()=>sort('SORT '+range())}>A → Z</Act><Act run={()=>sort('SORT '+range()+' DESC')}>Z → A</Act></Actions>
  <QuickFilter/>
  <Rules/>
 </>
}
