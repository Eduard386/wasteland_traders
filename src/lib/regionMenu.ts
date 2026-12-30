// Measured, viewport-space geometry. Never use the atlas's transformed
// coordinates for a menu that must escape its clipping and stacking context.
export function regionMenuPosition(anchor:{left:number;top:number;bottom:number;width:number}, box:{width:number;height:number}, viewport:{width:number;height:number}) {
  const left=Math.max(8,Math.min(anchor.left+anchor.width/2-box.width/2,viewport.width-box.width-8));
  const preferredTop=anchor.bottom+box.height+8<=viewport.height?anchor.bottom+5:anchor.top-box.height-5;
  const top=Math.max(8,Math.min(preferredTop,viewport.height-box.height-8));
  return {left,top};
}
