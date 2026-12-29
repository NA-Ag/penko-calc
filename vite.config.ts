import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import {build,type Plugin,type Rollup} from 'vite'
import {defineConfig} from 'vitest/config'
import {introStyle,website} from './website'

const local=(name:string)=>path.resolve(import.meta.dirname,name)
const read=(name:string)=>fs.readFileSync(local(name),'utf8')
const guides={'guide.txt':'docs/Penko-Script.md','guide-es.txt':'docs/Penko-Script-es.md'}
const iconData=()=>'data:image/svg+xml;base64,'+Buffer.from(read('src/icon.svg')).toString('base64')
const core=['analysis','business','catalog','charts','engine','files','insights','language','library','pivot','review','workbook']

function page(policy:string,head:string,script:string){
 return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="'+policy+'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">\n<title>Penko Calc</title>'+head+'</head>\n<body spellcheck="false" translate="no"><div id="root"></div>'+script+'</body></html>\n'
}
const chunks=(output:Rollup.RollupOutput['output'])=>output.filter((f):f is Rollup.OutputChunk=>f.type==='chunk')
const styles=(output:Rollup.RollupOutput['output'])=>output.filter((f):f is Rollup.OutputAsset=>f.type==='asset'&&f.fileName.endsWith('.css')).map(f=>String(f.source)).join('')

/** How the app starts its workers and reads its manuals: 'dev' server, 'website' or 'portable' single file. */
function runtime(kind:'dev'|'website'|'portable'):Plugin{
 return {
  name:'penko-runtime',
  resolveId:name=>name==='virtual:runtime'?'\0runtime':null,
  async load(name){
   if(name!=='\0runtime')return null
   if(kind==='dev')return `import calculate from '/src/calculate.ts?worker'
import worker from '/src/worker.ts?worker'
export const icon='/src/icon.svg',website=false
export const spawn=name=>name==='worker'?new worker():new calculate()
export const manual=name=>fetch('/'+name).then(r=>r.text())`
   if(kind==='website')return `export const icon='icon.svg',website=true
export const spawn=name=>new Worker('./'+name+'.js',{type:'module'})
export const manual=name=>fetch('./'+name).then(r=>r.text())`
   const sources=Object.fromEntries(await Promise.all(['calculate','worker'].map(async name=>[name,(await bundle('src/'+name+'.ts')).code])))
   const manuals=Object.fromEntries(Object.entries(guides).map(([name,file])=>[name,read(file)]))
   return `export const icon=${JSON.stringify(iconData())},website=false
const sources=${JSON.stringify(sources)},manuals=${JSON.stringify(manuals)}
export function spawn(name){
 const url=URL.createObjectURL(new Blob([sources[name]],{type:'text/javascript'}))
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
export const manual=name=>Promise.resolve(manuals[name])`
  },
  configureServer(server){
   server.middlewares.use((request,response,next)=>{
    const guide=Object.entries(guides).find(([name])=>request.url==='/'+name)
    if(guide)response.end(read(guide[1]));else next()
   })
  }
 }
}
/** Builds one script with everything it imports inside. */
async function bundle(input:string,plugins:Plugin[]=[]){
 const {output}=await build({configFile:false,root:import.meta.dirname,logLevel:'warn',plugins:[react(),...plugins],
  define:{'process.env.NODE_ENV':'"production"'},
  build:{write:false,rollupOptions:{input:local(input),output:{format:'iife'}}}}) as Rollup.RollupOutput
 return {code:chunks(output)[0].code,css:styles(output)}
}
/** Adds the pages, manuals and offline copy to the website, and the single file that opens from disk. */
function distribution():Plugin{
 return {
  name:'penko-distribution',apply:'build',enforce:'post',
  async generateBundle(_,output){
   const files=new Map<string,string>()
   const css=styles(Object.values(output) as Rollup.RollupOutput['output'])
   for(const [name,file] of Object.entries(output))if(file.type==='asset')delete output[name];else files.set(name,file.code)
   files.set('style.css',css+introStyle);files.set('icon.svg',read('src/icon.svg'))
   for(const [name,file] of Object.entries(guides))files.set(name,read(file))
   files.set('index.html',website(page("default-src 'self'; connect-src 'self'",'<link rel="icon" href="icon.svg"><link rel="stylesheet" href="style.css">','<script type="module" src="app.js"></script>'),false))

   const single=await bundle('src/main.tsx',[runtime('portable')])
   // The hash in the policy covers the script exactly as the browser reads it.
   const code=single.code.replace(/<\/(script)/gi,'<\\/$1').replace(/<!--/g,'<\\!--').replace(/\r\n?/g,'\n')
   const digest=createHash('sha256').update(code).digest('base64')
   const portable=page("default-src 'none'; script-src 'sha256-"+digest+"'; style-src 'unsafe-inline'; worker-src blob:; img-src data:; connect-src 'none'",'<link rel="icon" href="'+iconData()+'"><style>'+single.css+'</style>','<script>'+code+'</script>')

   const names=[...files.keys()].sort(),hash=createHash('sha256')
   for(const name of names)hash.update(name+'\0'+files.get(name)+'\0')
   hash.update(portable)
   const worker=`const version='calc-${hash.digest('hex').slice(0,14)}'
const files=${JSON.stringify(['./','./Penko-Calc.html',...names.map(name=>'./'+name)])}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('calc-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.open(version).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}`
   const emit=(fileName:string,source:string)=>this.emitFile({type:'asset',fileName,source})
   for(const name of names)if(!output[name])emit(name,files.get(name)!)
   emit('Penko-Calc.html',portable);emit('sw.js',worker)
  }
 }
}
/** Gives each part of the interface the file name it has always had. */
function chunkName(id:string){
 const part=/\/src\/core\/(\w+)\.ts$/.exec(id)?.[1]
 if(part&&core.includes(part))return part
 if(id.includes('/src/private/'))return 'private'
 if(id.endsWith('/src/studio.tsx'))return 'studio'
 if(id.endsWith('/src/importer.tsx'))return 'importer'
 if(id.includes('/node_modules/')||id.includes('\0')||/\/src\/(icons\.tsx|language\.ts|components\/ui\.tsx|calc\/state\.ts)$/.test(id))return 'icons'
}
export default defineConfig(({command})=>({
 plugins:[react(),runtime(command==='build'?'website':'dev'),distribution()],
 build:{
  cssCodeSplit:false,modulePreload:false,
  rollupOptions:{
   preserveEntrySignatures:'allow-extension',
   input:{app:local('src/main.tsx'),worker:local('src/worker.ts'),calculate:local('src/calculate.ts'),...Object.fromEntries(core.map(name=>[name,local('src/core/'+name+'.ts')]))},
   output:{minifyInternalExports:false,entryFileNames:'[name].js',chunkFileNames:'[name].js',manualChunks:chunkName}
  }
 },
 server:{port:3111},
 test:{include:['tests/**/*.test.ts']}
}))
