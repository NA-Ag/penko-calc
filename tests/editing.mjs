import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
// Everyday spreadsheet actions with the mouse, the keyboard and the clipboard.
const url=pathToFileURL('dist/Penko-Calc.html').href,only=process.argv[2]
for(const engine of [chromium,firefox]){
 if(only&&engine.name()!==only)continue
 const b=await engine.launch(),p=await b.newPage({locale:'en-US',viewport:{width:1366,height:820}}),errors=[]
 try{
  p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.click('#new');await p.waitForTimeout(150)
  if(await p.locator('dialog[open]').count())await p.locator('dialog[open] button.primary').last().click()
  const jump=async id=>{await p.fill('#address',id);await p.press('#address','Enter')}
  const set=async(id,v)=>{await jump(id);await p.fill('#raw',v);await p.press('#raw','Enter')}
  const raw=async(id,v)=>{await jump(id);assert.equal(await p.inputValue('#raw'),v,id)}
  const shows=async(id,v)=>{await jump(id);assert.equal(await p.getAttribute('#scroll','aria-label'),id+' '+v)}
  const at=async v=>assert.equal(await p.inputValue('#address'),v)
  const box=await p.locator('#scroll').boundingBox(),cell=(c,r)=>[box.x+56+120*c-60,box.y+30+29*r-14]
  const paste=async text=>{
   await p.evaluate(text=>{const area=document.createElement('textarea');area.id='clip';area.value=text;document.body.append(area);area.focus();area.select()},text)
   await p.keyboard.press('Control+c');await p.evaluate(()=>{document.querySelector('#clip').remove();document.querySelector('#scroll').focus()});await p.keyboard.press('Control+v');await p.waitForTimeout(80)
  }
  const tool=async name=>{await p.keyboard.press('Control+k');await p.keyboard.type(name);await p.keyboard.press('Enter')}

  await jump('A1');await paste('Item\tPrice\tShare\nPens\t$1,200.50\t50%\nInk\t$99.50\t25%\n')
  await shows('B2','1200.5');await raw('C2','50%');assert.equal(await p.locator('dialog[open]').count(),0)
  await set('E1','=SUM(B:B)');await set('B4','100');await shows('E1','1400')
  await set('E1','=SUM(B2:B4)');await jump('A2');await tool('Insert row above')
  await raw('E1','=SUM(B3:B5)');await shows('E1','1400');await shows('A3','Pens')
  await p.keyboard.press('Control+z');await raw('E1','=SUM(B2:B4)')
  await jump('A1');await tool('Delete column');await raw('D1','=SUM(A2:A4)')
  await p.click('#undo');await raw('E1','=SUM(B2:B4)')

  await set('F1','=B2*2');await jump('F1');await p.keyboard.press('Control+c');await jump('F2:F3');await p.keyboard.press('Control+v')
  await raw('F3','=B4*2');await shows('F2','199')
  await set('G1','=B3');await jump('B3');await p.keyboard.press('Control+x');await jump('H9');await p.keyboard.press('Control+v')
  await raw('G1','=H9');await shows('B3','');await shows('H9','99.5')

  await jump('F5');await p.keyboard.type('=sum(');await p.mouse.move(...cell(2,2));await p.mouse.down();await p.mouse.move(...cell(2,4),{steps:4});await p.mouse.up()
  assert.equal(await p.inputValue('#edit'),'=sum(B2:B4');await p.keyboard.type(')');await p.keyboard.press('Enter');await shows('F5','1300.5')
  await jump('F6');await p.keyboard.type('=B2');await p.keyboard.press('F4');await p.keyboard.press('Enter');await raw('F6','=$B$2')
  await jump('F7');await p.keyboard.type('=averagei');await p.keyboard.press('Tab');assert.equal(await p.inputValue('#edit'),'=AVERAGEIF(')
  await p.keyboard.press('Escape');await raw('F7','')

  await set('D11','1');await set('D12','2');await jump('A1');await jump('D11:D12')
  await p.mouse.move(box.x+56+480-3,box.y+30+29*12-3);await p.mouse.down();await p.mouse.move(...cell(4,15),{steps:5});await p.mouse.up();await shows('D15','5')

  // Typing brings the cell back into view and keeps every letter.
  await jump('A3');await p.mouse.move(...cell(3,5));await p.mouse.wheel(0,4000);await p.waitForTimeout(250)
  await p.keyboard.type('hello there',{delay:15});await p.keyboard.press('Enter');await raw('A3','hello there')

  await set('L1','x');await set('L2','y');await jump('L1');await p.keyboard.press('Control+ArrowDown');await at('L2')
  await p.keyboard.press('Control+Home');await at('A1')
  await p.mouse.click(box.x+56+180,box.y+10);assert.match(await p.textContent('#stats'),/n 2/)
  await set('M1','=TODAY()');const today=await p.evaluate(()=>{const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5+25569});await shows('M1',String(today))
  assert.deepEqual(errors,[]);console.log('ok',engine.name())
 }finally{await b.close()}
}
