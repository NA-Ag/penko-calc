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

 for(const [name,entries] of [['Catalog',['Material','Vendor','Notebooks','Acme','Pencils','Ace']],['Regions',['Vendor','City','Acme','Merida','Ace','Lima']]]){
  await click('#add')
  for(const [i,v] of entries.entries())await set((i%2?'B':'A')+(1+Math.floor(i/2)),v)
  await jump('A1:B3')
  await click('#data')
  await p.fill('[placeholder="Table name"]',name)
  await act('Define')
  await click('#data')
 }
 await click('#data')
 await act('Relationship canvas')
 assert.equal(await p.locator('.flowDetails .flowTools button').count(),2)
 const pin=name=>p.getByRole('button',{name,exact:true})
 await pin('From Supplies · Material').dragTo(pin('To Catalog · Material'))
 assert.equal(await p.locator('.flowEdge').count(),1)
 await act('From Catalog · Vendor')
 await act('To Regions · Vendor')
 assert.match(await p.innerText('.flowDetails table'),/Merida/)
 await p.locator('.flowGrip').last().press('ArrowDown')
 assert.equal(await p.locator('svg path').count()>=2,true)
 await p.screenshot({path:'.checks/flow-'+engine.name()+'.png'})
 await act('Save model')
 await act('Relationship canvas')
 assert.equal(await p.locator('.flowEdge').count(),2)
 await p.setViewportSize({width:360,height:780})
 assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 await act('Results to new sheet')
 await verify('H2','Merida')
 assert.deepEqual(errors,[])
 console.log(engine.name(),'flow passed')
 }finally{await browser.close()}
}

