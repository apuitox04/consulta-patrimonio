const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function encodeReview(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value));let raw='';
  for(const b of bytes)raw+=String.fromCharCode(b);
  return btoa(raw).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function decodeReview(text,sha){
  if(!text||text.length>28000||!/^[\w-]+$/.test(text))throw Error('Enlace de revisión incompleto.');
  const v=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
  if(v.version!==1||v.model!==sha)throw Error('La revisión corresponde a otra versión del modelo.');
  const cam=v.camera;
  if(!cam||!vector(cam.eye)||!vector(cam.target)||cam.eye.every((x,i)=>x===cam.target[i])||!Number.isFinite(cam.fov)||cam.fov<10||cam.fov>135||!['orbit','eye'].includes(cam.mode)||typeof v.text!=='string'||v.text.length>3000||typeof v.station!=='string'||(v.element!=null&&typeof v.element!=='string')||(v.cut!=null&&!(Number.isFinite(v.cut)&&v.cut>=0&&v.cut<=100)))throw Error('La revisión contiene datos de vista incorrectos.');
  return v;
}
