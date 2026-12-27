// Optional offline test. Supply the unchanged Microsoft financial sample in .checks/samples.
import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({locale:'en-US',viewport:{width:1380,height:840}})
  p.setDefaultTimeout(15000)
  const web=process.argv.includes('--web')
  if(web){
   await p.goto('http://127.0.0.1:5221/')
   await p.waitForFunction(()=>navigator.serviceWorker.controller)
   await p.context().setOffline(true)
   await p.reload()
  }else{
   await p.context().setOffline(true)
   await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
  }
  await p.setInputFiles('#file','.checks/samples/Financial-Sample.xlsx')
  await p.waitForSelector('dialog .compatibility')
  assert.match(await p.innerText('#content'),/Named tables imported/)
  await p.click('#close')
  await p.click('#data')
  await p.waitForSelector('button:has-text("financials · A1:P701")')
  await p.click('#data')
  for(const [i,name] of ['Sales','COGS','Profit'].entries()){
   const id='R'+(i+1)
   await p.fill('#address',id);await p.press('#address','Enter')
   await p.fill('#raw','=SUM(financials['+name+'])');await p.press('#raw','Enter')
   await p.fill('#address',id);await p.press('#address','Enter')
   await p.waitForFunction(id=>!document.querySelector('#scroll').getAttribute('aria-label').includes('…'),id)
   console.log(name,await p.getAttribute('#scroll','aria-label'))
  }
  await p.click('#desktopSave')
  const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Excel · .xlsx',exact:true}).click()])
  await dl.saveAs('.checks/samples/'+engine.name()+(web?'-web':'')+'.xlsx')
 }finally{await browser.close()}
}
