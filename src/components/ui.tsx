import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ComponentProps,type InputHTMLAttributes,type ReactNode} from 'react'
import {app} from '../calc/state'
import type {Rows} from '../core/types'
import {t} from '../language'

export const slideTime=300
export const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches

export function Button({primary,className='',...props}:{primary?:boolean}&ComponentProps<'button'>){
 return <button type="button" className={(primary?'primary ':'')+className||undefined} {...props}/>
}
type FieldProps=Omit<InputHTMLAttributes<HTMLInputElement>,'onChange'|'value'>&{label:string;value:string;onChange:(v:string)=>void;focus?:boolean}
/** A text field named by its placeholder. It can take the focus once its dialog is open. */
export function Field({label,value,onChange,focus,type='text',...props}:FieldProps){
 const ref=useRef<HTMLInputElement>(null)
 useEffect(()=>{if(focus){ref.current!.focus();ref.current!.select()}},[])
 return <input ref={ref} type={type} placeholder={label} aria-label={label} value={value} onChange={e=>onChange(e.target.value)} {...props}/>
}
export function FileField({label,accept,onFile,...props}:{label:string;accept:string;onFile:(file:File,input:HTMLInputElement)=>void}&Omit<InputHTMLAttributes<HTMLInputElement>,'onChange'>){
 return <input type="file" placeholder={label} aria-label={label} accept={accept} {...props} onChange={e=>{const file=e.target.files?.[0];if(file)onFile(file,e.target)}}/>
}
/** A labelled list, where the chosen item is known by its position. The first value is 0 unless another is given. */
export function Choice({label,items,index,onChange,hidden,disabled,first=0}:{first?:number;label:string;items:readonly string[];index:number;onChange:(i:number)=>void;hidden?:boolean;disabled?:boolean}){
 return <label hidden={hidden}>{label}<select aria-label={label} disabled={disabled} value={index+first} onChange={e=>onChange(e.target.selectedIndex)}>
  {items.map((name,i)=><option key={i} value={i+first}>{name}</option>)}
 </select></label>
}
/** A field that reports its value when the change is finished, not on every key. */
export function CommitField({label,value,onCommit,...props}:{label:string;value:string;onCommit:(v:string)=>void}&Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'>){
 const ref=useRef<HTMLInputElement>(null),commit=useRef(onCommit)
 commit.current=onCommit
 useEffect(()=>{
  const input=ref.current!,done=()=>commit.current(input.value)
  input.addEventListener('change',done)
  return()=>input.removeEventListener('change',done)
 },[])
 useEffect(()=>{ref.current!.value=value},[value])
 return <input ref={ref} placeholder={label} aria-label={label} defaultValue={value} {...props}/>
}
/** Draws on a canvas whenever its surroundings change. */
export function Plot({draw,label,canvasRef}:{draw:(canvas:HTMLCanvasElement)=>void;label?:string;canvasRef?:(canvas:HTMLCanvasElement|null)=>void}){
 const ref=useRef<HTMLCanvasElement>(null)
 useLayoutEffect(()=>{draw(ref.current!)})
 return <canvas ref={el=>{ref.current=el;canvasRef?.(el)}} aria-label={label}/>
}
/** The first rows and columns of a result. */
export function RowsTable({rows}:{rows:Rows}){
 return <>
  <div className="pivotPreview"><table><tbody>
   {rows.slice(0,41).map((row,i)=><tr key={i}>{row.slice(0,40).map((v,j)=><td key={j}>{String(v)}</td>)}</tr>)}
  </tbody></table></div>
  {(rows.length>41||rows[0]?.length>40)&&<p>{t('Preview limited to 40 rows and columns.','Vista previa limitada a 40 filas y columnas.')}</p>}
 </>
}
/** A value being typed. It starts again whenever the workbook or the selection changes. */
export function useDraft(initial:string,first=initial){
 const stamp=app.panelStamp
 const [draft,setDraft]=useState({stamp,value:first})
 return [draft.stamp===stamp?draft.value:initial,(value:string)=>setDraft({stamp:app.panelStamp,value})] as const
}
/** Keeps the contents of a panel until it has finished closing. */
export function usePresence(open:boolean){
 const [present,setPresent]=useState(open)
 useEffect(()=>{
  if(open){setPresent(true);return}
  const timer=setTimeout(()=>setPresent(false),still()?0:slideTime)
  return()=>clearTimeout(timer)
 },[open])
 return open||present
}
/** Tells slow work whether the component that started it is still on screen. */
export function useLive(){
 const mounted=useRef(false)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 return useCallback(()=>mounted.current,[])
}
/** A modal dialog. A blocked one ignores Escape and opens again if the browser closes it. */
export function Modal({className,blocked,onCancel,labelledBy,children}:{className?:string;blocked?:boolean;onCancel:()=>void;labelledBy?:string;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{ref.current!.showModal()},[])
 return <dialog ref={ref} className={className} aria-labelledby={labelledBy}
  onCancel={e=>{if(e.target===ref.current){e.preventDefault();if(!blocked)onCancel()}}}
  onClose={e=>{if(e.target!==ref.current)return;if(blocked)ref.current.showModal();else onCancel()}}
  onKeyDown={e=>{
   if(blocked&&e.key==='Escape')e.preventDefault()
  }}
  onClick={e=>{
   if(e.target!==ref.current||!ref.current.classList.contains('fileDrawer'))return
   const r=ref.current.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right)onCancel()
  }}>{children}</dialog>
}
