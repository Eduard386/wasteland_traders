import { type GoodId, type Inventory } from './types.ts';

// The positions use the common locked camera plate's percentages, never
// the viewport. All six bays stay on the same traveling merchant's rug.
export const BAYS: Record<GoodId,{x:number;y:number;width:number}> = {
  water:{x:58.5,y:76.8,width:6.9},
  food:{x:70,y:75.4,width:5.9},
  fuel:{x:83.2,y:76.8,width:7.1},
  medicine:{x:60.4,y:91.6,width:6.2},
  ammo:{x:72,y:90.8,width:6.1},
  scrap:{x:85.1,y:91.6,width:7.2},
};
export const MAX_VISIBLE_UNITS=8;
export type RugUnit={key:string;good:GoodId;x:number;y:number;width:number};
export type RugGhost=RugUnit & {ghost:true};

function unit(good:GoodId,i:number):RugUnit {
  const bay=BAYS[good],col=i%4,row=Math.floor(i/4);
  return {key:`${good}:${i}`,good,x:bay.x+(col-1.5)*2.15,y:bay.y+row*3.3,width:bay.width*(row?1.03:.96)};
}
export function rugUnits(inv:Inventory):RugUnit[] {
  return (Object.keys(BAYS) as GoodId[]).flatMap(good=>
    Array.from({length:Math.min(MAX_VISIBLE_UNITS,Math.max(0,Math.floor(inv[good]??0)))},(_,i)=>unit(good,i)))
    .sort((a,b)=>a.y-b.y||a.x-b.x);
}
// A missing item is a selectable ghost, not a unit of stock or a trade draft.
export function rugGhosts(inv:Inventory):RugGhost[] {
  return (Object.keys(BAYS) as GoodId[]).filter(good=>!((inv[good]??0)>0)).map(good=>({...unit(good,0),key:`ghost:${good}`,ghost:true}));
}
export function rugOverflow(inv:Inventory) {
  return Object.entries(BAYS).flatMap(([good,bay])=>{
    const count=inv[good as GoodId]??0;
    return count>MAX_VISIBLE_UNITS?[{good:good as GoodId,count,x:bay.x,y:bay.y+5.6}]:[];
  });
}
// One keyboard-accessible hit target per type, encompassing the visible
// pile (or ghost). Tighter bounds for a single unit prevent dead space.
export function rugTargets(inv:Inventory){
  const units=[...rugUnits(inv),...rugGhosts(inv)];
  return (Object.keys(BAYS) as GoodId[]).map(good=>{
    const pile=units.filter(unit=>unit.good===good);
    const left=Math.min(...pile.map(unit=>unit.x-unit.width*.43));
    const right=Math.max(...pile.map(unit=>unit.x+unit.width*.43));
    const top=Math.min(...pile.map(unit=>unit.y-unit.width*1.48));
    const bottom=Math.max(...pile.map(unit=>unit.y+unit.width*.10));
    return {good,count:inv[good]??0,left,top,width:right-left,height:bottom-top};
  });
}
export const CITY_SCENE_IDS=['rust_town','metal_hill','iron_wells','ash_depot','dusty_oasis','bottle_cap_canyon','salt_flats','cinder_crossing','dunham','marlow','brookfield','garrison'] as const;
export function cityScenePath(cityId:string){
  const id=CITY_SCENE_IDS.includes(cityId as typeof CITY_SCENE_IDS[number])?cityId:'rust_town';
  return `city-scenes/${id==='rust_town'?'vardesh':id}/courtyard.webp`;
}
