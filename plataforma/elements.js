const T=window.THREE;
const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export class Elements{
  constructor(root,scene){
    this.scene=scene;this.items=new Map();this.owners=new WeakMap();this.initialLayers=new WeakMap();this.meshes=[];this.saved=[];this.selected=null;
    const walk=(o,owner,path)=>{
      const d=o.userData||{},r=d.registro_patrimonial;
      if(r||d.guid||(!owner&&o.isMesh)){
        const preferred=String(d.guid||path),id=this.items.has(preferred)?path:preferred,title=r?.name||o.name||'Pieza';
        const item={id,title,code:r?.code||'',level:r?.level||'',type:d.clase||'',record:r||{},node:o};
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
    this.clear();const item=this.items.get(id);if(!item)return;
    for(const mesh of this.meshes){
      if(this.owners.get(mesh)!==item)continue;
      const edges=new T.EdgesGeometry(mesh.geometry,32);
      const material=new T.LineBasicMaterial({color:0xbb783a,transparent:true,opacity:.88,depthWrite:false});
      const line=new T.LineSegments(edges,material);line.renderOrder=2;mesh.add(line);this.saved.push(line);

    }
    this.selected=item;
  }
  hit(e){
    const {camera,renderer}=this.scene,rect=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    function inScene(o){for(let n=o;n;n=n.parent)if(!n.visible)return false;return true}
    const hit=ray.intersectObjects(this.meshes,false).find(h=>inScene(h.object)&&renderer.clippingPlanes.every(p=>p.distanceToPoint(h.point)>=0));
    return hit&&this.owners.get(hit.object);
  }
}
