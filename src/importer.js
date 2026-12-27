import {adapt,separate} from './files.js'
import {Grid,column} from './engine.js'

export function importPanel({text,filename,clipboard=false,x,y,grid,t,host,button,commit}){
 function add(tag,parent,label=''){
  const el=document.createElement(tag);el.textContent=label;parent.append(el);return el
 }
 const fields=add('div',host);fields.className='pivotFields'
 function choose(label,items){
  const input=add('select',add('label',fields,label))
  for(const [value,name] of items)input.add(new Option(name,value))
  input.onchange=preview;return input
 }
 const sep=choose(t('Separator','Separador'),[['',t('Detect','Detectar')],[',',t('Comma','Coma')],[';',t('Semicolon','Punto y coma')],['\t',t('Tab','Tabulación')],['|','|']])
 if(clipboard||filename?.toLowerCase().endsWith('.tsv'))sep.value='\t'
 const mode=choose(t('Read as','Leer como'),[['smart',t('Protect IDs','Proteger códigos')],['text',t('All text','Todo como texto')],...(clipboard?[['formula',t('Allow formulas','Permitir fórmulas')]]:[])])
 const checks=add('div',host);checks.className='importChecks'
 function check(label){
  const wrap=add('label',checks,label),input=document.createElement('input')
  input.type='checkbox';input.onchange=preview;wrap.prepend(input);return input
 }
 const decimal=check(t('Decimal comma','Coma decimal')),trim=check(t('Trim extra spaces','Quitar espacios sobrantes'))
 const transpose=check(t('Transpose','Transponer')),skip=clipboard&&check(t('Skip blanks','Omitir vacíos'))
 const keep=add('input',host)
 keep.placeholder=keep.ariaLabel=t('Always text · A, C, D','Siempre texto · A, C, D')
 keep.className='bookName';keep.oninput=preview
 const region=add('div',host);region.className='pivotPreview'
 const stats=add('p',host)
 stats.setAttribute('role','status')
 let cached,rows
 const confirm=button(host,clipboard?t('Paste','Pegar'):t('Open workbook','Abrir libro'),()=>{},'primary')
 function preview(){
  confirm.disabled=true;region.replaceChildren()
  try{
   if(cached!==sep.value){
    rows=separate(text,sep.value);cached=sep.value
   }
   const cols=keep.value.trim().toUpperCase().split(/[,\s]+/).filter(Boolean)
   const w=rows.reduce((n,r)=>Math.max(n,r.length),0)
   const indices=new Map(Array.from({length:w},(_,i)=>[column(i+1),i]))
   if(cols.some(c=>!indices.has(c)))throw Error('#REF!')
   const opts={mode:mode.value,trim:trim.checked,decimal:decimal.checked,transpose:transpose.checked,skip:!!skip.checked,textCols:cols.map(c=>indices.get(c)),x,y}
   const sample=new Grid(adapt(rows.slice(0,8).map(r=>r.slice(0,10)),opts))
   const table=add('table',region)
   const th=add('tr',table)
   for(let i=0;i<Math.min(9,opts.transpose?rows.length:w);i++)add('td',th,column(x+i))
   for(let j=0;j<Math.min(8,opts.transpose?w:rows.length);j++){
    const tr=add('tr',table)
    for(let i=0;i<th.children.length;i++){
     const id=column(x+i)+(y+j),raw=sample.cells.get(id)||''
     const cell=add('td',tr,raw.startsWith("'")?raw.slice(1):raw)
     if(raw.startsWith("'"))cell.className='asText'
    }
   }
   const writes=clipboard?adapt(rows,opts):null
   const count=clipboard?writes.filter(([id,v])=>grid.cells.has(id)&&grid.cells.get(id)!==v).length:0
   stats.textContent=(opts.transpose?w:rows.length)+' × '+(opts.transpose?rows.length:w)+' · '+t('Preview · green cells kept as text','Vista previa · celdas verdes conservadas como texto')+(clipboard?' · '+t('Cells to replace','Celdas por reemplazar')+' '+count:'')
   confirm.textContent=clipboard?(count?t('Replace and paste','Reemplazar y pegar'):t('Paste','Pegar')):t('Open workbook','Abrir libro')
   confirm.disabled=clipboard?!writes.length:!rows.length
   confirm.onclick=()=>{
    try{commit(writes||adapt(rows,opts))}
    catch{stats.textContent=t('Check the cell lengths and worksheet limits.','Revisa la longitud de las celdas y los límites de la hoja.')}
   }
  }catch(e){stats.textContent=t('Check the separator, column letters, quotes and size.','Revisa el separador, las columnas, las comillas y el tamaño.')}
 }
 preview()
}
