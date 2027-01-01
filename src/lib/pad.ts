import { GOOD_IDS, unitPrice, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import { GOODS,type GoodId,type Player,type World } from './types.ts';

export const dusk=(tick:number)=>[4,5].includes(tick%16);
export const cargoOrder:GoodId[]=['fuel','medicine','scrap','food','water','ammo'];
export interface Flight {
  day:number; origin:string; cargo:GoodId; due?:number; receipt?:string; reportAt?:number;
}
export function inbound(world:World,p:Player):Flight|undefined {
  if(p.flight?.day===world.tick)return p.flight;
  if(dusk(world.tick)||world.tick%3)return;
  const here=world.cityStates[p.cityId];
  const choices=GOOD_IDS.flatMap(cargo=>world.cities.flatMap(({id})=>{
    if(id===p.cityId)return [];
    const n=Math.min(9,world.cityStates[id].stock[cargo]-2,WAREHOUSE_CAPACITY-here.stock[cargo]);
    if(n<3)return [];
    const change=unitPrice(here,cargo)-unitPrice(here,cargo,here.stock[cargo]+n);
    return [{cargo,origin:id,score:change*10+(p.inv[cargo]?20:0)+n}];
  }));
  const best=choices.sort((a,b)=>b.score-a.score)[0];
  if(best)return {day:world.tick,origin:best.origin,cargo:best.cargo};
}
export function unload(world:World,player:Player){
  const f=player.flight;
  if(!f||f.day!==world.tick||f.receipt)return;
  const here=world.cityStates[player.cityId],there=world.cityStates[f.origin];
  const a={...here.stock},b={...there.stock},g=f.cargo;
  const n=Math.max(0,Math.min(9,b[g]-2,WAREHOUSE_CAPACITY-a[g]));
  a[g]+=n;b[g]-=n;
  const outgoing=GOOD_IDS.filter(k=>k!==g&&b[k]<WAREHOUSE_CAPACITY&&a[k]>2)
    .sort((x,y)=>a[y]-a[x])[0];
  const count=outgoing?Math.min(5,a[outgoing]-2,WAREHOUSE_CAPACITY-b[outgoing]):0;
  if(count){a[outgoing]-=count;b[outgoing]+=count;}
  const receipt=(n?`Freighter unloaded ${n} ${GOODS[g]}.`:`No room for ${GOODS[g]}.`)+
    (count?` Crew bought ${count} ${GOODS[outgoing]}.`:'');
  return {world:{...world,cityStates:{...world.cityStates,
    [player.cityId]:withStock(here,a,world.tick),[f.origin]:withStock(there,b,world.tick)}},
    player:{...player,flight:{...f,receipt}}};
}
