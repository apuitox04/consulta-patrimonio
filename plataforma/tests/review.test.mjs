import assert from 'node:assert/strict';
import test from 'node:test';
import {encodeReview,decodeReview} from '../review.js';

const review={version:1,model:'prueba',station:'Escalera',element:'IFC123',text:'Revisar el peldaño y su unión.',camera:{eye:[1,2,3],target:[1,0,0],fov:55,mode:'eye'},cut:35,photo:true};
test('se recuperan texto, pieza, corte y cámara del enlace',()=>{
  assert.deepEqual(decodeReview(encodeReview(review),'prueba'),review);
});
test('se rechazan otra versión del modelo y cámaras no utilizables',()=>{
  assert.throws(()=>decodeReview(encodeReview(review),'otro'));
  assert.throws(()=>decodeReview(encodeReview({...review,camera:{...review.camera,target:[1,2,3]}}),'prueba'));
  assert.throws(()=>decodeReview('inválido','prueba'));
});
