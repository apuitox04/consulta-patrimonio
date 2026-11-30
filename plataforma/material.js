// Rebuild only the JSON chunk of a self-contained GLB. Binary accessors, textures
// and vertex buffers pass through byte for byte.
export function webModel(buffer,rules=[]){
  if(!rules.length)return buffer;
  const head=new DataView(buffer);
  if(head.getUint32(0,true)!==0x46546c67||head.getUint32(4,true)!==2||head.getUint32(16,true)!==0x4e4f534a)throw Error('Cabecera GLB no compatible.');
  const end=20+head.getUint32(12,true);
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,end-20)));
  for(const rule of rules){
    if(rule.type!=='clear-glass'||typeof rule.material!=='string'||!(Number.isFinite(rule.opacity)&&rule.opacity>0&&rule.opacity<1))throw Error('Ajuste de vidrio no válido.');
    const matches=gltf.materials.filter(m=>m.name===rule.material);
    if(matches.length!==1||matches[0].extensions?.KHR_materials_transmission?.transmissionFactor!==1)throw Error('El ajuste no corresponde al material de este modelo.');
    const m=matches[0];delete m.extensions.KHR_materials_transmission;
    if(!Object.keys(m.extensions).length)delete m.extensions;
    m.alphaMode='BLEND';m.pbrMetallicRoughness.baseColorFactor=[...(m.pbrMetallicRoughness.baseColorFactor||[1,1,1]).slice(0,3),rule.opacity];
  }
  const bytes=new TextEncoder().encode(JSON.stringify(gltf));const length=Math.ceil(bytes.length/4)*4;
  const result=new Uint8Array(20+length+buffer.byteLength-end);result.set(new Uint8Array(buffer,0,20));
  const out=new DataView(result.buffer);out.setUint32(8,result.length,true);out.setUint32(12,length,true);result.fill(32,20,20+length);result.set(bytes,20);result.set(new Uint8Array(buffer,end),20+length);
  return result.buffer;
}
