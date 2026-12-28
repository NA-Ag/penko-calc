import {column} from '../core/engine'
import {examples} from '../core/catalog'
import {app,emit} from './state'
import {dom,redraw} from './viewport'

/** The reference that the mouse is writing into a formula. */
let written:{input:HTMLInputElement;start:number;end:number;from:[number,number]}|null=null
export function stopPointing(){
 written=null
 if(app.pointed){app.pointed=null;redraw()}
}
const field=()=>{const {activeElement:el}=document;return el===dom.edit||el===dom.raw&&!dom.raw.readOnly?el as HTMLInputElement:null}
function put(input:HTMLInputElement,start:number,end:number,text:string){
 input.setRangeText(text,start,end,'end')
 if(input===dom.edit)dom.raw.value=input.value
 suggest(null)
}
/** Starts pointing at cells if the formula expects a reference here. */
export function pointAt(x:number,y:number,extend:boolean){
 const input=field()
 if(!input?.value.startsWith('='))return false
 const caret=input.selectionStart??0,again=written?.input===input&&written.end===caret
 if(!again&&!/[=(,+\-*/^&<>:]\s*$/.test(input.value.slice(0,input.selectionStart!)))return false
 const start=again?written!.start:caret,from:[number,number]=again&&extend?written!.from:[x,y]
 written={input,start,end:again?written!.end:input.selectionEnd!,from}
 return pointTo(x,y)
}
export function pointTo(x:number,y:number){
 if(!written)return false
 const [a,b]=written.from,l=Math.min(a,x),t=Math.min(b,y),r=Math.max(a,x),bottom=Math.max(b,y)
 const text=column(l)+t+(l===r&&t===bottom?'':':'+column(r)+bottom)
 put(written.input,written.start,written.end,text)
 written.end=written.start+text.length
 app.pointed=[l,t,r,bottom];redraw()
 return true
}
/** Changes the reference at the cursor in turn: A1, $A$1, A$1, $A1. */
export function cycleReference(input:HTMLInputElement|HTMLTextAreaElement){
 const caret=input.selectionStart??0
 for(const m of input.value.matchAll(/"(?:""|[^"])*"|'(?:''|[^'])*'!|\[[^\]]*\]|(?<![\w.])(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)(?![\w(!])/g)){
  if(!m[2]||caret<m.index||caret>m.index+m[0].length)continue
  const [,col,x,row,y]=m
  input.setRangeText(!col&&!row?'$'+x+'$'+y:col&&row?x+'$'+y:row?'$'+x+y:x+y,m.index,m.index+m[0].length,'end')
  return true
 }
 return false
}
const names=examples.map(example=>({name:example.split('(')[0],example})).sort((a,b)=>a.name<b.name?-1:1)
/** Offers functions that start with the word being typed. */
export function suggest(input:HTMLInputElement|null){
 const word=input?.value.startsWith('=')?/(?:^=|[(,+\-*/^&<>=\s])([a-z][a-z\d]*)$/i.exec(input.value.slice(0,input.selectionStart??0))?.[1].toUpperCase():undefined
 const found=word&&!/^[A-Z]{1,3}\d+$/.test(word)?names.filter(f=>f.name.startsWith(word)).sort((a,b)=>a.name.length-b.name.length).slice(0,7):[]
 if(!found.length&&!app.hints)return
 if(!input||!found.length)app.hints=null
 else{
  const box=input.getBoundingClientRect(),host=document.querySelector('main')!.getBoundingClientRect()
  app.hints={list:found,at:0,length:word!.length,left:Math.max(0,Math.min(box.left-host.left,host.width-300)),top:box.bottom-host.top}
 }
 emit()
}
export function acceptHint(i=app.hints?.at??0){
 const input=field(),{hints}=app
 if(!input||!hints)return false
 const caret=input.selectionStart!,rest=input.value[caret]==='('?'':'('
 put(input,caret-hints.length,caret,hints.list[i].name+rest)
 app.hints=null;emit()
 return true
}
export function moveHint(step:number){
 if(!app.hints)return false
 app.hints={...app.hints,at:(app.hints.at+step+app.hints.list.length)%app.hints.list.length};emit()
 return true
}
