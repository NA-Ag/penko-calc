import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const [before,after]=JSON.parse(readFileSync('.checks/expected.json'))
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({locale:'en-US',viewport:{width:1380,height:840}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(7000)
  if(process.argv.includes('--web')){
   await p.goto('http://127.0.0.1:5221/')
   await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000})
   await p.context().setOffline(true)
   await p.reload()
  }else{
   await p.context().setOffline(true)
   await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
  }
  await p.setInputFiles('#file','examples/School-Supplies.xlsx')
  await p.waitForSelector('#heading:has-text("Import summary")')
  console.log(await p.locator('.compatibility').allTextContents())
  await p.click('#close')
  const tab=async name=>{
   if(await p.innerText('#tabs .current')!==name)await p.getByRole('button',{name,exact:true}).click()
  }
  async function go(id){
   await p.fill('#address',id);await p.press('#address','Enter')
  }
  async function compare(book){
   let count=0
   for(const [sheet,cells] of Object.entries(book)){
    await tab(sheet)
    for(const [id,value] of Object.entries(cells)){
     await go(id)
     const actual=(await p.getAttribute('#scroll','aria-label')).slice(id.length+1)
     assert.ok(typeof value==='string'?actual===value:actual!==''&&Math.abs(Number(actual)-value)<1e-10,[sheet,id,actual,value].join(' '))
     count++
    }
   }
   console.log(engine.name(),count,'formula results match LibreOffice')
  }
  await go('F1')
  assert.equal(await p.inputValue('#address'),'A1')
  await go('C7')
  await p.click('#data')
  await p.waitForTimeout(200)
  await p.screenshot({path:'.checks/school-'+engine.name()+'.png'})
  await p.click('#data')
  await compare(before)
  await go('A4')
  assert.equal(await p.getAttribute('#scroll','aria-label'),'A4 00101')
  await go('C4')
  await p.fill('#raw','40');await p.press('#raw','Enter')
  await compare(after)
  await p.click('#undo')
  await tab('Overview');await go('C7')
  assert.equal(await p.getAttribute('#scroll','aria-label'),'C7 6852')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
