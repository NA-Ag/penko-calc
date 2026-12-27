import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const types={txt:'text/plain',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json',ttf:'font/ttf'}
createServer(async(req,res)=>{
 const name=req.url.split('?')[0].slice(1)||'index.html'
 const mime=types[name.split('.').at(-1)]
 if(!mime||!/^[-a-zA-Z0-9.]+$/.test(name))return res.writeHead(404).end()
 try{const file=await readFile((['office.html','fixtures.txt'].includes(name)?'tests/':'dist/')+name);res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache'});res.end(file)}
 catch{res.writeHead(404).end()}
}).listen(5221,'127.0.0.1')
