// Keep model and photo at the same display aspect and size when comparing.
// This matches the image frames; it does not register the two camera poses.
export function comparison(layout,modelSlot,photoSlot,viewport,image){
  let aspect=0;
  function fit(){
    if(!aspect)return;
    const width=Math.min(modelSlot.clientWidth,photoSlot.clientWidth,modelSlot.clientHeight*aspect,photoSlot.clientHeight*aspect);
    if(width<=0)return;
    for(const element of [viewport,image]){
      element.style.width=Math.floor(width)+'px';
      element.style.height=Math.floor(width/aspect)+'px';
    }
  }
  const observer=new ResizeObserver(fit);observer.observe(modelSlot);observer.observe(photoSlot);
  return function update(enabled){
    layout.classList.toggle('comparing',enabled);
    aspect=enabled?image.naturalWidth/image.naturalHeight:0;
    if(aspect){fit();return}
    for(const element of [viewport,image]){element.style.removeProperty('width');element.style.removeProperty('height')}
  };
}
