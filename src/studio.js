import {functions} from './engine.js'
import {commands} from './language.js'
import {download} from './workbook.js'
const samples=[
 'LET RATE = 2\nFOR I = 1 TO 10\n  SET F[I] = I * RATE\n  FORMULA G[I] = F[I] * 2\nEND',
 'FOR EACH row IN TABLE "Supplies"\n  FORMULA row.Total = row.Quantity * row.UnitCost\n  IF row.Total > 200\n    FILL row.Total MINT\n  END\nEND',
 'SET F1 = "ID"\nFOR I = 2 TO 12\n  SET F[I] = "ID-" & I\nEND\nBOLD F1',
 'FORMULA E2:E6 = IF(B2=0,0,ROUND(D2/B2,2))\nCHECK COUNT(E2:E6) = 5\nCHART A1:D6 BAR',
 'DEF NET(PRICE, RATE) = ROUND(PRICE * (1 - RATE), 2)\nSET F1 = NET(100, 0.15)\nCHECK F1 = 85',
 'CHECK COUNT(D2:D6) = 5\nSET F1 = SUM(D2:D6)\nSET F2 = AVERAGE(D2:D6)\nBOLD F1:F2\nCHART A1:D6 AREA'
]
const make=tag=>document.createElement(tag)
export function studio(host,{t,button,source,onEdit,save,snapshot,revision,commit,output}){
 let worker,version,result,deadline,breaks=new Set(),paused=false
 const create=(tag,cls='',parent=host)=>{const e=make(tag);e.className=cls;parent.append(e);return e}
 const row=create('div','actions')
 const select=create('select','',row)
 for(const label of [t('Examples','Ejemplos'),t('Loop','Bucle'),t('Named table','Tabla con nombre'),t('Identifiers','Identificadores'),t('Check and chart','Verificar y graficar'),t('Discount function','Función de descuento'),t('Summary and trend','Resumen y tendencia')])
  select.add(new Option(label))
 const upload=create('input','',row);upload.type='file';upload.accept='.pks,.txt';upload.hidden=true
 button(row,t('Open','Abrir'),()=>upload.click())
 button(row,'↓ .pks',()=>download('Calc.pks',new Blob([box.value])))
 button(row,t('Library','Biblioteca'),()=>save(box.value))
 const editor=create('div','codeEditor'),gutter=create('div','gutter',editor),highlight=create('pre','syntax',editor)
 const box=create('textarea','code',editor);box.ariaLabel='Penko Script';box.spellcheck=false;box.wrap='off';box.maxLength=32767
 box.value=source??samples[0]
 const choices=create('div','actions hints')
 const controls=create('div','actions')
 const watch=create('input')
 watch.placeholder=watch.ariaLabel=t('Watch cells at pause · A1, B2','Ver celdas en pausa · A1, B2')
 watch.maxLength=130
 const info=create('div','info');info.setAttribute('role','status')
 const log=create('pre','log')
 const resultButtons=create('div','actions')
 function stop(){
  clearTimeout(deadline);worker?.terminate();worker=null;paused=false;result=null;resultButtons.replaceChildren()
 }
 function clear(){stop();info.textContent='';log.textContent=''}
 function suggest(){
  choices.replaceChildren()
  const word=box.value.slice(0,box.selectionStart).match(/[a-z]+$/i)?.[0]||''
  if(!word)return
  for(const token of [...commands,...functions].filter(k=>k.startsWith(word.toUpperCase())&&k!==word.toUpperCase()).slice(0,5))
   button(choices,token,()=>{
    box.setRangeText(token+(functions.includes(token)?'(':' '),box.selectionStart-word.length,box.selectionEnd,'end');box.focus();update()
   })
 }
 function scroll(){highlight.scrollTop=box.scrollTop;highlight.scrollLeft=box.scrollLeft;gutter.scrollTop=box.scrollTop}
 function update(){
  clear();onEdit(box.value);highlight.replaceChildren();gutter.replaceChildren()
  const lines=box.value.split('\n')
  lines.forEach((text,i)=>{
   const n=i+1
   const b=button(gutter,String(n),()=>{if(breaks.has(n))breaks.delete(n);else breaks.add(n);b.classList.toggle('break')},breaks.has(n)?'break':'')
   b.title=t('Toggle breakpoint','Alternar punto de pausa')
   for(const token of text.split(/("(?:""|[^"])*"|\/\/.*|[A-Za-z]+|\d+)/g)){
    const s=make('span');s.textContent=token
    s.className=commands.includes(token.toUpperCase())?'keyword':functions.includes(token.toUpperCase())?'func':token.startsWith('"')?'string':token.startsWith('//')?'comment':''
    highlight.append(s)
   }
   highlight.append('\n')
  })
  scroll();suggest()
 }
 box.oninput=update;box.onscroll=scroll;box.onclick=suggest
 function load(s){if(s.length>32767){info.textContent='#LIMIT!';return}box.value=s;breaks.clear();update()}
 select.onchange=()=>{if(select.selectedIndex)load(t(samples[select.selectedIndex-1],samples[select.selectedIndex-1].replace('row.Quantity','row.Cantidad').replace('row.UnitCost','row.CostoUnitario')));select.selectedIndex=0}
 upload.onchange=async()=>{if(upload.files[0])load(await upload.files[0].text());upload.value=''}
 function jump(line){
  for(const b of gutter.children)b.classList.toggle('currentLine',Number(b.textContent)===line)
  box.scrollTop=Math.max(0,(line-4)*22);scroll()
 }
 function run(step){
  if(worker&&!paused)return
  let message={step,breaks:[...breaks],watch:watch.value.toUpperCase().split(/[,\s]+/).filter(k=>/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(k))}
  if(!worker){
   clear();version=revision();message={...message,source:box.value,...snapshot()}
   worker=new Worker('./worker.js',{type:'module'})
   worker.onerror=()=>{stop();info.textContent=t('Worker stopped','Proceso detenido')}
   worker.onmessage=({data})=>{
    clearTimeout(deadline)
    const {value:v}=data
    if(data.error){
     stop();jump(data.line)
     const hint={
      '#TABLE!':t('Define the table in Data.','Define la tabla en Datos.'),
      '#COLUMN!':t('Check the column heading.','Revisa el encabezado.'),
      '#NAME?':t('Check the variable or function name.','Revisa la variable o función.'),
      '#END!':t('Missing END.','Falta END.'),
      '#REF!':t('Invalid reference.','Referencia no válida.'),
      '#CHECK!':t('Check failed. Nothing applied.','Falló la comprobación. Sin cambios.'),
      '#SYNTAX!':t('Check the command and punctuation.','Revisa la orden y la puntuación.')
     }
     info.textContent=[data.line?t('Line ','Línea ')+data.line+' · '+data.col:'',data.destination,data.error,hint[data.error]].filter(Boolean).join('  ')
     return
    }
    if(!data.done){
     paused=true;jump(v.line)
     info.textContent=t('Paused on line ','Pausa en línea ')+v.line+' · '+v.steps+t(' steps',' pasos')
     log.textContent=[...v.vars,...v.watch].map(([k,s])=>k+' = '+s).join('\n')+'\n'+v.last.join(' → ')
     return
    }
    stop();result=v
    if(v.report){
     info.textContent=(v.report.length-1)+t(' rows',' filas')+' · '+v.output
     log.textContent=v.report.slice(0,21).map(row=>row.slice(0,12).join('  |  ')).join('\n')
     button(resultButtons,v.output==='CSV'?t('Download CSV','Descargar CSV'):v.output==='DASHBOARD'?t('Create dashboard','Crear panel'):t('Results to new sheet','Resultados en hoja nueva'),()=>{
      if(revision()!==version){clear();info.textContent=t('Sheet changed. Preview again.','La hoja cambió. Repite la vista previa.');return}
      try{output(v)}catch(e){info.textContent=e.message}
     },'primary')
     return
    }
    const ids=new Set([...v.writes.keys(),...v.styles.keys()]),before=message.sheets[message.active].cells
    info.textContent=ids.size+t(' cells',' celdas')+' · '+v.steps+t(' steps',' pasos')+' · '+Math.round(data.ms)+' ms'
    const changes=[...ids].map(id=>id+'  '+(before.get(id)||'·')+' → '+(v.writes.get(id)??before.get(id)??'')+(v.results.has(id)?'  ⇒ '+v.results.get(id):'')+(v.styles.has(id)?' '+JSON.stringify(v.styles.get(id)):''))
    if(v.chart)changes.push('CHART '+v.chart.range+' '+v.chart.type)
    log.textContent=changes.join('\n')+'\n\n'+t('Line × runs','Línea × ejecuciones')+'\n'+[...v.profile].map(([l,n])=>l+' × '+n).join('   ')
    if(changes.length)button(resultButtons,t('Apply changes','Aplicar cambios'),()=>{
     if(revision()!==version){stop();info.textContent=t('Sheet changed. Preview again.','La hoja cambió. Repite la vista previa.');return}
     try{commit(result);clear();info.textContent=t('Applied · Undo to revert','Aplicado · Deshacer para revertir')}catch(e){info.textContent=e.message}
    },'primary')
   }
  }
  paused=false;info.textContent=t('Running…','Ejecutando…')
  worker.postMessage(message)
  deadline=setTimeout(()=>{stop();info.textContent='#LIMIT!'},8000)
 }
 button(controls,t('Preview / Continue','Vista previa / Seguir'),()=>run(false),'primary')
 button(controls,t('Step','Paso'),()=>run(true))
 button(controls,t('Stop','Parar'),clear)
 const blocks=create('details'),summary=create('summary','',blocks)
 summary.textContent=t('Build with blocks','Crear con bloques')
 const stack=create('div','stack',blocks)
 const builder=create('div','actions',blocks)
 function addBlock(op){
  const row=create('div','block',stack),label=create('strong','',row);label.textContent=op
  const value=create('input','',row)
  value.value=({DEF:'DOUBLE(N) = N * 2',LET:'RATE = 2',FOR:'I = 1 TO 5',SET:'F[I] = I',FORMULA:'G[I] = F[I] * 2',IF:'A1 > 0',BOLD:'F1:G1',FORMAT:'G2:G5 PERCENT',CHART:'F1:G5 BAR',CHECK:'A1 > 0'})[op]||''
  if(['ELSE','END'].includes(op))value.hidden=true
  button(row,'↑',()=>{if(row.previousElementSibling)stack.insertBefore(row,row.previousElementSibling)})
  button(row,'×',()=>row.remove())
 }
 for(const op of ['DEF','LET','FOR','SET','FORMULA','IF','ELSE','END','BOLD','FORMAT','CHART','CHECK','SORT','UNIQUE','FILL','COLOR','CLEAR'])button(builder,op,()=>addBlock(op))
 button(blocks,t('Append to code','Añadir al código'),()=>{
  load([box.value,...[...stack.children].map(r=>r.firstChild.textContent+' '+r.querySelector('input').value)].join('\n').trim());stack.replaceChildren()
 })
 const practice=create('details')
 create('summary','',practice).textContent=t('Practice challenge','Reto de práctica')
 create('p','',practice).textContent=t('Fill F1:F5 with the first five squares. Preview in a practice sheet.','Llena F1:F5 con los primeros cinco cuadrados. Usa la vista previa en una hoja de práctica.')
 const response=create('p','',practice)
 button(practice,t('Check preview','Revisar vista previa'),()=>{
  response.textContent=!result?t('Preview your code first.','Primero abre la vista previa.'):Array.from({length:5},(_,i)=>result.results.get('F'+(i+1))===(i+1)**2).every(Boolean)?t('Correct! Try a cube next.','¡Correcto! Prueba ahora con cubos.'):t('Try SET F[I] = I ^ 2 inside a loop from 1 to 5.','Prueba SET F[I] = I ^ 2 en un bucle de 1 a 5.')
 })
 const guide=create('details'),label=create('summary','',guide);label.textContent=t('Offline reference & search','Referencia y búsqueda sin conexión')
 const search=create('input','',guide);search.placeholder=t('Search commands','Buscar órdenes')
 const reference=create('div','reference',guide)
 fetch(esPath()).then(r=>r.text()).then(text=>{
  const show=()=>{reference.textContent=text.split('\n\n').filter(s=>s.toLowerCase().includes(search.value.toLowerCase())).join('\n\n')}
  search.oninput=show;show()
 }).catch(()=>reference.textContent=commands.join(' '))
 function esPath(){return t('./guide.txt','./guide-es.txt')}
 update()
 return stop
}
