import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({locale:'en-US',viewport:{width:1300,height:840}})
  p.setDefaultTimeout(8000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
  const act=name=>p.getByRole('button',{name,exact:true}).first().click()
  const go=async id=>{await p.fill('#address',id);await p.press('#address','Enter')}
  await go('A1:D6')
  await p.click('#insert')
  await act('Compare columns')
  await act('Chart gallery')
  await p.locator('dialog').getByText('Inspect chart data',{exact:true}).click()
  await p.selectOption('#content select >> nth=1',{index:2})
  assert.match(await p.innerText('#content table'),/Difference/)
  await act('Results to new sheet')
  await go('D2')
  assert.equal(await p.getAttribute('#scroll','aria-label'),'D2 -6')
  await go('G1')
  await p.fill('#raw','=(G1+10)/2');await p.press('#raw','Enter')
  await go('G1')
  assert.match(await p.getAttribute('#scroll','aria-label'),/#CYCLE!/)
  await p.click('#formulas')
  await act('Iterative calculation')
  await act('Enable')
  await act('Iterative calculation')
  assert.match(await p.innerText('#content'),/Converged/)
  await act('Disable')
  await go('G1')
  assert.match(await p.getAttribute('#scroll','aria-label'),/#CYCLE!/)
  assert.deepEqual(errors,[])
  console.log(engine.name(),'comparison and iteration controls passed')
 }finally{await browser.close()}
}
