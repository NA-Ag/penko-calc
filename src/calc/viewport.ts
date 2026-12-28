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
/** Reads the scroll position. Returns false when it already matches what is on screen. */
export function readScroll(){
 const {scroll}=dom,before=app.left+':'+app.topRow
 app.left=Math.round(scroll.scrollLeft*maxSkip(true)/(scroll.scrollWidth-scroll.clientWidth))
 app.topRow=Math.round(scroll.scrollTop*maxSkip(false)/(scroll.scrollHeight-scroll.clientHeight))
 redraw()
 return before!==app.left+':'+app.topRow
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
 const handle=!!col&&!!row&&col[0]===Math.max(app.x,app.anchor[0])&&row[0]===Math.max(app.y,app.anchor[1])&&u>=col[1]+col[2]-7&&v>=row[1]+row[2]-7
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

/** The height each row needs to show its wrapped text. */
export function wrappedHeights(ids:string[],styles:Map<string,CellStyle>){
 const heights=new Map<number,number>(),ctx=dom.canvas.getContext('2d')!
 ctx.save()
 for(const id of ids){
  const v=grid().cells.has(id)?grid().show(id):'',style=styles.get(id)||{}
  if(typeof v!=='string'||!v)continue
  const [x,y]=point(id),size=style.size||14
  ctx.font=(style.italic?'italic ':'')+(style.bold?'bold ':'')+size+'px system-ui'
  const lines=wrapped(ctx,v.slice(0,2000),(sheet().widths?.[x]??120)-16,20).length
  heights.set(y,Math.min(200,Math.max(heights.get(y)||0,Math.ceil(lines*size*1.3)+10)))
 }
 ctx.restore()
 return heights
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
/** Breaks text at spaces so that it fits a width. */
function wrapped(ctx:CanvasRenderingContext2D,text:string,width:number,most:number){
 const out:string[]=[]
 for(const part of text.split('\n')){
  let line=''
  for(const word of part.split(' ')){
   const next=line?line+' '+word:word
   if(line&&ctx.measureText(next).width>width){out.push(line);line=word}else line=next
   if(out.length>most)return out.slice(0,most)
  }
  out.push(line)
 }
 return out.slice(0,Math.max(1,most))
}
/** Fewer decimals, when that is enough to fit. The formula bar keeps the exact value. */
function shorter(ctx:CanvasRenderingContext2D,v:number,width:number){
 for(let digits=12;digits>=3;digits--){
  const text=Math.abs(v)<10**digits?String(Number(v.toPrecision(digits))):v.toExponential(digits-1)
  if(ctx.measureText(text).width<=width)return text
 }
 return ''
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
 const paintedMerges=new Set<object>(),later:(()=>void)[]=[],edges:(()=>void)[]=[]
 const free=(c:number,r:number)=>{const id=column(c)+r;return !grid().cells.has(id)&&!grid().spills.has(id)&&!grid().merged?.has(id)}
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
   if(style.border)edges.push(()=>{
    const ink=dark&&!style.bg?'#cbd6df':'#182f42'
    for(const side of style.border!)if(side==='t')fill(px-1,py-1,ww+1,1,ink);else if(side==='b')fill(px-1,py+hh-1,ww+1,1,ink);else if(side==='l')fill(px-1,py-1,1,hh+1,ink);else fill(px+ww-1,py-1,1,hh+1,ink)
   })
   count++
   if(v==='')continue
   later.push(()=>{
    const shown=display(v,style,es),align=header?'center':style.align||(typeof v==='number'?'right':'left')
    // Long text continues over the empty cells beside it.
    let from=px,span=ww
    if(!header&&!rect&&!style.wrap&&typeof v==='string'){
     const need=()=>ctx.measureText(shown.slice(0,300)).width+18
     ctx.font=(style.italic?'italic ':'')+(band||style.bold?'bold ':'')+Math.round((style.size||14)*zoom)+'px system-ui'
     let width=need()
     if(width>ww){
      const at=across.findIndex(a=>a[0]===cx)
      if(align!=='right')for(let i=at+1;i<across.length&&span<width&&across[i][0]===across[i-1][0]+1&&free(across[i][0],r);i++)span+=across[i][2]
      if(align==='right')for(let i=at-1;i>0&&span<width&&across[i][0]===across[i+1][0]-1&&free(across[i][0],r);i--){span+=across[i][2];from-=across[i][2]}
     }
    }
    ctx.save();ctx.beginPath();ctx.rect(from+3,py,span-6,hh);ctx.clip()
    ctx.font=(style.italic?'italic ':'')+(band||hot||style.bold?'bold ':'')+Math.round((header?12:style.size||14)*zoom)+'px system-ui'
    ctx.fillStyle=hot?green:header?(dark?'#cbd6df':'#536575'):flagged?'#982d28':visual.bg?'#182f42':style.color||(band&&r===1&&!chosen&&!style.bg?'white':String(v).startsWith('#')?'#d84843':dark&&!chosen&&!style.bg&&!band?'#eee':'#182f42')
    ctx.textAlign=align;ctx.textBaseline='middle'
    const x=px+(align==='center'?ww/2:align==='right'?ww-9:9),lineHeight=Math.round((style.size||14)*zoom*1.3)
    // A number that does not fit is never cut, because half a number reads as another one.
    const wide=typeof v==='number'&&!header&&ctx.measureText(shown).width>ww-8
    if(style.wrap&&!header&&typeof v==='string'){
     const list=wrapped(ctx,shown.slice(0,2000),ww-16,Math.ceil(hh/lineHeight))
     list.forEach((text,i)=>ctx.fillText(text,x,Math.max(py+lineHeight/2+3,py+hh/2-(list.length-1)/2*lineHeight)+i*lineHeight))
    }else ctx.fillText(wide?(typeof v==='number'&&!style.format&&shorter(ctx,v,ww-8))||'#'.repeat(Math.max(1,Math.floor((ww-10)/ctx.measureText('#').width))):shown.slice(0,300),x,py+hh/2)
    if(style.underline)fill(px+8,py+hh-5,ww-16,1,ctx.fillStyle)
    ctx.restore()
   })
  }
 }
 for(const paint of later)paint()
 for(const paint of edges)paint()
 canvas.dataset.painted=String(count)
 const col=across.find(a=>a[0]===x),row=down.find(a=>a[0]===y)
 if(sheet().freezeCol&&across[1])fill(gutter+across[1][2]-2,0,2,h,green)
 if(sheet().freezeRow&&down[1])fill(0,head+down[1][2]-2,w,2,green)
 if(mergedSelection||col&&row){
  const [px,py,cw,rh]=mergedSelection||[col![1],row![1],col![2],row![2]]
  ctx.strokeStyle=green;ctx.lineWidth=2;ctx.strokeRect(px+1,py+1,cw-2,rh-2)
  if(!mergedSelection&&(ax>x||ay>y)){
   const endCol=across.find(a=>a[0]===Math.max(x,ax)),endRow=down.find(a=>a[0]===Math.max(y,ay))
   if(endCol&&endRow)fill(endCol[1]+endCol[2]-6,endRow[1]+endRow[2]-6,7,7,green)
  }else fill(px+cw-6,py+rh-6,7,7,green)
 }
 const outline=(l:number,t:number,r:number,b:number,color:string)=>{
  const cs=across.filter(a=>a[0]>=l&&a[0]<=r),rs=down.filter(a=>a[0]>=t&&a[0]<=b)
  if(!cs.length||!rs.length)return
  const last=cs.at(-1)!,low=rs.at(-1)!
  ctx.save();ctx.setLineDash([5,3]);ctx.strokeStyle=color;ctx.lineWidth=2
  ctx.strokeRect(cs[0][1]+1,rs[0][1]+1,last[1]+last[2]-cs[0][1]-3,low[1]+low[2]-rs[0][1]-3);ctx.restore()
 }
 if(app.clip?.sheet===app.active)outline(...app.clip.area,dark?'#8de2ca':green)
 if(app.pointed)outline(...app.pointed,'#2b65bd')
}
