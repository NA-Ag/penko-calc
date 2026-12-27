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

 await click('#script')
 await act('Penko Script Visual')
 const choose=async(label,value)=>p.locator('dialog select[aria-label="'+label+'"]').selectOption({label:value})
 const add=async op=>{await choose('Add a step',op);await act('Add step')}
 await add('Trim spaces')
 await add('Filter')
 await p.locator('.visualStep').nth(1).locator('select').first().selectOption({label:'Quantity'})
 await choose('Compare','>=')
 await p.fill('.visualStep input','24')
 await add('Calculate')
 await choose('Operation','*')
 await choose('Send to','Dashboard')
 const code=await p.innerText('.visualSide pre')
 assert.ok(code.includes('CALC "Result" = "Quantity" * "Unit cost"'))
 assert.equal(await p.locator('.visualSide tr').count(),4)
 assert.equal(await p.innerText('.visualSide tr:nth-child(2) td:last-child'),'432')
 await p.screenshot({path:'.checks/visual-'+engine.name()+'.png'})
 const target='.checks/test-'+engine.name()+'.pks'
 const download=p.waitForEvent('download')
 await p.locator('dialog').getByRole('button',{name:'↓ .pks'}).click()
 await (await download).saveAs(target)
 await choose('Send to','CSV')
 const csv=p.waitForEvent('download')
 await act('Download CSV')
 const stream=await (await csv).createReadStream()
 let data=''
 for await(const chunk of stream)data+=chunk
 assert.ok(data.includes('"Notebooks","24","18","432","432"'))
 await act('Start over')
 const append=p.waitForEvent('filechooser')
 await act('Append steps')
 await (await append).setFiles(target)
 await p.waitForFunction(()=>document.querySelectorAll('.visualStep').length===3)
 assert.match(await p.innerText('.visualSide pre'),/OUTPUT SHEET/)
 await act('Undo step')
 assert.equal(await p.locator('.visualStep').count(),0)
 const chooser=p.waitForEvent('filechooser')
 await act('Open .pks')
 await (await chooser).setFiles(target)
 await p.waitForFunction(()=>document.querySelectorAll('.visualStep').length===3)
 assert.equal(await p.innerText('.visualSide pre'),code)
 await act('Replace editor code')
 assert.equal(await p.inputValue('textarea.code'),code)
 await act('Preview / Continue')
 await p.waitForSelector('.log:has-text("432")')
 await act('Penko Script Visual')
 assert.equal(await p.locator('.visualStep').count(),3)
 await p.setViewportSize({width:360,height:780})
 assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 await p.locator('dialog').getByRole('button',{name:'Create dashboard'}).click()
 await p.waitForSelector('.biCards')
 await click('#close')
 await verify('E2','432')
 assert.deepEqual(errors,[])
 console.log(engine.name(),'visual passed')
 }finally{await browser.close()}
}

