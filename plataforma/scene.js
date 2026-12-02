import {addMirrors} from './mirror.js?mesa=11';
const T=window.THREE;
export class SurveyScene{
  constructor(host){
    this.host=host;this.renderer=new T.WebGLRenderer({antialias:true,alpha:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.outputEncoding=T.sRGBEncoding;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
    this.renderer.physicallyCorrectLights=true;host.append(this.renderer.domElement);
    this.cutFill={value:0};this.scene=new T.Scene();this.camera=this.persp=new T.PerspectiveCamera(42,1,.01,400);this.ortho=new T.OrthographicCamera(-1,1,1,-1,.01,400);this.half=1;
    this.controls=new T.OrbitControls(this.camera,this.renderer.domElement);this.controls.addEventListener('change',()=>this.render());this.controls.addEventListener('start',()=>{this.gliding=(this.gliding||0)+1;this.spin(false)});
    this.scene.add(new T.HemisphereLight(0xfffaf2,0xb6af9c,1.75));
    const sun=this.sun=new T.DirectionalLight(0xffecd4,2);sun.position.set(-8,16,10);this.scene.add(sun);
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
    if(this.camera===this.ortho){
      this.ortho.zoom=T.MathUtils.clamp(this.ortho.zoom/factor,.2,80);this.ortho.updateProjectionMatrix();this.controls.update();
    }else if(this.mode==='eye'){
      this.camera.fov=T.MathUtils.clamp(this.camera.fov*factor,18,95);
      this.persp.updateProjectionMatrix();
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
    this.cutValue=percent;this.cutAxis=axis;this.cutFlip=flip;this.cutFill.value=percent===null?0:1;if(this.ground)this.ground.visible=percent===null;
    if(percent===null)this.renderer.clippingPlanes=[];
    else{
      const at=this.box.min[axis]+(this.box.max[axis]-this.box.min[axis])*percent/100,normal=new T.Vector3();
      normal[axis]=flip?1:-1;this.renderer.clippingPlanes=[new T.Plane(normal,flip?-at:at)];
    }
    this.render();
  }
  // Marks one or two picked points and the segment between them; drawn over the model.
  measure(points,closed=false){
    if(this.ruler){this.scene.remove(this.ruler);this.ruler.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});this.ruler=null}
    if(points?.length){
      const geometry=new T.BufferGeometry().setFromPoints(points),style={color:0xffd166,depthTest:false,transparent:true};
      this.ruler=new T.Group();this.ruler.renderOrder=3;
      this.ruler.add(new T.Points(geometry,new T.PointsMaterial({...style,size:9,sizeAttenuation:false})));
      if(points.length>1)this.ruler.add(new (closed&&points.length>2?T.LineLoop:T.Line)(geometry,new T.LineBasicMaterial(style)));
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
    this.cutValue=null;this.cutFill.value=1;if(this.ground)this.ground.visible=false;
    this.renderer.clippingPlanes=[new T.Plane(new T.Vector3(0,-1,0),bounds.max.y+1.2)];
    const half=Math.max(size.z,size.x/this.persp.aspect)*.62;
    const height=Math.max(half/Math.tan(Math.PI/8),1);
    this.pose({eye:[center.x,center.y+height,center.z+.001],target:center.toArray(),fov:45,mode:'orbit'});
  }
  frame(object){
    const bounds=new T.Box3().setFromObject(object),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    const dir=new T.Vector3(.55,.28,1).normalize(),right=new T.Vector3().crossVectors(this.persp.up,dir).normalize(),up=new T.Vector3().crossVectors(dir,right);
    const tan=Math.tan(21*Math.PI/180);let dist=.01;
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
      const p=new T.Vector3(x*size.x,y*size.y,z*size.z);
      dist=Math.max(dist,p.dot(dir)+1.13*Math.max(Math.abs(p.dot(right))/(tan*this.persp.aspect),Math.abs(p.dot(up))/tan));
    }
    this.pose({eye:center.clone().addScaledVector(dir,dist).toArray(),target:center.toArray(),fov:42,mode:'orbit'});
  }
  render(){this.renderer.render(this.scene,this.camera);this.onRender?.()}
  // Direction of the main light around the vertical, in degrees, and its intensity.
  light(turn,power){const reach=Math.hypot(8,10),angle=turn*Math.PI/180;this.sun.position.set(reach*Math.cos(angle),16,reach*Math.sin(angle));this.sun.intensity=power;this.render()}
  // Position of a world point on the canvas, in CSS pixels, and whether it lies inside the view and the cut.
  screen(point){
    const v=point.clone().project(this.camera),canvas=this.renderer.domElement;
    return {x:(v.x+1)/2*canvas.clientWidth,y:(1-v.y)/2*canvas.clientHeight,visible:Math.abs(v.x)<=1&&Math.abs(v.y)<=1&&v.z>-1&&v.z<1&&this.renderer.clippingPlanes.every(p=>p.distanceToPoint(point)>=0)};
  }
  resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.persp.aspect=w/h;this.persp.updateProjectionMatrix();this.fitOrtho();this.render()}
  fitOrtho(){const wide=this.half*this.persp.aspect;Object.assign(this.ortho,{left:-wide,right:wide,top:this.half,bottom:-this.half});this.ortho.updateProjectionMatrix()}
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
  install(root){this.measure(null);if(this.grid){this.scene.remove(this.grid);this.dispose(this.grid);this.grid=null}if(this.root){this.scene.remove(this.root);this.dispose(this.root)}this.root=root;addMirrors(root,this.persp);this.scene.add(root);this.box=new T.Box3().setFromObject(root);this.settle(root);this.bearing=this.facing(root);this.scale=this.box.getSize(new T.Vector3()).length()||1;this.home()}
  home(){this.frame(this.root)}
  // Sharper textures at grazing angles and a soft shade on the ground under the model, so it does not appear to float.
  // While a cut is active, the inner faces of the pieces are drawn in one flat tone, so cut solids read as filled instead of hollow.
  fill(material){
    if(!material||material.isShaderMaterial||material.userData.cutFill)return;material.userData.cutFill=true;const state=this.cutFill;
    material.onBeforeCompile=shader=>{
      shader.uniforms.cutFill=state;
      shader.fragmentShader='uniform float cutFill;\n'+shader.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\n\tif(cutFill>0.5&&!gl_FrontFacing)gl_FragColor=vec4(0.27,0.32,0.38,gl_FragColor.a);');
    };
    material.needsUpdate=true;
  }
  settle(root){
    const sharp=this.renderer.capabilities.getMaxAnisotropy();
    root.traverse(o=>{for(const m of [].concat(o.material||[])){this.fill(m);if(m.map&&m.map.anisotropy!==sharp){m.map.anisotropy=sharp;m.map.needsUpdate=true}}});
    if(this.ground){this.scene.remove(this.ground);this.ground.geometry.dispose();this.ground.material.map.dispose();this.ground.material.dispose();this.ground=null}
    if(root.isPoints)return;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const pen=canvas.getContext('2d'),fade=pen.createRadialGradient(128,128,20,128,128,128);
    fade.addColorStop(0,'rgba(0,0,0,.42)');fade.addColorStop(.55,'rgba(0,0,0,.16)');fade.addColorStop(1,'rgba(0,0,0,0)');pen.fillStyle=fade;pen.fillRect(0,0,256,256);
    const size=this.box.getSize(new T.Vector3()),center=this.box.getCenter(new T.Vector3()),reach=1.9*Math.hypot(size.x,size.z);
    this.ground=new T.Mesh(new T.PlaneGeometry(reach,reach),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false}));
    this.ground.rotation.x=-Math.PI/2;this.ground.position.set(center.x,this.box.min.y-.03,center.z);this.ground.renderOrder=-1;this.scene.add(this.ground);
  }
  // Brings a picked point to the centre of the orbit and moves closer to it.
  focus(point){
    if(this.mode!=='orbit')return;
    const offset=this.camera.position.clone().sub(this.controls.target);
    if(this.camera===this.ortho){
      this.controls.target.copy(point);this.ortho.position.copy(point).add(offset);this.ortho.zoom=Math.min(80,this.ortho.zoom*1.8);this.ortho.updateProjectionMatrix();this.controls.update();this.render();return;
    }
    const near=Math.max(offset.length()*.5,this.scale*.03);
    this.glide({eye:point.clone().addScaledVector(offset.normalize(),near).toArray(),target:point.toArray(),mode:'orbit',fov:this.persp.fov},450);
  }
  // Dominant horizontal direction of the model's vertical faces, taken with four-fold symmetry,
  // so that plans and elevations line up with the walls rather than with the file's axes.
  facing(root){
    let sx=0,sy=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
    root.updateWorldMatrix(true,true);
    root.traverse(o=>{
      const p=o.geometry?.attributes?.position;if(!o.isMesh||!p||o.type==='Reflector')return;
      const index=o.geometry.index,count=index?index.count:p.count,at=i=>index?index.getX(i):i;
      for(let i=0;i+2<count;i+=3){
        a.fromBufferAttribute(p,at(i)).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(p,at(i+1)).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(p,at(i+2)).applyMatrix4(o.matrixWorld);
        n.subVectors(b,a).cross(c.sub(a));const area=n.length();if(!area||Math.abs(n.y)>area*.3)continue;
        const turn=4*Math.atan2(n.z,n.x);sx+=area*Math.cos(turn);sy+=area*Math.sin(turn);
      }
    });
    return Math.atan2(sy,sx)/4;
  }
  // Parallel projection of the whole model: 'top' for the plan, or 0–3 for elevations a quarter turn apart.
  project(kind){
    const center=this.box.getCenter(new T.Vector3()),turn=this.bearing+(kind==='top'?0:kind*Math.PI/2);
    const out=new T.Vector3(Math.cos(turn),0,Math.sin(turn)),side=new T.Vector3(-Math.sin(turn),0,Math.cos(turn));
    let across=0,deep=0;
    for(const x of [this.box.min.x,this.box.max.x])for(const z of [this.box.min.z,this.box.max.z]){
      const p=new T.Vector3(x,center.y,z).sub(center);across=Math.max(across,Math.abs(p.dot(side)));deep=Math.max(deep,Math.abs(p.dot(out)));
    }
    const top=kind==='top',half=1.15*Math.max(top?deep:(this.box.max.y-this.box.min.y)/2,across/this.persp.aspect),far=this.scale*2;
    // The plan is seen from above with a minimal lean so that the facing direction reads upwards on screen.
    const eye=top?center.clone().add(new T.Vector3(0,far,0)).addScaledVector(out,-far*.0005):center.clone().addScaledVector(out,far);
    this.pose({eye:eye.toArray(),target:center.toArray(),mode:'orbit',fov:42,projection:{half,zoom:1}});
  }
  // Moves the perspective camera to a view over a short interval. Any other pose, or the user taking the controls, ends it.
  glide(v,ms=650){
    if(this.camera!==this.persp||v.projection||!this.root||matchMedia('(prefers-reduced-motion: reduce)').matches){this.pose(v);return}
    const from={eye:this.persp.position.clone(),turn:this.persp.quaternion.clone(),fov:this.persp.fov};
    this.pose(v);
    const to={eye:this.persp.position.clone(),turn:this.persp.quaternion.clone(),fov:this.persp.fov},began=performance.now(),run=this.gliding=(this.gliding||0)+1;
    const frame=now=>{
      if(run!==this.gliding)return;
      const t=Math.min(1,Math.max(0,(now-began)/ms)),k=t*t*(3-2*t);
      this.persp.position.lerpVectors(from.eye,to.eye,k);this.persp.quaternion.copy(from.turn).slerp(to.turn,k);this.persp.fov=from.fov+(to.fov-from.fov)*k;this.persp.updateProjectionMatrix();this.render();
      if(t<1)requestAnimationFrame(frame);
    };
    frame(began);
  }
  // Slow turn around the target while enabled, in orbit views only.
  spin(on){
    if(!on||this.mode!=='orbit'){if(this.spinning){this.spinning=false;this.controls.autoRotate=false;this.onSpinEnd?.()}return}
    if(this.spinning)return;this.spinning=true;this.controls.autoRotate=true;this.controls.autoRotateSpeed=1.2;
    const turn=()=>{if(!this.spinning)return;this.controls.update();this.render();requestAnimationFrame(turn)};requestAnimationFrame(turn);
  }
  pose(v){this.gliding=(this.gliding||0)+1;if(v.mode==='eye')this.spin(false);this.mode=v.mode==='eye'?'eye':'orbit';this.start=null;this.controls.enabled=this.mode==='orbit';this.persp.fov=v.fov||55;
    const flat=this.mode==='orbit'&&v.projection&&v.projection.half>0&&Number.isFinite(v.projection.half);
    this.camera=this.controls.object=flat?this.ortho:this.persp;
    const eye=new T.Vector3().fromArray(v.eye),target=new T.Vector3().fromArray(v.target);
    this.photoDistance=eye.distanceTo(target);this.persp.near=Math.max(.001,this.scale/10000);this.persp.far=Math.max(this.scale*40,this.photoDistance*4);
    if(flat){this.half=v.projection.half;this.ortho.zoom=v.projection.zoom>0&&Number.isFinite(v.projection.zoom)?v.projection.zoom:1;this.ortho.near=.01;this.ortho.far=this.photoDistance+this.scale*4;this.fitOrtho()}
    this.controls.minDistance=this.persp.near*3;this.controls.maxDistance=this.persp.far*.6;
    this.camera.position.copy(eye);this.controls.target.copy(target);this.camera.lookAt(target);this.persp.updateProjectionMatrix();if(this.controls.enabled)this.controls.update();this.render();
  }
  step(sign){if(this.mode!=='eye')return;const dir=this.camera.getWorldDirection(new T.Vector3());dir.y=0;dir.normalize();this.camera.position.addScaledVector(dir,sign*this.scale*.012);this.render()}
  snapshot(){const eye=this.camera.position;const target=this.mode==='eye'?eye.clone().addScaledVector(this.camera.getWorldDirection(new T.Vector3()),this.photoDistance):this.controls.target;
    const state={eye:eye.toArray(),target:target.toArray(),mode:this.mode,fov:this.persp.fov};
    if(this.camera===this.ortho)state.projection={half:this.half,zoom:this.ortho.zoom};
    return state}
  get flat(){return this.camera===this.ortho}
}
