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

 await jump('G1')
 await click('#formulas')
 await act('Formula catalogue')
 assert.equal(await p.locator('.catList button').count(),137)
 assert.equal(await p.innerText('.catResult strong'),'12')
 await p.fill('dialog [aria-label="Search functions"]','textjoin')
 assert.equal(await p.innerText('.catResult strong'),'1-4-7')
 await p.fill('dialog [aria-label="A2"]','Penko')
 assert.equal(await p.innerText('.catResult strong'),'1-Penko-7')
 await p.screenshot({path:'.checks/catalog-'+engine.name()+'.png'})
 await p.fill('dialog [aria-label="Example formula"]','=IFERROR(1/0,MAXIFS(B2:B6,B2:B6,">12"))')
 await act('Preview on my sheet')
 assert.match(await p.innerText('.draftResult strong'),/48/)
 await act('Apply formula')
 await verify('G1',48)
 await set('G2','=TEXTJOIN("-",TRUE,A2:A3)')
 await click('#desktopSave')
 const [dl]=await Promise.all([p.waitForEvent('download'),act('Excel · .xlsx')])
 const path='.checks/catalog-'+engine.name()+'.xlsx'
 await dl.saveAs(path)
 await p.reload()
 await p.setInputFiles('#file',path)
 await p.waitForSelector('dialog #heading:has-text("Import summary")')
 await click('#close')
 await verify('G1',48)
 await verify('G2','Notebooks-Pencils')
 await p.setViewportSize({width:360,height:770})
 await click('#formulas')
 await act('Formula catalogue')
 assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 assert.deepEqual(errors,[])
 console.log(engine.name(),'catalog passed')
 }finally{await browser.close()}
}

