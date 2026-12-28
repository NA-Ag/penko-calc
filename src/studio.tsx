import {Fragment,memo,useEffect,useRef,useState,type ReactNode} from 'react'
import {manual,spawn} from 'virtual:runtime'
import {Button} from './components/ui'
import {functions} from './core/engine'
import {commands,type Outcome} from './core/language'
import {errorText} from './core/types'
import {download} from './core/workbook'
import {t} from './language'
import type {ScriptReply,ScriptRequest} from './worker'

const samples=[
 'LET RATE = 2\nFOR I = 1 TO 10\n  SET F[I] = I * RATE\n  FORMULA G[I] = F[I] * 2\nEND',
 'FOR EACH row IN TABLE "Supplies"\n  FORMULA row.Total = row.Quantity * row.UnitCost\n  IF row.Total > 200\n    FILL row.Total MINT\n  END\nEND',
 'SET F1 = "ID"\nFOR I = 2 TO 12\n  SET F[I] = "ID-" & I\nEND\nBOLD F1',
 'FORMULA E2:E6 = IF(B2=0,0,ROUND(D2/B2,2))\nCHECK COUNT(E2:E6) = 5\nCHART A1:D6 BAR',
 'DEF NET(PRICE, RATE) = ROUND(PRICE * (1 - RATE), 2)\nSET F1 = NET(100, 0.15)\nCHECK F1 = 85',
 'CHECK COUNT(D2:D6) = 5\nSET F1 = SUM(D2:D6)\nSET F2 = AVERAGE(D2:D6)\nBOLD F1:F2\nCHART A1:D6 AREA'
]
const blockDefaults:Record<string,string>={DEF:'DOUBLE(N) = N * 2',LET:'RATE = 2',FOR:'I = 1 TO 5',SET:'F[I] = I',FORMULA:'G[I] = F[I] * 2',IF:'A1 > 0',BOLD:'F1:G1',FORMAT:'G2:G5 PERCENT',CHART:'F1:G5 BAR',CHECK:'A1 > 0'}
const blockTypes=['DEF','LET','FOR','SET','FORMULA','IF','ELSE','END','BOLD','FORMAT','CHART','CHECK','SORT','UNIQUE','FILL','COLOR','CLEAR']
export type Snapshot=Required<Pick<ScriptRequest,'sheets'|'active'|'styles'|'tables'>>
export interface StudioProps{
 source:string|null;onEdit:(source:string)=>void;save:(source:string)=>void
 snapshot:()=>Snapshot;revision:()=>number
 commit:(result:Outcome)=>void;output:(result:Outcome)=>void;outputLabel:(output:string|undefined)=>string
}
function tokenClass(token:string){
 const word=token.toUpperCase()
 return commands.includes(word)?'keyword':functions.includes(word)?'func':token.startsWith('"')?'string':token.startsWith('//')?'comment':undefined
}
const Highlight=memo(function Highlight({source}:{source:string}){
 return <>{source.split('\n').map((line,i)=><Fragment key={i}>{line.split(/("(?:""|[^"])*"|\/\/.*|[A-Za-z]+|\d+)/g).map((token,j)=><span key={j} className={tokenClass(token)}>{token}</span>)}{'\n'}</Fragment>)}</>
})
function Reference(){
 const [text,setText]=useState<string|null>(null),[query,setQuery]=useState('')
 useEffect(()=>{
  let current=true
  manual(t('guide.txt','guide-es.txt') as 'guide.txt'|'guide-es.txt').then(s=>{if(current)setText(s)}).catch(()=>{if(current)setText(commands.join(' '))})
  return()=>{current=false}
 },[])
 return <details>
  <summary>{t('Offline reference & search','Referencia y búsqueda sin conexión')}</summary>
  <input placeholder={t('Search commands','Buscar órdenes')} value={query} onChange={e=>setQuery(e.target.value)}/>
  <div className="reference">{text?.split('\n\n').filter(s=>s.toLowerCase().includes(query.toLowerCase())).join('\n\n')}</div>
 </details>
}
interface Block{id:number;op:string;value:string}
function Blocks({onAppend}:{onAppend:(code:string)=>void}){
 const [blocks,setBlocks]=useState<Block[]>([]),next=useRef(0)
 return <details>
  <summary>{t('Build with blocks','Crear con bloques')}</summary>
  <div className="stack">{blocks.map((block,i)=><div key={block.id} className="block">
   <strong>{block.op}</strong>
   <input hidden={block.op==='ELSE'||block.op==='END'} value={block.value} onChange={e=>setBlocks(blocks.map(b=>b===block?{...b,value:e.target.value}:b))}/>
   <Button onClick={()=>{if(i)setBlocks([...blocks.slice(0,i-1),block,blocks[i-1],...blocks.slice(i+1)])}}>↑</Button>
   <Button onClick={()=>setBlocks(blocks.filter(b=>b!==block))}>×</Button>
  </div>)}</div>
  <div className="actions">{blockTypes.map(op=><Button key={op} onClick={()=>setBlocks([...blocks,{id:next.current++,op,value:blockDefaults[op]||''}])}>{op}</Button>)}</div>
  <Button onClick={()=>{onAppend(blocks.map(b=>b.op+' '+b.value).join('\n'));setBlocks([])}}>{t('Append to code','Añadir al código')}</Button>
 </details>
}
/** The Penko Script editor: write, preview in a worker, step through and apply. */
export function Studio({source,onEdit,save,snapshot,revision,commit,output,outputLabel}:StudioProps){
 const [code,setCode]=useState(source??samples[0]),[breaks,setBreaks]=useState<number[]>([]),[words,setWords]=useState<string[]>([]),[line,setLine]=useState(0)
 const [watch,setWatch]=useState(''),[info,setInfo]=useState(''),[log,setLog]=useState(''),[result,setResult]=useState<Outcome|null>(null),[changed,setChanged]=useState(false),[answer,setAnswer]=useState('')
 const box=useRef<HTMLTextAreaElement>(null),highlight=useRef<HTMLPreElement>(null),gutter=useRef<HTMLDivElement>(null),file=useRef<HTMLInputElement>(null)
 const job=useRef<{worker:Worker|null;paused:boolean;version:number;deadline?:ReturnType<typeof setTimeout>}>({worker:null,paused:false,version:0}).current
 function halt(){
  clearTimeout(job.deadline);job.worker?.terminate();job.worker=null;job.paused=false
 }
 function clear(){halt();setResult(null);setInfo('');setLog('');setLine(0)}
 useEffect(()=>{onEdit(code);return halt},[])
 const wordBefore=(el:HTMLTextAreaElement)=>el.value.slice(0,el.selectionStart).match(/[a-z]+$/i)?.[0]||''
 function suggest(){
  const word=wordBefore(box.current!).toUpperCase()
  setWords(word?[...commands,...functions].filter(k=>k.startsWith(word)&&k!==word).slice(0,5):[])
 }
 function update(value:string){clear();setCode(value);onEdit(value)}
 function complete(token:string){
  const el=box.current!
  el.setRangeText(token+(functions.includes(token)?'(':' '),el.selectionStart-wordBefore(el).length,el.selectionEnd,'end')
  el.focus();update(el.value);suggest()
 }
 function scroll(){
  const {scrollTop,scrollLeft}=box.current!
  highlight.current!.scrollTop=scrollTop;highlight.current!.scrollLeft=scrollLeft;gutter.current!.scrollTop=scrollTop
 }
 function load(text:string){
  if(text.length>32767)return setInfo('#LIMIT!')
  setBreaks([]);setWords([]);update(text)
 }
 function jump(line:number|undefined){
  setLine(line||0)
  box.current!.scrollTop=Math.max(0,((line||0)-4)*22);scroll()
 }
 function receive(data:ScriptReply,before:Map<string,string>){
  clearTimeout(job.deadline)
  if('error' in data){
   halt();setResult(null);jump(data.line)
   const hints:Record<string,string>={
    '#TABLE!':t('Define the table in Data.','Define la tabla en Datos.'),
    '#COLUMN!':t('Check the column heading.','Revisa el encabezado.'),
    '#NAME?':t('Check the variable or function name.','Revisa la variable o función.'),
    '#END!':t('Missing END.','Falta END.'),
    '#REF!':t('Invalid reference.','Referencia no válida.'),
    '#CHECK!':t('Check failed. Nothing applied.','Falló la comprobación. Sin cambios.'),
    '#SYNTAX!':t('Check the command and punctuation.','Revisa la orden y la puntuación.')
   }
   return setInfo([data.line?t('Line ','Línea ')+data.line+' · '+data.col:'',data.destination,data.error,hints[data.error]].filter(Boolean).join('  '))
  }
  if(!data.done){
   const v=data.value
   job.paused=true;jump(v.line)
   setInfo(t('Paused on line ','Pausa en línea ')+v.line+' · '+v.steps+t(' steps',' pasos'))
   return setLog([...v.vars,...v.watch].map(([k,s])=>k+' = '+s).join('\n')+'\n'+v.last.join(' → '))
  }
  halt()
  const v=data.value
  setResult(v)
  if(v.report){
   setInfo(v.report.length-1+t(' rows',' filas')+' · '+v.output)
   return setLog(v.report.slice(0,21).map(row=>row.slice(0,12).join('  |  ')).join('\n'))
  }
  const ids=[...new Set([...v.writes.keys(),...v.styles.keys()])]
  const lines=ids.map(id=>id+'  '+(before.get(id)||'·')+' → '+(v.writes.get(id)??before.get(id)??'')+(v.results.has(id)?'  ⇒ '+v.results.get(id):'')+(v.styles.has(id)?' '+JSON.stringify(v.styles.get(id)):''))
  if(v.chart)lines.push('CHART '+v.chart.range+' '+v.chart.type)
  setChanged(!!lines.length)
  setInfo(ids.length+t(' cells',' celdas')+' · '+v.steps+t(' steps',' pasos')+' · '+Math.round(data.ms)+' ms')
  setLog(lines.join('\n')+'\n\n'+t('Line × runs','Línea × ejecuciones')+'\n'+[...v.profile].map(([l,n])=>l+' × '+n).join('   '))
 }
 function run(step:boolean){
  if(job.worker&&!job.paused)return
  let message:ScriptRequest={step,breaks,watch:watch.toUpperCase().split(/[,\s]+/).filter(k=>/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(k))}
  if(!job.worker){
   clear();job.version=revision()
   const data=snapshot()
   message={...message,source:code,...data}
   job.worker=spawn('worker')
   job.worker.onerror=()=>{clear();setInfo(t('Worker stopped','Proceso detenido'))}
   job.worker.onmessage=(e:MessageEvent<ScriptReply>)=>receive(e.data,data.sheets[data.active].cells)
  }
  job.paused=false;setInfo(t('Running…','Ejecutando…'))
  job.worker.postMessage(message)
  job.deadline=setTimeout(()=>{clear();setInfo('#LIMIT!')},8000)
 }
 /** Uses a finished preview, unless the workbook changed since then. */
 function use(action:(v:Outcome)=>void,done?:string){
  if(revision()!==job.version){clear();return setInfo(t('Sheet changed. Preview again.','La hoja cambió. Repite la vista previa.'))}
  try{action(result!);if(done){clear();setInfo(done)}}catch(e){setInfo(errorText(e))}
 }
 let next:ReactNode=null
 if(result?.report)next=<Button primary onClick={()=>use(output)}>{outputLabel(result.output)}</Button>
 else if(result&&changed)next=<Button primary onClick={()=>use(commit,t('Applied · Undo to revert','Aplicado · Deshacer para revertir'))}>{t('Apply changes','Aplicar cambios')}</Button>
 const names=[t('Loop','Bucle'),t('Named table','Tabla con nombre'),t('Identifiers','Identificadores'),t('Check and chart','Verificar y graficar'),t('Discount function','Función de descuento'),t('Summary and trend','Resumen y tendencia')]
 return <>
  <div className="actions">
   <select value="" onChange={e=>{const sample=samples[+e.target.value];load(t(sample,sample.replace('row.Quantity','row.Cantidad').replace('row.UnitCost','row.CostoUnitario')))}}>
    <option value="">{t('Examples','Ejemplos')}</option>{names.map((name,i)=><option key={i} value={i}>{name}</option>)}
   </select>
   <input ref={file} type="file" accept=".pks,.txt" hidden onChange={async e=>{const input=e.currentTarget,chosen=input.files?.[0];if(chosen)load(await chosen.text());input.value=''}}/>
   <Button onClick={()=>file.current!.click()}>{t('Open','Abrir')}</Button>
   <Button onClick={()=>download('Calc.pks',new Blob([code]))}>↓ .pks</Button>
   <Button onClick={()=>save(code)}>{t('Library','Biblioteca')}</Button>
  </div>
  <div className="codeEditor">
   <div ref={gutter} className="gutter">{code.split('\n').map((_,i)=>{
    const n=i+1,on=breaks.includes(n)
    return <Button key={n} className={[on&&'break',line===n&&'currentLine'].filter(Boolean).join(' ')} title={t('Toggle breakpoint','Alternar punto de pausa')} onClick={()=>setBreaks(on?breaks.filter(b=>b!==n):[...breaks,n])}>{n}</Button>
   })}</div>
   <pre ref={highlight} className="syntax"><Highlight source={code}/></pre>
   <textarea ref={box} className="code" aria-label="Penko Script" spellCheck={false} wrap="off" maxLength={32767} value={code} onChange={e=>{update(e.target.value);suggest()}} onScroll={scroll} onClick={suggest}/>
  </div>
  <div className="actions hints">{words.map(word=><Button key={word} onClick={()=>complete(word)}>{word}</Button>)}</div>
  <div className="actions">
   <Button primary onClick={()=>run(false)}>{t('Preview / Continue','Vista previa / Seguir')}</Button>
   <Button onClick={()=>run(true)}>{t('Step','Paso')}</Button>
   <Button onClick={clear}>{t('Stop','Parar')}</Button>
  </div>
  <input placeholder={t('Watch cells at pause · A1, B2','Ver celdas en pausa · A1, B2')} aria-label={t('Watch cells at pause · A1, B2','Ver celdas en pausa · A1, B2')} maxLength={130} value={watch} onChange={e=>setWatch(e.target.value)}/>
  <div className="info" role="status">{info}</div>
  <pre className="log">{log}</pre>
  <div className="actions">{next}</div>
  <Blocks onAppend={blocks=>load([code,blocks].join('\n').trim())}/>
  <details>
   <summary>{t('Practice challenge','Reto de práctica')}</summary>
   <p>{t('Fill F1:F5 with the first five squares. Preview in a practice sheet.','Llena F1:F5 con los primeros cinco cuadrados. Usa la vista previa en una hoja de práctica.')}</p>
   <p>{answer}</p>
   <Button onClick={()=>setAnswer(!result?t('Preview your code first.','Primero abre la vista previa.'):Array.from({length:5},(_,i)=>result.results.get('F'+(i+1))===(i+1)**2).every(Boolean)?t('Correct! Try a cube next.','¡Correcto! Prueba ahora con cubos.'):t('Try SET F[I] = I ^ 2 inside a loop from 1 to 5.','Prueba SET F[I] = I ^ 2 en un bucle de 1 a 5.'))}>{t('Check preview','Revisar vista previa')}</Button>
  </details>
  <Reference/>
 </>
}
