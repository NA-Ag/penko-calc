import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const page=await browser.newPage({locale:'en-US'})
  page.setDefaultTimeout(7000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('dist/Penko-Calc.html').href)
  await page.setInputFiles('#file','.checks/exchanged/exchange.xlsx')
  await page.waitForSelector('#heading:has-text("Import summary")')
  await page.click('#close')
  const go=async id=>{
   await page.fill('#address',id)
   await page.press('#address','Enter')
  }
  for(const [id,value] of [['A1','000012345678901234'],['B2','42'],['C2','ok'],['D2','true'],['E2','45351'],['F2','8'],['G2','#N/A'],['H2','#N/A'],['I2','#N/A'],['J2','6']]){
   await go(id)
   assert.equal(await page.getAttribute('#scroll','aria-label'),id+' '+value)
  }
  await page.click('#home')
  for(const [id,symbol] of [['K2','€'],['L2','£']]){
   await go(id)
   assert.equal(await page.getByRole('button',{name:symbol,exact:true}).getAttribute('aria-pressed'),'true')
  }
  await go('E4')
  assert.equal(await page.inputValue('#address'),'D4')
  await go('B4')
  await page.selectOption('#picker','Open')
  assert.equal(await page.getAttribute('#scroll','aria-label'),'B4 Open')
  await go('C4')
  await page.fill('#raw','-1')
  await page.press('#raw','Enter')
  await page.waitForSelector('#heading:has-text("Invalid value")')
  console.log(engine.name(),'passed LibreOffice round trip')
 }finally{await browser.close()}
}
