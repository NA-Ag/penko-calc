import {literal} from './engine'
import {shift} from './language'

const lists=['January February March April May June July August September October November December','Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec','Monday Tuesday Wednesday Thursday Friday Saturday Sunday','Mon Tue Wed Thu Fri Sat Sun',
 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre','lunes martes miércoles jueves viernes sábado domingo'].map(s=>s.split(' '))
/**
 * Continues a row or column of cells: 1, 2 goes on with 3, "Week 1" with "Week 2" and Monday with
 * Tuesday. Formulas move along and anything else repeats.
 */
export function continueSeries(source:string[],count:number,vertical:boolean,back=false,dates=false):string[]{
 const n=source.length,values=source.map(raw=>raw.startsWith('=')||!raw?null:literal(raw))
 const place=(i:number)=>back?-1-i:n+i
 const wrap=(i:number,size:number)=>(i%size+size)%size
 if(values.every(v=>typeof v==='number')&&(n>1||dates)){
  const nums=values as number[],step=n>1?(nums[n-1]-nums[0])/(n-1):1
  if(nums.every((v,i)=>Math.abs(v-nums[0]-step*i)<=1e-9*Math.max(1,Math.abs(v))))
   return Array.from({length:count},(_,i)=>String(Number((nums[0]+step*place(i)).toPrecision(15))))
 }
 const texts=values.map(v=>typeof v==='string'?v:null)
 if(texts.every(v=>v!==null)){
  for(const list of lists){
   const at=texts.map(v=>list.findIndex(name=>name.toLowerCase()===v!.toLowerCase()))
   if(at.some(i=>i<0))continue
   const step=n>1?at[1]-at[0]:1,regular=at.every((v,i)=>i===0||wrap(v-at[i-1],list.length)===wrap(step,list.length))
   const first=texts[0]!,dress=(s:string)=>first===first.toUpperCase()?s.toUpperCase():first[0]===first[0].toUpperCase()?s[0].toUpperCase()+s.slice(1):s.toLowerCase()
   if(regular)return Array.from({length:count},(_,i)=>dress(list[wrap(at[0]+step*place(i),list.length)]))
  }
  const parts=texts.map(v=>/^(.*?)(\d{1,9})$/s.exec(v!))
  if(parts.every(m=>m&&m[1]===parts[0]![1]&&m[1].trim())){
   const nums=parts.map(m=>+m![2]),step=n>1?nums[1]-nums[0]:1,width=parts[0]![2].startsWith('0')?parts[0]![2].length:0
   if(nums.every((v,i)=>v===nums[0]+step*i))return Array.from({length:count},(_,i)=>{
    const v=nums[0]+step*place(i)
    return v<0?source[wrap(place(i),n)]:(source[0].startsWith("'")?"'":'')+parts[0]![1]+String(v).padStart(width,'0')
   })
  }
 }
 return Array.from({length:count},(_,i)=>{
  const at=place(i),from=wrap(at,n),raw=source[from],by=at-from
  return shift(raw,vertical?0:by,vertical?by:0)
 })
}
