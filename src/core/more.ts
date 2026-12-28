import {dateText,dateOf,numberText,present,readDate,readTime,serial} from './dates'
import {fail,isNumber,type Value} from './types'

type Group=Value[]&{width:number}
/** Other names Excel gives to functions Calc already has. */
const aliases:Record<string,string>={'STDEV.S':'STDEV','STDEV.P':'STDEVP','VAR.S':'VAR','VAR.P':'VARP','PERCENTILE.INC':'PERCENTILE','QUARTILE.INC':'QUARTILE','RANK.EQ':'RANK','MODE.SNGL':'MODE','NORM.DIST':'NORMDIST','CEILING.MATH':'CEILING','FLOOR.MATH':'FLOOR','FORECAST.LINEAR':'FORECAST'}
export const plainNames=(formula:string)=>formula.includes('.')?formula.replace(/"(?:""|[^"])*"|\b[A-Z]+\.[A-Z]+(?=\s*\()/gi,s=>aliases[s.toUpperCase()]||s):formula
/** Functions whose result changes without an edit. */
export const volatile=/(?<![\w.])(?:TODAY|NOW|RAND|RANDBETWEEN|INDIRECT|OFFSET)\s*\(/i
export const random=/(?<![\w.])(?:RAND|RANDBETWEEN)\s*\(/i
export const extra='TODAY NOW RAND RANDBETWEEN CHOOSE IFS SWITCH SUBTOTAL INDIRECT OFFSET TEXT DATEVALUE TIMEVALUE DATEDIF NETWORKDAYS WORKDAY WEEKNUM ISOWEEKNUM ISBLANK ISLOGICAL ISFORMULA SEARCH TEXTBEFORE TEXTAFTER CHAR CODE XOR IRR XIRR RATE DB DDB MODE QUARTILE SLOPE INTERCEPT RSQ FORECAST AVERAGEA COUNTUNIQUE GEOMEAN MROUND ATAN2 COMBIN PERMUT'.split(' ')

/** Finds the rate at which a value becomes zero, first with quick steps and then by halving. */
function solve(f:(rate:number)=>number,guess:number){
 let x=guess
 for(let i=0;i<60;i++){
  const y=f(x),slope=(f(x+1e-6)-y)/1e-6
  if(!Number.isFinite(y)||!slope)break
  const next=x-y/slope
  if(next<=-1||!Number.isFinite(next))break
  if(Math.abs(next-x)<1e-12*Math.max(1,Math.abs(next)))return next
  x=next
 }
 const steps=[-.99999,-.99,-.9,-.7,-.5,-.3,-.1,-.01,0,.01,.05,.1,.2,.5,1,2,5,10,100,1000]
 for(let i=1;i<steps.length;i++){
  let a=steps[i-1],b=steps[i],low=f(a)
  if(!Number.isFinite(low)||!(low*f(b)<=0))continue
  for(let n=0;n<200;n++){
   const mid=(a+b)/2,y=f(mid)
   if(low*y<=0)b=mid;else{a=mid;low=y}
  }
  return (a+b)/2
 }
 return fail('#NUM!')
}
const numeric=(v:Value|undefined):number=>v!==undefined&&Number.isFinite(Number(v))?Number(v):fail('#VALUE!')
const weekend=(v:number)=>{const d=dateOf(v).getUTCDay();return d===0||d===6}
const isoWeek=(v:number)=>{
 const d=dateOf(v);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7))
 return Math.ceil(((+d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7)
}
/** The date a cell or a text stands for. */
function dated(v:Value|undefined){
 const n=typeof v==='string'?readDate(v,false):numeric(v)
 if(n===null||n<0||n>2958465)fail('#VALUE!')
 return Math.floor(n)
}
function linear(groups:Group[]){
 const [ys,xs]=groups
 if(!xs||ys.length!==xs.length)fail('#N/A')
 const pairs=ys.flatMap((y,i):[number,number][]=>{const x=xs[i];return isNumber(y)&&isNumber(x)?[[x,y]]:[]}),n=pairs.length
 const mx=pairs.reduce((s,p)=>s+p[0],0)/n,my=pairs.reduce((s,p)=>s+p[1],0)/n
 let xx=0,xy=0,yy=0
 for(const [x,y] of pairs){xx+=(x-mx)**2;xy+=(x-mx)*(y-my);yy+=(y-my)**2}
 if(!xx)fail('#DIV/0!')
 return {slope:xy/xx,intercept:my-xy/xx*mx,rsq:yy?xy*xy/(xx*yy):fail('#DIV/0!') as number}
}
/** Returns undefined for a name that belongs to another list. */
export function extraFunction(key:string,args:Value[],nums:number[],groups:Group[]):Value|undefined{
 const [a,b,c]=args,s=String(a??''),count=groups.length
 const need=(min:number,max=min)=>{if(count<min||count>max)fail('#ARGS!')}
 switch(key){
  case 'TODAY':need(0);return Math.floor(present())
  case 'NOW':need(0);return present()
  case 'RAND':need(0);return Math.random()
  case 'RANDBETWEEN':{
   need(2)
   const low=Math.ceil(numeric(a)),high=Math.floor(numeric(b))
   return low<=high?low+Math.floor(Math.random()*(high-low+1)):fail('#NUM!')
  }
  case 'SUBTOTAL':{
   const op=numeric(a)%100,values=args.slice(1),list=values.filter(isNumber),sum=list.reduce((x,y)=>x+y,0),mean=sum/list.length
   if(count<2)fail('#ARGS!')
   if(op===9)return sum
   if(op===2)return list.length
   if(op===3)return values.filter(v=>v!=='').length
   if(op===1)return list.length?mean:fail('#DIV/0!')
   if(op===4||op===5)return list.length?list.reduce((x,y)=>op===4?Math.max(x,y):Math.min(x,y)):0
   if(op===6)return list.length?list.reduce((x,y)=>x*y,1):0
   if([7,8,10,11].includes(op)){
    const sample=op===7||op===10?1:0
    if(list.length<=sample)fail('#DIV/0!')
    const variance=list.reduce((t,v)=>t+(v-mean)**2,0)/(list.length-sample)
    return op<9?Math.sqrt(variance):variance
   }
   return fail('#VALUE!')
  }
  case 'TEXT':{
   need(2)
   if(typeof a!=='number')return s
   const format=String(b)
   if(/^general$/i.test(format)||!format)return format?s:''
   return /[ymdhs]/i.test(format.replace(/"[^"]*"|\\./g,''))?a<0?fail('#VALUE!'):dateText(a,format):numberText(a,format)
  }
  case 'DATEVALUE':need(1);return typeof a==='number'?Math.floor(a):readDate(s,false)??fail('#VALUE!')
  case 'TIMEVALUE':need(1);return readTime(s)??fail('#VALUE!')
  case 'DATEDIF':{
   need(3)
   const from=dated(a),to=dated(b),unit=String(c).toUpperCase(),x=dateOf(from),y=dateOf(to)
   if(from>to)fail('#NUM!')
   const early=y.getUTCDate()<x.getUTCDate()?1:0,months=(y.getUTCFullYear()-x.getUTCFullYear())*12+y.getUTCMonth()-x.getUTCMonth()-early
   if(unit==='D')return to-from
   if(unit==='M')return months
   if(unit==='Y')return Math.floor(months/12)
   if(unit==='YM')return months%12
   if(unit==='MD'||unit==='YD'){
    const start=new Date(+x)
    if(unit==='MD')start.setUTCFullYear(y.getUTCFullYear(),y.getUTCMonth()-early,x.getUTCDate())
    else{start.setUTCFullYear(y.getUTCFullYear());if(+start>+y)start.setUTCFullYear(y.getUTCFullYear()-1)}
    return Math.round((+y-+start)/86400000)
   }
   return fail('#NUM!')
  }
  case 'NETWORKDAYS':{
   need(2,3)
   const from=dated(a),to=dated(b),[low,high]=from<=to?[from,to]:[to,from],free=new Set((groups[2]||[]).filter(isNumber).map(Math.floor))
   let total=0
   for(let d=low;d<=high;d++)if(!weekend(d)&&!free.has(d))total++
   return from<=to?total:-total
  }
  case 'WORKDAY':{
   need(2,3)
   const free=new Set((groups[2]||[]).filter(isNumber).map(Math.floor)),way=Math.sign(numeric(b))
   let d=dated(a),left=Math.abs(Math.trunc(numeric(b)))
   if(left>100000)fail('#NUM!')
   while(left){d+=way;if(d<1)fail('#NUM!');if(!weekend(d)&&!free.has(d))left--}
   return d
  }
  case 'WEEKNUM':{
   need(1,2)
   const v=dated(a),type=b===undefined?1:numeric(b),d=dateOf(v)
   if(type===21)return isoWeek(v)
   const start=type===1||type===17?0:type===2||type===11?1:type>=12&&type<=16?type-10:fail('#NUM!')
   const first=serial(d.getUTCFullYear(),1,1)!
   return Math.floor((v-first+(dateOf(first).getUTCDay()-start+7)%7)/7)+1
  }
  case 'ISOWEEKNUM':need(1);return isoWeek(dated(a))
  case 'ISLOGICAL':return typeof a==='boolean'
  case 'SEARCH':{
   need(2,3)
   const start=c===undefined?1:Math.trunc(numeric(c)),text=String(b)
   if(start<1||start>text.length+1)fail('#VALUE!')
   if(!/[?*~]/.test(s)){const i=text.toLowerCase().indexOf(s.toLowerCase(),start-1);return i<0?fail('#VALUE!'):i+1}
   if(s.length>255)fail('#LIMIT!')
   // Wildcards are tried from each place in turn, without expressions that could take very long.
   const want=s.toLowerCase(),low=text.toLowerCase()
   const match=(i:number,j:number):boolean=>{
    let star=-1,again=0
    for(;;){
     if(j===want.length)return true
     if(want[j]==='*'){star=++j;again=i;continue}
     const literal=want[j]==='~'&&/[*?~]/.test(want[j+1]||'')?want[j+1]:''
     if(i<low.length&&(literal?literal===low[i]:want[j]==='?'||want[j]===low[i])){j+=literal?2:1;i++;continue}
     if(star<0||again>=low.length)return false
     i=++again;j=star
    }
   }
   for(let i=start-1;i<=low.length;i++)if(match(i,0))return i+1
   return fail('#VALUE!')
  }
  case 'TEXTBEFORE':case 'TEXTAFTER':{
   need(2,3)
   const mark=String(b),nth=c===undefined?1:Math.trunc(numeric(c))
   if(!mark||!nth)fail('#VALUE!')
   let at=nth>0?-mark.length:s.length
   for(let i=0;i<Math.abs(nth);i++){
    at=nth>0?s.indexOf(mark,at+mark.length):at>0?s.lastIndexOf(mark,at-1):-1
    if(at<0)fail('#N/A')
   }
   return key==='TEXTBEFORE'?s.slice(0,at):s.slice(at+mark.length)
  }
  case 'CHAR':{const n=Math.trunc(numeric(a));return n>0&&n<256?String.fromCharCode(n):fail('#VALUE!')}
  case 'CODE':return s?s.charCodeAt(0):fail('#VALUE!')
  case 'XOR':return args.filter(v=>v!==''&&Boolean(v)).length%2===1
  case 'IRR':{
   need(1,2)
   const flows=groups[0].filter(isNumber)
   if(!flows.some(v=>v>0)||!flows.some(v=>v<0))fail('#NUM!')
   return solve(r=>flows.reduce((t,v,i)=>t+v/(1+r)**i,0),groups[1]?numeric(groups[1][0]):.1)
  }
  case 'XIRR':{
   need(2,3)
   const flows=groups[0].filter(isNumber),days=groups[1].filter(isNumber)
   if(flows.length!==days.length||flows.length!==groups[0].length)fail('#VALUE!')
   if(!flows.some(v=>v>0)||!flows.some(v=>v<0)||days.some(d=>d<days[0]))fail('#NUM!')
   return solve(r=>flows.reduce((t,v,i)=>t+v/(1+r)**((Math.floor(days[i])-Math.floor(days[0]))/365),0),groups[2]?numeric(groups[2][0]):.1)
  }
  case 'RATE':{
   need(3,6)
   const periods=numeric(a),pay=numeric(b),now=numeric(c),later=numeric(args[3]??0),due=numeric(args[4]??0)
   if(periods<=0||![0,1].includes(due))fail('#NUM!')
   return solve(r=>{
    if(Math.abs(r)<1e-10)return now+pay*periods+later
    const growth=(1+r)**periods
    return now*growth+pay*(1+r*due)*(growth-1)/r+later
   },numeric(args[5]??.1))
  }
  case 'DDB':case 'DB':{
   need(4,5)
   const [cost,salvage,life,period]=args.map(numeric),fifth=args[4]
   if(cost<0||salvage<0||life<=0||period<1||period>life+(key==='DB'?1:0))fail('#NUM!')
   let done=0,part=0
   if(key==='DDB'){
    const factor=numeric(fifth??2)
    for(let i=1;i<=period;i++){part=Math.max(0,Math.min((cost-done)*factor/life,cost-salvage-done));done+=part}
    return part
   }
   if(!cost)return 0
   const months=Math.trunc(numeric(fifth??12)),rate=Math.round((1-(salvage/cost)**(1/life))*1000)/1000
   for(let i=1;i<=period;i++){
    part=i===1?cost*rate*months/12:i>life?(cost-done)*rate*(12-months)/12:(cost-done)*rate
    done+=part
   }
   return part
  }
  case 'MODE':{
   const seen=new Map<number,number>()
   let best=0,top=1
   for(const v of nums){const n=(seen.get(v)||0)+1;seen.set(v,n);if(n>top){top=n;best=v}}
   return top>1?best:fail('#N/A')
  }
  case 'QUARTILE':{
   need(2)
   const list=groups[0].filter(isNumber).sort((x,y)=>x-y),q=Math.trunc(numeric(groups[1][0]))
   if(!list.length||q<0||q>4)fail('#NUM!')
   const at=(list.length-1)*q/4,i=Math.floor(at)
   return list[i]+(at-i)*(list[Math.ceil(at)]-list[i])
  }
  case 'SLOPE':need(2);return linear(groups).slope
  case 'INTERCEPT':need(2);return linear(groups).intercept
  case 'RSQ':need(2);return linear(groups).rsq
  case 'FORECAST':{
   need(3)
   const {slope,intercept}=linear(groups.slice(1))
   return intercept+slope*numeric(a)
  }
  case 'AVERAGEA':{const list=args.filter(v=>v!=='');return list.length?list.reduce<number>((t,v)=>t+(typeof v==='string'?0:Number(v)),0)/list.length:fail('#DIV/0!')}
  case 'COUNTUNIQUE':return new Set(args.filter(v=>v!=='').map(v=>typeof v+':'+v)).size
  case 'GEOMEAN':return nums.length&&nums.every(v=>v>0)?Math.exp(nums.reduce((t,v)=>t+Math.log(v),0)/nums.length):fail('#NUM!')
  case 'MROUND':{
   need(2)
   const n=numeric(a),step=numeric(b)
   if(!step)return 0
   if(n*step<0)fail('#NUM!')
   return Number((Math.round(Number((n/step).toPrecision(14)))*step).toPrecision(14))
  }
  case 'ATAN2':{need(2);const x=numeric(a),y=numeric(b);return x||y?Math.atan2(y,x):fail('#DIV/0!')}
  case 'COMBIN':case 'PERMUT':{
   need(2)
   const n=Math.trunc(numeric(a)),k=Math.trunc(numeric(b))
   if(k<0||n<k)fail('#NUM!')
   if(key==='COMBIN'){
    const small=Math.min(k,n-k);let v=1
    for(let i=1;i<=small&&Number.isFinite(v);i++)v=v*(n-small+i)/i
    return Math.round(v)
   }
   let v=1
   for(let i=0;i<k&&Number.isFinite(v);i++)v*=n-i
   return v
  }
 }
}
