import {useMemo,useState} from 'react'
import {Button,Field} from './components/ui'
import {column,Grid} from './core/engine'
import {adapt,separate,type AdaptOptions,type InputMode} from './core/files'
import {t} from './language'

interface Preview{status:string;table?:{text:string;kept:boolean}[][];headings?:string[];count?:number;ready:boolean;commit?:()=>[string,string][]}
function List({label,items,value,onChange}:{label:string;items:[string,string][];value:string;onChange:(v:string)=>void}){
 return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>{items.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>
}
/** Chooses how a CSV file or a pasted block is read, with a preview of the result. */
export function ImportPanel({text,filename,x,y,grid,commit}:{text:string;filename?:string;x:number;y:number;grid:Grid;commit:(writes:[string,string][])=>void}){
 const clipboard=!filename
 const [separator,setSeparator]=useState(clipboard||filename.toLowerCase().endsWith('.tsv')?'\t':''),[mode,setMode]=useState<InputMode>('smart')
 const [decimal,setDecimal]=useState(false),[trim,setTrim]=useState(false),[transpose,setTranspose]=useState(false),[skip,setSkip]=useState(false)
 const [keep,setKeep]=useState(''),[failed,setFailed]=useState(false)
 const rows=useMemo(()=>{try{return separate(text,separator)}catch{return null}},[text,separator])
 const preview=useMemo(():Preview=>{
  try{
   if(!rows)throw Error()
   const names=keep.trim().toUpperCase().split(/[,\s]+/).filter(Boolean)
   const width=rows.reduce((n,r)=>Math.max(n,r.length),0)
   const indices=new Map(Array.from({length:width},(_,i)=>[column(i+1),i]))
   const textCols=names.map(name=>{const i=indices.get(name);if(i===undefined)throw Error('#REF!');return i})
   const options:AdaptOptions={mode,trim,decimal,transpose,skip,textCols,x,y}
   const sample=new Grid(adapt(rows.slice(0,8).map(r=>r.slice(0,10)),options))
   const [w,h]=transpose?[rows.length,width]:[width,rows.length]
   const headings=Array.from({length:Math.min(9,w)},(_,i)=>column(x+i))
   const table=Array.from({length:Math.min(8,h)},(_,j)=>headings.map(name=>{
    const raw=sample.cells.get(name+(y+j))||'',kept=raw.startsWith("'")
    return {text:kept?raw.slice(1):raw,kept}
   }))
   const writes=clipboard?adapt(rows,options):null
   const count=writes?writes.filter(([id,v])=>grid.cells.has(id)&&grid.cells.get(id)!==v).length:0
   return {headings,table,count,ready:writes?!!writes.length:!!rows.length,commit:()=>writes||adapt(rows,options),
    status:h+' × '+w+' · '+t('Preview · green cells kept as text','Vista previa · celdas verdes conservadas como texto')+(clipboard?' · '+t('Cells to replace','Celdas por reemplazar')+' '+count:'')}
  }catch{return {ready:false,status:t('Check the separator, column letters, quotes and size.','Revisa el separador, las columnas, las comillas y el tamaño.')}}
 },[rows,keep,mode,trim,decimal,transpose,skip,x,y,grid,clipboard])
 const checks:[string,boolean,(v:boolean)=>void][]=[[t('Decimal comma','Coma decimal'),decimal,setDecimal],[t('Trim extra spaces','Quitar espacios sobrantes'),trim,setTrim],[t('Transpose','Transponer'),transpose,setTranspose]]
 if(clipboard)checks.push([t('Skip blanks','Omitir vacíos'),skip,setSkip])
 return <div onChange={()=>setFailed(false)}>
  <div className="pivotFields">
   <List label={t('Separator','Separador')} value={separator} onChange={setSeparator} items={[['',t('Detect','Detectar')],[',',t('Comma','Coma')],[';',t('Semicolon','Punto y coma')],['\t',t('Tab','Tabulación')],['|','|']]}/>
   <List label={t('Read as','Leer como')} value={mode} onChange={v=>setMode(v as InputMode)} items={[['smart',t('Protect IDs','Proteger códigos')],['text',t('All text','Todo como texto')],...(clipboard?[['formula',t('Allow formulas','Permitir fórmulas')] as [string,string]]:[])]}/>
  </div>
  <div className="importChecks">{checks.map(([label,checked,set])=><label key={label}><input type="checkbox" checked={checked} onChange={e=>set(e.target.checked)}/>{label}</label>)}</div>
  <Field label={t('Always text · A, C, D','Siempre texto · A, C, D')} className="bookName" value={keep} onChange={setKeep}/>
  <div className="pivotPreview">{preview.table&&<table><tbody>
   <tr>{preview.headings!.map(name=><td key={name}>{name}</td>)}</tr>
   {preview.table.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} className={cell.kept?'asText':undefined}>{cell.text}</td>)}</tr>)}
  </tbody></table>}</div>
  <p role="status">{failed?t('Check the cell lengths and worksheet limits.','Revisa la longitud de las celdas y los límites de la hoja.'):preview.status}</p>
  <Button primary disabled={!preview.ready} onClick={()=>{try{commit(preview.commit!())}catch{setFailed(true)}}}>
   {!clipboard?t('Open workbook','Abrir libro'):preview.count?t('Replace and paste','Reemplazar y pegar'):t('Paste','Pegar')}
  </Button>
 </div>
}
