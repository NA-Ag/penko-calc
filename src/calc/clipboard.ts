import {column,literal} from '../core/engine'
import {separate} from '../core/files'
import {limits,shift} from '../core/language'
import {movePlan} from '../core/structure'
import {type CellStyle,type Styles} from '../core/types'
import {t} from '../language'
import {previewImport} from '../dialogs/files'
import {apply,applyPlan,attempt,enterText,modal,select,sync} from './book'
import {discardWorker} from './calculator'
import {app,emit,grid,range,sheet} from './state'
import {redraw} from './viewport'

const quote=(s:string)=>/["\t\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s
/** The text of a value that another cell can hold. */
const fixed=(id:string)=>{
 const v=grid().show(id)
 return typeof v==='number'?String(v):typeof v==='boolean'?(v?'=TRUE':'=FALSE'):typeof literal(v)==='number'||/^[=']/.test(v)?"'"+v:v
}
/** Remembers the selection with its formulas and formats, and returns its plain text. */
export function copyCells(cut:boolean){
 const area=limits(range()),[l,top,r,b]=area,cells:string[][]=[],shown:string[][]=[],styles:CellStyle[][]=[],lines:string[]=[]
 for(let y=top;y<=b;y++){
  const ids=Array.from({length:r-l+1},(_,i)=>column(l+i)+y)
  cells.push(ids.map(id=>grid().cells.get(id)||(grid().spills.has(id)?fixed(id):'')))
  shown.push(ids.map(fixed))
  styles.push(ids.map(id=>sheet().styles.get(id)||{}))
  lines.push(ids.map(id=>quote(String(grid().show(id)))).join('\t'))
 }
 const text=lines.join('\n')
 app.clip={sheet:app.active,area,cut,text,cells,shown,styles}
 emit();redraw()
 return text
}
export function dropClip(){
 if(!app.clip)return false
 app.clip=null;emit();redraw()
 return true
}
/** Writes the copied cells at the selection, repeating them if it is several times larger. */
function pasteCells(clip:NonNullable<typeof app.clip>,valuesOnly:boolean){
 const [l,top,r,b]=limits(range()),[cl,ct,cr,cb]=clip.area,w=cr-cl+1,h=cb-ct+1
 if(clip.cut&&!valuesOnly){
  if(clip.sheet===app.active){
   if(l===cl&&top===ct){dropClip();return}
   if(applyPlan(movePlan(app.sheets,app.active,clip.area,l-cl,top-ct))){app.anchor=[l,top];select(l+w-1,top+h-1,true)}
   return
  }
 }
 const across=(r-l+1)%w===0?(r-l+1)/w:1,down=(b-top+1)%h===0?(b-top+1)/h:1
 if(across*down*w*h>100000)throw Error('#LIMIT!')
 const writes:[string,string][]=[],styles:Styles=new Map()
 for(let y=0;y<down*h;y++)for(let x=0;x<across*w;x++){
  const id=column(l+x)+(top+y),i=y%h,j=x%w,raw=valuesOnly?clip.shown[i][j]:clip.cells[i][j]
  let next=raw
  try{next=clip.cut?raw:shift(raw,l+x-cl-j,top+y-ct-i)}catch{next='=#REF!'}
  writes.push([id,next])
  if(!valuesOnly){
   const {locked:_,scope,visual,...style}=clip.styles[i][j]
   styles.set(id,visual?{...style,visual,scope}:style)
  }
 }
 const kept=clip,done=apply(writes,styles)
 if(!done&&done!==undefined)return
 if(clip.cut){
  // The cells left another sheet, so they are emptied there in the same step.
  const command=app.undo.at(-1),source=app.sheets[clip.sheet]
  if(command&&done&&source){
   const cleared=[...source.grid.cells].filter(([id])=>{const [x,y]=limits(id);return x>=cl&&x<=cr&&y>=ct&&y<=cb&&!source.protection&&!source.styles.get(id)?.locked})
   command.renamed=cleared.map(([id,raw]):[number,string,string,string]=>[clip.sheet,id,raw,''])
   for(const [id] of cleared)source.grid.set(id,'')
   discardWorker();sync()
  }
 }else app.clip=kept
 app.anchor=[l,top];select(l+across*w-1,top+down*h-1,true)
}
/** Pastes what this app copied, or a table and text from anywhere else. */
export function paste(text:string,special=false){
 attempt(()=>{
  if(text.length>16000000)throw Error('#LIMIT!')
  const clip=app.clip
  if(clip&&(!text||text.replace(/\r\n/g,'\n').replace(/\n$/,'')===clip.text.replace(/\n$/,'')))return pasteCells(clip,special)
  if(!text)return
  if(special)return previewImport(text)
  const rows=separate(text.replace(/\r?\n$/,''),'\t'),[l,top,right,bottom]=limits(range())
  // A list with commas but no columns is probably a CSV file, which needs a few choices.
  if(rows.length>1&&rows.every(row=>row.length===1)&&rows.every(row=>/[,;|]/.test(row[0])))return previewImport(text)
  const entries:[string,string][]=[]
  if(rows.length===1&&rows[0].length===1){
   if((right-l+1)*(bottom-top+1)>100000)throw Error('#LIMIT!')
   for(let y=top;y<=bottom;y++)for(let x=l;x<=right;x++)entries.push([column(x)+y,rows[0][0]])
  }else rows.forEach((row,j)=>row.forEach((value,i)=>entries.push([column(l+i)+(top+j),value])))
  if(entries.length>100000)throw Error('#LIMIT!')
  if(enterText(entries)&&entries.length>1){
   app.anchor=[l,top];select(Math.max(right,l+Math.max(...rows.map(row=>row.length))-1),Math.max(bottom,top+rows.length-1),true)
  }
 })
}
/** Copying and pasting from a menu, where the browser may ask for permission first. */
export async function menuCopy(cut:boolean){
 try{await navigator.clipboard.writeText(copyCells(cut))}catch{/* The cells can still be pasted inside this app. */}
}
export async function menuPaste(special=false){
 if(app.clip)return paste('',special)
 let text=''
 try{text=await navigator.clipboard.readText()}catch{return modal(t('Paste','Pegar'),t('Press Ctrl+V to paste from another app.','Pulsa Ctrl+V para pegar desde otra aplicación.'))}
 paste(text,special)
}
