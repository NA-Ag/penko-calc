import {pathToFileURL} from 'node:url'
import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
 const p=await browser.newPage({locale:'en-US',viewport:{width:1340,height:780}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('request',r=>{if(!r.url().startsWith('data:')&&!r.url().startsWith('file:')&&!r.url().startsWith('http://127.0.0.1:5221/')&&!r.url().startsWith('blob:'))errors.push(r.url())})
 const click=s=>p.locator(s).first().click()
 const act=s=>p.getByRole('button',{name:s,exact:true}).first().click()
 const jump=async id=>{await p.fill('#address',id);await p.press('#address','Enter')}
 const set=async(k,v)=>{await jump(k);await p.fill('#raw',v);await p.press('#raw','Enter')}
 const verify=async(k,v)=>{await jump(k);assert.equal(await p.getAttribute('#scroll','aria-label'),k+' '+v)}
 await p.addInitScript(()=>{
  window.messages=[]
  window.Worker=class extends Worker{
   postMessage(data,...args){
    if(data.sheets||data.patch)window.messages.push(data.patch?'patch':'book')
    return super.postMessage(data,...args)
   }
  }
 })
 p.setDefaultTimeout(6000)
 if(process.argv.includes('--web')){
  await p.goto('http://127.0.0.1:5221/')
  await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000})
  await p.context().setOffline(true)
  await p.reload()
 }else{
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
 }
 await p.waitForFunction(()=>window.messages.includes('book'))
 await click('#templates')
 await p.screenshot({path:'.checks/templates-'+engine.name()+'.png'})
 await act('Sales tracker')
 await act('Penko Script Visual')
 assert.match(await p.innerText('.visualSide pre'),/BRANCH "Status"/)
 assert.equal(await p.innerText('.visualSide tr:nth-child(2) td:last-child'),'Review')
 await p.fill('[aria-label="If true"]','Investigate')
 assert.equal(await p.innerText('.visualSide tr:nth-child(2) td:last-child'),'Investigate')
 await act('Duplicate step')
 assert.equal(await p.locator('.branchPaths').count(),2)
 await act('Undo step')
 await click('#close')
 await verify('F2',440)
 assert.equal(await p.getAttribute('#scroll','aria-activedescendant'),'active-F2')
 assert.equal(await p.getAttribute('#active-F2','aria-colindex'),'6')
 assert.equal(await p.getAttribute('.activeRow','aria-rowindex'),'2')
 await click('#data')
 await act('Monthly overview')
 await p.waitForSelector('.estimate')
 await click('#close')
 await jump('D2')
 await act('Create pivot table')
 await p.waitForSelector('.pivotPreview table')
 await act('Create on new sheet')
 const pivotName=await p.innerText('#tabs .current')
 await act('Sales tracker')
 await act('Auto-expand')
 await set('A38','13')
 await set('D38','900')
 await act(pivotName)
 await act('Refresh or edit')
 assert.match(await p.innerText('#content'),/A1:F38/)
 await click('#close')
 await act('Sales tracker')
 for(const [ref,rule] of [['B2:B37','Duplicates'],['D2:D37','Colour scale'],['E2:E37','Above average']]){
  await jump(ref);await act(rule)
 }
 await jump('D2:D37')
 await p.fill('[placeholder="Highlight above"]','1700')
 await act('Highlight above')
 await click('#desktopSave')
 const [dl]=await Promise.all([p.waitForEvent('download'),act('Excel · .xlsx')])
 const path='.checks/flagship-'+engine.name()+'.xlsx'
 await dl.saveAs(path)
 await p.reload()
 await p.setInputFiles('#file',path)
 await p.waitForSelector('#heading:has-text("Import summary")')
 assert.match(await p.innerText('#content'),/Conditional rules rebuilt.*× 5/)
 await click('#close')
 await verify('F2',440)
 await jump('D2')
 await click('#data')
 assert.equal(await p.inputValue('[placeholder="Highlight above"]'),'1700')
 await p.setViewportSize({width:360,height:760})
 await p.waitForSelector('body.leftClosed')
 await click('#left')
 await click('#templates')
 assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 assert.deepEqual(errors,[])
 console.log(engine.name(),'flagship passed')
 }finally{await browser.close()}
}
