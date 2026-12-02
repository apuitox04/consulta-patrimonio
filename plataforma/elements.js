const T=window.THREE;
const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export class Elements{
  constructor(root,scene){
    this.scene=scene;this.items=new Map();this.owners=new WeakMap();this.initialLayers=new WeakMap();this.meshes=[];this.saved=[];this.selected=null;this.materials=new WeakMap();this.swatches=new Map();
    const walk=(o,owner,path)=>{
      const d=o.userData||{},r=d.registro_patrimonial;
      if(r||d.guid||(!owner&&o.isMesh)){
        const preferred=String(d.guid||path),id=this.items.has(preferred)?path:preferred,title=r?.name||o.name||'Pieza';
        const item={id,title,code:r?.code||'',level:r?.level||'',type:d.clase||'',record:r||{},node:o,order:this.items.size};
        item.search=clean([title,item.code,item.level,item.type,id].join(' '));this.items.set(id,item);owner=item;
      }
      if(o.isMesh){this.meshes.push(o);this.initialLayers.set(o,o.layers.mask);if(owner)this.owners.set(o,owner)}
      o.children.forEach((c,i)=>walk(c,owner,path+'/'+i));
    };
    walk(root,null,'0');
  }
  find(term){const words=clean(term).trim().split(/\s+/);return [...this.items.values()].filter(item=>words.every(w=>item.search.includes(w)))}
  clear(){
    for(const line of this.saved){
      line.parent?.remove(line);line.geometry.dispose();line.material.dispose();
    }
    this.saved=[];this.selected=null;
  }
  mark(id){
    this.clear();const item=this.items.get(id);if(!item){if(this.ghosted)this.style();return}
    for(const mesh of this.meshes){
      if(this.owners.get(mesh)!==item)continue;
      const edges=new T.EdgesGeometry(mesh.geometry,32);
      const material=new T.LineBasicMaterial({color:0xbb783a,transparent:true,opacity:.88,depthWrite:false});
      const line=new T.LineSegments(edges,material);line.renderOrder=2;mesh.add(line);this.saved.push(line);

    }
    this.selected=item;if(this.ghosted)this.style();
  }
  // Flat colour per documented condition of one attribute; an empty attribute restores the model's materials.
  // `colorOf` gives the colour of a piece, or is null to restore the model's materials.
  paint(colorOf){this.colorOf=colorOf;this.style()}
  // See-through display: every piece but the selected one becomes a faint veil.
  ghost(on){this.ghosted=on;this.style()}
  style(){
    for(const mesh of this.meshes){
      const original=this.materials.get(mesh)||mesh.material,owner=this.owners.get(mesh);
      this.materials.set(mesh,original);
      if(this.ghosted&&(!owner||owner!==this.selected)){
        if(!this.veil)this.veil=new T.MeshBasicMaterial({color:0xa9c4dc,transparent:true,opacity:.11,depthWrite:false,side:T.DoubleSide});
        mesh.material=this.veil;continue;
      }
      if(!this.colorOf){mesh.material=original;continue}
      const color=this.colorOf(owner),clear=!Array.isArray(original)&&original.transparent;
      const side=Array.isArray(original)?T.FrontSide:original.side;
      // Neighbouring pieces of one condition take slightly different depths of the same hue so they stay distinguishable.
      const depth=[1,.8,.92,.74,.86][(owner?.order||0)%5],key=color+clear+side+depth;
      let swatch=this.swatches.get(key);
      if(!swatch){
        // Mostly self-lit so the rendered colour stays close to the legend swatch, with enough shading to read the form.
        const tone=new T.Color(color).convertSRGBToLinear();
        swatch=new T.MeshLambertMaterial({color:tone.clone().multiplyScalar(.65*depth),emissive:tone.multiplyScalar(.3*depth),toneMapped:false,side,transparent:clear,opacity:clear?.4:1});
        this.scene.fill?.(swatch);this.swatches.set(key,swatch);
      }
      mesh.material=swatch;
    }
  }
  dispose(){this.ghosted=false;this.paint(null);this.clear();this.veil?.dispose();this.veil=null;for(const swatch of this.swatches.values())swatch.dispose();this.swatches.clear()}
  hit(e){return this.pick(e)?.item}
  // With `snap`, the point moves to a vertex of the hit triangle when one lies within 14 px of the pointer.
  pick(e,snap=false){
    const {camera,renderer}=this.scene,rect=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    function inScene(o){for(let n=o;n;n=n.parent)if(!n.visible)return false;return true}
    const hit=ray.intersectObjects(this.meshes,false).find(h=>inScene(h.object)&&renderer.clippingPlanes.every(p=>p.distanceToPoint(h.point)>=0));
    if(!hit)return null;
    const result={item:this.owners.get(hit.object),point:hit.point.clone(),snapped:false},position=hit.object.geometry.attributes.position;
    if(snap&&hit.face&&position){
      const corner=new T.Vector3();let reach=14;
      for(const index of [hit.face.a,hit.face.b,hit.face.c]){
        corner.fromBufferAttribute(position,index).applyMatrix4(hit.object.matrixWorld);const shown=corner.clone().project(camera);
        const gap=Math.hypot((shown.x+1)/2*rect.width-(e.clientX-rect.left),(1-shown.y)/2*rect.height-(e.clientY-rect.top));
        if(gap<reach){reach=gap;result.point.copy(corner);result.snapped=true}
      }
    }
    return result;
  }
}
