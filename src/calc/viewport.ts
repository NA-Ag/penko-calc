import {column,cols,point,rows} from '../core/engine'
import {isNumber,type CellStyle,type Sizes,type Value} from '../core/types'
import {display} from '../core/workbook'
import {spanish} from '../language'
import {screenValue} from './calculator'
import {app,grid,key,sheet} from './state'

/** The page elements the grid works with. Their components fill them in. */
export const dom={} as {scroll:HTMLDivElement;canvas:HTMLCanvasElement;edit:HTMLInputElement;raw:HTMLInputElement;file:HTMLInputElement}
export const gutter=56,head=30
/** One visible row or column: its number, where it starts and how long it is. */
type Stripe=[id:number,start:number,span:number]

let frame=0
export function redraw(){if(!frame&&dom.canvas)frame=requestAnimationFrame(draw)}
const size=(horizontal:boolean)=>horizontal?dom.scroll.clientWidth:dom.scroll.clientHeight
const frozen=(horizontal:boolean)=>horizontal?sheet().freezeCol:sheet().freezeRow
// Scroll positions count logical cells. Only the visible stripes are worked out.
export function axis(horizontal:boolean):Stripe[]{
 const space=size(horizontal),start=horizontal?gutter:head,skip=horizontal?app.left:app.topRow
 const sizes:Sizes|undefined=horizontal?sheet().widths:sheet().heights
 const pin=frozen(horizontal),max=horizontal?cols:rows
 const stripes:Stripe[]=[[0,0,start]]
 let pos=start
 for(let i=1;pos<space;i++){
  const id=i===1&&pin?1:i+skip
  if(id>max)break
  const requested=Math.round((sizes?.[id]??(horizontal?120:29))*app.zoom)
  const span=Math.min(requested,Math.max(1,Math.floor((space-start)*(pin&&id===1?.6:1))))
  stripes.push([id,pos,span]);pos+=span
 }
 return stripes
}
export const page=()=>Math.max(1,axis(false).length-2)
/** How many cells to skip so that one of them is fully visible. */
function reveal(horizontal:boolean,id:number,skip:number){
 const list=axis(horizontal),space=size(horizontal),pin=frozen(horizontal)
 if(pin&&id===1)return skip
 const cell=list.find(a=>a[0]===id)
 if(cell&&cell[1]+cell[2]<=space)return skip
 const first=Math.max(0,id-1-Number(!!pin))
 if(id<=skip+1)return first
 const side=horizontal?'left':'topRow'
 // Avoid covering the active cell with a wider-than-default neighbour.
 for(let next=Math.max(0,id-Math.max(1,list.length-2));next<first;next++){
  const old=app[side]
  app[side]=next
  const candidate=axis(horizontal).find(a=>a[0]===id)
  app[side]=old
  if(candidate&&candidate[1]+candidate[2]<=space)return next
 }
 return first
}
const maxSkip=(horizontal:boolean)=>(horizontal?cols:rows)-1-Number(!!frozen(horizontal))
/** Moves the active cell and scrolls until it is visible. */
export function scrollToCell(u:number,v:number,extend:boolean){
 const {scroll}=dom
 app.x=Math.min(cols,Math.max(1,u));app.y=Math.min(rows,Math.max(1,v))
 if(!extend){
  const rect=grid().merged?.get(key())
  if(rect){app.x=rect.l;app.y=rect.t}
  app.anchor=[app.x,app.y]
 }
 app.left=reveal(true,app.x,app.left);app.topRow=reveal(false,app.y,app.topRow)
 scroll.scrollLeft=Math.round(app.left*(scroll.scrollWidth-scroll.clientWidth)/maxSkip(true))
 scroll.scrollTop=Math.round(app.topRow*(scroll.scrollHeight-scroll.clientHeight)/maxSkip(false))
}
export function readScroll(){
 const {scroll}=dom
 app.left=Math.round(scroll.scrollLeft*maxSkip(true)/(scroll.scrollWidth-scroll.clientWidth))
 app.topRow=Math.round(scroll.scrollTop*maxSkip(false)/(scroll.scrollHeight-scroll.clientHeight))
 redraw()
}
/** Where the editor goes for the active cell. */
export function cellBox(){
 const col=axis(true).find(a=>a[0]===app.x),row=axis(false).find(a=>a[0]===app.y)
 if(!col||!row)return null
 return {left:col[1],top:row[1],width:Math.min(dom.scroll.clientWidth-col[1],Math.max(col[2],220)),height:row[2]}
}
/** What lies under the pointer. */
export function hit(e:{clientX:number;clientY:number}){
 const rect=dom.scroll.getBoundingClientRect(),u=e.clientX-rect.left,v=e.clientY-rect.top
 const across=axis(true),down=axis(false)
 const col=across.find(([,p,w])=>u>=p&&u<p+w),row=down.find(([,p,h])=>v>=p&&v<p+h)
 const edge=(list:Stripe[],n:number)=>list.find(([id,p,w])=>id&&Math.abs(p+w-n)<5)
 const horizontal=v<head,resize=horizontal?edge(across,u):u<gutter?edge(down,v):undefined
 const handle=!!col&&!!row&&col[0]===app.x&&row[0]===app.y&&u>=col[1]+col[2]-7&&v>=row[1]+row[2]-7
 return {a:col?.[0],b:row?.[0],resize,horizontal,handle}
}
/** The width that fits the contents of each selected column. */
export function fittingWidths(l:number,r:number){
 const measured=new Map<number,number>(),ctx=dom.canvas.getContext('2d')!
 ctx.save()
 try{
  for(const id of grid().cells.keys()){
   const [i,j]=point(id)
   if(i<l||i>r||measured.get(i)===600)continue
   const style=sheet().styles.get(id)||{}
   ctx.font=(style.italic?'italic ':'')+(style.bold||sheet().example&&j===1?'bold ':'')+(style.size||14)+'px system-ui'
   const span=Math.ceil(ctx.measureText(display(grid().show(id),style,spanish()).slice(0,160)).width)+24
   measured.set(i,Math.min(600,Math.max(measured.get(i)||42,span)))
  }
 }finally{ctx.restore()}
 return measured
}

// Conditional formatting compares each cell with the others that share its rule.
interface Group{min:number;max:number;sum:number;n:number;counts:Map<Value,number>}
let visualVersion=-1
const visualGroups=new Map<string,Group>()
function visualStyle(style:CellStyle,v:Value):{bg?:string;start?:number;bar?:number}{
 if(!style.visual||v==='')return {}
 if(visualVersion!==app.revision){
  visualVersion=app.revision
  visualGroups.clear()
  for(const [id,other] of sheet().styles){
   if(!other.visual)continue
   const name=other.visual+other.scope
   let group=visualGroups.get(name)
   if(!group)visualGroups.set(name,group={min:Infinity,max:-Infinity,sum:0,n:0,counts:new Map()})
   const value=grid().show(id)
   if(other.visual==='duplicates')group.counts.set(value,(group.counts.get(value)||0)+1)
   else if(isNumber(value)){group.min=Math.min(group.min,value);group.max=Math.max(group.max,value);group.n++;group.sum+=value}
  }
 }
 const group=visualGroups.get(style.visual+style.scope)
 if(!group)return {}
 if(style.visual==='duplicates')return group.counts.get(v)!>1?{bg:'#ffdfb3'}:{}
 if(!isNumber(v))return {}
 if(style.visual==='average')return v>group.sum/group.n?{bg:'#c3e7fb'}:{}
 if(style.visual==='scale'){
  const place=group.max===group.min?.5:(v-group.min)/(group.max-group.min)
  return {bg:'hsl('+Math.round(155*place)+' 72% 83%)'}
 }
 const lo=Math.min(0,group.min),width=Math.max(0,group.max)-lo||1
 return {start:(Math.min(0,v)-lo)/width,bar:Math.abs(v)/width}
}
function draw(){
 frame=0
 const {canvas,scroll}=dom,{x,y,zoom,dark,lines}=app
 const w=scroll.clientWidth,h=scroll.clientHeight,d=Math.min(2,devicePixelRatio)
 if(!w||!h)return
 const ctx=canvas.getContext('2d')!
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 }
 canvas.style.width=w+'px';canvas.style.height=h+'px'
 ctx.setTransform(d,0,0,d,0,0)
 const fill=(x:number,y:number,w:number,h:number,color:typeof ctx.fillStyle)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 fill(0,0,w,h,lines?(dark?'#394553':'#dfe6eb'):(dark?'#1a2531':'white'))
 const line=dark?'#243448':'#f3f6f8',green='#09795f'
 const [ax,ay]=app.anchor
 const inside=(a:number,b:number,c:number)=>a>=Math.min(b,c)&&a<=Math.max(b,c)
 let count=0
 const across=axis(true),down=axis(false),es=spanish()
 const paintedMerges=new Set<object>()
 let mergedSelection:[number,number,number,number]|undefined
 for(const [ry,sy,sh] of down){
  for(const [cx,sx,sw] of across){
   let c=cx,r=ry,ww=sw,hh=sh
   const px=sx,py=sy,rect=c&&r?grid().merged?.get(column(c)+r):undefined
   if(rect){
    if(paintedMerges.has(rect))continue
    paintedMerges.add(rect);c=rect.l;r=rect.t
    ww=across.reduce((n,[i,,span])=>n+(i>=c&&i<=rect.r?span:0),0)
    hh=down.reduce((n,[i,,span])=>n+(i>=r&&i<=rect.b?span:0),0)
    if(c===x&&r===y)mergedSelection=[px,py,ww,hh]
   }
   const header=!c||!r,chosen=inside(c,x,ax)&&inside(r,y,ay)
   const hot=header&&(c===x||r===y)
   const band=sheet().example&&!header&&c<=4&&(r===1||r===7)
   const id=column(c)+r,style=sheet().styles.get(id)||{},v=header?(r||column(c)):screenValue(id)
   const visual=visualStyle(style,v)
   const flagged=typeof v==='number'&&(isNumber(style.below)&&v<style.below||isNumber(style.above)&&v>style.above)
   fill(px,py,ww-1,hh-1,hot?'#c3efdf':header?line:chosen?'#c8eee3':flagged?'#ffe2df':visual.bg||style.bg||(band?r===1?'#166956':'#d9eee9':dark?'#1a2531':'white'))
   if(visual.bar)fill(px+2+visual.start!*(ww-4),py+hh-6,visual.bar*(ww-4),4,(v as number)<0?'#dc634d':'#159975')
   if(style.locked)fill(px,py,4,hh-1,'#9364c8')
   if(grid().spills.has(id))fill(px,py+hh-3,ww-1,2,'#509dd2')
   if(style.note)fill(px+ww-6,py,5,5,'#db8220')
   count++
   if(v==='')continue
   ctx.save();ctx.beginPath();ctx.rect(px+3,py,ww-6,hh);ctx.clip()
   ctx.font=(style.italic?'italic ':'')+(band||hot||style.bold?'bold ':'')+Math.round((header?12:style.size||14)*zoom)+'px system-ui'
   ctx.fillStyle=hot?green:header?(dark?'#cbd6df':'#536575'):flagged?'#982d28':visual.bg?'#182f42':style.color||(band&&r===1&&!chosen&&!style.bg?'white':String(v).startsWith('#')?'#d84843':dark&&!chosen&&!style.bg&&!band?'#eee':'#182f42')
   ctx.textAlign=header?'center':style.align||(typeof v==='number'?'right':'left');ctx.textBaseline='middle'
   ctx.fillText(display(v,style,es).slice(0,160),px+(ctx.textAlign==='center'?ww/2:ctx.textAlign==='right'?ww-9:9),py+hh/2)
   if(style.underline)fill(px+8,py+hh-5,ww-16,1,ctx.fillStyle)
   ctx.restore()
  }
 }
 canvas.dataset.painted=String(count)
 const col=across.find(a=>a[0]===x),row=down.find(a=>a[0]===y)
 if(sheet().freezeCol&&across[1])fill(gutter+across[1][2]-2,0,2,h,green)
 if(sheet().freezeRow&&down[1])fill(0,head+down[1][2]-2,w,2,green)
 if(mergedSelection||col&&row){
  const [px,py,cw,rh]=mergedSelection||[col![1],row![1],col![2],row![2]]
  ctx.strokeStyle=green;ctx.lineWidth=2;ctx.strokeRect(px+1,py+1,cw-2,rh-2)
  fill(px+cw-6,py+rh-6,7,7,green)
 }
}
