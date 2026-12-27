import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const fixture=Buffer.from(JSON.parse(readFileSync('tests/fixtures.txt','utf8')).advanced,'base64')
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  for(const [locale,width] of [['en-US',1280],['es-MX',360]]){
   const es=locale.startsWith('es')
   const p=await browser.newPage({locale,viewport:{width,height:740}})
   p.setDefaultTimeout(5000)
   await p.context().setOffline(true)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.goto(pathToFileURL('dist/Penko-Calc.html').href)
   await p.setInputFiles('#file',{name:'audit.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:fixture})
   await p.waitForSelector('.compatibility')
   assert.match(await p.innerText('.compatibility'),/C3/)
   await p.click('#close')
   for(const [label,selector] of [
    [es?'editor de formulas':'formula editor','.formulaDraft'],
    [es?'filtro avanzado':'advanced filter','#content .pivotFields'],
    [es?'formato condicional':'conditional formatting','.conditionalStart'],
    [es?'dispersion':'scatter','.chartStart'],
    [es?'proteccion de hoja':'sheet protection','#panel.review']
   ]){
    await p.fill('#address','A1:B2');await p.press('#address','Enter')
    await p.keyboard.press('Control+k')
    await p.fill('#content input',label)
    await p.press('#content input','Enter')
    await p.waitForSelector(selector)
    const box=await p.locator(selector).first().boundingBox()
    assert.ok(box.x>=-1&&box.x+box.width<=width+1&&box.y>=0&&box.y<740,JSON.stringify({label,box}))
    if(await p.locator('dialog').isVisible()){
     assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1),label)
     await p.click('#close')
    }
   }
   assert.deepEqual(errors,[])
   await p.close()
   console.log(engine.name(),locale,width,'passed')
  }
 }finally{await browser.close()}
}
