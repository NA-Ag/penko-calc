import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script} from 'node:vm'
const read=f=>readFileSync('dist/'+f,'utf8')
const icon='data:image/svg+xml;base64,'+Buffer.from(read('icon.svg')).toString('base64')
// Only Calc's named imports and declarations are supported here.
function moduleBody(name){
 const names=name==='engine'?['cols']:[]
 const body=read(name+'.js')
  .replace(/^export \{program\} from .*$/m,'')
  .replace(/^import \{([^}]+)\} from '\.\/(\w+)\.js'/gm,'const {$1}=modules.$2')
  .replace(/^export ((?:async )?(?:function\*?|class|const) (\w+))/gm,(_,decl,id)=>{names.push(id);return decl})
  .replace("if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')",'')
  .replace(/new Worker\('\.\/(\w+).js',\{type:'module'\}\)/g,'spawn("$1")')
  .replace('fetch(esPath()).then(r=>r.text())','Promise.resolve(manuals[esPath()])')
  .replace("'icon.svg'",JSON.stringify(icon))
 return 'modules.'+name+'=(()=>{\n'+body+'\nreturn {'+names.join(',')+'}\n})();\n'
}
function bundle(names){
 const s='"use strict";const modules={};\n'+names.map(moduleBody).join('')
 new Script(s)
 return s
}
const sources={worker:bundle(['engine','language','worker']),calculate:bundle(['engine','calculate'])}
const manuals=Object.fromEntries(['guide.txt','guide-es.txt'].map(f=>['./'+f,read(f)]))
const code=('const manuals='+JSON.stringify(manuals)+';\nconst sources='+JSON.stringify(sources)+';\n'+
 'function spawn(k){const u=URL.createObjectURL(new Blob([sources[k]],{type:"text/javascript"}));try{return new Worker(u)}finally{URL.revokeObjectURL(u)}}\n'+
 bundle(['engine','language','business','analysis','insights','review','pivot','charts','workbook','files','importer','library','icons','studio','catalog','private','app'])).replace(/<\/script/gi,'<\\/script').replace(/\r\n?/g,'\n')
new Script(code)
const hash=createHash('sha256').update(code).digest('base64')
const html=read('index.html').replace("default-src 'self'; connect-src 'self'", "default-src 'none'; script-src 'sha256-"+hash+"'; style-src 'unsafe-inline'; worker-src blob:; img-src data:; connect-src 'none'")
 .replace('href="icon.svg"','href="'+icon+'"')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace('<script type="module" src="app.js"></script>',()=>'<script>'+code+'</script>')
 .replace('src="icon.svg"','src="'+icon+'"')
writeFileSync('dist/Penko-Calc.html',html)
