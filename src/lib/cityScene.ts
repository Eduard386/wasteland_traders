import { type GoodId, type Inventory } from './types.ts';

// The long side crosses the trader's feet, the shallow side faces the city.
// Camera-space percentages: only the foreground is occupied; the far edge
// leaves open ground between the textile and the buildings.
export const RUG_PLACEMENT={left:50.5,top:76.2,width:46.5,height:22.7} as const;
// Same physical object, slightly different angular size at different depths.
// A stack uses the base's ground contact for all its layers.
export const rugPerspective=(groundY:number)=>.94+.12*Math.max(0,Math.min(1,(groundY-RUG_PLACEMENT.top)/RUG_PLACEMENT.height));
// Each commodity has a fixed world size, independent of inventory quantity.
// Sizes calibrate the physical silhouette, rather than the transparent
// square sprite: a charge pack is much smaller than a water flask, while
// roasted beetles and repair kits have approximately the same longest axis.
type Bay={x:number;y:number;width:number;depth:number;size:number;span:number;stepX:number;stepY:number;columns:2|3};
export const BAYS: Record<GoodId,Bay> = {
  water:   {x:60.7,y:87.1,width:12.5,depth:5.5,size:8.8,span:.64,stepX:.47,stepY:.58,columns:3},
  food:    {x:74.0,y:87.1,width:13.7,depth:5.1,size:7.6,span:1.08,stepX:.74,stepY:.65,columns:2},
  fuel:    {x:87.2,y:87.1,width:12.4,depth:5.5,size:8.8,span:.63,stepX:.48,stepY:.58,columns:3},
  medicine:{x:60.2,y:97.3,width:14.7,depth:5.9,size:6.35,span:.91,stepX:.71,stepY:.80,columns:3},
  ammo:    {x:74.1,y:97.3,width:14.5,depth:5.9,size:5.0,span:1.12,stepX:.79,stepY:.95,columns:3},
  scrap:   {x:87.9,y:97.3,width:14.4,depth:5.9,size:8.4,span:.91,stepX:.74,stepY:.82,columns:2},
};

// Visible-alpha bounding boxes in the 336px sprite canvas, and optical scale.
// Side-on flat goods are deliberately wider than a foreshortened front view;
// matching the longest bounding-box side alone made them look physically smaller.
type ArtBox={left:number;top:number;width:number;height:number;scale:number};
const art=(x:number,y:number,w:number,h:number,scale=1):ArtBox=>({left:x/336*100,top:y/336*100,width:w/336*100,height:h/336*100,scale});
export const RUG_ART:Record<GoodId,readonly ArtBox[]>={
  water:[art(65,30,206,302),art(76,30,183,302),art(78,30,179,302)],
  food:[art(17,118,302,214,1.18),art(27,30,281,302),art(17,162,302,170,1.19)],
  fuel:[art(69,30,198,302),art(66,30,203,302),art(85,30,166,302)],
  medicine:[art(17,142,302,190),art(17,147,302,185),art(17,124,302,208)],
  ammo:[art(17,115,302,217,1.23),art(19,30,297,302),art(17,130,302,202,1.23)],
  scrap:[art(17,136,302,196),art(17,153,302,179),art(17,135,302,197)]
};
export type RugUnit={key:string;good:GoodId;x:number;y:number;width:number;size:number;angle:number;variant:number;groundX:number;groundY:number;layer:number;ghost?:boolean};
export const cargoSpritePath=(unit:Pick<RugUnit,'good'|'variant'>)=>`city-scenes/vardesh/cargo-v3-${unit.good}-${unit.variant}.webp`;
export const rugArt=(unit:Pick<RugUnit,'good'|'variant'>)=>RUG_ART[unit.good][unit.variant];
export type RugGhost=RugUnit & {ghost:true};
const countOf=(inv:Inventory,good:GoodId)=>Math.max(0,Math.floor(inv[good]??0));

// The crate-like goods can be stacked on their broad faces. Mix two- and
// three-high stacks with loose units; the pattern is stable as stock changes.
const STACKS:Partial<Record<GoodId,{capacities:readonly number[];lift:number;slide:number}>>={
  medicine:{capacities:[2,3,1,2,3,1],lift:.23,slide:.12},
  ammo:{capacities:[3,2,1,3,2,1],lift:.205,slide:.10},
  scrap:{capacities:[2,3,1,2,3,1],lift:.24,slide:.12},
};

// Ground depth orders independent piles. Within each pile higher layers must
// paint over the base even though their visual contact point is further up.
export const rugDrawOrder=(a:RugUnit,b:RugUnit)=>a.groundY-b.groundY||a.groundX-b.groundX||a.layer-b.layer;

// A pile's ground slot is a function of its index only: stacking, buying
// and selling never relocate or rescale an item that survives the change.
// Ordinary cargo fills two rows. Very large stocks use staggered overlapping
// positions in the same bounded bay, rather than shrinking the sprites.
function groundSlot(bay:Bay,site:number,stacked:boolean){
  const {x,y,columns,size,depth}=bay;
  const maxCenter=Math.max(0,(bay.width-size*bay.span*rugPerspective(y))/2-(stacked ? .35 : 0));
  const stepX=Math.min(size*bay.stepX,2*maxCenter/(columns-1));
  const stepY=Math.min(depth*.82,size*bay.stepY);
  if(site<columns*2){
    const row=Math.floor(site/columns),col=site%columns;
    const offset=columns===3?[0,-1,1][col]:[-.5,.5][col];
    const stagger=columns===2&&row===1?(col===0?.18:-.18)*stepX:0;
    return {groundX:x+offset*stepX+stagger,
      groundY:y-row*stepY-(site%3)*.10};
  }
  const i=site-columns*2+1;
  const u=(i*.6180339887498949)%1,v=(i*.7548776662466927)%1;
  return {groundX:x+(u*2-1)*maxCenter,groundY:y-v*depth};
}
function pile(good:GoodId,count:number):RugUnit[] {
  if(count<=0)return [];
  const bay=BAYS[good],stack=STACKS[good],size=bay.size;
  const units:RugUnit[]=[];
  const goodIndex=Object.keys(BAYS).indexOf(good);
  for(let site=0;units.length<count;site++){
    const capacity=stack?.capacities[site%stack.capacities.length]??1;
    const {groundX,groundY}=groundSlot(bay,site,!!stack);
    const direction=(site+goodIndex)%2===0?1:-1;
    const perspective=rugPerspective(groundY);
    for(let layer=0;layer<capacity&&units.length<count;layer++){
      const i=units.length,variant=i%3;
      const angle=((i*53+goodIndex*47)%13)-6;
      units.push({key:`${good}:${i}`,good,groundX,groundY,layer,
        x:groundX+direction*layer*size*(stack?.slide??0)*perspective,
        y:groundY-layer*size*(stack?.lift??0)*perspective,
        size,width:size*RUG_ART[good][variant].scale*perspective,angle,variant});
    }
  }
  return units;
}
export function rugUnits(inv:Inventory):RugUnit[] {
  return (Object.keys(BAYS) as GoodId[]).flatMap(good=>pile(good,countOf(inv,good))).sort(rugDrawOrder);
}
// A missing item is a selectable ghost, not a unit of stock or a trade draft.
export function rugGhosts(inv:Inventory):RugGhost[] {
  return (Object.keys(BAYS) as GoodId[]).filter(good=>countOf(inv,good)===0).map(good=>({...pile(good,1)[0],key:`ghost:${good}`,ghost:true}));
}
export function rugChange(before:readonly RugUnit[],after:readonly RugUnit[]){
  const oldKeys=new Set(before.map(item=>item.key)),newKeys=new Set(after.map(item=>item.key));
  return {
    added:new Set(after.filter(item=>!oldKeys.has(item.key)).map(item=>item.key)),
    removed:before.filter(item=>!newKeys.has(item.key)),
  };
}
export function rugTargets(inv:Inventory){
  const units=[...rugUnits(inv),...rugGhosts(inv)];
  return (Object.keys(BAYS) as GoodId[]).map(good=>{
    const group=units.filter(unit=>unit.good===good);
    const left=Math.max(0,Math.min(...group.map(unit=>unit.x+unit.width*(rugArt(unit).left/100-.5))));
    const right=Math.min(100,Math.max(...group.map(unit=>unit.x+unit.width*((rugArt(unit).left+rugArt(unit).width)/100-.5))));
    const top=Math.max(0,Math.min(...group.map(unit=>unit.y+unit.width*(rugArt(unit).top/100-.98)*1.7778)));
    const bottom=Math.min(100,Math.max(...group.map(unit=>unit.y+unit.width*((rugArt(unit).top+rugArt(unit).height)/100-.98)*1.7778)));
    return {good,count:countOf(inv,good),left,top,width:right-left,height:bottom-top};
  });
}
export const CITY_SCENE_IDS=['rust_town','metal_hill','iron_wells','ash_depot','dusty_oasis','bottle_cap_canyon','salt_flats','cinder_crossing','dunham','marlow','brookfield','garrison'] as const;
export function cityScenePath(cityId:string){
  const id=CITY_SCENE_IDS.includes(cityId as typeof CITY_SCENE_IDS[number])?cityId:'rust_town';
  return `city-scenes/${id==='rust_town'?'vardesh':id}/courtyard-${id==='iron_wells'?'v2':'v3'}.webp`;
}
