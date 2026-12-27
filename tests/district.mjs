import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const web=process.argv.includes('--web')
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({locale:'en-US',viewport:{width:1440,height:860}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(30000)
  if(web){
   await p.goto('http://127.0.0.1:5221/')
   await p.waitForFunction(()=>navigator.serviceWorker.controller)
   await p.context().setOffline(true)
   await p.reload()
  }else{
   await p.context().setOffline(true)
   await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
  }
  const prefix='.checks/district-'+engine.name()+(web?'-web':'')
  const tab=async name=>{if(await p.innerText('#tabs .current')!==name)await p.locator('#tabs').getByText(name,{exact:true}).click()}
  const go=async id=>{await p.fill('#address',id);await p.press('#address','Enter')}
  const edit=async(name,id,v)=>{
   await tab(name);await go(id);await p.fill('#raw',v);await p.press('#raw','Enter')
  }
  await p.setInputFiles('#file','outputs/district-2026/District-Purchasing.xlsx')
  await p.waitForSelector('#heading:has-text("Import summary")')
  console.log((await p.innerText('#content')).slice(-400))
  await p.click('#close')
  for(const state of ['base','discount','missing']){
   if(state==='discount')await edit('Terms','B4','0.10')
   if(state==='missing')await edit('Orders','D4','TEST')
   await tab('Overview')
   if(state==='base'){
    await go('D4')
    const first=await p.getAttribute('#scroll','aria-label')
    assert.ok(!first.includes('#'),first)
   }
   await go('D10')
   await p.waitForTimeout(350)
   const actual=await p.getAttribute('#scroll','aria-label')
   console.log(prefix,state,actual)
   assert.ok(Math.abs(Number(actual.slice(4))-{base:1835636.7,discount:1770806.4,missing:1769996.4}[state])<1e-6,actual)
   if(state==='base')await p.screenshot({path:prefix+'.png'})
   await tab('Checks');await go('D5')
   assert.equal(await p.getAttribute('#scroll','aria-label'),state==='missing'?'D5 Review':'D5 OK')
   await p.click('#desktopSave')
   const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Excel · .xlsx',exact:true}).click()])
   await dl.saveAs(prefix+'-'+state+'.xlsx')
  }
  await p.click('#undo');await p.click('#undo');await tab('Overview');await go('D10')
  console.log('undo',await p.getAttribute('#scroll','aria-label'))
  assert.ok(Math.abs(Number((await p.getAttribute('#scroll','aria-label')).slice(4))-1835636.7)<1e-6)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
