import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const book={format:'calc1',sheets:Array.from({length:256},(_,i)=>({name:'Tab '+(i+1),cells:[['A1',String(100+i)]]}))}
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const page=await browser.newPage({locale:'en-US',viewport:{width:1300,height:780}})
  page.setDefaultTimeout(8000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('dist/Penko-Calc.html').href)
  await page.setInputFiles('#file',{name:'full.pcalc',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(book))})
  await page.waitForSelector('#tabs button:nth-child(256)',{state:'attached'})
  await page.click('#insert')
  await page.getByRole('button',{name:'Duplicate',exact:true}).click()
  await page.waitForSelector('#content:has-text("#LIMIT!")')
  await page.click('#close')
  assert.equal(await page.locator('#tabs button').count(),256)
  assert.equal(await page.inputValue('#raw'),'100')
  await page.locator('#tabs button').last().click()
  assert.equal(await page.inputValue('#raw'),'355')
  await page.fill('#raw','789');await page.press('#raw','Enter')
  await page.click('#desktopSave')
  await page.getByRole('button',{name:'Penko Calc · .pcalc',exact:true}).click()
  await page.click('#close')
  await page.click('#new')
  await page.waitForSelector('#heading:has-text("Replace workbook?")')
  await page.click('#close')
  await page.press('#scroll','ArrowUp')
  for(const cells of [undefined,[['A1','1'],['A1','2']]]){
   const data={format:'calc1',sheets:[{name:'Broken',cells}]}
   await page.setInputFiles('#file',{name:'broken.pcalc',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   await page.waitForSelector('#heading:has-text("Could not complete")')
   await page.click('#close')
   assert.equal(await page.inputValue('#raw'),'789')
   assert.equal(await page.locator('#tabs button').count(),256)
  }
  await page.click('#library')
  await page.fill('#content input[type=password]','temporary audit')
  await page.getByRole('button',{name:'Start encrypted recovery'}).click()
  await page.waitForSelector('#content small:has-text("Recovery copy")')
  await page.click('#close')
  // Simulate a full browser store while the user is choosing an export.
  await page.evaluate(()=>{IDBObjectStore.prototype.put=()=>{throw new DOMException('Full','QuotaExceededError')}})
  await page.fill('#raw','790')
  await page.press('#raw','Enter')
  await page.click('#desktopSave')
  await page.waitForSelector('dialog [role=alert]:has-text("Recovery stopped")')
  assert.equal(await page.innerText('#heading'),'Save a copy')
  await page.click('#close')
  await page.press('#scroll','ArrowUp')
  assert.equal(await page.inputValue('#raw'),'790')
  console.log(engine.name(),'sheet cap, unconfirmed download, damaged file and recovery checks passed')
 }finally{await browser.close()}
}
