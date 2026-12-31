import { type GoodId, type Inventory } from './types.ts';

// Shared camera-space calibration. The smaller rug fills only the right foreground.
// y is the ground contact, never the center of the image; standing vessels can
// overlap slightly in depth while flat goods form closely spaced low piles.
export const BAYS: Record<GoodId,{x:number;y:number;width:number;depth:number;size:number;span:number;stepX:number;stepY:number}> = {
  water:   {x:59.7,y:81.2,width:10.8,depth:6.3,size:7.3,span:.64,stepX:.50,stepY:.78},
  food:    {x:72.1,y:81.2,width:11.6,depth:6.1,size:7.3,span:1.16,stepX:.86,stepY:1.10},
  fuel:    {x:84.5,y:81.2,width:10.8,depth:6.3,size:7.4,span:.63,stepX:.50,stepY:.78},
  medicine:{x:57.7,y:95.6,width:13.2,depth:8.6,size:8.1,span:.91,stepX:.83,stepY:1.02},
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
export type RugUnit={key:string;good:GoodId;x:number;y:number;width:number;size:number;angle:number;variant:number;ghost?:boolean};
export const cargoSpritePath=(unit:Pick<RugUnit,'good'|'variant'>)=>`city-scenes/vardesh/cargo-v3-${unit.good}-${unit.variant}.webp`;
export const rugArt=(unit:Pick<RugUnit,'good'|'variant'>)=>RUG_ART[unit.good][unit.variant];
export type RugGhost=RugUnit & {ghost:true};
const countOf=(inv:Inventory,good:GoodId)=>Math.max(0,Math.floor(inv[good]??0));

// Choose the largest *shared physical scale* that fits the number of objects.
// Dense piles use touching neighbors and back-to-front layering; large stocks
// shrink only when their close-packed footprint cannot fit the allotted rug bay.
function pile(good:GoodId,count:number):RugUnit[] {
  if(count<=0)return [];
  const bay=BAYS[good];
  let cols=1,size=0,best=0;
  const flat=good!=='water'&&good!=='fuel';
  for(let candidate=1;candidate<=count;candidate++){
    const rows=Math.ceil(count/candidate);
    const byWidth=bay.width/(bay.span+(candidate-1)*bay.stepX);
    const byDepth=rows===1?Infinity:bay.depth/((rows-1)*bay.stepY);
    const fit=Math.min(bay.size,byWidth,byDepth);
    const score=fit*(flat?1+Math.min(3,candidate-1)*.075:1);
    if(score>best+.0001){cols=candidate;size=fit;best=score;}
  }
  const rows=Math.ceil(count/cols),stepX=size*bay.stepX,stepY=size*bay.stepY;
  return Array.from({length:count},(_,i)=>{
    const col=i%cols,row=Math.floor(i/cols),rowCount=Math.min(cols,count-row*cols);
    const angle=((i*53+Object.keys(BAYS).indexOf(good)*47)%13)-6;
    const variant=i%3;
    const jitterX=count>1?(((i*7)%5)-2)*stepX*.017:0;
    const jitterY=count>1?(((i*3)%5)-2)*stepY*.023:0;
    return {key:`${good}:${i}`,good,x:bay.x+(col-(rowCount-1)/2)*stepX+jitterX,
      y:Math.max(bay.y-bay.depth,Math.min(bay.y,bay.y-(rows-1-row)*stepY+jitterY)),size,width:size*RUG_ART[good][variant].scale,angle,variant};
  });
}
export function rugUnits(inv:Inventory):RugUnit[] {
  return (Object.keys(BAYS) as GoodId[]).flatMap(good=>pile(good,countOf(inv,good))).sort((a,b)=>a.y-b.y||a.x-b.x);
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
