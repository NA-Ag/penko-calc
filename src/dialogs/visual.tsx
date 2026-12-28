import {useLayoutEffect,useRef,useState} from 'react'
import {closeDialog,hidePanel,newRows,openDialog,select,togglePanel} from '../calc/book'
import {app,grid,range,sheet,single} from '../calc/state'
import {Act,Leave} from '../components/actions'
import {Button,Choice,CommitField,Field,RowsTable} from '../components/ui'
import {column,Grid} from '../core/engine'
import {csvOut} from '../core/files'
import {limits,readReport,reportCode,reportOps,run,type Outcome,type ReportPlan,type ReportStep,type ScriptError} from '../core/language'
import {errorText} from '../core/types'
import {download} from '../core/workbook'
import {t} from '../language'
import {reportStudio} from './report/ReportStudio'

const outputs=['SHEET','DASHBOARD','CSV'],comparisons=['=','<>','>','>=','<','<=']
export const outputLabel=(output:string|undefined)=>output==='CSV'?t('Download CSV','Descargar CSV'):output==='DASHBOARD'?t('Create dashboard','Crear panel'):t('Results to new sheet','Resultados en hoja nueva')
/** Sends the rows of a report where its OUTPUT line says. */
export function reportOutput({report=[],output}:Outcome){
 if(output==='CSV'){
  const copy=new Grid()
  report.forEach((row,j)=>row.forEach((v,i)=>copy.set(column(i+1)+(j+1),typeof v==='string'&&v?"'"+v:String(v))))
  return download(app.title+'.csv',new Blob([csvOut(copy)]))
 }
 closeDialog()
 newRows(report)
 if(output==='DASHBOARD'){select(report[0].length,report.length,true);reportStudio()}
}
type TextPart='value'|'name'|'yes'|'no'
type ListPart='field'|'other'|'sign'
function VisualEditor({initial,empty,loaded,tables}:{initial:ReportPlan;empty:ReportPlan;loaded:boolean;tables:string[]}){
 const [plan,setPlan]=useState(initial),[versions,setVersions]=useState<ReportPlan[]>([]),[adding,setAdding]=useState(0),[notice,setNotice]=useState('')
 const typing=useRef(false),dragging=useRef<number|null>(null),file=useRef<HTMLInputElement>(null),append=useRef(false),stack=useRef<HTMLDivElement>(null),added=useRef(false)
 const titles=[t('Trim spaces','Quitar espacios'),t('Uppercase','Mayúsculas'),t('Lowercase','Minúsculas'),t('Keep filled','Solo con datos'),t('Filter','Filtrar'),t('Calculate','Calcular'),t('Keep first per value','Primero por valor'),t('Sort ascending','Orden ascendente'),t('Sort descending','Orden descendente'),t('If / otherwise','Si / si no')]
 const full=plan.steps.length>=32,remember=()=>setVersions([...versions,plan].slice(-40))
 function edit(fn:(p:ReportPlan)=>ReportPlan|void){
  const next=structuredClone(plan)
  remember();setPlan(fn(next)||next);setNotice('')
 }
 /** The headings a step can use: those of the source and the ones added by earlier steps. */
 function available(steps:ReportStep[]){
  const names:string[]=[]
  try{
   const [l,top,r]=limits((plan.table?sheet().tables[plan.table]:plan.range)||'')
   for(let i=l;i<=r;i++)names.push(String(grid().show(column(i)+top)))
  }catch{ /* The preview explains a missing source. */ }
  for(const step of steps)if(step.op==='CALC'||step.op==='BRANCH')names.push(step.name||'')
  return names
 }
 function addStep(){
  const op=reportOps[adding],fields=available(plan.steps),first=fields[0]||''
  const step:ReportStep={op,field:first}
  if(op==='BRANCH')Object.assign(step,{name:t('Status','Estado'),sign:'=',value:'',yes:t('Review','Revisar'),no:'OK'})
  if(op==='KEEP')Object.assign(step,{sign:'=',value:''})
  if(op==='CALC')Object.assign(step,{name:t('Result','Resultado'),field:fields[1]||first,sign:'-',other:fields[2]||first})
  added.current=true
  edit(p=>{p.steps.push(step)})
 }
 useLayoutEffect(()=>{
  if(added.current)stack.current?.querySelector('.visualStep:nth-last-child(2)')?.scrollIntoView({block:'nearest'})
  added.current=false
 },[plan])
 async function open(chosen:File){
  try{
   if(chosen.size>131068)throw Error()
   const parsed=readReport(await chosen.text())
   if(!append.current)edit(()=>parsed)
   else if(parsed.steps.length+plan.steps.length>32)setNotice(t('Up to 32 steps per report.','Hasta 32 pasos por informe.'))
   else edit(p=>{p.steps.push(...parsed.steps)})
  }catch{setNotice(t('Choose a Penko Script REPORT program.','Elige un programa REPORT de Penko Script.'))}
 }
 function duplicate(i:number){
  edit(p=>{
   const copy=structuredClone(p.steps[i]),{name}=copy
   if(name){
    const existing=available(p.steps)
    for(let j=2;existing.includes(copy.name!);j++)copy.name=name+' '+j
   }
   p.steps.splice(i+1,0,copy)
  })
 }
 const move=(from:number,to:number)=>edit(p=>{p.steps.splice(to,0,...p.steps.splice(from,1))})
 function list(i:number,label:string,items:string[],part:ListPart){
  const value=plan.steps[i][part]||'',values=items.includes(value)?items:[value,...items]
  return <Choice label={label} items={values} index={values.indexOf(value)} onChange={n=>edit(p=>{p.steps[i][part]=values[n]})}/>
 }
 function type(i:number,part:TextPart,value:string){
  if(!typing.current){typing.current=true;remember()}
  const next=structuredClone(plan),step=next.steps[i],old=step.name
  // Later steps follow a heading while it is being renamed.
  if(part==='name'&&old&&!available(plan.steps.slice(0,i)).includes(old))for(const later of next.steps.slice(i+1)){
   if(later.field===old)later.field=value
   if(later.other===old)later.other=value
  }
  step[part]=value
  setPlan(next);setNotice('')
 }
 const text=(i:number,label:string,part:TextPart)=><label>{label}<Field label={label} maxLength={500} value={plan.steps[i][part]||''} onChange={v=>type(i,part,v)} onBlur={()=>{typing.current=false}}/></label>
 function preview():{result?:Outcome;status:string}{
  if(code.length>32767)return {status:'#LIMIT!'}
  try{
   const result=run(code,grid(),{tables:sheet().tables})
   return {result,status:result.report!.length-1+t(' rows in preview · Source unchanged',' filas en vista previa · Origen sin cambios')}
  }catch(e){
   const message=errorText(e),{line}=e as ScriptError
   const hints:Record<string,string>={'#COLUMN!':t('Check for missing or duplicate headings.','Revisa encabezados ausentes o duplicados.'),'#REF!':t('Include a header and data rows.','Incluye encabezados y filas de datos.'),'#VALUE!':t('Use numeric values for this operation.','Usa valores numéricos para esta operación.'),'#EMPTY!':t('A dashboard needs records and two columns.','Un panel necesita registros y dos columnas.'),'#TABLE!':t('Select an available table.','Selecciona una tabla disponible.')}
   return {status:(line?t('Line ','Línea ')+line+' · ':'')+(hints[message]||message)}
  }
 }
 const code=reportCode(plan),{result,status}=preview(),names=plan.table&&!tables.includes(plan.table)?[...tables,plan.table]:tables
 return <>
  <div className="flowTools">
   <Choice label={t('Add a step','Añadir un paso')} items={titles} index={adding} onChange={setAdding}/>
   <Button disabled={full} onClick={addStep}>{t('Add step','Añadir paso')}</Button>
   <Button disabled={!versions.length} onClick={()=>{setPlan(versions.at(-1)!);setVersions(versions.slice(0,-1));setNotice('')}}>{t('Undo step','Deshacer paso')}</Button>
   <Button onClick={()=>edit(()=>empty)}>{t('Start over','Empezar de nuevo')}</Button>
   <Button onClick={()=>{append.current=false;file.current!.click()}}>{t('Open .pks','Abrir .pks')}</Button>
   <Button title={t('Reuse the steps from another .pks file with this source and output.','Reutiliza los pasos de otro archivo .pks con este origen y salida.')} onClick={()=>{append.current=true;file.current!.click()}}>{t('Append steps','Añadir pasos de archivo')}</Button>
   {loaded&&<small>{t('From the script editor','Desde el editor de programas')}</small>}
   <input ref={file} type="file" accept=".pks,.txt" hidden onChange={e=>{const chosen=e.target.files?.[0];if(chosen)void open(chosen);e.target.value=''}}/>
  </div>
  <div ref={stack} className="visualStack">
   <div className="visualSource">
    <strong>{t('Source','Origen')+' · '+sheet().name}</strong>
    <Choice label={t('Read from','Leer de')} items={[t('Cell range','Rango de celdas'),...names]} index={plan.table?names.indexOf(plan.table)+1:0} onChange={i=>edit(({table:_,range:__,...p})=>i?{...p,table:names[i-1]}:{...p,range:range()})}/>
    {!plan.table&&<CommitField label={t('Range','Rango')} value={plan.range||''} onCommit={v=>edit(p=>{p.range=v.toUpperCase().trim()})}/>}
   </div>
   {plan.steps.map((step,i)=>{
    const columns=available(plan.steps.slice(0,i))
    return <div key={i} className="visualStep" data-op={step.op} onDragOver={e=>{if(dragging.current!==null)e.preventDefault()}}
     onDrop={e=>{e.preventDefault();if(dragging.current!==null)move(dragging.current,i)}}>
     <div className="visualHead">
      <strong draggable onDragStart={e=>{dragging.current=i;e.dataTransfer.setData('text/plain',String(i))}} onDragEnd={()=>{dragging.current=null}}>{'⠿ '+(i+1)+'  '+titles[reportOps.indexOf(step.op)]}</strong>
      <small className="stepCount">{result?.counts?result.counts[i]+t(' rows',' filas'):''}</small>
      <Button disabled={full} aria-label={t('Duplicate step','Duplicar paso')} onClick={()=>duplicate(i)}>⧉</Button>
      <Button disabled={i===0} aria-label={t('Move up','Subir')} onClick={()=>move(i,i-1)}>↑</Button>
      <Button disabled={i===plan.steps.length-1} aria-label={t('Move down','Bajar')} onClick={()=>move(i,i+1)}>↓</Button>
      <Button aria-label={t('Remove step','Quitar paso')} onClick={()=>edit(p=>{p.steps.splice(i,1)})}>×</Button>
     </div>
     {list(i,t('Column','Columna'),columns,'field')}
     {(step.op==='KEEP'||step.op==='BRANCH')&&<>{list(i,t('Compare','Comparar'),comparisons,'sign')}{text(i,t('Value','Valor'),'value')}</>}
     {step.op==='BRANCH'&&<>{text(i,t('New heading','Nuevo encabezado'),'name')}<div className="branchPaths">{text(i,t('If true','Si se cumple'),'yes')}{text(i,t('Otherwise','Si no'),'no')}</div></>}
     {step.op==='CALC'&&<>{list(i,t('Operation','Operación'),['+','-','*','/'],'sign')}{list(i,t('Second column','Segunda columna'),columns,'other')}{text(i,t('New heading','Nuevo encabezado'),'name')}</>}
    </div>
   })}
   <div className="visualEnd">
    <strong>{t('Output','Salida')}</strong>
    <Choice label={t('Send to','Enviar a')} items={[t('New sheet','Hoja nueva'),t('Dashboard','Panel de indicadores'),'CSV']} index={outputs.indexOf(plan.output)} onChange={i=>edit(p=>{p.output=outputs[i]})}/>
   </div>
  </div>
  <div className="visualSide">
   <pre>{code}</pre>
   <div className="flowTools">{code.length<=32767&&<>
    <Button onClick={()=>download('Report.pks',new Blob([code]))}>↓ .pks</Button>
    <Leave run={()=>{hidePanel();app.script=code;togglePanel('script')}}>{t('Replace editor code','Reemplazar código del editor')}</Leave>
    {result&&<Act primary run={()=>reportOutput(result)}>{outputLabel(plan.output)}</Act>}
   </>}</div>
   <p role="status">{notice||status}</p>
   <div>{result&&<RowsTable rows={result.report!}/>}</div>
  </div>
 </>
}
export function visualDialog(){
 const tables=Object.keys(sheet().tables),empty:ReportPlan={steps:[],output:'SHEET',...(tables.length&&single()?{table:tables[0]}:{range:range()})}
 let initial=empty,loaded=false
 try{initial=readReport(app.script||'');loaded=true}catch{ /* The script is not a report. */ }
 openDialog({title:'Penko Script Visual',className:'visualStudio',body:<VisualEditor initial={initial} empty={empty} loaded={loaded} tables={tables}/>})
}
