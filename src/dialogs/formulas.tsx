import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {attempt,closeDialog,enter,openDialog,select,switchTo,updateSheet} from '../calc/book'
import {app,grid,key,sheet} from '../calc/state'
import {Act,Leave,ResultButton} from '../components/actions'
import {Button,Choice,Field,Plot,RowsTable} from '../components/ui'
import {previewFormula} from '../core/analysis'
import {examples} from '../core/catalog'
import {functions,Grid,inSpan,point} from '../core/engine'
import {errorText,type Rows,type Sheet} from '../core/types'
import {graph} from '../core/workbook'
import {t} from '../language'

type Outcome={error:string}|{formula:string;preview:ReturnType<typeof previewFormula>}|null
function FormulaEditor({id,original,draft,explain}:{id:string;original:string;draft:string;explain:boolean}){
 const ref=useRef<HTMLTextAreaElement>(null)
 const [text,setText]=useState(draft),[name,setName]=useState(()=>functions.slice().sort()[0]),[outcome,setOutcome]=useState<Outcome>(null)
 useEffect(()=>{
  const editor=ref.current!
  editor.focus();editor.selectionStart=editor.selectionEnd=editor.value.length
  if(explain)evaluate(false)
 },[])
 const read=()=>{setText(ref.current!.value);setOutcome(null)}
 function insert(){
  const editor=ref.current!,selected=editor.value.slice(editor.selectionStart,editor.selectionEnd)
  editor.setRangeText(name+'('+selected+')',editor.selectionStart,editor.selectionEnd,'end')
  if(!selected)editor.selectionEnd=editor.selectionStart=editor.selectionStart-1
  read();editor.focus()
 }
 /** Cycles the reference at the cursor: A1, $A$1, A$1, $A1. */
 function cycle(){
  const editor=ref.current!,caret=editor.selectionStart
  for(const m of editor.value.matchAll(/"(?:""|[^"])*"|'(?:''|[^'])*'!|\[[^\]]*\]|(?<![\w.])(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)(?![\w(!])/g)){
   if(!m[2]||caret<m.index||caret>m.index+m[0].length)continue
   const [,col,x,row,y]=m
   editor.setRangeText(!col&&!row?'$'+x+'$'+y:col&&row?x+'$'+y:row?'$'+x+y:x+y,m.index,m.index+m[0].length,'end')
   read();editor.focus();return
  }
  setOutcome({error:t('Place the cursor on a cell reference.','Coloca el cursor en una referencia de celda.')})
 }
 function evaluate(save:boolean){
  const formula=ref.current!.value.trim().replace(/[\r\n]+/g,' ')
  if(!formula.startsWith('=')||formula.length<2)return setOutcome({error:t('Start with = and enter a formula.','Empieza con = y escribe una fórmula.')})
  if(save){closeDialog();return attempt(()=>enter([[id,formula]]))}
  try{setOutcome({formula,preview:previewFormula(app.sheets,app.active,id,formula)})}catch(e){setOutcome({error:errorText(e)})}
 }
 return <>
  <textarea ref={ref} className="formulaDraft" aria-label={t('Formula draft','Borrador de fórmula')} spellCheck={false} maxLength={32767} value={text} onChange={read}
   onKeyDown={e=>{
    if(e.key==='F4'){e.preventDefault();cycle()}
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();evaluate(true)}
   }}/>
  <div className="actions">
   <select aria-label={t('Function','Función')} value={name} onChange={e=>setName(e.target.value)}>{functions.slice().sort().map(f=><option key={f}>{f}</option>)}</select>
   <Button onClick={insert}>{t('Insert function','Insertar función')}</Button>
   <Button onClick={cycle}>F4 · $</Button>
  </div>
  <div className="draftResult" aria-live="polite">{outcome&&('error' in outcome?outcome.error:<Explanation id={id} original={original} {...outcome}/>)}</div>
  <Button onClick={()=>evaluate(false)}>{t('Preview formula','Vista previa de fórmula')}</Button>
  <Button primary onClick={()=>evaluate(true)}>{t('Apply formula','Aplicar fórmula')}</Button>
 </>
}
function Explanation({id,original,formula,preview:{value,refs,size,steps}}:{id:string;original:string;formula:string;preview:ReturnType<typeof previewFormula>}){
 const rows:Rows=[[t('Expression','Expresión'),t('Result','Resultado')],...steps]
 return <>
  <strong>{id+' → '+String(value)}</strong>
  {size>1&&<p>{t('Result cells','Celdas resultantes')+' · '+size}</p>}
  {!!steps.length&&<>
   <RowsTable rows={rows}/>
   {steps.length>40&&<p>{t('Up to 100 steps in the exported sheet.','Hasta 100 pasos en la hoja exportada.')}</p>}
   <ResultButton rows={[[sheet().name,id],['ƒx',formula],...rows,[t('Final value','Valor final'),value]]}/>
  </>}
  {formula===original&&id===key()&&<Act run={dependencyMap}>{t('Dependency map','Mapa de dependencias')}</Act>}
  {!!refs.length&&<p>{t('References','Referencias')+' · '+refs.slice(0,25).join(', ')+(refs.length>25?' …':'')}</p>}
 </>
}
export function formulaDialog(explain=false,draft?:string){
 const id=grid().spills.get(key())?.root||key(),original=grid().cells.get(id)||''
 openDialog({title:t('Formula editor','Editor de fórmulas')+' · '+id,text:t('Preview evaluates a copy. F4 cycles reference locks. Ctrl + Enter applies the formula.','La vista previa calcula una copia. F4 alterna las referencias fijas. Ctrl + Intro aplica la fórmula.'),
  body:<FormulaEditor id={id} original={original} explain={explain} draft={draft??(original.startsWith('=')?original:'=')}/>})
}

const families=():[string,string][]=>[
 [t('Totals and statistics','Totales y estadísticas'),'SUM AVERAGE MIN MAX COUNT COUNTA MEDIAN SUMSQ COUNTIF COUNTIFS SUMIF SUMIFS MINIFS MAXIFS AVERAGEIF AVERAGEIFS COUNTBLANK LARGE SMALL RANK STDEV STDEVP VAR VARP PERCENTILE CORREL NORMDIST NORMSDIST SUMPRODUCT'],
 [t('Text and cleaning','Texto y limpieza'),'LEN LOWER UPPER TRIM LEFT RIGHT MID CONCAT CONCATENATE EXACT VALUE TEXTJOIN CLEAN PROPER FIND SUBSTITUTE REPLACE REPT UNICHAR UNICODE'],
 [t('Lookups and arrays','Búsquedas y matrices'),'INDEX MATCH VLOOKUP HLOOKUP XMATCH XLOOKUP ROWS COLUMNS SEQUENCE TRANSPOSE SORT UNIQUE FILTER'],
 [t('Logic and errors','Lógica y errores'),'IF TRUE FALSE AND OR NOT NA ISNUMBER ISTEXT IFERROR IFNA ISERROR ISERR ISNA ISEVEN ISODD'],
 [t('Dates and time','Fechas y horas'),'DATE YEAR MONTH DAY EDATE EOMONTH DAYS WEEKDAY TIME HOUR MINUTE SECOND'],
 [t('Finance','Finanzas'),'PV FV PMT NPV EFFECT NOMINAL SYD IPMT PPMT XNPV NPER SLN'],
 [t('Math','Matemáticas'),'']
]
const functionName=(example:string)=>example.split('(')[0]
function Catalogue(){
 const groups=useMemo(families,[]),tags=useMemo(()=>new Map(groups.flatMap(([label,names])=>names.split(' ').map((n):[string,string]=>[n,label]))),[groups])
 const familyOf=(name:string)=>tags.get(name)||groups.at(-1)![0]
 const [query,setQuery]=useState(''),[category,setCategory]=useState(0),[example,setExample]=useState('SUM(A1:A3)')
 const [cells,setCells]=useState(['1','4','7']),[draft,setDraft]=useState('=SUM(A1:A3)'),list=useRef<HTMLDivElement>(null)
 const matching=(query:string,category:number)=>{
  const q=query.trim().toUpperCase()
  return examples.filter(item=>{
   const name=functionName(item),label=familyOf(name)
   return (!category||label===groups[category-1][0])&&(name.includes(q)||label.toUpperCase().includes(q))
  })
 }
 const found=matching(query,category),name=functionName(example)
 function choose(item:string){setExample(item);setCells(['1','4','7']);setDraft('='+item)}
 function filter(query:string,category:number){
  setQuery(query);setCategory(category)
  const [first]=matching(query,category)
  if(first){choose(first);list.current?.scrollTo(0,0)}
 }
 function result(){
  if(!draft.startsWith('='))return t('Start with =','Empieza con =')
  const g=new Grid(cells.map((v,i):[string,string]=>['A'+(i+1),v.startsWith('=')?"'"+v:v]))
  g.set('B1',draft)
  const value=g.show('B1'),other=[...g.spills].filter(([id,v])=>id!=='B1'&&v.root==='B1')
  return <><strong>{String(value)}</strong>{!!other.length&&<div>{other.slice(0,12).map(([id,v])=>id+'  '+v.v).join('   ·   ')+(other.length>12?' …':'')}</div>}</>
 }
 return <>
  <div className="catBrowser">
   <Field label={t('Search functions','Buscar funciones')} focus value={query} onChange={v=>filter(v,category)}/>
   <Choice label={t('Category','Categoría')} items={[t('All functions','Todas las funciones'),...groups.map(f=>f[0])]} index={category} onChange={i=>filter(query,i)}/>
   <div className="catList" ref={list}>{found.length?found.map(item=><Button key={item} aria-pressed={functionName(item)===name} onClick={()=>choose(item)}>{functionName(item)}</Button>):t('No matches','Sin coincidencias')}</div>
  </div>
  <div className="catLab" hidden={!found.length}>
   <strong>{name+'   ·   '+familyOf(name)}</strong>
   <p>{t('Try a formula with sample cells. Your sheet stays unchanged.','Prueba una fórmula con celdas de ejemplo. Tu hoja se conserva sin cambios.')}</p>
   <div className="catCells">{cells.map((v,i)=><label key={i}>{'A'+(i+1)}<Field label={'A'+(i+1)} value={v} onChange={v=>setCells(cells.map((old,j)=>j===i?v:old))}/></label>)}</div>
   <Field label={t('Example formula','Fórmula de ejemplo')} maxLength={2048} value={draft} onChange={setDraft}/>
   <div className="catResult" aria-live="polite">{result()}</div>
   <Button primary disabled={!draft.startsWith('=')} onClick={()=>formulaDialog(true,draft)}>{t('Preview on my sheet','Probar en mi hoja')}</Button>
   <Button onClick={()=>choose(example)}>{t('Reset example','Restablecer ejemplo')}</Button>
   <small>{t('The next preview uses actual cell references. Check them before applying.','La siguiente vista previa usa referencias reales. Compruébalas antes de aplicar.')}</small>
  </div>
 </>
}
export function catalogDialog(){openDialog({title:t('Formula catalogue','Catálogo de fórmulas'),className:'catalogStudio',body:<Catalogue/>})}

function Iteration(){
 const current=app.sheets[0].iteration,root=grid().spills.get(key())?.root||key(),stats=grid().iterations?.get(root)
 const [passes,setPasses]=useState(String(current?.passes??100)),[delta,setDelta]=useState(String(current?.delta??.000001)),[status,setStatus]=useState('')
 const passLabel=t('Maximum passes (1–500)','Máximo de iteraciones (1–500)'),deltaLabel=t('Maximum change','Cambio máximo')
 function save(){
  const n=Number(passes),d=Number(delta)
  if(!passes.trim()||!Number.isInteger(n)||n<1||n>500||!delta.trim()||!Number.isFinite(d)||d<0)return setStatus(t('Choose 1–500 passes and a nonnegative change.','Elige entre 1 y 500 iteraciones y un cambio no negativo.'))
  closeDialog();updateSheet({iteration:{passes:n,delta:d}})
 }
 return <>
  <p>{(current?t('On','Activo'):t('Off','Inactivo'))+' · '+sheet().name+' '+root+' → '+grid().show(root)}</p>
  {!!stats?.trace?.length&&<div className="analysisResults">
   <Plot draw={c=>graph(c,stats.trace,'line',{caption:t('Change per pass','Cambio por iteración')})}/>
   <RowsTable rows={[[t('Pass','Iteración'),'Δ'],...stats.trace]}/>
  </div>}
  {stats&&<p>{(stats.ok?t('Converged','Convergió'):t('Did not converge','No convergió'))+' · '+stats.pass+' '+t('passes','iteraciones')+' · Δ '+stats.peak.toPrecision(4)}</p>}
  <div className="pivotFields">
   <label>{passLabel}<Field label={passLabel} type="number" value={passes} onChange={setPasses}/></label>
   <label>{deltaLabel}<Field label={deltaLabel} type="number" step="any" value={delta} onChange={setDelta}/></label>
  </div>
  <p>{status}</p>
  <Act primary run={save}>{current?t('Apply','Aplicar'):t('Enable','Activar')}</Act>
  {current&&<Leave run={()=>updateSheet({iteration:null})}>{t('Disable','Desactivar')}</Leave>}
 </>
}
export function iterationDialog(){
 grid().show(grid().spills.get(key())?.root||key())
 openDialog({title:t('Iterative calculation','Cálculo iterativo'),text:t('Workbook setting for circular numeric formulas. Starts at 1 and refines the result within a fixed work limit. Check the answer with different inputs.','Ajuste del libro para fórmulas numéricas circulares. Empieza en 1 y refina el resultado con un límite de trabajo. Comprueba el resultado con entradas distintas.'),body:<Iteration/>})
}

/** Shows what a cell uses and which cells use it. */
export function dependencyMap(){
 const root=key(),here=sheet()
 function resolve(s:Sheet,ref:string):[Sheet|undefined,string]{
  const end=ref.lastIndexOf('!')
  if(end<0)return [s,ref]
  const name=ref.slice(0,end).replace(/^'|'$/g,'').replaceAll("''","'").toUpperCase()
  return [app.sheets.find(item=>item.name.toUpperCase()===name),ref.slice(end+1)]
 }
 const label=(s:Sheet,id:string)=>s.name+'!'+id+' · '+s.grid.show(id)
 const jump=(s:Sheet,id:string,i:number)=><Leave key={i} run={()=>{switchTo(app.sheets.indexOf(s));select(...point(id))}}>{label(s,id)}</Leave>
 const title=label(here,root),refs=here.grid.refs.get(root)||new Set<string>(),span=here.grid.longRanges.get(root)
 const users:[Sheet,string][]=[]
 let scanned=0,partial=false
 scan:for(const s of app.sheets)for(const [id,raw] of s.grid.cells){
  if(!raw.startsWith('='))continue
  if(++scanned>10000||users.length>=75){partial=true;break scan}
  s.grid.show(id)
  if(s===here&&inSpan(s.grid.longRanges.get(id),root)||[...s.grid.refs.get(id)||[]].some(ref=>{const [source,target]=resolve(s,ref);return source===here&&target===root}))users.push([s,id])
 }
 const inputs=[...refs].slice(0,75).map((ref,i):ReactNode=>{const [s,id]=resolve(here,ref);return s?jump(s,id,i):<div key={i}>{ref+' #REF!'}</div>})
 openDialog({title:t('Dependency map','Mapa de dependencias'),text:t('Shows references used by the current calculation. Select a cell to inspect it.','Muestra referencias del cálculo actual. Selecciona una celda para inspeccionarla.'),body:<div className="flow">
  <div><strong>{t('Inputs','Entradas')}</strong>{inputs}
   {span&&<Leave run={()=>select(...point(span.col+span.start))}>{span.col+span.start+':'+span.col+span.end}</Leave>}
   {!refs.size&&!span&&<span> —</span>}{refs.size>75&&<p>{'75 / '+refs.size}</p>}
  </div>
  <div><strong>{'↓  '+title}</strong><div>{here.grid.cells.get(root)||''}</div></div>
  <div><strong>{'↓  '+t('Used by','Usada por')}</strong>{users.map(([s,id],i)=>jump(s,id,i))}
   {partial&&<p>{t('Partial scan · limit reached','Revisión parcial · límite alcanzado')}</p>}{!users.length&&<span> —</span>}
  </div>
 </div>})
}
