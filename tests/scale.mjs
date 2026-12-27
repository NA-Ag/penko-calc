import {Grid} from '../src/engine.js'
import assert from 'node:assert/strict'
for(const records of [10000,50000,100000]){
 const start=performance.now(),g=new Grid()
 for(let i=1;i<=records;i++){
  g.set('A'+i,String(i))
  g.set('B'+i,'2')
  g.set('C'+i,'=A'+i+'*B'+i)
 }
 const loaded=performance.now()
 let sum=0
 for(let i=1;i<=records;i++)sum+=g.value('C'+i)
 const cold=performance.now()
 assert.equal(sum,records*(records+1))
 for(let i=1;i<=records;i++)g.value('C'+i)
 const warm=performance.now()
 g.set('B5','3')
 assert.equal(g.cache.size,records-1)
 assert.equal(g.value('C5'),15)
 console.log(records*3,'cells, ms load/cold/cached',...[loaded-start,cold-loaded,warm-cold].map(Math.round))
}
const {link}=await import('../src/engine.js')
const input=new Grid(),report=new Grid(),summary=new Grid()
for(let i=1;i<=10000;i++){
 input.set('A'+i,String(i))
 report.set('B'+i,'=Input!A'+i+'*2')
 summary.set('C'+i,'=Report!B'+i+'+1')
}
link([{name:'Input',grid:input},{name:'Report',grid:report},{name:'Summary',grid:summary}])
for(let i=1;i<=10000;i++)assert.equal(summary.value('C'+i),i*2+1)
input.set('A5000','8')
assert.equal(report.cache.size,9999)
assert.equal(summary.cache.size,9999)
assert.equal(summary.value('C5000'),17)
console.log('Three sheets: 19,998 of 20,000 formula results retained after editing one input; dependent result verified.')

const million=new Grid(),started=performance.now()
for(let i=1;i<=1000000;i++)million.set('A'+i,String(i))
const ready=performance.now()
let checksum=0
for(let i=1;i<=1000000;i++)checksum+=million.value('A'+i)
assert.equal(checksum,500000500000)
million.set('B1000000','=A1000000-A1')
assert.equal(million.value('B1000000'),999999)
million.set('A1','4')
assert.equal(million.value('B1000000'),999996)
console.log('One million populated rows, one numeric column, ms load/read',Math.round(ready-started),Math.round(performance.now()-ready))

million.set('B1','=SUM(A1:A1000000)')
const begin=performance.now()
assert.equal(million.value('B1'),500000500003)
console.log('One million rows via SUM',Math.round(performance.now()-begin),'ms')
assert.equal(million.longRanges.size,1)
million.set('A500000','0')
assert.equal(million.value('B1'),500000000003)
