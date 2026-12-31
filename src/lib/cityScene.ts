import { type GoodId, type Inventory } from './types.ts';

// Shared camera-space calibration. The smaller rug fills only the right foreground.
// y is the ground contact, never the center of the image; standing vessels can
// overlap slightly in depth while flat goods form closely spaced low piles.
export const BAYS: Record<GoodId,{x:number;y:number;width:number;depth:number;size:number;span:number;stepX:number;stepY:number}> = {
  water:   {x:60.2,y:81.2,width:10.8,depth:6.3,size:7.3,span:.64,stepX:.50,stepY:.78},
  food:    {x:72.1,y:81.2,width:11.6,depth:6.1,size:7.3,span:1.16,stepX:.86,stepY:1.10},
  fuel:    {x:84.5,y:81.2,width:10.8,depth:6.3,size:7.4,span:.63,stepX:.50,stepY:.78},
  medicine:{x:58.35,y:95.6,width:13.2,depth:8.6,size:8.1,span:.91,stepX:.83,stepY:1.02},
  ammo:    {x:72.1,y:95.6,width:13.6,depth:8.6,size:8.0,span:1.12,stepX:.88,stepY:1.45},
  scrap:   {x:86.6,y:95.6,width:13.1,depth:8.6,size:8.1,span:.91,stepX:.83,stepY:1.05},
};

// Visible-alpha bounding boxes in the 336px sprite canvas, and optical scale.
// Side-on flat goods are deliberately wider than a foreshortened front view;
// matching the longest bounding-box side alone made them look physically smaller.
type ArtBox={left:number;top:number;width:number;height:number;scale:number};
const art=(x:number,y:number,w:number,h:number,scale=1):ArtBox=>({left:x/336*100,top:y/336*100,width:w/336*100,height:h/336*100,scale});
export const RUG_ART:Record<GoodId,readonly ArtBox[]>={
  water:[art(65,30,206,302),art(76,30,183,302),art(78,30,179,302)],
  food:[art(17,118,302,214,1.22),art(27,30,281,302),art(17,162,302,170,1.28)],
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

// Fit the largest shared physical scale to the footprint of the actual piles,
// not to the number of units. Every layer still has its own sprite and key.
function pile(good:GoodId,count:number):RugUnit[] {
  if(count<=0)return [];
  const bay=BAYS[good],stack=STACKS[good];
  const groups:{first:number;count:number}[]=[];
  let first=0;
  while(first<count){
    const capacity=stack?.capacities[groups.length%stack.capacities.length]??1;
    const length=Math.min(capacity,count-first);
    groups.push({first,count:length});first+=length;
  }
  const maxLayer=Math.max(...groups.map(group=>group.count-1));
  const lift=stack?.lift??0,slide=stack?.slide??0;
  let cols=1,size=0,best=0;
  const flat=good!=='water'&&good!=='fuel';
  for(let candidate=1;candidate<=groups.length;candidate++){
    const rows=Math.ceil(groups.length/candidate);
    const byWidth=bay.width/(bay.span+(candidate-1)*bay.stepX+maxLayer*slide);
    const byDepth=rows===1&&maxLayer===0?Infinity:bay.depth/((rows-1)*bay.stepY+maxLayer*lift);
    const fit=Math.min(bay.size,byWidth,byDepth);
    const score=fit*(flat?1+Math.min(3,candidate-1)*.075:1);
    if(score>best+.0001){cols=candidate;size=fit;best=score;}
  }
  const rows=Math.ceil(groups.length/cols),stepX=size*bay.stepX,stepY=size*bay.stepY;
  const goodIndex=Object.keys(BAYS).indexOf(good);
  return groups.flatMap((group,site)=>{
    const col=site%cols,row=Math.floor(site/cols),rowCount=Math.min(cols,groups.length-row*cols);
    const jitterX=groups.length>1?(((site*7)%5)-2)*stepX*.025:0;
    const jitterY=groups.length>1?(((site*3)%5)-2)*stepY*.035:0;
    const groundX=bay.x+(col-(rowCount-1)/2)*stepX+jitterX;
    const minY=bay.y-bay.depth+(group.count-1)*size*lift;
    const groundY=Math.max(minY,Math.min(bay.y,bay.y-(rows-1-row)*stepY+jitterY));
    const direction=(site+goodIndex)%2===0?1:-1;
    return Array.from({length:group.count},(_,layer)=>{
      const i=group.first+layer,variant=i%3;
      const angle=((i*53+goodIndex*47)%13)-6;
      return {key:`${good}:${i}`,good,groundX,groundY,layer,
        x:groundX+direction*layer*size*slide,y:groundY-layer*size*lift,
        size,width:size*RUG_ART[good][variant].scale,angle,variant};
    });
  });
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
