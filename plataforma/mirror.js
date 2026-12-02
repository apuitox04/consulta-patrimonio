// glTF describes a polished metal but not what a flat mirror shows. Without this pass
// such a panel renders black, so each large planar face gets a planar reflection.
const T=window.THREE;
const shader={
  uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},
  vertexShader:`uniform mat4 textureMatrix;varying vec4 vUv;
#include <clipping_planes_pars_vertex>
void main(){vUv=textureMatrix*vec4(position,1.0);vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mvPosition;
#include <clipping_planes_vertex>
}`,
  // The reflected pass is stored display-encoded and without tone mapping; both are restored here.
  fragmentShader:`uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;
#include <clipping_planes_pars_fragment>
void main(){
#include <clipping_planes_fragment>
gl_FragColor=vec4(sRGBToLinear(texture2DProj(tDiffuse,vUv)).rgb*color,1.0);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`};
const polished=m=>m&&!Array.isArray(m)&&m.metalness>=.99&&m.roughness<=.05&&!m.map&&!m.transparent;
export function addMirrors(root,camera){
  const panels=[];root.traverse(o=>{if(o.isMesh&&polished(o.material))panels.push(o)});
  for(const mesh of panels){
    const source=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry,p=source.attributes.position,faces=new Map();
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();let total=0;
    for(let i=0;i+2<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
      n.subVectors(b,a).cross(c.clone().sub(a));const area=n.length()/2;if(!area)continue;n.normalize();
      // Triangles sharing a plane within about one degree and five millimetres form one face.
      const key=[n.x*50,n.y*50,n.z*50,n.dot(a)*200].map(Math.round).join();
      let face=faces.get(key);if(!face)faces.set(key,face={area:0,normal:n.clone(),points:[]});
      face.area+=area;total+=area;face.points.push(a.clone(),b.clone(),c.clone());
    }
    if(source!==mesh.geometry)source.dispose();
    for(const face of faces.values()){
      if(face.area<total*.1)continue;
      const center=face.points.reduce((sum,v)=>sum.add(v),new T.Vector3()).divideScalar(face.points.length);
      const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),face.normal),back=turn.clone().invert();
      const flat=new T.BufferGeometry().setFromPoints(face.points.map(v=>v.sub(center).applyQuaternion(back)));
      const mirror=new T.Reflector(flat,{textureWidth:1024,textureHeight:1024,color:mesh.material.color,shader});
      mirror.material.clipping=true;mirror.quaternion.copy(turn);mirror.position.copy(center).addScaledVector(face.normal,.002);
      // Only the viewer's camera triggers the reflected pass; a mirror seen inside another reflection keeps its last image.
      const reflect=mirror.onBeforeRender;mirror.onBeforeRender=(renderer,scene,view)=>{if(view===camera)reflect(renderer,scene,view)};
      mesh.add(mirror);
    }
  }
}
