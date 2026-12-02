import {SurveyScene} from './scene.js?mesa=10';

const el = id => document.getElementById(id);
function addButton(parent, title, action) {
  const button = document.createElement('button');
  button.textContent = title;
  button.onclick = action;
  parent.append(button);
  return button;
}

export function projectGuide(actions) {
  let source, previewURL, fieldURL, pdfURL, cloudScene, cloudSource, cloudData;
  let photoRequest = 0, pdfRequest = 0, cloudRequest = 0;
  const views = () => source.manifest.views;
  const features = () => source.manifest.tour?.featured || [];
  const documents = () => source.manifest.documents || [];
  const release = url => { if (url) URL.revokeObjectURL(url); };
  function setMode(interior, floor = '') {
    el('interior').title = interior ? (source?.manifest.tour?.outsideLabel || 'Volver a la vista general') : 'Ver interior';
    el('interior').setAttribute('aria-label',el('interior').title);
    el('interior').setAttribute('aria-pressed',String(interior));
    el('sectionOptions').hidden=!interior;
    el('interior').onclick = () => actions.section(!interior);
    el('floorLabel').hidden = !interior || !source?.manifest.tour?.levels?.length;
    el('floor').value = floor;
    el('features').hidden = !interior || !features().length;
  }
  function showPhoto(view) {
    const request = ++photoRequest;
    el('largeTitle').textContent = view.name;
    el('largeCaption').textContent = 'Abriendo fotografía…';
    el('largeImage').removeAttribute('src');
    el('fullPhoto').showModal();
    source.read(view.photo).then(bytes => {
      if (photoRequest !== request || !el('fullPhoto').open) return;
      release(fieldURL);
      fieldURL = URL.createObjectURL(new Blob([bytes], {type:'image/jpeg'}));
      el('largeImage').src = fieldURL;
      el('largeImage').alt = view.caption;
      el('largeCaption').textContent = [view.caption, view.source].filter(Boolean).join(' · ');
    }).catch(() => { if (request === photoRequest) el('largeCaption').textContent = 'No se pudo abrir la fotografía.'; });
  }
  el('fullPhoto').addEventListener('close', () => { if (el('fullPhoto').open) return; photoRequest++; release(fieldURL); fieldURL = null; });
  function openDocument(doc) {
    const request = ++pdfRequest;
    el('paperFrame').removeAttribute('src');
    release(pdfURL); pdfURL = null;
    el('paperTitle').textContent = doc.title;
    el('paperLink').hidden = true;
    el('paperStatus').textContent = 'Abriendo PDF…';
    el('paper').showModal();
    source.read(doc.file).then(bytes => {
      if (pdfRequest !== request || !el('paper').open) return;
      if (new TextDecoder().decode(bytes.slice(0,5)) !== '%PDF-') throw Error();
      pdfURL = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
      el('paperLink').href = pdfURL;
      el('paperLink').hidden = false;
      el('paperFrame').src = pdfURL;
      el('paperStatus').textContent = '';
    }).catch(() => { if (request === pdfRequest) el('paperStatus').textContent = 'No se pudo abrir este PDF.'; });
  }
  el('paper').onclose = () => {
    if (el('paper').open) return;
    pdfRequest++;
    el('paperFrame').removeAttribute('src');
    el('paperLink').removeAttribute('href');
    release(pdfURL); pdfURL = null;
  };
  el('docsBtn').onclick = () => el('documents').showModal();
  el('floor').onchange = () => actions.floor(el('floor').value);
  el('survey').onclose = () => { if (!el('survey').open) cloudRequest++; };
  el('surveyBtn').onclick = async () => {
    const request = ++cloudRequest, survey = source.manifest.survey;
    el('survey').showModal();
    el('cloudStatus').textContent = 'Abriendo captura…'; el('cloudDownload').hidden = true;
    try {
      if (!cloudScene) cloudScene = new SurveyScene(el('cloudHost'));
      cloudScene.resize();
      if (cloudSource !== source) {
        const bytes = await source.read(survey.file);
        if (request !== cloudRequest) return;
        const count = survey.count;
        if (survey.format !== 'xyz16-rgb8-zup' || !Number.isSafeInteger(count) || count <= 0 || bytes.byteLength !== count * 9 || !(survey.scale > 0)) throw Error();
        const xyz = new Int16Array(bytes, 0, 3*count), positions = new Float32Array(3*count);
        for (let i = 0; i < positions.length; i += 3) {
          positions[i] = xyz[i] * survey.scale;
          positions[i+1] = xyz[i+2] * survey.scale;
          positions[i+2] = -xyz[i+1] * survey.scale;
        }
        const T = window.THREE, geometry = new T.BufferGeometry();
        geometry.setAttribute('position',new T.BufferAttribute(positions,3));
        geometry.setAttribute('color',new T.BufferAttribute(new Uint8Array(bytes,6*count),3,true));
        cloudScene.install(new T.Points(geometry,new T.PointsMaterial({vertexColors:true,size:.043,toneMapped:false})));
        cloudSource = source; cloudData = {bytes, count, scale: survey.scale};
      }
      el('cloudStatus').textContent = 'Captura en su propio sistema local. Arrastra para girar y amplía para inspeccionar.';
      el('cloudDownload').hidden = false;
    } catch { if (request === cloudRequest) el('cloudStatus').textContent = 'No se pudo mostrar la nube en este navegador.'; }
  };
  // The published capture as a binary PLY, in its own local frame with Z up.
  el('cloudDownload').onclick = () => {
    if (!cloudData || cloudSource !== source) return;
    const {bytes, count, scale} = cloudData, xyz = new Int16Array(bytes, 0, 3*count), rgb = new Uint8Array(bytes, 6*count);
    const head = new TextEncoder().encode('ply\nformat binary_little_endian 1.0\ncomment local capture frame, metres, Z up\nelement vertex ' + count + '\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n');
    const body = new DataView(new ArrayBuffer(15*count));
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) { body.setFloat32(15*i + 4*k, xyz[3*i + k]*scale, true); body.setUint8(15*i + 12 + k, rgb[3*i + k]); }
    }
    const url = URL.createObjectURL(new Blob([head, body], {type:'application/octet-stream'})), a = document.createElement('a');
    a.href = url; a.download = 'nube_de_puntos.ply'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  function evidence(item) {
    const panel = el('partEvidence'); panel.replaceChildren();
    const linked = features().find(f => f.code === item.code);
    // Photographs are linked by the file names the record cites, in its sources or in its statements.
    const cited = Object.values(item.record.fields || {}).flatMap(f => String(f?.statement || '').match(/[\w-]+\.(?:jpe?g|png)/gi) || []);
    const filenames = [...(item.record.fuentes || []), ...cited];
    for (const v of views().filter(v => v.photo && (v.name === linked?.view || filenames.some(f => f && v.caption?.includes(f))))) {
      addButton(panel, 'Ver fotografía · ' + v.name, () => showPhoto(v));
    }
    const doc = documents().find(d => d.file === linked?.document);
    if (doc) addButton(panel, doc.title, () => openDocument(doc));
  }
  async function install(next, hasScene) {
    source = next;
    const m = source.manifest, tour = m.tour || {};
    el('guide').hidden = false;
    el('guide').dataset.scene = String(hasScene);
    el('systems').hidden = !hasScene;
    el('interior').hidden = !hasScene;
    el('floor').replaceChildren(new Option('Sección completa',''));
    for (const level of tour.levels || []) el('floor').add(new Option(level.title, level.code));
    el('features').replaceChildren();
    for (const f of features()) addButton(el('features'), f.title, () => actions.inspect(f.code));
    el('docList').replaceChildren();
    for (const doc of documents()) addButton(el('docList'), doc.title, () => openDocument(doc));
    el('docsBtn').hidden = !documents().length;
    el('surveyBtn').hidden = !m.survey || !hasScene;
    el('surveyBtn').textContent = m.survey?.title || '';el('surveyGroup').hidden=!m.survey && !tour.cover;
    setMode(false);
    release(previewURL); previewURL = null;
    el('cover').hidden = true; el('coverImg').removeAttribute('src');
    const cover = views().find(v => v.name === tour.cover && v.photo);
    if (!cover) return;
    try {
      const bytes = await next.read(cover.photo);
      if (source !== next) return;
      previewURL = URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
      el('coverImg').src = previewURL; el('coverImg').alt = cover.caption;
      el('cover').onclick = () => showPhoto(cover); el('cover').hidden = false;
    } catch { /* The 3D view remains usable when the cover is unavailable. */ }
  }
  return { install, setMode, evidence };
}

