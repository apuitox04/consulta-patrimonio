import {SystemLayers,systemOf} from './systems.js?mesa=11';
import {projectGuide} from './guide.js?mesa=11';
import {listProjects,getProject,notesFor,importNotes,saveNote,importFiles,storeProject,localSource,linkedSource} from './projects.js?mesa=11';
import {webModel} from './material.js?mesa=11';
import {SurveyScene} from './scene.js?mesa=11';
import {comparison} from './compare.js?mesa=11';
import {Elements} from './elements.js?mesa=11';
import {encodeReview,decodeReview} from './review.js?mesa=11';
const el=id=>document.getElementById(id);
// Vista sencilla (?modo=sencillo): la misma consulta sin identificadores ni herramientas de análisis, para quien no es técnico.
const plain=new URLSearchParams(location.search).get('modo')==='sencillo';document.body.classList.toggle('plain',plain);
el('modeSwitch').textContent=plain?'Cambiar a la vista técnica':'Cambiar a la vista sencilla';
el('modeSwitch').onclick=()=>{const url=new URL(location.href);if(plain)url.searchParams.delete('modo');else url.searchParams.set('modo','sencillo');location.href=url.href};
el('moreTools').onclick=()=>{const open=el('cameraTools').classList.toggle('open');el('moreTools').setAttribute('aria-expanded',String(open))};
const compareFrames=comparison(document.querySelector('main'),el('modelSlot'),el('photoSlot'),el('canvas'),el('image'));
let scene,active,shared,currentView=-1,build=0,picture=0,photoURL=null,showing=false;
function status(msg,ratio){
  el('notice').textContent=msg;el('notice').hidden=!msg||!el('welcome').hidden;el('welcomeStatus').textContent=msg;
  if(ratio!=null){const done=Math.round(100*Math.min(1,ratio));el('welcomeBar').style.width=done+'%';el('welcomeProgress').setAttribute('aria-valuenow',done)}
}
// Marca del proyecto: nombre y logotipo opcionales declarados en proyecto.json.
let brandURL=null,brandOf=null,welcomeURL=null;
async function applyBrand(source){
  if(brandOf===source)return;
  brandOf=source;
  document.title='GROUNDSTATE · '+source.manifest.name;
  const brand=source.manifest.brand||{};
  const projectName=typeof brand.name==='string'?brand.name.trim():'';
  const projectBrand=el('projectBrand'),logo=el('brandLogo');
  el('projectBrandName').textContent=projectName;
  projectBrand.hidden=!projectName;
  logo.hidden=true;logo.removeAttribute('src');
  if(brandURL){URL.revokeObjectURL(brandURL);brandURL=null}
  if(typeof brand.logo!=='string')return;
  try{
    const bytes=await source.read(brand.logo);if(brandOf!==source)return;
    brandURL=URL.createObjectURL(new Blob([bytes]));
    logo.src=brandURL;logo.alt=projectName?'':'Marca del proyecto';
    logo.hidden=false;projectBrand.hidden=false;
  }catch{/* La marca del proyecto puede mostrarse con su nombre. */}
}
function fact(count,label){const li=document.createElement('li'),b=document.createElement('b');b.textContent=count;li.append(b,label);el('welcomeFacts').append(li)}
// Portada que presenta el proyecto mientras se descarga el modelo.
function welcome(source){
  const m=source.manifest,cover=m.views.find(v=>v.name===m.tour?.cover&&v.photo);
  applyBrand(source);el('welcomeName').textContent=m.name;el('welcomeLead').textContent=typeof m.summary==='string'?m.summary:'';
  el('welcomeFacts').replaceChildren();
  if(m.views.length)fact(m.views.length,m.views.length===1?'estación de visita':'estaciones de visita');
  if(m.documents?.length)fact(m.documents.length,m.documents.length===1?'documento':'documentos');
  if(m.survey)fact('+',m.survey.title||'Nube de puntos');
  el('welcomeActions').hidden=true;el('welcomeProgress').hidden=false;el('welcomeBar').style.width='0';el('enterTour').hidden=!m.views.length;
  document.querySelector('.welcomeCard').classList.toggle('picture',!!cover);el('welcome').hidden=false;el('notice').hidden=true;
  if(cover)source.read(cover.photo).then(bytes=>{if(el('welcome').hidden)return;
    welcomeURL=URL.createObjectURL(new Blob([bytes]));el('welcomeImg').src=welcomeURL;el('welcomeImg').alt=cover.caption;el('welcomeImg').hidden=false}).catch(()=>{});
}
function closeWelcome(){
  el('welcome').hidden=true;el('notice').hidden=!el('notice').textContent;el('welcomeImg').hidden=true;el('welcomeImg').removeAttribute('src');
  if(welcomeURL){URL.revokeObjectURL(welcomeURL);welcomeURL=null}
}
el('enterModel').onclick=closeWelcome;el('enterTour').onclick=()=>{closeWelcome();selectView(0)};
const isMaluendaLink=()=> (new URLSearchParams(location.search).get('p')||'torre')==='torre';
el('siteMap').onclick=()=>{
  const key=location.hash.slice(1).split('~')[0];
  if(!isMaluendaLink()||!/^[A-Za-z0-9_-]{22}$/.test(key))return;
  const destination=new URL('../emplazamiento/',location.href);
  destination.hash=key;
  location.assign(destination);
};
function errorText(e){return e.name==='QuotaExceededError'?'El navegador no tiene espacio para guardar este proyecto.':e.message||'No se pudo completar la operación.'}
function clearPhoto(){compareFrames(false);picture++;showing=false;el('image').removeAttribute('src');el('reference').hidden=true;el('photo').textContent='Ver fotografía';el('photo').setAttribute('aria-pressed','false');if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null}
async function showPhoto(){
  if(showing){clearPhoto();return}const sample=active?.manifest.views[currentView];if(!sample?.photo)return;
  const id=++picture;showing=true;el('photo').setAttribute('aria-pressed','true');el('photo').textContent='Cerrar fotografía';
  try{const bytes=await active.read(sample.photo);if(id!==picture)return;
    photoURL=URL.createObjectURL(new Blob([bytes]));el('image').src=photoURL;await el('image').decode();if(id!==picture)return;
    el('image').alt=sample.caption;el('caption').textContent=sample.caption;el('origin').textContent=sample.source||'';el('reference').hidden=false;compareFrames(true);
  }catch(e){if(id===picture){clearPhoto();status('No se pudo abrir la fotografía.')}}}
let elements=null,solo=false;
// Etiquetas de las condiciones documentales que el modelo declara por atributo.
const conditions={REGULARIZADO:'Regularizada',MIXTO:'Mixta',ADOPTADO:'Adoptada',NO_ACREDITADO:'Sin acreditación métrica',OBSERVADA_EN_EVIDENCIA_ESPECIFICA_REFERENCIADA:'Observada en evidencia referenciada',REFERENCIADA_EN_FUENTE:'Referenciada en la fuente',NO_DETERMINADA:'No determinada'};
let floorCode='';
const conditionName=code=>conditions[code]||(code?String(code).replace(/_/g,' ').toLowerCase():'Sin condición registrada');
function chip(code){const s=document.createElement('span');s.className='cond';s.textContent=conditionName(code);return s}
// Condiciones documentales con la paleta Okabe-Ito; el resto de propiedades, con una paleta cualitativa de doce colores.
const palette={REGULARIZADO:'#009e73',MIXTO:'#e69f00',ADOPTADO:'#56b4e9',NO_ACREDITADO:'#8a949c',OBSERVADA_EN_EVIDENCIA_ESPECIFICA_REFERENCIADA:'#009e73',REFERENCIADA_EN_FUENTE:'#56b4e9',NO_DETERMINADA:'#8a949c','':'#5d666e'};
const paired=['#1f78b4','#ff7f00','#33a02c','#e31a1c','#6a3d9a','#a6cee3','#ffff99','#b2df8a','#fb9a99','#cab2d6','#fdbf6f','#b15928'];
const declared=key=>item=>item?.record.fields?.[key]?.condition||'';
const themes={visible_presence:{get:declared('visible_presence'),backing:true},position:{get:declared('position'),backing:true},shape:{get:declared('shape'),backing:true},thickness:{get:declared('thickness'),backing:true},
  level:{get:item=>item?.level||''},ifc:{get:item=>item?.type||''},system:{get:item=>item?systemOf(item):''}};
let themeGet=null,themeHidden=new Set(),hiddenItems=new Set();
// Colorea el modelo por una propiedad; cada fila de la leyenda oculta o muestra las piezas de ese valor.
function paint(attribute){
  const option=[...el('theme').options].find(o=>o.value&&o.value===attribute),theme=option&&themes[attribute],colors=new Map();
  el('theme').value=theme?attribute:'';themeGet=theme?theme.get:null;themeHidden=new Set();
  const box=el('legend');box.hidden=!theme;box.replaceChildren();
  if(theme){
    const counts=new Map();for(const item of elements.items.values()){const code=theme.get(item);counts.set(code,(counts.get(code)||0)+1)}
    const title=document.createElement('strong');title.textContent=(theme.backing?'Respaldo · ':'')+option.text;box.append(title);
    [...counts].sort((a,b)=>b[1]-a[1]).forEach(([code,count],k)=>{
      colors.set(code,theme.backing?palette[code]||palette['']:code&&paired[k]||palette['']);
      const row=document.createElement('button'),mark=document.createElement('i'),total=document.createElement('small');
      mark.style.background=colors.get(code);total.textContent=count;row.append(mark,theme.backing?conditionName(code):code||'Sin dato',total);row.setAttribute('aria-pressed','true');
      row.title='Mostrar u ocultar estas piezas';row.onclick=()=>{const shown=themeHidden.delete(code);if(!shown)themeHidden.add(code);row.setAttribute('aria-pressed',String(shown));updateVisibility()};
      box.append(row);
    });
  }
  elements.paint(theme?item=>colors.get(theme.get(item))||palette['']:null);updateVisibility();
}
el('theme').onchange=()=>paint(el('theme').value);
let measuring=false,measured=[],measureMode='distance';
const metres=v=>v.toLocaleString('es',{minimumFractionDigits:2,maximumFractionDigits:2})+' m';
const measureLimit={distance:2,angle:3,area:Infinity};
function showMeasure(){
  const points=measured.map(m=>m.point),n=points.length,parts=el('measureParts'),value=el('measureValue');
  el('measureBar').hidden=!measuring;el('measure').setAttribute('aria-pressed',String(measuring));if(measuring&&pinning)setPinning(false);quietPins();scene.measure(measuring?points:null,measureMode==='area');
  for(const b of el('measureModes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===measureMode));
  const ends=el('measureEnds');ends.replaceChildren();parts.textContent='';el('measureClear').disabled=!n;
  if(measureMode==='distance'){
    if(n<2)value.textContent=n?'Marca el segundo punto':'Marca dos puntos del modelo';
    else{const [a,b]=points;value.textContent=metres(a.distanceTo(b));parts.textContent='Horizontal '+metres(Math.hypot(b.x-a.x,b.z-a.z))+' · Desnivel '+metres(Math.abs(b.y-a.y))}
  }else if(measureMode==='angle'){
    if(n<3)value.textContent=['Marca un extremo, el vértice y el otro extremo','Marca el vértice del ángulo','Marca el otro extremo'][n];
    else{const u=points[0].clone().sub(points[1]),v=points[2].clone().sub(points[1]);
      value.textContent=(u.angleTo(v)*180/Math.PI).toLocaleString('es',{minimumFractionDigits:1,maximumFractionDigits:1})+'°';parts.textContent='Lados '+metres(u.length())+' y '+metres(v.length())}
  }else{
    if(n<3)value.textContent=n?'Marca al menos tres vértices ('+n+')':'Marca los vértices del contorno';
    else{
      // Área del contorno proyectado sobre su plano medio (fórmula de Newell) y perímetro del contorno cerrado.
      const sum=points[0].clone().set(0,0,0);let edge=0;
      points.forEach((q,k)=>{const next=points[(k+1)%n];sum.add(q.clone().cross(next));edge+=q.distanceTo(next)});
      value.textContent=(sum.length()/2).toLocaleString('es',{minimumFractionDigits:2,maximumFractionDigits:2})+' m²';parts.textContent='Perímetro '+metres(edge)+' · '+n+' vértices';
    }
  }
  for(const m of measureMode==='area'?[]:measured){
    const row=document.createElement('span');row.textContent=([m.item?.title,m.item?.code].filter(Boolean).join(' · ')||'Punto del modelo')+(m.snapped?' · vértice':'');
    const code=m.item?.record.fields?.position?.condition;if(code)row.append(chip(code));ends.append(row);
  }
}
for(const b of el('measureModes').children)b.onclick=()=>{measureMode=b.dataset.mode;measured=[];showMeasure()};
function endMeasure(){measuring=false;measured=[];showMeasure()}
el('measure').onclick=()=>{measuring=!measuring;measured=[];showMeasure()};
el('measureClear').onclick=()=>{measured=[];showMeasure()};el('measureEnd').onclick=endMeasure;
function applyCut(){
  scene.cut(+el('depth').value,el('cutAxis').value,el('cutFlip').checked);
  el('viewStatus').textContent=el('cutAxis').value==='y'?'Sección horizontal':'Sección vertical';
}
el('cutAxis').onchange=applyCut;el('cutFlip').onchange=applyCut;
el('snapshot').onclick=async()=>{
  try{
    const url=URL.createObjectURL(await scene.capture()),a=document.createElement('a');
    a.href=url;a.download=(active.manifest.name+' - '+el('viewStatus').textContent).replace(/[^\p{L}\p{N} ._-]+/gu,' ').replace(/\s+/g,' ').trim()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){status(errorText(e))}
};
const layers = new SystemLayers(el('layerList'), el('allSystems'), () => {
  const item = elements?.selected;
  if (item && layers.hidden.has(systemOf(item))) markElement(null);
  else updateVisibility();
});
function updateVisibility() {
  const visible = new Set();
  for (const mesh of elements.meshes) {
    const item = elements.owners.get(mesh);
    const enabled = !layers.hidden.has(systemOf(item)) && (!solo || elements.selected === item) && !(themeGet && themeHidden.has(themeGet(item))) && !hiddenItems.has(item);
    mesh.layers.mask = enabled ? elements.initialLayers.get(mesh) : 0;
    if(enabled && item) visible.add(item.id);
  }
  el('visibleCount').textContent = visible.size + ' / ' + elements.items.size + ' elementos activos';
  el('showAll').hidden = !hiddenItems.size; el('showAll').textContent = hiddenItems.size === 1 ? 'Mostrar 1 pieza oculta' : 'Mostrar ' + hiddenItems.size + ' piezas ocultas';
  scene.render();
}
function panel(open) {
  document.body.classList.toggle('panel-open',open);
  document.body.classList.toggle('panel-closed',!open);
  el('reopen').setAttribute('aria-expanded',String(open));
}
el('collapsePanel').onclick=()=>panel(false);
el('reopen').onclick=()=>panel(true);
el('zoomIn').onclick=()=>scene.zoomBy(0.8);
el('zoomOut').onclick=()=>scene.zoomBy(1.25);
// Proyecciones paralelas: planta y cuatro alzados alineados con los paramentos del modelo.
function tagProjection(){el('projectionTag').hidden=!scene.flat}
function project(kind){
  closeMenus();if(currentView>=0)selectView(-1);
  if(kind==='persp')scene.home();else scene.project(kind==='top'?'top':Number(kind));
  el('motion').hidden=true;tagProjection();
}
const menus=[['views','viewMenu'],['light','lightMenu']];
function closeMenus(){for(const [b,m] of menus){el(m).hidden=true;el(b).setAttribute('aria-expanded','false')}}
for(const [b,m] of menus)el(b).onclick=()=>{
  const menu=el(m),open=menu.hidden;closeMenus();if(!open)return;
  menu.hidden=false;el(b).setAttribute('aria-expanded','true');menu.style.top=el('cameraTools').offsetTop+el(b).offsetTop-el('cameraTools').scrollTop+'px';menu.querySelector('button,input').focus();
};
for(const b of el('viewMenu').children)b.onclick=()=>project(b.dataset.view);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#viewMenu,#views,#lightMenu,#light'))closeMenus()});
const relight=()=>scene.light(+el('lightTurn').value,+el('lightPower').value);
el('lightTurn').oninput=relight;el('lightPower').oninput=relight;el('lightReset').onclick=()=>{el('lightTurn').value=129;el('lightPower').value=2;relight()};
el('ghost').onclick=()=>{const on=el('ghost').getAttribute('aria-pressed')!=='true';el('ghost').setAttribute('aria-pressed',String(on));elements.ghost(on);scene.render()};
if(!document.documentElement.requestFullscreen)el('fullscreen').hidden=true;
el('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{})};
el('helpBtn').onclick=()=>el('help').showModal();
document.addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.metaKey||e.altKey||!el('welcome').hidden||el('cameraTools').hidden||document.querySelector('dialog:modal')||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))return;
  const key=e.key.toLowerCase(),id={m:'measure',a:'pin',g:'grid',x:'ghost',f:'home',c:'snapshot',r:'spin','?':'helpBtn'}[key];
  if(id){e.preventDefault();el(id).click()}else if(key==='p'){e.preventDefault();project('top')}else if(key==='h'){e.preventDefault();clean(!document.body.classList.contains('clean'))}
});
el('grid').onclick=()=>{
  const visible=scene.toggleGrid();
  el('grid').setAttribute('aria-pressed',String(visible));
};
const guide=projectGuide({
  section(inside) {
    if(inside){el('depth').value=active.manifest.tour?.sectionDepth??70;el('cutAxis').value='z';el('cutFlip').checked=false}
    selectView(inside?-2:-1);
  },
  floor: selectFloor,
  inspect(code) {
    const item=[...elements.items.values()].find(i=>i.code===code);
    if(item){markElement(item.id);el('properties').click()}
  }
});
function selectFloor(code){
  selectView(-2);
  const item=[...elements.items.values()].find(i=>i.code===code);
  if(!code || !item)return;
  scene.floor(item.node);
  floorCode=code;el('cutBar').hidden=true;guide.setMode(true,code);el('viewStatus').textContent='Planta · '+el('floor').selectedOptions[0].textContent;
}
function markElement(id,isolate=false){
  if(!elements)return;solo=!!(isolate&&elements.items.has(id));elements.mark(id);if(elements.selected)hiddenItems.delete(elements.selected);
  if(elements.selected && layers.hidden.has(systemOf(elements.selected))){
    layers.restore([...layers.hidden].filter(name=>name!==systemOf(elements.selected)));
  }
  if(el('detail').open)el('detail').close();
  updateVisibility();
  const item=elements.selected;el('picked').hidden=!item;el('isolate').textContent=solo?'Ver todo':'Aislar';
  if(item)el('properties').textContent=[item.title,item.code].filter(Boolean).join(' · ');
  scene.render();
}
function bindSelection(){
  const canvas=scene.renderer.domElement;let start=null,moved=false;
  canvas.addEventListener('pointerdown',e=>{if(!e.isPrimary){moved=true;return}start=[e.clientX,e.clientY];moved=false});
  canvas.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)moved=true});
  canvas.addEventListener('pointercancel',()=>{start=null});
  // Con ratón, el nombre de la pieza bajo el cursor; con doble pulsación, el punto pasa a ser el centro del giro.
  let hovering=false;const tip=el('hoverTip'),hide=()=>{tip.hidden=true;canvas.style.cursor=''};
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons||hovering)return;hovering=true;
    requestAnimationFrame(()=>{hovering=false;
      const hit=elements?.pick(e);if(!hit){hide();return}
      canvas.style.cursor=measuring||pinning?'crosshair':'pointer';tip.textContent=[hit.item?.title,hit.item?.code].filter(Boolean).join(' · ')||'Modelo';
      const frame=el('model').getBoundingClientRect();tip.style.transform='translate('+Math.round(e.clientX-frame.left+14)+'px,'+Math.round(e.clientY-frame.top+16)+'px)';tip.hidden=false;
    });
  });
  canvas.addEventListener('pointerleave',hide);canvas.addEventListener('pointerdown',()=>{hide();dismissHint()});
  canvas.addEventListener('dblclick',e=>{if(measuring||pinning)return;const hit=elements?.pick(e);if(hit)scene.focus(hit.point)});
  canvas.addEventListener('pointerup',e=>{if(!e.isPrimary||!start||moved)return;start=null;
    if(pinning){const hit=elements?.pick(e,true);if(hit){pendingAnchor=hit;setPinning(false);openNotes()}return}
    if(measuring){const hit=elements?.pick(e,true);if(hit){if(measured.length>=measureLimit[measureMode])measured=[];measured.push(hit);showMeasure()}return}
    const hit=elements?.hit(e);if(hit){markElement(hit.id,solo);el('properties').click()}else if(elements?.selected&&!solo)markElement(null)
  });
}
function search(){
  const list=el('results');list.replaceChildren();const matches=elements.find(el('term').value);
  el('matches').textContent=matches.length>60?'Mostrando 60 de '+matches.length+' piezas. Escribe para acotar.':matches.length+' piezas';
  for(const item of matches.slice(0,60))button(list,[item.title,item.code,item.level].filter(Boolean).join(' · '),()=>{
    el('lookup').close();selectView(-1);markElement(item.id,true);scene.frame(item.node);
  });
}
el('searchBtn').onclick=()=>{el('lookup').showModal();el('term').value='';search();el('term').focus()};
el('term').oninput=search;el('unpick').onclick=()=>{if(solo)selectView(-1);else markElement(null)};
el('properties').onclick=()=>{const item=elements.selected;if(!item)return;
  el('partTitle').textContent=item.title;const panel=el('partFields');panel.replaceChildren();
  function field(k,v){if(!v)return;const p=document.createElement('p'),b=document.createElement('b');b.textContent=k;p.append(b,document.createTextNode(v));panel.append(p);return b}
  field('Identificación',[item.code,plain?'':item.type,item.level].filter(Boolean).join(' · '));if(!plain)field('Identificador IFC',item.node.userData.guid);
  const f=item.record.fields||{};
  for(const [key,label] of [['visible_presence','Presencia visible'],['position','Posición'],['shape','Forma'],['thickness','Espesor']]){
    const data=f[key],title=field(label,data?.statement);if(!title)continue;
    if(data.condition)title.append(chip(data.condition));
    const zones=(Array.isArray(data.zones)?data.zones:[]).filter(z=>z&&typeof z.statement==='string');if(!zones.length)continue;
    const list=document.createElement('ul');list.className='zones';panel.append(list);
    for(const z of zones){const li=document.createElement('li'),name=document.createElement('b');name.textContent=z.zone||'Zona';if(z.condition)name.append(chip(z.condition));li.append(name,document.createTextNode(z.statement));list.append(li)}
  }
  if(!plain)field('Registros de origen',(item.record.fuentes||[]).filter(x=>typeof x==='string').join(', '));
  if(!panel.children.length)field('Propiedades','El modelo no trae propiedades registradas para esta pieza.');
  guide.evidence(item);el('fitPart').textContent=solo?'Ver edificio completo':'Aislar y acercar';el('detail').show();
};
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||document.querySelector('dialog:modal'))return;if(document.body.classList.contains('clean'))clean(false);else if(!el('viewMenu').hidden||!el('lightMenu').hidden)closeMenus();else if(el('detail').open)el('detail').close();else if(pinning)setPinning(false);else if(measuring)endMeasure()});
el('fitPart').onclick=()=>{const item=elements.selected;el('detail').close();if(solo){selectView(-1);return}selectView(-1);markElement(item.id,true);scene.frame(item.node)};
el('annotate').onclick=()=>openNotes();
el('isolate').onclick=()=>{const item=elements.selected;if(!item)return;if(el('detail').open)el('detail').close();if(solo){selectView(-1);return}selectView(-1);markElement(item.id,true);scene.frame(item.node)};
// Pista de uso la primera vez que se abre un modelo en este navegador.
function dismissHint(){if(el('hint').hidden)return;el('hint').hidden=true;try{localStorage.setItem('consulta-pista','1')}catch{/* sin almacenamiento, la pista vuelve a mostrarse */}}
el('hintClose').onclick=dismissHint;
// Devuelve la escena a su estado inicial: vista general, materiales del modelo, todo visible y luz por defecto.
el('resetAll').onclick=()=>{
  if(measuring)endMeasure();setPinning(false);tour(false);scene.spin(false);hiddenItems=new Set();layers.restore([]);
  el('ghost').setAttribute('aria-pressed','false');elements.ghost(false);el('lightTurn').value=129;el('lightPower').value=2;scene.light(129,2);
  if(el('grid').getAttribute('aria-pressed')==='true')el('grid').click();
  selectView(-1);paint('');
};
el('hidePart').onclick=()=>{const item=elements.selected;if(!item)return;if(solo)selectView(-1);hiddenItems.add(item);markElement(null)};
el('showAll').onclick=()=>{hiddenItems=new Set();updateVisibility()};
// Anotaciones ancladas: observaciones con un punto del modelo, señaladas con un marcador numerado.
const pinLayer=document.createElement('div');pinLayer.id='pins';el('canvas').append(pinLayer);
let pinning=false,pendingAnchor=null,pins=[],linkedPin=null;
const isPoint=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
// Mientras se mide o se anota, los marcadores no reciben pulsaciones: en pantallas táctiles atraerían los toques cercanos.
const quietPins=()=>pinLayer.classList.toggle('quiet',pinning||measuring);
function setPinning(on){pinning=on;el('pin').setAttribute('aria-pressed',String(on));el('pinHint').hidden=!on;if(on&&measuring)endMeasure();quietPins()}
el('pin').onclick=()=>setPinning(!pinning);el('pinCancel').onclick=()=>setPinning(false);
function placePins(){
  for(const pin of pins){const at=scene.screen(pin.point);pin.node.hidden=!at.visible;if(at.visible)pin.node.style.transform='translate('+Math.round(at.x)+'px,'+Math.round(at.y)+'px)'}
}
async function refreshPins(){
  const project=active,records=(await notesFor(project.id)).filter(n=>isPoint(n.anchor)).sort((a,b)=>a.time.localeCompare(b.time));if(project!==active)return;
  const entries=records.map((note,k)=>({note,label:String(k+1),title:'Anotación '+(k+1)}));
  if(linkedPin&&!records.some(n=>n.text===linkedPin.text&&n.anchor.every((v,k)=>v===linkedPin.anchor[k])))entries.push({note:linkedPin,label:'•',title:'Observación compartida'});
  pinLayer.replaceChildren();
  pins=entries.map(({note,label,title})=>{
    const node=document.createElement('button');node.className='pin';node.textContent=label;node.title=title+': '+note.text;node.setAttribute('aria-label',title);
    node.onclick=async()=>{await restore(note);el('receivedTitle').textContent=title;el('receivedText').textContent=note.text;el('received').hidden=false};
    pinLayer.append(node);return {node,point:new window.THREE.Vector3().fromArray(note.anchor)};
  });
  if(scene)scene.render();
}
el('depth').oninput=applyCut;
el('dismissReview').onclick=()=>{el('received').hidden=true};
function presentLink(n){
  const state={version:1,model:active.fingerprint,station:n.station||'',text:n.text,camera:n.camera,photo:!!n.photo,element:n.element||null,anchor:isPoint(n.anchor)?n.anchor:null,cut:n.cut??null,cutAxis:n.cutAxis||'z',cutFlip:!!n.cutFlip,theme:n.theme||'',floor:n.floor||'',solo:!!n.solo,hiddenSystems:n.hiddenSystems||[]};
  const url=new URL(location.href);url.hash=location.hash.slice(1).split('~')[0]+'~'+encodeReview(state);
  el('reviewUrl').value=url.href;el('copyStatus').textContent='Quien reciba el enlace podrá abrir el proyecto en este encuadre.';el('share').showModal();el('reviewUrl').select();
}
el('shareView').onclick=()=>presentLink({text:'',station:active.manifest.views[currentView]?.name||'',camera:scene.snapshot(),photo:showing,element:elements.selected?.id,cut:scene.cutValue,cutAxis:scene.cutAxis,cutFlip:scene.cutFlip,theme:el('theme').value,floor:floorCode,solo,hiddenSystems:[...layers.hidden]});
el('copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(el('reviewUrl').value);el('copyStatus').textContent='Enlace copiado.'}catch{el('reviewUrl').focus();el('reviewUrl').select();el('copyStatus').textContent='Copia el enlace seleccionado.'}};
async function restore(n){
  const i=n.cut!=null?-2:active.manifest.views.findIndex(v=>v.name===n.station);selectView(i);
  if(n.floor)selectFloor(n.floor);
  else if(n.cut!=null){el('depth').value=n.cut;el('cutAxis').value=['x','y','z'].includes(n.cutAxis)?n.cutAxis:'z';el('cutFlip').checked=n.cutFlip===true;applyCut()}
  paint(typeof n.theme==='string'?n.theme:'');layers.restore(n.hiddenSystems);markElement(n.element,!!n.solo);scene.pose(n.camera);tagProjection();el('motion').hidden=scene.mode!=='eye';if(n.photo&&i>=0)await showPhoto();
}

function selectView(i,auto=false){
  if(!auto&&touring)tour(false);
  floorCode='';el('projectionTag').hidden=true;{const note=active.manifest.views[i]?.note;el('stationNote').textContent=note||'';el('stationNote').hidden=!note}guide.setMode(i===-2);clearPhoto();status('');el('received').hidden=true;markElement(null);el('cutBar').hidden=i!==-2;scene.cut(i===-2?Number(el('depth').value):null,el('cutAxis').value,el('cutFlip').checked);currentView=i;el('station').value=String(i);
  const view=active.manifest.views[i];if(view)scene.glide(view);else if(i===-1 && active.manifest.tour?.openingView && active.manifest.views.some(v=>v.name===active.manifest.tour.openingView))scene.pose(active.manifest.views.find(v=>v.name===active.manifest.tour.openingView));else scene.home();
  const total=active.manifest.views.length;el('route').hidden=!total||i===-2;el('tourStart').hidden=i>=0;
  for(const id of ['prevStation','routeStep','nextStation'])el(id).hidden=i<0;
  el('routeStep').textContent=(i+1)+' / '+total;el('prevStation').disabled=i<=0;el('nextStation').disabled=i>=total-1;
  el('viewStatus').textContent=view?'Estación '+(i+1)+' de '+total+' · '+view.name:(i===-2?(el('cutAxis').value==='y'?'Sección horizontal':'Sección vertical'):'Modelo BIM · Vista general');el('photo').hidden=!view?.photo;el('motion').hidden=scene.mode!=='eye';
}
async function openProject(source,newRecord=null){
  const id=++build;status('Abriendo el modelo…');
  let model;
  try{
    if(!scene){scene=new SurveyScene(el('canvas'));scene.onRender=placePins;scene.onSpinEnd=()=>el('spin').setAttribute('aria-pressed','false');bindSelection()}
    status('Descargando geometría y texturas…');
    const raw=await source.read(source.manifest.model,(got,total)=>{if(id===build)status('Descargando geometría y texturas… '+(total?Math.min(100,Math.round(100*got/total))+' %':(got/1048576).toFixed(1)+' MB'),total?got/total:null)});
    source.fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
    const binary=webModel(raw,source.manifest.presentation);
    status('Preparando la escena 3D…');model=await scene.decode(binary);
    if(id!==build){scene.dispose(model);return}
    if(newRecord)await storeProject(newRecord);
    if(id!==build){scene.dispose(model);return}
    elements?.dispose();measuring=false;measured=[];el('measureBar').hidden=true;el('measure').setAttribute('aria-pressed','false');el('ghost').setAttribute('aria-pressed','false');el('theme').value='';el('legend').hidden=true;el('fallback').hidden=true;el('canvas').hidden=false;active=source;scene.install(model);elements=new Elements(model,scene);layers.populate(elements.items.values());hiddenItems=new Set();themeGet=null;themeHidden=new Set();el('backing').hidden=!elements.items.size;el('themeBacking').disabled=![...elements.items.values()].some(i=>Object.values(i.record.fields||{}).some(f=>f?.condition));el('lightTurn').value=129;el('lightPower').value=2;scene.light(129,2);panel(!matchMedia('(max-width:760px)').matches);el('cameraTools').hidden=false;el('grid').setAttribute('aria-pressed','false');el("downloadModel").hidden=!source.manifest.presentation?.length;el('name').textContent=source.manifest.name;applyBrand(source);el('station').replaceChildren(new Option('Vista general','-1'));
    source.manifest.views.forEach((v,i)=>el('station').add(new Option(v.name,String(i))));
    el('toolbar').hidden=false;el('notes').disabled=false;el('inventory').disabled=false;el('resetAll').disabled=false;{let seen=false;try{seen=!!localStorage.getItem('consulta-pista')}catch{}el('hint').hidden=seen}tour(false);el('station').disabled=false;el('station').add(new Option('Sección','-2'));
    linkedPin=null;setPinning(false);guide.install(source,true);el('shareView').hidden=source!==shared;el('siteMap').hidden=source!==shared||!isMaluendaLink();selectView(-1);refreshPins().catch(()=>{});el('catalog').close();document.body.dataset.ready='true';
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
function expandPhoto(){if(!photoURL)return;el('largeTitle').textContent=active.manifest.views[currentView]?.name||'Fotografía de campo';el('largeCaption').textContent=el('origin').textContent;el('largeImage').src=photoURL;el('largeImage').alt=el('image').alt;el('fullPhoto').showModal()}
el('image').onclick=expandPhoto;el('image').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expandPhoto()}};
el('photo').onclick=showPhoto;el('station').onchange=e=>selectView(+e.target.value);el('home').onclick=()=>selectView(-1);
el('tourStart').onclick=()=>selectView(0);el('prevStation').onclick=()=>selectView(currentView-1);el('nextStation').onclick=()=>selectView(currentView+1);
// Recorrido automático: avanza una estación cada pocos segundos y se detiene en la última o al intervenir.
let touring=null;
function tour(on){
  clearInterval(touring);touring=null;el('tourPlay').setAttribute('aria-pressed',String(on));if(!on)return;
  if(currentView>=active.manifest.views.length-1)selectView(0,true);
  touring=setInterval(()=>{if(currentView>=active.manifest.views.length-1||document.querySelector('dialog:modal')){tour(false);return}selectView(currentView+1,true)},7000);
}
el('tourPlay').onclick=()=>tour(!touring);
// Giro automático y modo sin interfaz, para presentar el modelo.
el('spin').onclick=()=>{const on=el('spin').getAttribute('aria-pressed')!=='true';if(on&&currentView>=0)selectView(-1);el('spin').setAttribute('aria-pressed',String(on));scene.spin(on)};
function clean(on){document.body.classList.toggle('clean',on);el('cleanExit').hidden=!on;if(on)closeMenus()}
el('clean').onclick=()=>clean(true);el('cleanExit').onclick=()=>clean(false);
// Inventario de piezas con sus condiciones documentales, separado por punto y coma para hojas de cálculo en español.
el('inventory').onclick=()=>{
  const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"',state=(item,key)=>{const code=item.record.fields?.[key]?.condition;return code?conditionName(code):''};
  const rows=[['Código','Nombre','Nivel','Clase IFC','Sistema','GUID IFC','Presencia visible','Posición','Forma','Espesor','Registros de origen']];
  for(const item of elements.items.values())rows.push([item.code,item.title,item.level,item.type,systemOf(item),item.node.userData.guid,state(item,'visible_presence'),state(item,'position'),state(item,'shape'),state(item,'thickness'),(item.record.fuentes||[]).join(', ')]);
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download='inventario.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
el('forward').onclick=()=>scene.step(1);el('back').onclick=()=>scene.step(-1);
document.addEventListener('keydown',e=>{if(scene?.mode!=='eye'||document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(document.activeElement.tagName))return;if(['ArrowUp','ArrowDown','w','s'].includes(e.key)){e.preventDefault();scene.step(['ArrowUp','w'].includes(e.key)?1:-1)}
  else if(['ArrowLeft','ArrowRight'].includes(e.key)&&currentView>=0){const next=currentView+(e.key==='ArrowRight'?1:-1);if(active.manifest.views[next]){e.preventDefault();selectView(next)}}});
async function listNotes(){
  const list=el('entries');list.replaceChildren();const records=await notesFor(active.id);
  let pinned=0;
  for(const n of records.sort((a,b)=>a.time.localeCompare(b.time))){
    const row=document.createElement('div');row.className='noteRow';list.append(row);
    button(row,(isPoint(n.anchor)?'['+(++pinned)+'] ':'')+n.text,async()=>{el('notebook').close();await restore(n)}).className='noteText';
    if(active===shared)button(row,'Compartir',()=>presentLink(n)).className='shareLink';
  }
  el('export').disabled=!records.length;
}
async function openNotes(){
  const at=pendingAnchor?.item;el('noteStatus').textContent='';
  el('noteSubject').textContent=pendingAnchor?'Punto sobre: '+([at?.title,at?.code].filter(Boolean).join(' · ')||'el modelo'):elements.selected?'Pieza: '+el('properties').textContent:'Vista: '+el('station').selectedOptions[0].text;
  el('notebook').showModal();try{await listNotes()}catch(e){el('noteStatus').textContent=errorText(e)}
}
el('notes').onclick=()=>{pendingAnchor=null;openNotes()};el('notebook').addEventListener('close',()=>{pendingAnchor=null});
el('saveNote').onclick=async()=>{const text=el('note').value.trim();if(!text){el('note').focus();return}el('saveNote').disabled=true;
  try{await saveNote({id:crypto.randomUUID(),project:active.id,time:new Date().toISOString(),text,view:currentView,station:el('station').selectedOptions[0].text,camera:scene.snapshot(),element:pendingAnchor?.item?.id||elements.selected?.id||null,anchor:pendingAnchor?pendingAnchor.point.toArray():null,solo,hiddenSystems:[...layers.hidden],floor:floorCode,cut:scene.cutValue,cutAxis:scene.cutAxis,cutFlip:scene.cutFlip,theme:el('theme').value,photo:showing});
    el('note').value='';pendingAnchor=null;await listNotes();await refreshPins();el('noteStatus').textContent='Observación guardada en este navegador.'}
  catch(e){el('noteStatus').textContent=errorText(e)}finally{el('saveNote').disabled=false}};
el('export').onclick=async()=>{const records=await notesFor(active.id);const data={version:1,project:active.manifest.name,modelSha256:active.fingerprint,observations:records};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='observaciones.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
el('loadNotes').onclick=()=>el('noteFile').click();
// Informe imprimible: una imagen de la vista guardada por cada observación.
el('reportBtn').onclick=async()=>{
  const records=(await notesFor(active.id)).sort((a,b)=>a.time.localeCompare(b.time)),button=el('reportBtn'),page=el('report'),urls=[];
  if(!records.length){el('noteStatus').textContent='Todavía no hay observaciones guardadas.';return}
  const before={station:active.manifest.views[currentView]?.name||'',camera:scene.snapshot(),photo:showing,element:elements.selected?.id||null,cut:scene.cutValue,cutAxis:scene.cutAxis,cutFlip:scene.cutFlip,theme:el('theme').value,floor:floorCode,solo,hiddenSystems:[...layers.hidden]};
  const add=(parent,tag,text)=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node};
  button.disabled=true;el('noteStatus').textContent='Preparando el informe…';
  try{
    page.replaceChildren();const head=add(page,'div','');head.className='head';add(head,'h1',active.manifest.name);
    add(head,'p','Informe de observaciones · '+new Date().toLocaleDateString('es',{dateStyle:'long'})+' · '+document.querySelector('#projects b').textContent);
    for(const [k,n] of records.entries()){
      await restore({...n,photo:false});
      const url=URL.createObjectURL(await scene.capture());urls.push(url);
      const item=n.element?elements.items.get(n.element):null,entry=add(page,'article','');
      add(entry,'h2',(k+1)+'. '+(item?[item.title,item.code].filter(Boolean).join(' · '):n.station||'Vista general'));
      const image=add(entry,'img','');image.src=url;image.alt='Vista guardada con la observación '+(k+1);
      add(entry,'p',n.text);add(entry,'small',new Date(n.time).toLocaleString('es',{dateStyle:'medium',timeStyle:'short'})+(item&&n.station?' · '+n.station:''));
    }
    await restore(before);await Promise.all([...page.querySelectorAll('img')].map(image=>image.decode().catch(()=>{})));
    el('noteStatus').textContent='';el('notebook').close();window.print();
  }catch(e){el('noteStatus').textContent=errorText(e)}
  finally{button.disabled=false;setTimeout(()=>urls.forEach(url=>URL.revokeObjectURL(url)),120000)}
};
el('noteFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const total=await importNotes(active.id,JSON.parse(await f.text()),active.fingerprint,active.manifest);await listNotes();await refreshPins();el('noteStatus').textContent='Observaciones incorporadas: '+total}
  catch(err){el('noteStatus').textContent=errorText(err)}};
async function start(){
  if(location.hash.length>1){
    const [token,review]=location.hash.slice(1).split('~');const params=new URLSearchParams(location.search);
    try{shared=await linkedSource(token,params.get('p')||'torre')}
    catch{status('');await projects('No se pudo abrir la ficha compartida. Comprueba la conexión y el enlace completo.');return}
    const direct=!!review||params.has('vista');if(!direct)welcome(shared);
    try{await openProject(shared)}
    catch(e){
      closeWelcome();
      const views=shared.manifest.views.filter(v=>v.photo);
      if(views.length){
        el('name').textContent=shared.manifest.name;el('siteMap').hidden=!isMaluendaLink();applyBrand(shared);
        guide.install(shared,false);el('viewStatus').textContent='Fotografías de campo';el('fallback').hidden=false;el('canvas').hidden=true;
        el('fallbackViews').replaceChildren(...views.map((v,i)=>new Option(v.name,i)));
        const first=views.findIndex(v=>v.name===params.get('vista'));el('fallbackViews').selectedIndex=Math.max(0,first);
        const load=async()=>{const id=++picture,sample=views[el('fallbackViews').selectedIndex];status('Abriendo fotografía…');
          try{const data=await shared.read(sample.photo);if(id!==picture)return;
            if(photoURL)URL.revokeObjectURL(photoURL);photoURL=URL.createObjectURL(new Blob([data]));
            el('fallbackImage').src=photoURL;el('fallbackImage').alt=sample.caption;el('fallbackCaption').textContent=sample.caption;status('')}
          catch{if(id===picture)status('No se pudo descargar esta fotografía. Comprueba la conexión.')}}
        el('fallbackViews').onchange=load;await load();return;
      }
      await projects('El modelo no se pudo visualizar: '+errorText(e));return;
    }
    if(review){try{const n=decodeReview(review,active.fingerprint);if(isPoint(n.anchor)&&n.text){linkedPin={id:'enlace',text:n.text,anchor:n.anchor,...n};await refreshPins()}await restore(n);el('receivedTitle').textContent='Observación compartida';el('receivedText').textContent=n.text;el('received').hidden=!n.text}catch(e){status(errorText(e))}}
    else if(params.has('vista')){const i=active.manifest.views.findIndex(v=>v.name===params.get('vista'));if(i>=0){selectView(i);if(params.get('foto')==='1')await showPhoto()}}
    else{fact(elements.items.size,'elementos del modelo');el('welcomeProgress').hidden=true;el('welcomeActions').hidden=false;el('enterModel').focus()}
    return;
  }
  status('');await projects();
}
start();
