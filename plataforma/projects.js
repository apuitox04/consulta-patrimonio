const db = new Promise((resolve,reject)=>{
  const req=indexedDB.open('cuaderno-levantamientos',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'}).createIndex('name','name');req.result.createObjectStore('notes',{keyPath:'id'}).createIndex('project','project')};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});
async function query(table,action,write=false){
  const tx=(await db).transaction(table,write?'readwrite':'readonly');
  return new Promise((resolve,reject)=>{const req=action(tx.objectStore(table));tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||req.error);tx.onerror=()=>reject(tx.error||req.error)});
}
export async function listProjects(){
  const tx=(await db).transaction('projects'),items=[];const cursor=tx.objectStore('projects').index('name').openKeyCursor();
  return new Promise((resolve,reject)=>{cursor.onsuccess=()=>{const c=cursor.result;if(!c){resolve(items);return}items.push({id:c.primaryKey,name:c.key});c.continue()};cursor.onerror=()=>reject(cursor.error)});
}
export const getProject=id=>query('projects',s=>s.get(id));
export const notesFor=id=>query('notes',s=>s.index('project').getAll(id));
export async function importNotes(project,payload,fingerprint,manifest){
  if(payload.version!==1||payload.modelSha256!==fingerprint||!Array.isArray(payload.observations))throw Error('El cuaderno debe corresponder al mismo archivo GLB.');
  const seen=new Set((await notesFor(project)).map(n=>n.origin||n.id)),fresh=[];
  for(const row of payload.observations){
    const cam=row.camera,id=row.origin||row.id;
    if(typeof id!=='string'||id.length>200||typeof row.text!=='string'||!row.text.trim()||row.text.length>3000||typeof row.time!=='string'||!Number.isFinite(Date.parse(row.time))||!cam||!vec(cam.eye)||!vec(cam.target)||cam.eye.every((v,i)=>v===cam.target[i])||!Number.isFinite(cam.fov)||cam.fov<10||cam.fov>135||!['eye','orbit'].includes(cam.mode))throw Error('El cuaderno contiene una observación no válida.');
    if(seen.has(id))continue;seen.add(id);
    const view=manifest.views.findIndex(v=>v.name===row.station);
    fresh.push({id:project+':'+id,origin:id,project,text:row.text,time:row.time,view,station:row.station,camera:cam,solo:row.solo===true,hiddenSystems:Array.isArray(row.hiddenSystems)?row.hiddenSystems.filter(n=>typeof n==="string"):[],floor:manifest.tour?.levels?.some(l=>l.code===row.floor)?row.floor:"",element:typeof row.element==="string"?row.element:null,cut:Number.isFinite(row.cut)&&row.cut>=0&&row.cut<=100?row.cut:null,cutAxis:['x','y','z'].includes(row.cutAxis)?row.cutAxis:'z',cutFlip:row.cutFlip===true,anchor:vec(row.anchor)?row.anchor:null,theme:typeof row.theme==='string'&&/^[a-z_]{1,40}$/.test(row.theme)?row.theme:'',photo:view>=0&&!!row.photo});
  }
  if(fresh.length){const tx=(await db).transaction('notes','readwrite');
    await new Promise((resolve,reject)=>{for(const n of fresh)tx.objectStore('notes').put(n);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)})}
  return fresh.length;
}
export const saveNote=n=>query('notes',s=>s.add(n),true);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function check(manifest){
  if(manifest.version!==1||typeof manifest.name!=='string'||!manifest.name.trim()||typeof manifest.model!=='string')throw Error('El proyecto requiere versión 1, nombre y modelo.');
  if(!Array.isArray(manifest.views))throw Error('Falta la lista de vistas.');
  for(const v of manifest.views){
    if(typeof v.name!=='string'||!v.name.trim()||!vec(v.eye)||!vec(v.target)||v.eye.every((x,i)=>x===v.target[i]))throw Error('Una vista tiene nombre o coordenadas incorrectos.');
    if(v.fov!==undefined&&!(Number.isFinite(v.fov)&&v.fov>=10&&v.fov<=135))throw Error('Campo visual fuera del intervalo 10–135 grados.');
    if(v.note!==undefined&&typeof v.note!=='string')throw Error('La nota de una vista debe ser un texto.');
    if(v.photo!==undefined&&(typeof v.photo!=='string'||typeof v.caption!=='string'))throw Error('Cada fotografía requiere una ruta y un pie.');
  }
  if(manifest.documents!==undefined && (!Array.isArray(manifest.documents)||manifest.documents.some(d=>!d || typeof d.title!=='string'|| typeof d.file!=='string')))throw Error('Revisa los documentos del proyecto.');
  const brand=manifest.brand;
  if(brand!==undefined&&(!brand||typeof brand!=='object'||[brand.name,brand.logo].some(x=>x!==undefined&&typeof x!=='string')))throw Error('Revisa la marca del proyecto.');
  if(manifest.summary!==undefined&&typeof manifest.summary!=='string')throw Error('El resumen del proyecto debe ser un texto.');
  const tour=manifest.tour;
  if(tour && [tour.levels,tour.featured].some(rows=>rows!==undefined && (!Array.isArray(rows)||rows.some(r=>!r||typeof r.code!=='string'||typeof r.title!=='string'))))throw Error('Revisa las plantas y los elementos del recorrido.');
  return manifest;
}
export async function importFiles(input,folder){
  const files=new Map();
  for(const f of input){const path=folder?f.webkitRelativePath.split('/').slice(1).join('/'):f.name;files.set(path,f)}
  let manifest;
  if(folder){if(!files.has('proyecto.json'))throw Error('Selecciona la carpeta que contiene proyecto.json.');manifest=check(JSON.parse(await files.get('proyecto.json').text()))}
  else {const file=input[0];manifest={version:1,name:file.name.replace(/\.glb$/i,''),model:file.name,views:[]}}
  const needed=[manifest.model,...manifest.views.map(v=>v.photo).filter(Boolean),...(manifest.documents||[]).map(d=>d.file)];
  if(manifest.survey)needed.push(manifest.survey.file);
  if(manifest.brand?.logo)needed.push(manifest.brand.logo);
  for(const p of needed)if(!files.has(p))throw Error('Falta el archivo '+p);
  const model=files.get(manifest.model);const header=new DataView(await model.slice(0,12).arrayBuffer());
  if(header.byteLength<12||header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||header.getUint32(8,true)!==model.size)throw Error('Se requiere un GLB 2.0 íntegro.');
  const id=crypto.randomUUID();const record={id,name:manifest.name,manifest,files:Object.fromEntries(needed.map(k=>[k,files.get(k)]))};
  return record;
}
export const storeProject=record=>query('projects',s=>s.add(record),true);
export function localSource(record){return {id:record.id,manifest:record.manifest,read:async name=>record.files[name].arrayBuffer()}}
// Encrypted case files are kept in Cache Storage so that a later visit does not download them again.
// The project sheet always comes from the network when there is one. For the rest, a stored copy is served
// at once and checked against the server in the background; a copy that no longer matches is dropped.
async function stored(path,fresh){
  let cache=null;try{cache=await caches.open('casos-v1')}catch{/* no storage: plain download */}
  if(!cache)return fetch(path);
  const hit=await cache.match(path);
  if(hit&&!fresh){
    fetch(path,{method:'HEAD',cache:'no-cache'}).then(head=>{
      // Servers may mark the same file with a weak or a compression-specific tag; the date decides when both give one.
      const tag=r=>r.headers.get('last-modified')||(r.headers.get('etag')||'').replace(/^W\//,'').replace(/-gzip/,''),same=!tag(head)||!tag(hit)||tag(head)===tag(hit);
      if(head.ok&&!same)cache.delete(path);
    }).catch(()=>{});
    return hit;
  }
  try{const response=await fetch(path);if(response.ok)cache.put(path,response.clone()).catch(()=>{});return response}
  catch(e){if(hit)return hit;throw e}
}
// Total is only trusted when the body arrives unencoded; otherwise only the received size is reported.
async function download(response,progress){
  if(!progress||!response.body)return new Uint8Array(await response.arrayBuffer());
  const total=response.headers.get('content-encoding')?0:Number(response.headers.get('content-length'))||0;
  const reader=response.body.getReader(),parts=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);size+=value.length;progress(size,total)}
  const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length}
  return bytes;
}
export async function linkedSource(token,project){
  if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(project))throw Error('Código de proyecto no válido.');
  let aliases={};
  if(!/^[A-Za-z0-9_-]{22}$/.test(token))throw Error('El enlace no contiene una clave válida.');
  const raw=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'=='),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  async function read(name,progress){
    if(!/^[a-z0-9_-]+$/.test(name))throw Error('Referencia no válida');
    const shared=Object.hasOwn(aliases,name);
    if(shared&&!/^[a-z0-9_-]+$/.test(aliases[name]))throw Error('Referencia de archivo no válida.');
    const path=shared?'../datos/'+aliases[name]+'.bin':'./casos/'+project+'/'+name+'.bin';
    const response=await stored(path,name==='ficha');if(!response.ok)throw Error('Falta un archivo del proyecto.');
    const bytes=await download(response,progress);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(shared?aliases[name]:name)},key,bytes.slice(12));
    return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const manifest=check(JSON.parse(new TextDecoder().decode(await read('ficha'))));aliases=manifest.sharedAssets||{};return {id:'compartido-'+project+'-'+manifest.id,manifest,read};
}
