import { type GoodId, type Inventory } from './types.ts';

// Six stable physical zones on the same carried rug, in camera coordinates.
// Width and height are allotted to individual objects, not numeric badges.
export const BAYS: Record<GoodId,{x:number;y:number;width:number;height:number;size:number}> = {
  water:{x:58.7,y:79.5,width:12.2,height:13.0,size:5.2},
  food:{x:72.1,y:79.5,width:12.2,height:13.0,size:5.0},
  fuel:{x:86.0,y:79.5,width:13.0,height:13.0,size:5.5},
  medicine:{x:58.7,y:96.5,width:13.0,height:15.0,size:5.5},
  ammo:{x:72.1,y:96.5,width:12.2,height:15.0,size:5.1},
  scrap:{x:86.0,y:96.5,width:13.0,height:15.0,size:5.5},
};
export type RugUnit={key:string;good:GoodId;x:number;y:number;width:number;angle:number;variant:number;ghost?:boolean};
export const cargoSpritePath=(unit:Pick<RugUnit,'good'|'variant'>)=>`city-scenes/vardesh/cargo-v3-${unit.good}-${unit.variant}.webp`;
export type RugGhost=RugUnit & {ghost:true};
const countOf=(inv:Inventory,good:GoodId)=>Math.max(0,Math.floor(inv[good]??0));

// Expand the grid in bands, so adding or removing a few units doesn't
// reshuffle the whole pile. As piles grow, pack smaller objects without hiding
// any; no game/economy capacity is invented just for presentation.
function pile(good:GoodId,count:number):RugUnit[] {
  const bay=BAYS[good];
  const cols=count<=1?1:count<=4?2:count<=9?3:Math.ceil(Math.sqrt(count*1.12));
  const rows=Math.ceil(count/cols);
  const stepX=bay.width/cols,stepY=bay.height/rows;
  const width=Math.min(bay.size,stepX*.98,stepY/1.67);
  return Array.from({length:count},(_,i)=>{
    const col=i%cols,row=Math.floor(i/cols);
    const angle=((i*53+Object.keys(BAYS).indexOf(good)*47)%17)-8;
    const variant=i%3;
    const jitterX=count>1?(((i*7)%5)-2)*stepX*.035:0;
    const jitterY=count>1?(((i*3)%5)-2)*stepY*.025:0;
    return {key:`${good}:${i}`,good,x:bay.x+(col-(cols-1)/2)*stepX+jitterX,y:bay.y-(rows-1-row)*stepY+jitterY,width,angle,variant};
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
    const left=Math.max(0,Math.min(...group.map(unit=>unit.x-unit.width*.50)));
    const right=Math.min(100,Math.max(...group.map(unit=>unit.x+unit.width*.50)));
    const top=Math.max(0,Math.min(...group.map(unit=>unit.y-unit.width*1.63)));
    const bottom=Math.min(100,Math.max(...group.map(unit=>unit.y+unit.width*.15)));
    return {good,count:countOf(inv,good),left,top,width:right-left,height:bottom-top};
  });
}
export const CITY_SCENE_IDS=['rust_town','metal_hill','iron_wells','ash_depot','dusty_oasis','bottle_cap_canyon','salt_flats','cinder_crossing','dunham','marlow','brookfield','garrison'] as const;
export function cityScenePath(cityId:string){
  const id=CITY_SCENE_IDS.includes(cityId as typeof CITY_SCENE_IDS[number])?cityId:'rust_town';
  return `city-scenes/${id==='rust_town'?'vardesh':id}/courtyard-v2.webp`;
}
