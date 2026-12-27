import {display} from '../src/workbook.js'
import assert from 'node:assert/strict'
const styles=['currency','percent','decimal','integer'].map(format=>({format}))
const start=performance.now()
let chars=0
for(let i=0;i<30000;i++)chars+=display(i/100,styles[i%4],i%8>=4).length
assert.ok(chars>100000)
console.log('30,000 formatted values',Math.round(performance.now()-start),'ms',chars,'characters')
