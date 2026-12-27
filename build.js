import {cpSync,writeFileSync,readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=readdirSync('src'),hash=createHash('sha256')
hash.update(readFileSync('portable.js'))
const guides=['','-es'].map(suffix=>['guide'+suffix+'.txt',readFileSync('docs/Penko-Script'+suffix+'.md')])
for(const f of files){
 hash.update(readFileSync('src/'+f))
}
cpSync('src','dist',{recursive:true})
for(const [name,body] of guides){hash.update(body);files.push(name);writeFileSync('dist/'+name,body)}
writeFileSync('dist/sw.js',`const version='calc-${hash.digest('hex').slice(0,14)}'
const files=${JSON.stringify(['./','./Penko-Calc.html',...files.map(f=>'./'+f)])}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('calc-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.open(version).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}`)
await import('./portable.js')
