/** Copies kept in this browser, plus password encryption for them and for .pcalcx files. */
export interface Entry{
 id:string;created:number;name:string;type:string;recovery?:boolean
 text?:string;salt?:Uint8Array<ArrayBuffer>;iv?:Uint8Array<ArrayBuffer>;cipher?:BufferSource
}
const db=new Promise<IDBDatabase>((resolve,reject)=>{
 const request=indexedDB.open('penko-calc-library',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('entries',{keyPath:'id'})
 request.onsuccess=()=>resolve(request.result)
 request.onerror=()=>reject(request.error)
})
db.catch(()=>{})
export async function store(op:'getAll'):Promise<Entry[]>
export async function store(op:'put'|'add',value:Entry):Promise<unknown>
export async function store(op:'delete',value:string):Promise<unknown>
export async function store(op:'getAll'|'put'|'add'|'delete',value?:Entry|string){
 const handle=await db
 return new Promise((resolve,reject)=>{
  const tx=handle.transaction('entries',op==='getAll'?'readonly':'readwrite')
  const entries=tx.objectStore('entries')
  const req:IDBRequest=op==='getAll'?entries.getAll():op==='delete'?entries.delete(value as string):entries[op](value)
  tx.oncomplete=()=>resolve(req.result)
  tx.onabort=tx.onerror=()=>reject(tx.error)
 })
}
async function derive(password:string,salt:Uint8Array<ArrayBuffer>){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function entry(name:string,text:string,type:string,password?:string):Promise<Entry>{
 const row={id:crypto.randomUUID(),created:Date.now(),name,type}
 if(!password)return {...row,text}
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(password,salt),new TextEncoder().encode(text))
 return {...row,salt,iv,cipher}
}
export async function recover(row:Pick<Entry,'text'|'salt'|'iv'|'cipher'>,password:string):Promise<string>{
 if(!row.cipher||!row.salt||!row.iv)return row.text??''
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},await derive(password,row.salt),row.cipher)
 return new TextDecoder().decode(bytes)
}

// Versioned binary envelope. Only the magic, salt and nonce precede the authenticated ciphertext.
const marker=new TextEncoder().encode('PCALC01!')
export async function seal(text:string,password:string){
 if(!password)throw Error('#PASSWORD!')
 const {salt,iv,cipher}=await entry('',text,'book',password)
 const file=new Blob([marker,salt!,iv!,cipher!],{type:'application/octet-stream'})
 if(file.size>16000000)throw Error('#LIMIT!')
 return file
}
export async function unseal(bytes:Uint8Array<ArrayBuffer>,password:string){
 if(!password||bytes.length<52||bytes.length>16000000||marker.some((b,i)=>bytes[i]!==b))throw Error('#FILE!')
 return recover({salt:bytes.slice(8,24),iv:bytes.slice(24,36),cipher:bytes.slice(36)},password)
}
