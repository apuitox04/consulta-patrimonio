import {listProjects,getProject,notesFor,importNotes,saveNote,importFiles,storeProject,localSource,linkedSource} from './projects.js';
import {webModel} from './material.js';
import {SurveyScene} from './scene.js';
const el=id=>document.getElementById(id);
let scene,active,shared,currentView=-1,build=0,picture=0,photoURL=null,showing=false;
function status(msg){el('notice').textContent=msg;el('notice').hidden=!msg}
function errorText(e){return e.name==='QuotaExceededError'?'El navegador no tiene espacio para guardar este proyecto.':e.message||'No se pudo completar la operación.'}
function clearPhoto(){picture++;showing=false;el('image').removeAttribute('src');el('reference').hidden=true;el('photo').textContent='Ver fotografía';el('photo').setAttribute('aria-pressed','false');if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null}
async function showPhoto(){
  if(showing){clearPhoto();return}const sample=active?.manifest.views[currentView];if(!sample?.photo)return;
  const id=++picture;showing=true;el('photo').setAttribute('aria-pressed','true');el('photo').textContent='Cerrar fotografía';
  try{const bytes=await active.read(sample.photo);if(id!==picture)return;
    photoURL=URL.createObjectURL(new Blob([bytes]));el('image').src=photoURL;await el('image').decode();if(id!==picture)return;
    el('image').alt=sample.caption;el('caption').textContent=sample.caption;el('origin').textContent=sample.source||'';el('reference').hidden=false;
  }catch(e){if(id===picture){clearPhoto();status('No se pudo abrir la fotografía.')}}}
function selectView(i){
  clearPhoto();status('');currentView=i;el('station').value=String(i);
  const view=active.manifest.views[i];if(view)scene.pose(view);else scene.home();
  el('photo').hidden=!view?.photo;el('motion').hidden=scene.mode!=='eye';
}
async function openProject(source,newRecord=null){
  const id=++build;status('Abriendo el modelo…');
  let model;
  try{
    if(!scene)scene=new SurveyScene(el('canvas'));
    const raw=await source.read(source.manifest.model);
    source.fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
    const binary=webModel(raw,source.manifest.presentation);
    model=await scene.decode(binary);
    if(id!==build){scene.dispose(model);return}
    if(newRecord)await storeProject(newRecord);
    if(id!==build){scene.dispose(model);return}
    active=source;scene.install(model);el("downloadModel").hidden=!source.manifest.presentation?.length;el('name').textContent=source.manifest.name;el('station').replaceChildren(new Option('Vista general','-1'));
    source.manifest.views.forEach((v,i)=>el('station').add(new Option(v.name,String(i))));
    el('toolbar').hidden=false;el('notes').disabled=false;el('station').disabled=!source.manifest.views.length;
    selectView(-1);el('catalog').close();document.body.dataset.ready='true';
  }catch(e){if(model&&model!==scene?.root)scene.dispose(model);if(id===build){status(active?'':errorText(e));throw e}}
}
function button(parent,text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b}
async function projects(message=''){
  if(!el('catalog').open)el('catalog').showModal();el('catalogMsg').textContent=message;const list=el('items');list.replaceChildren();
  const choose=async make=>{try{await openProject(await make())}catch(e){el('catalogMsg').textContent=errorText(e)}};
  if(shared)button(list,shared.manifest.name,()=>choose(()=>shared));
  try{for(const item of await listProjects())button(list,item.name,()=>choose(async()=>localSource(await getProject(item.id))))}catch{el('catalogMsg').textContent='El almacenamiento local no está disponible.'}
}
async function handleFiles(event,folder){
  const input=event.target,files=[...input.files];input.value='';if(!files.length)return;
  try{const record=await importFiles(files,folder);await openProject(localSource(record),record)}catch(e){el('catalogMsg').textContent=errorText(e)}
}
el('projects').onclick=()=>projects();el('import').onclick=()=>el('fileInput').click();el('folder').onclick=()=>el('dirInput').click();
el('fileInput').onchange=e=>handleFiles(e,false);el('dirInput').onchange=e=>handleFiles(e,true);
el('downloadModel').onclick=async()=>{
  const source=active,b=el('downloadModel');b.disabled=true;
  try{const bytes=webModel(await source.read(source.manifest.model),source.manifest.presentation);
    const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));const a=document.createElement('a');a.href=url;a.download='Modelo_de_presentacion.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
  catch(e){el('catalogMsg').textContent=errorText(e)}finally{b.disabled=false}
};
el('photo').onclick=showPhoto;el('station').onchange=e=>selectView(+e.target.value);el('home').onclick=()=>selectView(-1);
el('forward').onclick=()=>scene.step(1);el('back').onclick=()=>scene.step(-1);
document.addEventListener('keydown',e=>{if(scene?.mode!=='eye'||document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(document.activeElement.tagName))return;if(['ArrowUp','ArrowDown','w','s'].includes(e.key)){e.preventDefault();scene.step(['ArrowUp','w'].includes(e.key)?1:-1)}});
async function listNotes(){
  const list=el('entries');list.replaceChildren();const records=await notesFor(active.id);
  for(const n of records.sort((a,b)=>a.time.localeCompare(b.time)))button(list,n.text,async()=>{el('notebook').close();selectView(n.view);scene.pose(n.camera);el('motion').hidden=scene.mode!=='eye';if(n.photo)await showPhoto()});
  el('export').disabled=!records.length;
}
el('notes').onclick=async()=>{el('noteStatus').textContent='';el('notebook').showModal();try{await listNotes()}catch(e){el('noteStatus').textContent=errorText(e)}};
el('saveNote').onclick=async()=>{const text=el('note').value.trim();if(!text){el('note').focus();return}el('saveNote').disabled=true;
  try{await saveNote({id:crypto.randomUUID(),project:active.id,time:new Date().toISOString(),text,view:currentView,station:el('station').selectedOptions[0].text,camera:scene.snapshot(),photo:showing});
    el('note').value='';await listNotes();el('noteStatus').textContent='Observación guardada en este navegador.'}
  catch(e){el('noteStatus').textContent=errorText(e)}finally{el('saveNote').disabled=false}};
el('export').onclick=async()=>{const records=await notesFor(active.id);const data={version:1,project:active.manifest.name,modelSha256:active.fingerprint,observations:records};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='observaciones.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
el('loadNotes').onclick=()=>el('noteFile').click();
el('noteFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const total=await importNotes(active.id,JSON.parse(await f.text()),active.fingerprint,active.manifest);await listNotes();el('noteStatus').textContent='Observaciones incorporadas: '+total}
  catch(err){el('noteStatus').textContent=errorText(err)}};
async function start(){
  if(location.hash.length>1){try{shared=await linkedSource(location.hash.slice(1),new URLSearchParams(location.search).get('p')||'torre');await openProject(shared);return}catch{status('');await projects('No se pudo abrir el enlace compartido. Comprueba que lo copiaste completo.');return}}
  status('');await projects();
}
start();
