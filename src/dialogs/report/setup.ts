import {app,grid,range,sheet,single} from '../../calc/state'
import {column} from '../../core/engine'
import {reportRegion,reportSuggestions,type Idea,type View} from '../../core/insights'
import {limits} from '../../core/language'
import {isNumber,type Rows} from '../../core/types'
import {matrix} from '../../core/workbook'

export interface Report{view:View;data:Rows;headers:string[];names:string[];ideas:Idea[];origin:string;left:number;top:number}
/** Finds the table to report on: a saved view, a named table, the selection or the area around the cell. */
export function prepareReport(saved?:View):Report|null{
 const {x,y}=app,{tables}=sheet(),names=Object.keys(tables),alone=single()
 const inside=alone?names.find(n=>{const [l,a,r,b]=limits(tables[n]);return x>=l&&x<=r&&y>=a&&y<=b}):undefined
 const name=saved?saved.table:inside||names.find(n=>tables[n]===range())||(alone&&names.length===1?names[0]:'')
 let ref=name?Object.hasOwn(tables,name)?tables[name]:'':saved?.range||range()
 if(alone&&!saved&&!name){
  const g=grid(),box=reportRegion(x,y,(i,j)=>{const id=column(i)+j;return g.cells.has(id)||g.spills.has(id)})
  if(box)ref=column(box[0])+box[1]+':'+column(box[2])+box[3]
 }
 if(!ref)return null
 const [l,top,r,b]=limits(ref)
 if(l===r||top===b)return null
 const data=matrix(grid(),ref),headers=data[0].map(String),lower=headers.map(h=>h.trim().toLowerCase())
 if(lower.includes('')||new Set(lower).size!==headers.length||saved&&JSON.stringify(saved.headers)!==JSON.stringify(headers))return null
 const numbers=headers.map((_,i)=>i).filter(i=>data.some(row=>isNumber(row[i])))
 const measure=numbers.find(i=>/^(sales|ventas|amount|importe|total)$/.test(lower[i]))??numbers.at(-1)??0
 const fields=headers.map((_,i)=>i).sort((i,j)=>Number(i===measure)-Number(j===measure))
 const ideas=reportSuggestions(data)
 const view:View=saved?structuredClone(saved):{name:'',table:name,range:ref,headers,measure,op:numbers.length?'sum':'count',dims:[fields[0],fields[1]],filters:[],denominator:numbers.find(i=>i!==measure)??0,shift:0}
 if(!saved&&!name&&ideas.length)Object.assign(view,structuredClone(ideas[0]))
 view.range=ref
 return {view,data,headers,names:lower,ideas,origin:sheet().name+' · '+(name?name+' · ':'')+ref,left:l,top}
}
