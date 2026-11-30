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
    new ResizeObserver(()=>this.resize()).observe(host);this.resize();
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
    if(!root)return;const resources=new Set();root.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of [].concat(o.material||[])){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v)}});for(const r of resources)r.dispose();
  }
  install(root){if(this.root){this.scene.remove(this.root);this.dispose(this.root)}this.root=root;this.scene.add(root);this.box=new T.Box3().setFromObject(root);this.scale=this.box.getSize(new T.Vector3()).length()||1;this.home()}
  home(){const target=this.box.getCenter(new T.Vector3());const dir=new T.Vector3(.55,.28,1).normalize();const radius=this.scale*.5;
    const angle=Math.min(Math.atan(Math.tan(21*Math.PI/180)*this.camera.aspect),21*Math.PI/180);
    this.pose({eye:target.clone().addScaledVector(dir,radius/Math.sin(angle)*1.05).toArray(),target:target.toArray(),fov:42,mode:'orbit'});
  }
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
