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
  for(const name of ['forecast','kpi','ginzu']){
   await p.setInputFiles('#file','.checks/samples/'+name+'.xlsx')
   await p.waitForSelector('dialog #heading:not(:has-text("Opening"))')
   console.log(name,await p.innerText('#heading'),(await p.innerText('#content')).slice(0,240))
   assert.equal(await p.innerText('#heading'),'Import summary')
   if(name==='kpi'){
    await p.locator('#content').getByText('Chart gallery',{exact:true}).click()
    assert.equal(await p.locator('.chartCards canvas').count(),6)
    await p.screenshot({path:'.checks/gallery-'+engine.name()+'.png'})
    const images=()=>p.locator('.chartCards canvas').evaluateAll(nodes=>nodes.map(c=>c.toDataURL()))
    const original=await images()
    await p.getByText('Inspect chart data',{exact:true}).first().click()
    await p.selectOption('#content select >> nth=1',{index:2})
    assert.match(await p.innerText('#content table'),/Difference/)
    await p.getByText('Open source',{exact:false}).first().click()
    assert.equal(await p.innerText('#tabs .current'),'KPI Data')
    await edit('KPI Data','C4','123456789')
    await tab('KPI Dashboard')
    await p.click('#insert')
    await p.locator('#panel').getByText('Chart gallery',{exact:true}).click()
    assert.notDeepEqual(await images(),original)
    await p.click('#close')
    await p.click('#undo')
    await tab('KPI Dashboard')
   }else await p.click('#close')
   if(name==='ginzu'){
    await tab('Option value');await go('B17')
    await p.click('#formulas')
    await p.locator('#panel').getByText('Iterative calculation',{exact:true}).click()
    assert.match(await p.innerText('#content'),/Converged/)
    await p.click('#close')
   }
   await p.click('#desktopSave')
   const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Excel · .xlsx',exact:true}).click()])
   await dl.saveAs('.checks/samples/'+name+'-'+engine.name()+(web?'-web':'')+'.xlsx')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
