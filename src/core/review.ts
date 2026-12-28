import {column,point,type Grid} from './engine'
import {limits,shift} from './language'
import {errorCode,errorText,type Rows,type Sheet,type Styles,type Translate,type Value} from './types'

/** Explains a formula error in plain words. */
export function diagnostic(grid:Grid,id:string,t:Translate){
 if(!grid.cells.get(id)?.startsWith('='))return
 try{grid.value(id);return}catch(error){
  const code=errorText(error)
  const messages:Record<string,[string,string]>={
   '#SPILL!':['Clear occupied cells or move the formula away from merged or locked cells and sheet edges.','Despeja las celdas ocupadas o aleja la fórmula de las celdas combinadas, bloqueadas y los bordes.'],
   '#CALC!':['No rows matched. Add a fallback as the third FILTER argument.','No hay coincidencias. Añade un tercer argumento a FILTER para ese caso.'],
   '#DIV/0!':['Check the divisor for zero or an empty cell. For an average, include at least one number.','Revisa si el divisor es cero o está vacío. Para un promedio incluye al menos un número.'],
   '#REF!':['Check sheet names, cell addresses and the size of the lookup range.','Revisa nombres de hojas, referencias y el tamaño del rango de búsqueda.'],
   '#CYCLE!':['This formula leads back to itself. Move the result outside its source range.','Esta fórmula vuelve a sí misma. Mueve el resultado fuera del rango de origen.'],
   '#NAME?':['Check spelling. Use English function names and double quotes around text.','Revisa la ortografía. Usa nombres de funciones en inglés y comillas dobles para el texto.'],
   '#NUM!':['Check the numeric limits and the sign of each input.','Revisa los límites numéricos y el signo de cada entrada.'],
   '#CONVERGENCE!':['The loop did not settle. Check Formulas → Iterative calculation.','El ciclo no se estabilizó. Revisa Fórmulas → Cálculo iterativo.'],
   '#VALUE!':['Check for text in numeric inputs or ranges with different dimensions.','Busca texto en los datos numéricos o rangos de distinto tamaño.'],
   '#N/A':['No match. Check spaces and whether both keys are numbers or both are text.','Sin coincidencias. Revisa los espacios y si ambas claves son números o ambas son texto.'],
   '#ARGS!':['Check the number of function arguments.','Revisa la cantidad de argumentos de la función.'],
   '#LIMIT!':['Try a smaller range or split the formula into steps.','Prueba un rango menor o divide la fórmula en pasos.']
  }
  return {code:errorCode(error),message:t(...(messages[code]||['Check parentheses, double quotes and commas between arguments.','Revisa los paréntesis, las comillas dobles y las comas entre argumentos.']))}
 }
}

function indexRows(rows:Rows,key:number){
 const map=new Map<Value,number[]>()
 for(let i=1;i<rows.length;i++){
  const row=rows[i],value=key<0?JSON.stringify(row):row[key]
  if(!map.has(value))map.set(value,[])
  map.get(value)!.push(i)
 }
 return map
}
export function repeats(rows:Rows,key=-1){
 return [...indexRows(rows,key)].filter(([value,ids])=>value!==''&&ids.length>1).map(([,ids])=>ids)
}
export type Change=[status:string,id:Value,before:number|null,after:number|null,field:Value,from:Value,to:Value]
export function compare(left:Rows,right:Rows,key:number){
 const normalized=(r:Rows)=>r[0].map(v=>String(v).trim().toLowerCase())
 const a=normalized(left),b=normalized(right)
 if(!a[key]||[a,b].some(list=>list.includes('')||new Set(list).size!==list.length)||!b.includes(a[key]))throw Error('#HEADER!')
 const l=indexRows(left,key),r=indexRows(right,b.indexOf(a[key]))
 const fields=[...new Set([...a,...b])].filter(h=>h!==a[key]).map(h=>[a.indexOf(h),b.indexOf(h)])
 if(fields.length*Math.min(left.length-1,right.length-1)>200000)throw Error('#LIMIT!')
 const changes:Change[]=[]
 let matched=0
 for(const id of new Set([...l.keys(),...r.keys()])){
  const one=l.get(id)||[],two=r.get(id)||[]
  if(id===''||one.length>1||two.length>1||!one.length||!two.length){
   const status=id===''?'blank':one.length>1||two.length>1?'ambiguous':one.length?'left':'right'
   for(const i of one)changes.push([status,id,i,null,'','',''])
   for(const j of two)changes.push([status,id,null,j,'','',''])
   continue
  }
  const i=one[0],j=two[0],before=changes.length
  for(const [x,y] of fields){
   const v=left[i][x],w=right[j][y]
   if(x<0||y<0||v!==w)changes.push([x<0?'newField':y<0?'lostField':'changed',id,i,j,left[0][x]??right[0][y],v??'',w??''])
  }
  if(changes.length===before)matched++
 }
 return {changes,matched}
}

// Only extend through contiguous, newly entered records. Never overwrite existing cells.
export function extendTable(sheet:Sheet,entries:Iterable<readonly [string,string]>){
 const name=sheet.grow
 if(!name||!Object.hasOwn(sheet.tables,name))return
 const [l,t,r,b]=limits(sheet.tables[name])
 const touched=new Set<number>(),writes=new Map(entries),styles:Styles=new Map()
 for(const [id,v] of writes){
  const [x,y]=point(id)
  if(v&&x>=l&&x<=r&&y>b)touched.add(y)
 }
 let end=b
 while(touched.has(end+1)){
  const next=end+1
  if((next-t+1)*(r-l+1)>100000)throw Error('#LIMIT!')
  for(let x=l;x<=r;x++)if(sheet.grid.cells.has(column(x)+next))return
  for(let x=l;x<=r;x++){
   const source=column(x)+b,target=column(x)+next
   const value=sheet.grid.cells.get(source)
   if(!writes.has(target)&&value?.startsWith('='))writes.set(target,shift(value,0,next-b))
   if(!sheet.styles.has(target)&&sheet.styles.has(source)){
    const {note:_,...style}=sheet.styles.get(source)!
    styles.set(target,style)
   }
  }
  end=next
 }
 if(end>b)return {writes,styles,tables:{...sheet.tables,[name]:column(l)+t+':'+column(r)+end}}
}

export function formulaGaps(grid:Grid,limit=100){
 const issues=new Map<string,{id:string;expected:string;actual:string}>()
 for(const [id,raw] of grid.cells){
  if(!raw.startsWith('='))continue
  const [x,y]=point(id)
  for(const [dx,dy] of [[1,0],[0,1]]){
   if(x+2*dx>16384||y+2*dy>1048576)continue
   const middle=column(x+dx)+(y+dy),end=column(x+2*dx)+(y+2*dy)
   const last=grid.cells.get(end)
   if(!last?.startsWith('=')||issues.has(middle)||grid.merged?.has(middle))continue
   try{
    if(shift(raw,dx*2,dy*2)!==last)continue
    const expected=shift(raw,dx,dy),actual=grid.cells.get(middle)||''
    if(actual===expected)continue
    if(grid.arrayState.count){grid.show(middle);if(grid.spills.has(middle))continue}
    issues.set(middle,{id:middle,expected,actual})
    if(issues.size>=limit)return [...issues.values()]
   }catch{continue}
  }
 }
 return [...issues.values()]
}

