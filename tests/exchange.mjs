import {Grid} from '../src/engine.js'
import {xlsx} from '../src/files.js'
import {writeFileSync} from 'node:fs'
const grid=new Grid([['A1',"'000012345678901234"],['A2','6'],['B2','=A2*7'],['C2','=IF(B2=42,"ok","bad")'],['D2','=B2=42'],['E2','=DATE(2024,2,29)'],['F2','=Other!A1+1'],['K2','12'],['L2','34'],['G2','=#N/A'],['H2','=SUM(G2:G3)'],['I2',"'#N/A"],['J2','=HLOOKUP(6,A2:B2,1,FALSE)']])
const sheet={name:'Data',grid,merges:['D4:E4'],widths:{1:158},heights:{2:40},freezeCol:true,freezeRow:true,styles:new Map([['K2',{format:'euro'}],['L2',{format:'sterling'}],['E2',{format:'date'}],['B4',{choices:['Open','Closed']}],['C4',{rule:'positive'}]])}
const blob=xlsx([sheet,{name:'Other',grid:new Grid([['A1','7']])}])
writeFileSync('.checks/exchange.xlsx',new Uint8Array(await blob.arrayBuffer()))
