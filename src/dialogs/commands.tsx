import {useState,type KeyboardEvent} from 'react'
import {attempt,closeDialog,hidePanel,openDialog,togglePanel} from '../calc/book'
import {app,sheet,type Section} from '../calc/state'
import {menuPaste} from '../calc/clipboard'
import {fitColumns,lineTools} from '../calc/tools'
import {sections} from '../components/sections'
import {Button,Field} from '../components/ui'
import {functions} from '../core/engine'
import {t} from '../language'
import {compareBook,editLog,explore,filterDialog,reviewRecords,statistics,tableTools,whatIf} from './analysis'
import {gallery} from './charts'
import {chooseFile,library,save,settings} from './files'
import {flowDialog} from './flow'
import {catalogDialog,dependencyMap,formulaDialog,iterationDialog} from './formulas'
import {joinDialog} from './joins'
import {pivotDialog} from './pivots'
import {printReport} from './print'
import {reportStudio} from './report/ReportStudio'
import {templates} from './templates'
import {visualDialog} from './visual'

type Command=[label:string,run:()=>unknown,aliases?:string]
function commands():Command[]{
 const open=(id:Section)=>{hidePanel();togglePanel(id)}
 const scrollTo=(selector:string)=>document.querySelector('#panel '+selector)?.scrollIntoView({block:'start'})
 const aliases:Partial<Record<Section,string>>={layout:t('freeze width height','inmovilizar ancho altura'),data:t('validation filter sort','validación filtro ordenar'),review:t('lock errors','bloquear errores'),insert:t('chart','gráfico'),script:'penko script'}
 return [
  [t('Open workbook','Abrir libro'),chooseFile,'xlsx csv ods'],
  ...lineTools(),
  [t('Paste special','Pegado especial'),()=>menuPaste(true),'values valores'],
  [t('Borders','Bordes'),()=>open('home'),'lines líneas'],
  [t('Merge cells','Combinar celdas'),()=>open('layout'),'unmerge separar'],
  [t('AutoFit columns','Autoajustar columnas'),()=>fitColumns(),'width ancho'],
  [t('Save a copy','Guardar una copia'),save,'xlsx csv ods pcalcx'],
  [t('Templates','Plantillas'),templates,t('invoice budget cash income','factura presupuesto flujo resultados')],
  [t('Pivot table','Tabla dinámica'),()=>pivotDialog(),'pivot'],
  [t('Interactive report','Informe interactivo'),()=>reportStudio(),'power bi tableau dashboard insights filtros panel'],
  ...(sheet().views||[]).map((v):Command=>[v.name,()=>reportStudio(v),t('Saved view','Vista guardada')]),
  [t('Dashboard','Panel de indicadores'),()=>explore(false),t('charts','gráficos')],
  [t('Goal Seek and scenarios','Buscar objetivo y escenarios'),whatIf,'what if'],
  [t('Review duplicates','Revisar duplicados'),()=>reviewRecords(false)],
  [t('Compare records','Comparar registros'),()=>reviewRecords(true)],
  [t('Compare workbook','Comparar libro'),compareBook],
  [t('Build query','Crear consulta'),()=>explore(true)],
  ['Penko Script Visual',visualDialog,'automation nodes workflow automatizar nodos flujo'],
  [t('Relationship canvas','Lienzo de relaciones'),flowDialog,'blueprints nodes nodos model modelo'],
  [t('Join tables','Combinar tablas'),()=>joinDialog(),t('relationships merge','relaciones unir')],
  [t('Advanced filter','Filtro avanzado'),filterDialog],
  [t('Formula catalogue','Catálogo de fórmulas'),catalogDialog,'functions examples funciones ejemplos'],
  [t('Formula editor','Editor de fórmulas'),()=>formulaDialog(),'F4'],
  [t('Explain formula','Explicar fórmula'),()=>formulaDialog(true)],
  [t('Iterative calculation','Cálculo iterativo'),iterationDialog,t('circular convergence','circular convergencia')],
  [t('Chart gallery','Galería de gráficos'),gallery,t('dashboard','panel')],
  [t('Column statistics','Estadísticas por columna'),statistics,t('histogram','histograma')],
  [t('Sheet protection','Protección de hoja'),()=>open('review'),t('protect unprotect lock','proteger desproteger bloquear')],
  [t('Conditional formatting','Formato condicional'),()=>{open('data');scrollTo('.conditionalStart')},t('bars colour duplicates','barras colores duplicados')],
  [t('Scatter','Dispersión'),()=>{open('insert');scrollTo('.chartStart')},t('chart trend','gráfico tendencia')],
  [t('Dependency map','Mapa de dependencias'),dependencyMap],
  [t('Edit history','Historial de cambios'),editLog],
  [t('Print / PDF','Imprimir / PDF'),printReport],
  [t('Library','Biblioteca'),()=>library('book'),t('recovery versions','recuperación versiones')],
  [t('Settings','Ajustes'),settings,t('language','idioma')],
  ...Object.entries(sheet().tables).map(([k,v]):Command=>[t('Table tools','Herramientas de tabla')+' · '+k,()=>tableTools(k,v),'subtotal']),
  ...sections().map(({id,name}):Command=>[name,()=>open(id),aliases[id]]),
  ...functions.map((f):Command=>[f+'(…)',()=>{app.functionFilter=f;open('formulas');document.querySelector<HTMLInputElement>('#panel input')?.focus()}])
 ]
}
const plain=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function Commands(){
 const [items]=useState(commands),[query,setQuery]=useState(''),words=plain(query).trim().split(/\s+/)
 const found=items.filter(([label,,aliases=''])=>{const text=plain(label+' '+aliases);return words.every(w=>text.includes(w))})
 const go=(run:()=>unknown)=>{closeDialog();attempt(run)}
 function onKeyDown(e:KeyboardEvent<HTMLDivElement>){
  if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();if(found[0])go(found[0][1])}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
  e.preventDefault()
  const stops=[...e.currentTarget.querySelectorAll<HTMLElement>('input,button')]
  stops[(stops.indexOf(e.target as HTMLElement)+(e.key==='ArrowDown'?1:-1)+stops.length)%stops.length].focus()
 }
 return <div onKeyDown={onKeyDown}>
  <Field label={t('Search tools or formulas','Buscar herramientas o fórmulas')} className="bookName" focus value={query} onChange={setQuery}/>
  <div className="commandList">{found.map(([label,run],i)=><Button key={i} onClick={()=>go(run)}>{label}</Button>)}{!found.length&&<p>{t('No matching tools','Sin coincidencias')}</p>}</div>
 </div>
}
export const commandsMenu=()=>openDialog({title:t('Find a tool','Buscar herramienta'),body:<Commands/>})
