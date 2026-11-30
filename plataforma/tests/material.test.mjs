import test from 'node:test';
import assert from 'node:assert/strict';
import {webModel} from '../material.js';

function sample(){
  const json={materials:[{name:'glass',extensions:{KHR_materials_transmission:{transmissionFactor:1}},pbrMetallicRoughness:{baseColorFactor:[.8,.9,1,1]}},{name:'wood'}],meshes:[{name:'stair'}]};
  const text=new TextEncoder().encode(JSON.stringify(json)),n=Math.ceil(text.length/4)*4,bytes=new Uint8Array(20+n+12);
  const head=new DataView(bytes.buffer);[0x46546c67,2,bytes.length,n,0x4e4f534a].forEach((v,i)=>head.setUint32(i*4,v,true));
  bytes.fill(32,20,20+n);bytes.set(text,20);head.setUint32(20+n,4,true);head.setUint32(24+n,0x004e4942,true);bytes.set([13,14,15,16],28+n);return bytes.buffer;
}
function chunks(buffer){const n=new DataView(buffer).getUint32(12,true);return {doc:JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n))),bin:new Uint8Array(buffer,20+n)}}
const rule={type:'clear-glass',material:'glass',opacity:.27};
test('la variante conserva el bloque binario, las mallas y el resto de materiales',()=>{
  const original=sample(),a=chunks(original),b=chunks(webModel(original,[rule]));
  assert.deepEqual(a.bin,b.bin);assert.deepEqual(a.doc.meshes,b.doc.meshes);assert.deepEqual(a.doc.materials[1],b.doc.materials[1]);
  assert.equal(b.doc.materials[0].alphaMode,'BLEND');assert.equal(b.doc.materials[0].pbrMetallicRoughness.baseColorFactor[3],.27);
  assert.equal(chunks(original).doc.materials[0].extensions.KHR_materials_transmission.transmissionFactor,1);
});
test('un proyecto sin reglas conserva su archivo original',()=>{const original=sample();assert.equal(webModel(original),original)});
test('una regla obsoleta falla antes de devolver una variante',()=>assert.throws(()=>webModel(sample(),[{...rule,material:'wood'}])));
