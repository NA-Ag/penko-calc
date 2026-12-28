import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
fs.mkdirSync('.checks',{recursive:true})
const url=pathToFileURL('dist/Penko-Calc.html').href,password='a long test password'
for(const engine of [chromium,firefox]){
 const b=await engine.launch(),base='.checks/'+engine.name()
 try{
  // Pages stay open until the end: this Firefox build can crash when one closes just before another shows a dialog.
  const errors=[]
  async function open(options={}){
   const p=await b.newPage({offline:true,locale:'en-US',viewport:{width:1366,height:820},...options})
   p.setDefaultTimeout(5000)
   p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
   p.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}})
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await p.addInitScript(()=>{window.print=()=>{}})
   await p.goto(url)
   return p
  }
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
  const jump=async(p,id)=>{await p.fill('#address',id);await p.press('#address','Enter')}
  const set=async(p,id,v)=>{await jump(p,id);await p.fill('#raw',v);await p.press('#raw','Enter')}
  const shows=async(p,id,v)=>{await jump(p,id);await p.waitForSelector('#scroll[aria-label="'+id+' '+v+'"]')}

  // Edit, undo, save and open again.
  const p=await open()
  await set(p,'B2','30');await shows(p,'D7',1506)
  await p.click('#undo');await shows(p,'D7',1398)
  await p.click('#redo');await shows(p,'D7',1506)
  await p.click('#desktopSave')
  const saved=p.waitForEvent('download')
  await click(p,'Penko Calc · .pcalc')
  await (await saved).saveAs(base+'.pcalc')
  if(await p.isVisible('#close'))await p.click('#close')
  p.on('dialog',d=>d.accept())
  const other=await open()
  await other.setInputFiles('#file',base+'.pcalc');await shows(other,'D7',1506)

  // Every tool opens and closes without an error.
  // Inserting and deleting lines changes the sheet, so tests/editing.mjs covers it.
  await jump(p,'A1:D6');await p.keyboard.press('Control+k')
  const tools=(await p.locator('.commandList button').allTextContents()).filter(name=>!name.endsWith('(…)')&&name!=='Open workbook'&&!/^(Insert|Delete) \d/.test(name))
  await p.keyboard.press('Escape')
  assert.ok(tools.length>=40,'tools '+tools.length)
  for(const name of tools){
   await jump(p,'A1:D6')
   await p.keyboard.press('Control+k')
   await p.locator('.commandList').getByRole('button',{name,exact:true}).first().click()
   await p.waitForTimeout(40)
   for(let i=0;i<3&&await p.locator('dialog[open]').count();i++)await p.locator('dialog[open] #close').click()
   assert.equal(await p.locator('dialog[open]').count(),0,name)
  }

  // A panel slides, and keeps its contents until it has closed.
  await p.click('#data');await p.waitForTimeout(400)
  const samples=await p.evaluate(async()=>{
   const panel=document.querySelector('#panel'),slide=document.querySelector('.slide'),widths=[],filled=[]
   document.querySelector('#data').click()
   for(const start=performance.now();performance.now()-start<450;await new Promise(requestAnimationFrame)){widths.push(slide.offsetWidth);if(slide.offsetWidth>5)filled.push(panel.childElementCount)}
   return {widths,filled,hidden:panel.hidden,left:panel.childElementCount}
  })
  assert.ok(samples.widths.some(w=>w>20&&w<220),'the panel should slide: '+samples.widths)
  assert.ok(samples.filled.every(Boolean));assert.ok(samples.hidden);assert.equal(samples.left,0)

  // With reduced motion it opens and closes at once.
  const calm=await open({reducedMotion:'reduce'})
  await calm.click('#data')
  assert.equal(await calm.evaluate(()=>document.querySelector('.slide').offsetWidth),240)
  await calm.click('#data')
  assert.equal(await calm.evaluate(()=>document.querySelector('.slide').offsetWidth),0)

  // Escape, however often it is pressed, never uncovers a locked workspace.
  const secret=await open()
  await set(secret,'F1','confidential')
  await click(secret,'Library');await click(secret,'Private workspace');await click(secret,'Start private workspace')
  await secret.getByLabel('Workspace password',{exact:true}).fill(password)
  await secret.getByLabel('Repeat password').fill(password)
  await click(secret,'Encrypt this document');await click(secret,'Private · Lock')
  await secret.locator('.curtain[open]').waitFor()
  async function locked(when){
   const state=await secret.evaluate(()=>{
    const d=document.querySelector('.curtain'),root=document.querySelector('#root')
    return {modal:!!d?.matches(':modal'),inert:root.inert,visible:[...root.querySelectorAll('*')].filter(el=>getComputedStyle(el).visibility!=='hidden').length,text:document.body.innerText,focus:root.contains(document.activeElement)}
   })
   assert.ok(state.modal&&state.inert&&!state.visible&&!state.focus&&!state.text.includes('confidential'),when+' '+JSON.stringify(state))
  }
  await locked('at first')
  for(let i=0;i<10;i++){await secret.keyboard.press('Escape');if(i%2)await secret.waitForTimeout(30);await locked('after Escape '+(i+1))}
  await secret.evaluate(()=>document.querySelector('.curtain').close());await secret.waitForTimeout(50);await locked('after closing the panel')
  for(const key of ['Control+k','Control+f','Tab','Tab','Tab'])await secret.keyboard.press(key)
  await locked('after shortcuts')
  await secret.getByLabel('Workspace password',{exact:true}).fill('not the password at all')
  await click(secret,'Unlock workspace');await secret.locator('.curtain [role=alert]').waitFor();await locked('after a wrong password')
  await secret.getByLabel('Workspace password',{exact:true}).fill(password)
  await click(secret,'Unlock workspace')
  await secret.locator('.curtain').waitFor({state:'detached'})
  await shows(secret,'F1','confidential')

  assert.deepEqual(errors,[])
  console.log(engine.name()+' passed: files, '+tools.length+' tools, panel motion, private lock')
 }finally{await b.close()}
}
