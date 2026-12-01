import {addMirrors} from './mirror.js?mesa=6';
const T=window.THREE;
export class SurveyScene{
  constructor(host){
    this.host=host;this.renderer=new T.WebGLRenderer({antialias:true,alpha:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.outputEncoding=T.sRGBEncoding;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
    this.renderer.physicallyCorrectLights=true;host.append(this.renderer.domElement);
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(42,1,.01,400);
    this.controls=new T.OrbitControls(this.camera,this.renderer.domElement);this.controls.addEventListener('change',()=>this.render());
    this.scene.add(new T.HemisphereLight(0xfffaf2,0xb6af9c,1.75));
    const sun=new T.DirectionalLight(0xffecd4,2);sun.position.set(-8,16,10);this.scene.add(sun);
    this.mode='orbit';this.start=null;this.photoDistance=1;
    this.renderer.domElement.addEventListener('pointerdown',e=>{if(this.mode!=='eye')return;this.start=[e.pointerId,e.clientX,e.clientY];e.target.setPointerCapture(e.pointerId)});
    this.renderer.domElement.addEventListener('pointermove',e=>{
      if(!this.start||this.start[0]!==e.pointerId)return;
      const a=new T.Euler().setFromQuaternion(this.camera.quaternion,'YXZ');a.y-=(e.clientX-this.start[1])*.004;a.x=T.MathUtils.clamp(a.x-(e.clientY-this.start[2])*.004,-1.52,1.52);
      this.camera.quaternion.setFromEuler(a);this.start=[e.pointerId,e.clientX,e.clientY];this.render();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])this.renderer.domElement.addEventListener(event,()=>this.start=null);
    this.renderer.domElement.addEventListener('wheel',e=>{if(this.mode!=='eye')return;e.preventDefault();this.zoomBy(e.deltaY>0?1.08:.93)},{passive:false});
    new ResizeObserver(()=>this.resize()).observe(host);this.resize();
  }
  zoomBy(factor){
    if(this.mode==='eye'){
      this.camera.fov=T.MathUtils.clamp(this.camera.fov*factor,18,95);
      this.camera.updateProjectionMatrix();
    }else{
      const offset=this.camera.position.clone().sub(this.controls.target);
      offset.setLength(T.MathUtils.clamp(offset.length()*factor,this.controls.minDistance,this.controls.maxDistance));
      this.camera.position.copy(this.controls.target).add(offset);
      this.controls.update();
    }
    this.render();
  }
  toggleGrid(){
    if(!this.grid){
      const size=this.box.getSize(new T.Vector3());
      const width=2*Math.max(4,Math.ceil(Math.max(size.x,size.z)));
      this.grid=new T.GridHelper(width,Math.min(width,100),0x617483,0x43525c);
      const center=this.box.getCenter(new T.Vector3());
      this.grid.position.set(center.x,this.box.min.y-.02,center.z);
      this.scene.add(this.grid);
    }else this.grid.visible=!this.grid.visible;
    this.render();
    return this.grid.visible;
  }
  // The plane keeps the side below `percent` of the model's extent along the axis; `flip` keeps the other side.
  cut(percent,axis='z',flip=false){
    this.cutValue=percent;this.cutAxis=axis;this.cutFlip=flip;
    if(percent===null)this.renderer.clippingPlanes=[];
    else{
      const at=this.box.min[axis]+(this.box.max[axis]-this.box.min[axis])*percent/100,normal=new T.Vector3();
      normal[axis]=flip?1:-1;this.renderer.clippingPlanes=[new T.Plane(normal,flip?-at:at)];
    }
    this.render();
  }
  // Marks one or two picked points and the segment between them; drawn over the model.
  measure(points){
    if(this.ruler){this.scene.remove(this.ruler);this.ruler.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});this.ruler=null}
    if(points?.length){
      const geometry=new T.BufferGeometry().setFromPoints(points),style={color:0xffd166,depthTest:false,transparent:true};
      this.ruler=new T.Group();this.ruler.renderOrder=3;
      this.ruler.add(new T.Points(geometry,new T.PointsMaterial({...style,size:9,sizeAttenuation:false})));
      if(points.length>1)this.ruler.add(new T.Line(geometry,new T.LineBasicMaterial(style)));
      this.scene.add(this.ruler);
    }
    this.render();
  }
  // PNG of the current view on an opaque background, for reports.
  capture(background='#ffffff'){
    this.render();
    const source=this.renderer.domElement,canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
    const paper=canvas.getContext('2d');paper.fillStyle=background;paper.fillRect(0,0,canvas.width,canvas.height);paper.drawImage(source,0,0);
    return new Promise((done,fail)=>canvas.toBlob(blob=>blob?done(blob):fail(Error('No se pudo generar la imagen.')),'image/png'));
  }
  floor(object){
    const bounds=new T.Box3().setFromObject(object);
    const center=bounds.getCenter(new T.Vector3());
    const size=bounds.getSize(new T.Vector3());
    this.cutValue=null;
    this.renderer.clippingPlanes=[new T.Plane(new T.Vector3(0,-1,0),bounds.max.y+1.2)];
    const half=Math.max(size.z,size.x/this.camera.aspect)*.62;
    const height=Math.max(half/Math.tan(Math.PI/8),1);
    this.pose({eye:[center.x,center.y+height,center.z+.001],target:center.toArray(),fov:45,mode:'orbit'});
  }
  frame(object){
    const bounds=new T.Box3().setFromObject(object),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    const dir=new T.Vector3(.55,.28,1).normalize(),right=new T.Vector3().crossVectors(this.camera.up,dir).normalize(),up=new T.Vector3().crossVectors(dir,right);
    const tan=Math.tan(21*Math.PI/180);let dist=.01;
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
      const p=new T.Vector3(x*size.x,y*size.y,z*size.z);
      dist=Math.max(dist,p.dot(dir)+1.13*Math.max(Math.abs(p.dot(right))/(tan*this.camera.aspect),Math.abs(p.dot(up))/tan));
    }
    this.pose({eye:center.clone().addScaledVector(dir,dist).toArray(),target:center.toArray(),fov:42,mode:'orbit'});
  }
  render(){this.renderer.render(this.scene,this.camera)}
  resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.render()}
  async decode(buffer){
    const header=new DataView(buffer);if(buffer.byteLength<20||header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2)throw Error('Modelo GLB 2.0 no válido.');
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,header.getUint32(12,true))));
    if([...(doc.buffers||[]),...(doc.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('El GLB debe contener todas sus texturas y geometría.');
    const manager=new T.LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('Recurso externo no admitido');return url});
    const gltf=await new Promise((ok,fail)=>new T.GLTFLoader(manager).parse(buffer,'',ok,fail));
    const result=gltf.scene;const box=new T.Box3().setFromObject(result);if(box.isEmpty()){this.dispose(result);throw Error('El modelo no contiene geometría visible.')}return result;
  }
  dispose(root){
    if(!root)return;const resources=new Set();root.traverse(o=>{o.getRenderTarget?.().dispose();if(o.geometry)resources.add(o.geometry);for(const m of [].concat(o.material||[])){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v)}});for(const r of resources)r.dispose();
  }
  install(root){this.measure(null);if(this.grid){this.scene.remove(this.grid);this.dispose(this.grid);this.grid=null}if(this.root){this.scene.remove(this.root);this.dispose(this.root)}this.root=root;addMirrors(root,this.camera);this.scene.add(root);this.box=new T.Box3().setFromObject(root);this.scale=this.box.getSize(new T.Vector3()).length()||1;this.home()}
  home(){this.frame(this.root)}
  pose(v){this.mode=v.mode==='eye'?'eye':'orbit';this.start=null;this.controls.enabled=this.mode==='orbit';this.camera.fov=v.fov||55;
    const eye=new T.Vector3().fromArray(v.eye),target=new T.Vector3().fromArray(v.target);
    this.photoDistance=eye.distanceTo(target);this.camera.near=Math.max(.001,this.scale/10000);this.camera.far=Math.max(this.scale*40,this.photoDistance*4);
    this.controls.minDistance=this.camera.near*3;this.controls.maxDistance=this.camera.far*.6;
    this.camera.position.copy(eye);this.controls.target.copy(target);this.camera.lookAt(target);this.camera.updateProjectionMatrix();if(this.controls.enabled)this.controls.update();this.render();
  }
  step(sign){if(this.mode!=='eye')return;const dir=this.camera.getWorldDirection(new T.Vector3());dir.y=0;dir.normalize();this.camera.position.addScaledVector(dir,sign*this.scale*.012);this.render()}
  snapshot(){const eye=this.camera.position;const target=this.mode==='eye'?eye.clone().addScaledVector(this.camera.getWorldDirection(new T.Vector3()),this.photoDistance):this.controls.target;
    return {eye:eye.toArray(),target:target.toArray(),mode:this.mode,fov:this.camera.fov}}
}
