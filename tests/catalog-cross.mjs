import {examples} from '../src/catalog.js'
import {Grid,functions} from '../src/engine.js'
import {xlsx} from '../src/files.js'
import {prepare} from '../src/workbook.js'
import {writeFileSync} from 'node:fs'
const g=new Grid([['A1','1'],['A2','4'],['A3','7']])
const entries=examples.filter(s=>functions.slice(85).includes(s.split('(')[0])).map((formula,i)=>{
 const id='B'+(i+1)
 g.set(id,'='+formula)
 return [id,formula,g.value(id)]
})
writeFileSync('.checks/catalog-cross.json',JSON.stringify(entries))
writeFileSync('.checks/catalog-cross.xlsx',new Uint8Array(await xlsx(prepare([{name:'Samples',grid:g}])).arrayBuffer()))
console.log(entries.length,'function samples')
