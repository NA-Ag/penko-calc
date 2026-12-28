/** Dates are day numbers, as in Excel: 1 is 1 January 1900. */
const day=86400000,epoch=Date.UTC(1899,11,30)
export function serial(y:number,m:number,d:number):number|null{
 const date=new Date(Date.UTC(2000,m-1,d));date.setUTCFullYear(y,m-1,d)
 if(date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return null
 const v=(+date-epoch)/day
 return v<2||v>2958465?null:v<=60?v-1:v
}
export const dateOf=(v:number)=>new Date(epoch+(Math.floor(v)+(v>=1&&v<60?1:0))*day)
/** The present moment on this computer's clock. */
export function present(){
 const now=new Date()
 return serial(now.getFullYear(),now.getMonth()+1,now.getDate())!+(now.getHours()*3600+now.getMinutes()*60+now.getSeconds())/86400
}
const months=['january','february','march','april','may','june','july','august','september','october','november','december']
const meses=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
const monthNamed=(s:string)=>{
 const name=s.toLowerCase().replace('.','')
 if(name.length<3)return 0
 return [months,meses].map(list=>list.findIndex(m=>m.startsWith(name))+1).find(Boolean)||(name==='sept'?9:0)
}
const year=(s:string|undefined)=>s===undefined?new Date().getFullYear():s.length===2?+s+(+s<30?2000:1900):+s
/** Reads 2026-12-28, 28/12/2026, 12/28/2026, 28 Dec 2026 or Dec 28, 2026. */
export function readDate(text:string,dayFirst:boolean):number|null{
 const s=text.trim()
 let m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)
 if(m)return serial(+m[1],+m[2],+m[3])
 m=/^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s)
 if(m){
  const [a,b,y]=[+m[1],+m[3],year(m[4])],swap=dayFirst?b<=12:a>12
  return swap?serial(y,b,a):serial(y,a,b)
 }
 m=/^(\d{1,2})[-\s](?:de\s)?(\p{L}{3,10})\.?(?:[-\s,]+(?:de\s)?(\d{4}|\d{2}))?$/iu.exec(s)
 if(m&&monthNamed(m[2]))return serial(year(m[3]),monthNamed(m[2]),+m[1])
 m=/^(\p{L}{3,10})\.?\s(\d{1,2})(?:,?\s(\d{4}))?$/iu.exec(s)
 if(m&&monthNamed(m[1]))return serial(year(m[3]),monthNamed(m[1]),+m[2])
 return null
}
/** Reads 14:30, 14:30:15 or 2:30 PM as a part of a day. */
export function readTime(text:string):number|null{
 const m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\.?m\.?)?$/i.exec(text.trim())
 if(!m||+m[2]>59||+(m[3]||0)>59||+m[1]>(m[4]?12:23)||m[4]&&!+m[1])return null
 const hour=m[4]?+m[1]%12+(m[4].toLowerCase()==='p'?12:0):+m[1]
 return (hour*3600+ +m[2]*60+ +(m[3]||0))/86400
}
const two=(n:number)=>String(n).padStart(2,'0')
export function clock(v:number,seconds=false){
 const s=Math.round((v-Math.floor(v))*86400)%86400
 return two(Math.floor(s/3600))+':'+two(Math.floor(s/60)%60)+(seconds?':'+two(s%60):'')
}
const title=(s:string)=>s[0].toUpperCase()+s.slice(1)
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
/** What TEXT writes for a date or time format such as "d mmmm yyyy". */
export function dateText(v:number,format:string){
 const d=dateOf(v),s=Math.round((v-Math.floor(v))*86400)%86400,half=/am\/pm|a\/p/i.test(format)
 const hour=Math.floor(s/3600),shown=half?hour%12||12:hour
 let afterHour=false
 return format.replace(/"([^"]*)"|\\(.)|am\/pm|a\/p|y+|m+|d+|h+|s+|./gi,(part:string,quoted:string|undefined,escaped:string|undefined,offset:number)=>{
  if(quoted!==undefined||escaped!==undefined)return quoted??escaped!
  const n=part.length,letter=part[0].toLowerCase()
  if(/^am\/pm$/i.test(part))return hour<12?'AM':'PM'
  if(/^a\/p$/i.test(part))return hour<12?'A':'P'
  if(letter==='y')return n<=2?two(d.getUTCFullYear()%100):String(d.getUTCFullYear())
  if(letter==='d')return n===1?String(d.getUTCDate()):n===2?two(d.getUTCDate()):n===3?weekdays[d.getUTCDay()].slice(0,3):weekdays[d.getUTCDay()]
  if(letter==='h'){afterHour=true;return n===1?String(shown):two(shown)}
  if(letter==='s'){return n===1?String(s%60):two(s%60)}
  if(letter==='m'){
   if(afterHour||/^[^a-z]*s/i.test(format.slice(offset+n))){afterHour=false;const min=Math.floor(s/60)%60;return n===1?String(min):two(min)}
   const month=d.getUTCMonth()
   return n===1?String(month+1):n===2?two(month+1):n===3?title(months[month]).slice(0,3):n===5?title(months[month])[0]:title(months[month])
  }
  return part
 })
}
/** What TEXT writes for a number format such as "#,##0.00" or "0%". */
export function numberText(v:number,format:string):string{
 const sections=format.split(';')
 if(sections.length>1){
  if(v<0)return numberText(-v,sections[1])
  if(v===0&&sections[2]!==undefined)return numberText(0,sections[2])
  return numberText(v,sections[0])
 }
 const m=/((?:[#0?],?)*)(?:\.([#0?]*))?(e\+0+)?/i
 const plain=format.replace(/"[^"]*"|\\./g,s=>'\u0001'.repeat(s.length)),at=plain.search(/[#0?]/)
 const literal=(s:string)=>s.replace(/"([^"]*)"|\\(.)|_./g,(all:string,a:string|undefined,b:string|undefined)=>a??b??' ')
 if(at<0)return literal(format)
 const pattern=m.exec(plain.slice(at))!,whole=pattern[1],decimals=pattern[2]||''
 const before=format.slice(0,at),after=format.slice(at+pattern[0].length)
 let n=v*100**(plain.match(/%/g)?.length||0)
 if(pattern[3]){
  const [a,b]=n.toExponential(decimals.length).toUpperCase().split('E'),width=pattern[3].length-2
  return literal(before)+a+'E'+b[0]+b.slice(1).padStart(width,'0')+literal(after)
 }
 const scale=/,+$/.exec(whole)?.[0].length||0
 n/=1000**scale
 const min=(decimals.match(/0/g)||[]).length,digits=whole.replace(/[^0]/g,'').length
 const body=new Intl.NumberFormat('en-US',{useGrouping:/[#0?],[#0?]/.test(whole),minimumIntegerDigits:Math.max(1,Math.min(21,digits)),minimumFractionDigits:min,maximumFractionDigits:Math.min(20,decimals.length)}).format(Math.abs(n))
 const zero=!digits&&Math.abs(n)<1?body.replace(/^0(?=\.|$)/,''):body
 return (n<0&&/[1-9]/.test(body)?'-':'')+literal(before)+zero+literal(after)
}
