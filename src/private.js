// Per-document encrypted recovery. No document names or keys in the index.
export function privateWorkspace({app,t,capture,restore,close,started}){
 const encoder=new TextEncoder()
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
 let active=null,busy=false,curtain=false,last=Date.now()
 const context=id=>encoder.encode('penko-private-1/'+app+'/'+id)
 async function keyForPass(password,salt){
  const raw=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 async function access(mode,fn){
  const db=await new Promise((resolve,reject)=>{
   const r=indexedDB.open('private-'+app,1)
   r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'})
   r.onerror=()=>reject(r.error)
   r.onsuccess=()=>resolve(r.result)
  })
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('records',mode)
   tx.onabort=()=>reject(tx.error)
   const result=fn(tx.objectStore('records'),tx)
   tx.oncomplete=()=>resolve(result?.result)
  })}finally{db.close()}
 }
 async function read(id,password,external){
  const row=external||await access('readonly',s=>s.get(id))
  const key=await keyForPass(password,row.salt)
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:context(id)},key,row.cipher)
  return {row,key,text:new TextDecoder().decode(data)}
 }
 async function write(session,copy=false){
  if(busy||!session.key)throw Error()
  busy=true
  try{
   const id=copy?crypto.randomUUID():session.id
   const text=capture(),iv=bytes(12),date=Date.now()
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(id)},session.key,encoder.encode(text))
   if(session!==active)throw Error()
   const record={id,salt:session.salt,iv,cipher,date}
   await access('readwrite',(s,tx)=>{
    if(copy||!session.version)return s.add(record)
    const r=s.get(id)
    r.onsuccess=()=>{
     if(r.result?.date!==session.version||active!==session)return tx.abort()
     s.put(record)
    }
   })
   if(!copy)session.version=date
   return text
  }finally{busy=false}
 }
 const panel=document.createElement('dialog')
 panel.className='privatePanel'
 document.body.append(panel)
 function add(tag,label='',host=panel){
  const n=document.createElement(tag);n.textContent=label;host.append(n);return n
 }
 const badge=add('button','',document.body)
 badge.className='privateBadge';badge.hidden=true
 function reset(){
  if(curtain)throw Error()
  if(active)active.key=null
  active=null;badge.hidden=true
 }
 function mark(failed=false){
  badge.hidden=!active
  badge.textContent=failed?t('Recovery failed · Retry','Falló la recuperación · Reintentar'):t('Private · Lock','Privado · Bloquear')
 }
 function begin(label){
  panel.replaceChildren()
  add('h2',label)
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
 }
 function dismiss(){panel.close();panel.replaceChildren()}
 function issue(){
  let p=panel.querySelector('[role=alert]')
  if(!p){p=add('p');p.role='alert'}
  p.textContent=t('Could not complete. Check the password, file and browser storage.','No se pudo completar. Revisa la contraseña, el archivo y el espacio del navegador.')
 }
 function button(label,fn,host){
  const b=add('button',label,host)
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch{issue()}finally{b.disabled=false}}
  return b
 }
 function cancel(){button(t('Cancel','Cancelar'),dismiss)}
 function pass(label){
  const a=add('input','',add('label',label))
  a.type='password';a.autocomplete='off';a.ariaLabel=label
  return a
 }
 const password=()=>pass(t('Workspace password','Contraseña del espacio'))
 function activate(session){
  active=session;started?.();mark();last=Date.now()
 }
 async function session(key,salt){
  const iv=bytes(12)
  const proof=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes(16))
  return {key,salt,id:crypto.randomUUID(),version:0,iv,proof}
 }
 function create(){
  begin(t('Start private workspace','Iniciar espacio privado'))
  add('p',t('Use at least 12 characters. A lost password cannot be recovered. Existing copies are unchanged.','Usa al menos 12 caracteres. No se puede recuperar la contraseña. Las copias existentes no cambian.'))
  const a=password(),b=pass(t('Repeat password','Repite la contraseña'))
  const go=button(t('Encrypt this document','Cifrar este documento'),async()=>{
   if(a.value!==b.value||a.value.trim().length<12)throw Error()
   const salt=bytes(16),key=await keyForPass(a.value,salt)
   if(!a.isConnected||!panel.open||active)return
   const state=await session(key,salt)
   active=state
   try{await write(state)}catch{if(active===state)reset();throw Error()}
   if(active===state&&!curtain){activate(state);dismiss()}
  })
  go.disabled=true
  a.oninput=b.oninput=()=>go.disabled=a.value.trim().length<12||a.value!==b.value
  cancel()
 }
 function unlock(row,remove){
  begin(remove?t('Delete encrypted copy?','¿Eliminar la copia cifrada?'):t('Open private copy','Abrir copia privada'))
  add('p',new Date(row.date).toLocaleString())
  add('p',remove?t('Only this browser copy is removed. Downloads, other versions and device backups remain.','Solo se elimina esta copia del navegador. Se conservan descargas, otras versiones y respaldos del dispositivo.'):t('This replaces the open document, including unsaved edits. Recovery starts in a new copy.','Esto reemplaza el documento abierto y los cambios sin guardar. La recuperación comienza en una copia nueva.'))
  const a=password()
  button(remove?t('Confirm deletion','Confirmar eliminación'):t('Unlock and replace','Desbloquear y reemplazar'),async()=>{
   const {key,text,row:stored}=await read(row.id,a.value,row.external?row:null)
   if(!a.isConnected||!panel.open||curtain)return
   if(stored.date!==row.date||busy)return issue()
   if(remove){
    await access('readwrite',(s,tx)=>{
     const r=s.get(row.id)
     r.onsuccess=()=>{if(r.result?.date!==stored.date)tx.abort();else s.delete(row.id)}
    })
    return menu()
   }
   await restore(text)
   reset()
   const state=await session(key,stored.salt)
   activate(state)
   dismiss()
   try{await write(state)}catch{if(active===state)mark(true)}
  })
  cancel()
 }
 async function backup(){
  const state=active
  await write(state)
  const r=await access('readonly',s=>s.get(state.id))
  if(state!==active||curtain)return
  const out=new Blob([new TextEncoder().encode(r.id),r.salt,r.iv,r.cipher])
  const a=document.createElement('a')
  a.download='Penko-'+app+'.pprivate'
  a.href=URL.createObjectURL(out);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 async function importBackup(file){
  if(!file||file.size<80||file.size>200000000)throw Error()
  const data=new Uint8Array(await file.arrayBuffer())
  if(!panel.open||curtain)return
  const id=new TextDecoder().decode(data.subarray(0,36))
  if(!/^[0-9a-f-]{36}$/.test(id))throw Error()
  unlock({id,external:true,date:file.lastModified,salt:data.slice(36,52),iv:data.slice(52,64),cipher:data.subarray(64)},false)
 }
 function warn(action){
  if(!active)return action()
  if(curtain)return
  begin(t('Allow this output?','¿Permitir esta copia?'))
  add('p',t('This output may be unencrypted. Anyone with access could read it.','Esta copia puede quedar sin cifrar. Cualquier persona con acceso podría leerla.'))
  cancel();button(t('Continue with output','Continuar con la copia'),()=>{dismiss();action()})
 }
 async function menu(){
  if(curtain)return
  close()
  begin(t('Private workspace','Espacio privado'))
  add('p',t('Encrypted browser recovery every 60 seconds while editing. Screen locks after 5 idle minutes. Locking hides the editor but open content can remain in memory. Close the tab when finished.','Recuperación cifrada en el navegador cada 60 segundos al editar. La pantalla se bloquea tras 5 minutos de inactividad. El contenido abierto puede quedar en memoria. Cierra la pestaña al terminar.'))
  add('p',t('Dates and sizes remain visible. Exports and ordinary saves may be readable. Clearing site data can erase all recovery copies. Keep a separate backup.','Las fechas y tamaños siguen visibles. Las exportaciones y copias normales pueden ser legibles. Borrar los datos del sitio puede eliminar la recuperación. Conserva un respaldo aparte.'))
  if(active){
   button(t('Encrypted backup','Respaldo cifrado'),backup)
   button(t('Lock now','Bloquear ahora'),lock)
   button(t('Save encrypted snapshot','Guardar instantánea cifrada'),async()=>{await write(active,true);menu()})
  }else button(t('Start private workspace','Iniciar espacio privado'),create)
  cancel()
  const file=add('input','',add('label',t('Open encrypted backup','Abrir respaldo cifrado')))
  file.type='file';file.accept='.pprivate'
  file.onchange=()=>importBackup(file.files[0]).catch(issue)
  const list=add('section')
  try{
   const rows=[]
   await access('readonly',s=>{
    const req=s.openCursor()
    req.onsuccess=()=>{
     const cursor=req.result
     if(!cursor)return
     const {id,date,cipher}=cursor.value
     rows.push({id,date,size:cipher?.byteLength||0})
     cursor.continue()
    }
   })
   for(const r of rows.sort((a,b)=>b.date-a.date)){
    const line=add('div','',list)
    add('strong',new Date(r.date).toLocaleString()+' · '+Math.ceil(r.size/1024)+' KiB',line)
    if(r.id===active?.id){add('span',t('Current recovery','Recuperación actual'),line);continue}
    button(t('Open private copy','Abrir copia privada'),()=>unlock(r,false),line)
    button(t('Delete copy','Eliminar copia'),()=>unlock(r,true),line)
   }
  }catch{if(list.isConnected)issue()}
 }
 async function lock(){
  const state=active
  if(!state||curtain)return
  curtain=true
  panel.classList.add('curtain')
  begin(t('Workspace locked','Espacio bloqueado'))
  const msg=add('p',t('Saving…','Guardando…'))
  document.dispatchEvent(new Event('penko-private-lock'))
  try{
   while(busy)await new Promise(r=>setTimeout(r,50))
   await write(state)
   state.key=null
   msg.textContent=t('Recovery saved','Recuperación guardada')
  }catch{
   msg.textContent=t('Recovery failed. Unlock before closing.','Falló la recuperación. Desbloquea antes de cerrar.')
  }
  state.key=null
  const a=password()
  const go=button(t('Unlock workspace','Desbloquear espacio'),async()=>{
   const key=await keyForPass(a.value,state.salt)
   await crypto.subtle.decrypt({name:'AES-GCM',iv:state.iv},key,state.proof)
   if(active!==state)return issue()
   state.key=key;last=Date.now();curtain=false
   panel.classList.remove('curtain');dismiss();document.dispatchEvent(new Event('penko-private-unlock'))
  })
  a.onkeydown=e=>{if(e.key==='Enter')go.click()}
  a.focus()
 }
 badge.onclick=lock
 panel.oncancel=e=>{if(curtain)e.preventDefault();else panel.replaceChildren()}
 panel.onkeydown=e=>e.stopPropagation()
 for(const event of ['keydown','pointerdown','input','wheel','drop','paste'])window.addEventListener(event,e=>{
  if(!active)return
  if(!curtain&&Date.now()-last>=300000){lock();e.preventDefault();e.stopImmediatePropagation();return}
  if(curtain&&(event==='drop'||!panel.contains(e.target))){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.isTrusted&&!curtain)last=Date.now()
 },true)
 setInterval(()=>{
  if(active&&!curtain&&Date.now()-last>=300000)lock()
 },5000)
 let previous=0
 setInterval(async()=>{
  const s=active
  if(!s||curtain||busy||previous>=last||panel.open)return
  const time=last
  try{await write(s);previous=time;if(active===s)mark()}catch{if(active===s)mark(true)}
 },60000)
 function entry(host){
  return button(t('Private workspace','Espacio privado'),menu,host)
 }
 return {entry,reset,warn,enabled:()=>!!active}
}
