import {useRef,useState,type ReactNode} from 'react'
import {apply,closeDialog,locale,modal,newRows,openDialog,updateSheet} from '../calc/book'
import {app,grid,key,range,sheet} from '../calc/state'
import {Act,Leave,ResultButton} from '../components/actions'
import {Button,Choice,Field,FileField,Plot,RowsTable,useLive} from '../components/ui'
import {changes,dashboard,distribution,filterRecords,model,seek,transform,type FilterRule,type QueryOp,type QueryStep,type Recipe} from '../core/analysis'
import {column,Grid,link} from '../core/engine'
import {adapt,readOffice,separate} from '../core/files'
import {limits,run,shift} from '../core/language'
import {compare,repeats,type Change} from '../core/review'
import {errorText,type GridSheet,type Row,type Rows,type Value} from '../core/types'
import {graph,matrix,prepare,unpack} from '../core/workbook'
import {t} from '../language'
import {warn} from '../private/workspace'
import {nativeLimit,otherLimit} from './files'
import {printPage} from './print'

const blank=()=>t('(blank)','(vacío)')
const mark=(v:Value)=>v===''?blank():String(v)

// Column statistics
function Statistics({rows,bins}:{rows:Rows;bins:[number,number][][]}){
 const [index,setIndex]=useState(0),name=String(rows[index+1][0])
 return <>
  <RowsTable rows={rows}/>
  <div className="analysisResults">
   <label>{t('Histogram column ','Columna del histograma ')}<select value={String(rows[index+1][0])} onChange={e=>setIndex(e.target.selectedIndex)}>{rows.slice(1).map((row,i)=><option key={i}>{String(row[0])}</option>)}</select></label>
   <Plot draw={c=>graph(c,bins[index].map(([x,n])=>[+x.toPrecision(5),n]),'bar',{caption:name+' · '+t('Frequency by lower bound','Frecuencia por límite inferior')})}/>
  </div>
  <ResultButton rows={rows}/>
 </>
}
export function statistics(){
 const data=matrix(grid(),range()),[left]=limits(range()),title=t('Column statistics','Estadísticas por columna')
 const rows:Rows=[[t('Column','Columna'),t('Numbers','Números'),t('Excluded','Excluidos'),t('Minimum','Mínimo'),'Q1',t('Median','Mediana'),t('Mean','Media'),'Q3',t('Maximum','Máximo'),t('Sample SD','Desv. estándar muestral'),t('Outliers','Atípicos')]]
 const bins:[number,number][][]=[]
 data[0].forEach((_,i)=>{
  const d=distribution(data.map(r=>r[i]))
  if(d){bins.push(d.bins);rows.push([column(left+i),...d.stats])}
 })
 if(!bins.length)return modal(title,t('Select numeric data.','Selecciona datos numéricos.'))
 openDialog({title,text:t('Only columns with numbers appear. Text, blanks and errors are excluded. Outliers lie more than 1.5 interquartile ranges beyond Q1 or Q3.','Solo aparecen columnas con números. Se excluyen texto, vacíos y errores. Los valores atípicos quedan a más de 1,5 rangos intercuartílicos de Q1 o Q3.'),body:<Statistics rows={rows} bins={bins}/>})
}

// Goal Seek and scenarios
function WhatIf(){
 const [form,setForm]=useState({output:key(),input:'',goal:'',values:'',min:'0',max:'1000'}),[result,setResult]=useState<ReactNode>(null)
 const labels:[keyof typeof form,string][]=[['output',t('Formula cell','Celda con fórmula')],['input',t('Changing cell','Celda variable')],['goal',t('Target','Objetivo')],['values',t('Scenarios · 1, 2, 3','Escenarios · 1, 2, 3')],['min',t('Lower bound','Límite inferior')],['max',t('Upper bound','Límite superior')]]
 function test(solve:boolean){
  try{
   const id=form.input.trim().toUpperCase(),target=form.output.trim().toUpperCase(),f=model(app.sheets,app.active,id,target)
   const number=(s:string)=>{if(!s.trim()||!Number.isFinite(+s))throw Error('#NUM!');return +s}
   const tests=solve?[seek(f,number(form.goal),number(form.min),number(form.max))]:form.values.split(/[,;]/).map(number)
   if(tests.length>100)throw Error('#LIMIT!')
   const rows:Rows=[[id,target],[grid().value(id),grid().value(target)],...tests.map((v):Row=>[v,f(v)])]
   setResult(<>
    <p>{t('Current values first, then proposed values.','Primero los valores actuales, después las propuestas.')}</p>
    <RowsTable rows={rows}/>
    {solve&&<Leave primary run={()=>apply([[id,String(tests[0])]])}>{t('Apply input','Aplicar entrada')+' · '+id}</Leave>}
    <ResultButton rows={rows}/>
   </>)
  }catch(e){
   const code=errorText(e)
   setResult((code==='#BOUNDS!'||code==='#CONVERGENCE!'?t('Choose bounds with results on opposite sides of the target. Check that the input affects the formula.','Elige límites con resultados a ambos lados del objetivo. Verifica que la entrada afecte a la fórmula.'):t('Check both addresses and numeric inputs. Use up to 100 scenarios.','Revisa las direcciones y los valores numéricos. Usa hasta 100 escenarios.'))+' '+code)
  }
 }
 return <>
  <div className="pivotFields">{labels.map(([name,label])=><label key={name}>{label}<Field label={label} className="bookName" value={form[name]} onChange={v=>{setForm({...form,[name]:v});setResult(null)}}/></label>)}</div>
  <Button primary onClick={()=>test(true)}>{t('Goal Seek','Buscar objetivo')}</Button>
  <Button onClick={()=>test(false)}>{t('Compare scenarios','Comparar escenarios')}</Button>
  <div>{result}</div>
 </>
}
export function whatIf(){
 openDialog({title:t('What-if analysis','Análisis de hipótesis'),text:t('Use a formula and one numeric input on this sheet. Test a range that spans your target.','Usa una fórmula y una entrada numérica de esta hoja. Prueba un intervalo que incluya el objetivo.'),body:<WhatIf/>})
}

// Dashboard
function Dashboard({data,source}:{data:Rows;source:string}){
 const headers=data[0].map(String),[group,setGroup]=useState(0),[measure,setMeasure]=useState(headers.length-1),[category,setCategory]=useState(0),[choice,setChoice]=useState(0)
 const options=[...new Set(data.slice(1).map(row=>row[category]))],listed=options.slice(0,1000)
 const {sum,count,rows}=dashboard(data,group,measure,choice?category:-1,listed[choice-1])
 const countName=t('Count','Cantidad'),sumName=t('Sum','Suma'),report:Rows=[[headers[group],countName,sumName],...rows]
 const metrics=<div className="metrics">{([[sumName,sum],[countName,count],[t('Average','Promedio'),sum/count]] as [string,number][]).map(([label,v])=><div key={label}>{label}<strong>{v.toLocaleString(locale(),{maximumFractionDigits:4})}</strong></div>)}</div>
 const totals=<Plot draw={c=>graph(c,rows,'bar',{caption:sumName+' · '+headers[measure]})}/>,counts=<Plot draw={c=>graph(c,rows.map((row):Row=>[row[0],row[1]]),'line',{ink:'#4858ad',caption:countName})}/>
 return <>
  <div className="pivotFields">
   <Choice label={t('Group by','Agrupar por')} items={headers} index={group} onChange={setGroup}/>
   <Choice label={t('Measure','Medida')} items={headers} index={measure} onChange={setMeasure}/>
   <Choice label={t('Filter column','Filtrar columna')} items={headers} index={category} onChange={i=>{setCategory(i);setChoice(0)}}/>
   <Choice label={t('Filter value','Filtrar valor')} items={[t('All','Todos'),...listed.map(mark)]} index={choice} onChange={setChoice}/>
  </div>
  <div className="analysisResults">
   {options.length>1000&&<p>{t('Showing the first 1,000 filter values.','Se muestran los primeros 1000 valores del filtro.')}</p>}
   {!count?<p>{t('Choose a column with numbers.','Selecciona una columna numérica.')}</p>:<>
    {metrics}{totals}{counts}
    {rows.length>40&&<p>{t('Charts show the first 40 groups.','Los gráficos muestran los primeros 40 grupos.')}</p>}
    <RowsTable rows={report}/><ResultButton rows={report}/>
    <Act run={()=>warn(()=>printPage(<>
     <h1>{app.title}</h1><p>{[source,headers[category]+' · '+(choice?mark(listed[choice-1]):t('All','Todos'))].join(' · ')}</p>
     {metrics}{totals}{counts}
     <table><tbody>{report.map((row,i)=><tr key={i}>{row.map((v,j)=>i?<td key={j}>{String(v)}</td>:<th key={j}>{String(v)}</th>)}</tr>)}</tbody></table>
    </>))}>{t('Print dashboard / PDF','Imprimir panel / PDF')}</Act>
   </>}
  </div>
 </>
}

// Queries
const operations=():[QueryOp,string][]=>[['trim',t('Trim spaces','Quitar espacios')],['upper',t('Uppercase','Mayúsculas')],['lower',t('Lowercase','Minúsculas')],['filled',t('Keep filled','Solo con datos')],['contains',t('Contains','Contiene')],['equal',t('Equals','Igual a')],['min','≥'],['max','≤'],['unique',t('Keep first per value','Primero por valor')],['asc','A → Z'],['desc','Z → A'],['down',t('Fill down','Rellenar hacia abajo')],['up',t('Fill up','Rellenar hacia arriba')],['blank',t('Fill blanks with text','Rellenar vacíos con texto')],['number',t('Convert text to numbers','Convertir texto en números')],['rename',t('Rename column','Renombrar columna')],['split',t('Split at first delimiter','Separar en el primer delimitador')]]
const needsValue=(op:QueryOp)=>['contains','equal','min','max','rename','split','blank'].includes(op)
/** Cleans a table step by step. The source never changes. */
export function CleanupEditor({data,source,saved,columnLabel,actions,onSteps}:{data:Rows;source:string;saved?:Recipe|null;columnLabel:string;actions:(rows:Rows,recipe:Recipe)=>ReactNode;onSteps?:(steps:QueryStep[])=>void}){
 const headers=data[0].map(String),names=operations(),labels=new Map(names)
 const [column,setColumn]=useState(0),[index,setIndex]=useState(0),[arg,setArg]=useState(''),[steps,setSteps]=useState(saved?.steps||[])
 const op=names[index][0],recipe:Recipe={range:source,headers:saved?.headers||headers,steps}
 const hints:Partial<Record<QueryOp,string>>={number:t('Use a decimal point. Conversion removes leading zeros.','Usa punto decimal. La conversión elimina ceros iniciales.'),split:t('Enter a separator. The remainder becomes a new final column. Steps target original columns only.','Escribe un separador. El resto pasa a una nueva columna final. Los pasos solo usan columnas originales.'),rename:t('Enter a unique heading.','Escribe un encabezado único.'),blank:t('Enter replacement text.','Escribe el texto de reemplazo.')}
 function change(next:QueryStep[]){setSteps(next);onSteps?.(next)}
 const without=(i:number)=>steps.filter((_,j)=>j!==i)
 function result(){
  try{
   const rows=transform(data,recipe)
   return <><p>{t('Records','Registros')+' · '+(data.length-1)+' → '+(rows.length-1)}</p><RowsTable rows={rows}/>{actions(rows,recipe)}</>
  }catch(e){return <p>{errorText(e)==='#HEADER!'?t('Source headings changed. Rebuild the query.','Los encabezados cambiaron. Vuelve a crear la consulta.'):t('Check the step values, separator and numeric formats.','Revisa los valores, el separador y los formatos numéricos.')}</p>}
 }
 return <>
  <div className="pivotFields">
   <Choice label={columnLabel} items={headers} index={column} onChange={setColumn}/>
   <Choice label={t('Operation','Operación')} items={names.map(n=>n[1])} index={index} onChange={setIndex}/>
  </div>
  <Field label={t('Filter value','Valor del filtro')} className="bookName" maxLength={500} hidden={!needsValue(op)} value={arg} onChange={setArg}/>
  <p>{hints[op]}</p>
  <Button disabled={steps.length>=32} onClick={()=>{change([...steps,{op,index:column,arg:needsValue(op)?arg:''}]);setArg('')}}>{t('Add step','Añadir paso')}</Button>
  <div>
   {steps.map((step,i)=><div key={i} className="actions">
    <span>{i+1+'. '+headers[step.index]+' · '+labels.get(step.op)+' '+step.arg}</span>
    {i>0&&<Button aria-label={t('Move up','Subir')} onClick={()=>{const next=without(i);next.splice(i-1,0,step);change(next)}}>↑</Button>}
    <Button aria-label={t('Remove step','Quitar paso')} onClick={()=>change(without(i))}>×</Button>
   </div>)}
   {result()}
  </div>
 </>
}
/** Opens the dashboard or the query builder on the selection. */
export function explore(query:boolean,saved?:Recipe){
 const source=saved?.range||range(),data=matrix(grid(),source)
 if(data.length<2)return modal(t('Select a range','Selecciona un rango'),t('Include headings and data. Leave out totals.','Incluye encabezados y datos. Excluye totales.'))
 const text=sheet().name+' · '+source
 openDialog({title:query?t('Build query','Crear consulta'):t('Dashboard','Panel de indicadores'),text,body:query
  ?<CleanupEditor data={data} source={source} saved={saved} columnLabel={t('Column','Columna')} actions={(rows,recipe)=><>
   {!!recipe.steps.length&&<Leave run={()=>updateSheet({query:recipe})}>{sheet().query?t('Replace saved query','Reemplazar consulta guardada'):t('Save query','Guardar consulta')}</Leave>}
   <ResultButton rows={rows}/>
  </>}/>
  :<Dashboard data={data} source={text}/>})
}

// Advanced filter
interface Condition extends FilterRule{id:number}
function AdvancedFilter({data}:{data:Rows}){
 const headers=data[0].map(String),next=useRef(1),[any,setAny]=useState(0),[rules,setRules]=useState<Condition[]>([{id:0,index:0,op:'contains',arg:''}])
 const ops:[string,string][]=[['contains',t('Contains','Contiene')],['excludes',t('Does not contain','No contiene')],['prefix',t('Starts with','Empieza por')],['suffix',t('Ends with','Termina en')],['eq','='],['ne','<>'],['gt','>'],['ge','>='],['lt','<'],['le','<='],['empty',t('Blank','Vacío')],['filled',t('Not blank','No vacío')]]
 const edit=(id:number,patch:Partial<Condition>)=>setRules(rules.map(r=>r.id===id?{...r,...patch}:r))
 function result(){
  try{
   const rows=filterRecords(data,rules,any===1)
   return <><p>{t('Matching records','Registros coincidentes')+' · '+(rows.length-1)+' / '+(data.length-1)}</p><RowsTable rows={rows}/><ResultButton rows={rows}/></>
  }catch{return <p>{t('Enter a number for the comparison.','Introduce un número para la comparación.')}</p>}
 }
 return <>
  <div className="pivotFields"><Choice label={t('Match','Cumplir')} items={[t('All conditions','Todas las condiciones'),t('Any condition','Cualquier condición')]} index={any} onChange={setAny}/></div>
  <div>{rules.map(rule=><div key={rule.id} className="pivotFields">
   <Choice label={t('Column','Columna')} items={headers} index={rule.index} onChange={index=>edit(rule.id,{index})}/>
   <Choice label={t('Comparison','Comparación')} items={ops.map(o=>o[1])} index={ops.findIndex(o=>o[0]===rule.op)} onChange={i=>edit(rule.id,{op:ops[i][0]})}/>
   <Field label={t('Filter value','Valor del filtro')} hidden={rule.op==='empty'||rule.op==='filled'} value={rule.arg} onChange={arg=>edit(rule.id,{arg})}/>
   <Button onClick={()=>setRules(rules.filter(r=>r!==rule))}>{t('Remove condition','Quitar condición')}</Button>
  </div>)}</div>
  <Button disabled={rules.length>=8} onClick={()=>setRules([...rules,{id:next.current++,index:0,op:'contains',arg:''}])}>{t('Add condition','Añadir condición')}</Button>
  <div>{result()}</div>
 </>
}
export function filterDialog(){
 const data=matrix(grid(),range()),title=t('Advanced filter','Filtro avanzado')
 if(data.length<2)return modal(title,t('Select headings and records.','Selecciona encabezados y registros.'))
 openDialog({title,text:t('Combine up to eight conditions. The source stays unchanged.','Combina hasta ocho condiciones. El origen no cambia.'),body:<AdvancedFilter data={data}/>})
}

// Table tools
function TableTools({source}:{source:string}){
 const [l,top,r,end]=limits(source),[data]=useState(()=>matrix(grid(),source)),headers=data[0].map(String)
 const formulaAt=(i:number)=>grid().cells.get(column(l+i)+(top+1))||''
 const [group,setGroup]=useState(0),[measure,setMeasure]=useState(r-l),[chosen,setChosen]=useState<Value[]>([])
 const [target,setTarget]=useState(r-l),[formula,setFormula]=useState(()=>formulaAt(r-l)),[preview,setPreview]=useState<ReactNode>(null)
 const keys=[...new Set(data.slice(1).map(row=>row[group]))],rows=data.slice(1).filter(row=>!chosen.length||chosen.includes(row[group]))
 const numbers=rows.map(row=>row[measure]).filter(v=>typeof v==='number'),sum=numbers.reduce((a,b)=>a+b,0)
 function previewColumn(){
  try{
   const text=formula.trim()
   if(!text.startsWith('=')||text.length<2)throw Error('#VALUE!')
   const copies=app.sheets.map((s):GridSheet=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.grid.cells)}))
   link(copies)
   const g=copies[app.active].grid,writes:[string,string][]=[]
   for(let i=top+1;i<=end;i++){
    const id=column(l+target)+i,v=shift(text,0,i-top-1)
    g.set(id,v);writes.push([id,v])
   }
   setPreview(<>
    <RowsTable rows={[[t('Cell','Celda'),t('Before','Antes'),t('After','Después')],...writes.map(([id]):Row=>[id,grid().show(id),g.value(id)])]}/>
    <Leave primary run={()=>apply(writes)}>{t('Replace column','Reemplazar columna')+' · '+writes.length}</Leave>
   </>)
  }catch(e){setPreview(<p>{errorText(e)}</p>)}
 }
 return <>
  <div className="pivotFields">
   <Choice label={t('Slice by','Segmentar por')} items={headers} index={group} onChange={i=>{setGroup(i);setChosen([])}}/>
   <Choice label={t('Value column','Columna de valores')} items={headers} index={measure} onChange={setMeasure}/>
  </div>
  <div className="actions">
   <Button onClick={()=>setChosen([])}>{t('All','Todos')}</Button>
   {keys.slice(0,80).map((value,i)=><Button key={i} aria-pressed={chosen.includes(value)} onClick={()=>setChosen(chosen.includes(value)?chosen.filter(v=>v!==value):[...chosen,value])}>{mark(value)}</Button>)}
   {keys.length>80&&<small>{t('First 80 options shown.','Se muestran las primeras 80 opciones.')}</small>}
  </div>
  <div>
   <p>{t('Rows','Filas')+' '+rows.length+' · Σ '+sum.toLocaleString(locale())+' · '+t('Average','Promedio')+' '+(numbers.length?(sum/numbers.length).toLocaleString(locale()):'—')}</p>
   <RowsTable rows={[headers,...rows]}/>
   <ResultButton rows={[headers,...rows,headers.map((_,i)=>i===measure?sum:i===0?t('Subtotal','Subtotal'):'')]}/>
  </div>
  <h3>{t('Calculated column','Columna calculada')}</h3>
  <Choice label={t('Write to','Escribir en')} items={headers} index={target} onChange={i=>{setTarget(i);setFormula(formulaAt(i));setPreview(null)}}/>
  <Field label={t('First row formula','Fórmula de la primera fila')} className="bookName" value={formula} onChange={v=>{setFormula(v);setPreview(null)}}/>
  <div>{preview}</div>
  <Button onClick={previewColumn}>{t('Preview column','Vista previa de columna')}</Button>
 </>
}
export function tableTools(name:string,source:string){
 openDialog({title:name+' · '+source,text:t('Calculated columns and subtotals','Columnas calculadas y subtotales'),body:<TableTools source={source}/>})
}

// Compare and check records
const comparedFile=async(file:File):Promise<GridSheet[]>=>{
 const ext=file.name.split('.').pop()!.toLowerCase()
 if(file.size>otherLimit)throw Error()
 if(ext==='pcalc')return unpack(await file.text())
 if(ext==='xlsx'||ext==='ods')return prepare(await readOffice(new Uint8Array(await file.arrayBuffer()),ext==='ods'))
 if(ext==='csv'||ext==='tsv')return [{name:file.name,grid:new Grid(adapt(separate(await file.text(),ext==='tsv'?'\t':undefined)))}]
 throw Error()
}
function ReviewTable({rows}:{rows:Rows}){
 return <>
  <div className="pivotPreview"><table><tbody>{rows.slice(0,51).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{String(v)}</td>)}</tr>)}</tbody></table></div>
  {rows.length>51&&<p>{t('Showing the first 50.','Se muestran los primeros 50.')}</p>}
 </>
}
function ReviewRecords({data,source,compareMode}:{data:Rows;source:string;compareMode:boolean}){
 const [,top]=limits(source),live=useLive(),file=useRef<HTMLInputElement>(null)
 const [match,setMatch]=useState(0),[book,setBook]=useState<GridSheet[]>(app.sheets),[other,setOther]=useState(app.sheets.length>1?(app.active+1)%app.sheets.length:0)
 const [region,setRegion]=useState(source),[busy,setBusy]=useState(false),[result,setResult]=useState<ReactNode>(null)
 const keys=[...(compareMode?[]:[t('Entire row','Fila completa')]),...data[0].map(name=>String(name)||'—')],index=compareMode?match:match-1
 async function open(chosen:File){
  setBusy(true);setResult(null)
  try{
   const next=await comparedFile(chosen)
   if(live()){setBook(next);setOther(0)}
  }catch{
   if(!live())return
   setBook(app.sheets);setOther(app.sheets.length>1?(app.active+1)%app.sheets.length:0)
   if(file.current)file.current.value=''
   setResult(t('Could not open this file.','No se pudo abrir el archivo.'))
  }finally{if(live())setBusy(false)}
 }
 const output=(label:string,rows:Rows)=><Leave run={()=>newRows(rows)}>{label}</Leave>
 function comparison(){
  const target=book[other],there=region.trim().toUpperCase(),[,start,,end]=limits(there)
  if(start===end)throw Error('#REF!')
  const {matched,changes}=compare(data,matrix(target.grid,there),index)
  const terms:Record<string,string>={left:t('Only here','Solo aquí'),right:t('Only there','Solo allí'),changed:t('Changed','Cambio'),blank:t('Blank key','Clave vacía'),ambiguous:t('Repeated key','Clave repetida'),newField:t('Added column','Columna nueva'),lostField:t('Missing column','Falta columna')}
  const report:Rows=[[t('Status','Estado'),data[0][index],sheet().name+' · '+source,target.name+' · '+there,t('Field','Campo'),t('Here','Aquí'),t('There','Allí')],...changes.map(([kind,id,a,b,...rest]:Change):Row=>[terms[kind],id,a?top+a:'',b?start+b:'',...rest])]
  return <><p>{t('Identical records','Registros idénticos')+' · '+matched+'  /  '+t('Differences','Diferencias')+' · '+changes.length}</p>{!!changes.length&&<><ReviewTable rows={report}/>{output(t('Copy report to new sheet','Copiar informe a otra hoja'),report)}</>}</>
 }
 function duplicates(){
  const groups=repeats(data,index),extra=new Set(groups.flatMap(ids=>ids.slice(1)))
  const report:Rows=[[t('Group','Grupo'),t('Row','Fila'),...data[0]],...groups.flatMap((ids,g)=>ids.map((i):Row=>[g+1,top+i,...data[i]]))]
  return <><p>{t('Repeated groups','Grupos repetidos')+' · '+groups.length+'  /  '+t('Extra records','Registros sobrantes')+' · '+extra.size}</p>{!!extra.size&&<>
   <ReviewTable rows={report}/>
   {output(t('Copy flagged rows','Copiar filas señaladas'),report)}
   {output(t('New sheet · keep first','Hoja nueva · conservar primera'),data.filter((_,i)=>!extra.has(i)))}
   {index===-1&&<Act run={()=>{
    const op='UNIQUE '+source,m=run(op,grid(),{styles:sheet().styles})
    closeDialog();apply(m.writes,m.styles,{},op)
   }}>{t('Remove repeats in selection','Quitar repeticiones de la selección')}</Act>}
  </>}</>
 }
 function check(){
  try{setResult(compareMode?comparison():duplicates())}
  catch(e){setResult(errorText(e)==='#HEADER!'?t('Use unique headings and include the key on both sides.','Usa encabezados únicos e incluye la clave en ambas hojas.'):t('Check the range and size.','Revisa el rango y su tamaño.'))}
 }
 const change=<T,>(set:(v:T)=>void)=>(v:T)=>{set(v);setResult(null)}
 return <>
  <div className="pivotFields">
   <Choice label={t('Match by','Comparar por')} items={keys} index={match} first={compareMode?0:-1} onChange={change(setMatch)}/>
   {compareMode&&<>
    <Choice label={t('Other sheet','Otra hoja')} items={book.map(s=>s.name)} index={other} onChange={change(setOther)}/>
    <label>{t('Other range','Otro rango')}<Field label={t('Other range','Otro rango')} className="bookName" value={region} onChange={change(setRegion)}/></label>
    <label>{t('Or open a copy','O abrir una copia')}<FileField label={t('Compare file','Archivo para comparar')} accept=".xlsx,.ods,.csv,.tsv,.pcalc" style={{width:'100%'}} onFile={(chosen,input)=>{file.current=input;void open(chosen)}}/></label>
   </>}
  </div>
  <Button primary disabled={busy} onClick={check}>{t('Run check','Verificar')}</Button>
  <div>{result}</div>
 </>
}
export function reviewRecords(compareMode:boolean){
 const source=range(),[,top,,bottom]=limits(source)
 if(top===bottom)return modal(t('Select records','Selecciona registros'),t('Include a header row and the records below it.','Incluye los encabezados y las filas de datos.'))
 openDialog({title:compareMode?t('Compare records','Comparar registros'):t('Review duplicates','Revisar duplicados'),text:sheet().name+' · '+source,body:<ReviewRecords data={matrix(grid(),source)} source={source} compareMode={compareMode}/>})
}
function CompareBook(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<ReactNode>(null),live=useLive()
 async function open(file:File){
  setBusy(true);setResult(null)
  try{
   if(file.size>nativeLimit)throw Error('#LIMIT!')
   const rows=changes(unpack(await file.text()),app.sheets)
   if(!live())return
   const report:Rows=[[t('Sheet','Hoja'),t('Cell','Celda'),t('Previous','Anterior'),t('Current','Actual')],...rows]
   setResult(<><p>{t('Changes','Cambios')+' · '+rows.length}</p>{!!rows.length&&<><RowsTable rows={report}/><ResultButton rows={report}/></>}</>)
  }catch{if(live())setResult(<p>{t('Check the file or reduce the number of differences.','Revisa el archivo o reduce el número de diferencias.')}</p>)}
  finally{if(live())setBusy(false)}
 }
 return <><FileField label={t('Previous workbook','Libro anterior')} accept=".pcalc" disabled={busy} onFile={file=>void open(file)}/><div>{result}</div></>
}
export function compareBook(){
 openDialog({title:t('Compare workbook','Comparar libro'),text:t('Choose a previous .pcalc file to compare cell contents and formula text by sheet name and address. Formatting is excluded.','Elige un archivo .pcalc anterior para comparar contenido y fórmulas por hoja y dirección. Se excluyen los formatos.'),body:<CompareBook/>})
}
export function editLog(){
 const rows:Rows=[[t('Sheet','Hoja'),t('Cell','Celda'),t('Before','Antes'),t('After','Después')]]
 for(const command of app.undo.slice().reverse()){
  const {name}=app.sheets[command.active]
  for(const [i,id,a,b] of command.renamed||[])if(rows.length<=10000)rows.push([app.sheets[i].name,id,a,b])
  for(const [id,a,b] of command.changes)if(rows.length<=10000)rows.push([name,id,a,b])
  if(command.formats.length)rows.push([name,t('Formatting','Formato'),'',command.formats.length])
  for(const [part] of command.metadata)rows.push([name,part,'','✓'])
  if(rows.length>10000)break
 }
 openDialog({title:t('Edit history','Historial de cambios'),text:t('Current session · newest first','Sesión actual · más recientes primero'),body:<>
  <RowsTable rows={rows}/>
  {rows.length>10000&&<p>{t('Limited to 10,000 edits.','Límite de 10 000 cambios.')}</p>}
  {rows.length>1&&<ResultButton rows={rows}/>}
 </>})
}
function SplitColumn(){
 const [separator,setSeparator]=useState(',')
 return <>
  <Field label={t('Separator','Separador')} maxLength={5} value={separator} onChange={setSeparator}/>
  <Act primary run={()=>{
   if(!separator)return
   const data=matrix(grid(),range()).map(row=>String(row[0]).split(separator))
   if(data.reduce((n,row)=>n+row.length,0)>100000)throw Error('#LIMIT!')
   closeDialog();newRows(data)
  }}>{t('Create sheet','Crear hoja')}</Act>
 </>
}
export function splitColumn(){
 const [l,,r]=limits(range())
 if(l!==r)return modal(t('Select one column','Selecciona una columna'))
 openDialog({title:t('Split into a new sheet','Separar en una hoja nueva'),body:<SplitColumn/>})
}
