import { dailyDemand, stockOf, withStock } from './markets.ts';
import type { FactionExpense, FactionId, GoodId, World } from './types.ts';

export interface FactionPolicy {
  reserveDays: number;
  escortRiskScale: number;
  routeRiskScale: number;
  contractMultipliers: readonly number[];
}
const independent: FactionPolicy = {reserveDays:8,escortRiskScale:1,routeRiskScale:1,contractMultipliers:[.55,.70,.85,1,1,1.20]};
export const FACTION_POLICY: Readonly<Record<FactionId,FactionPolicy>> = {
  north: {reserveDays:8,escortRiskScale:.85,routeRiskScale:1.10,contractMultipliers:[.80,.90,.90,1,1,1.10]},
  south: {reserveDays:8,escortRiskScale:1.05,routeRiskScale:.90,contractMultipliers:[.55,.70,.85,1,1.20,1.35]},
};
export function factionPolicy(world: Pick<World,'war'>, cityId: string): FactionPolicy {
  if(world.war?.influence)return independent;
  const owner=world.war?.owners[cityId];
  return owner?FACTION_POLICY[owner]:independent;
}
export const factionFront = (world: World, cityId:string) =>
  world.roads.some(r=>(r.from===cityId||r.to===cityId)&&world.war?.owners[r.from]!==world.war?.owners[r.to]);
export function localCrisis(world: World, cityId:string) {
  return (world.events??[]).some(e=>'cityId' in e&&e.cityId===cityId&&e.startsAt<=world.tick&&(e.endsAt===null||e.endsAt>world.tick)&&
    ['epidemic','fire','drought','breakdown'].includes(e.kind));
}
// Freight responds to ownership now, not to the settlement's initial allegiance.
// House Vareth dispatchers prioritize military supply; Union towns prioritize crises.
export function factionFreightPriority(world: World, destination:string, good:GoodId) {
  if(world.war?.influence)return localCrisis(world,destination)?1.2:1;
  const faction=world.war?.owners[destination];
  if(faction==='north'&&factionFront(world,destination)&&(good==='fuel'||good==='ammo'))return 1.25;
  if(faction==='south'&&localCrisis(world,destination))return 1.20;
  if(faction==='south'&&['food','water','medicine'].includes(good))return 1.08;
  return 1;
}
function ownFront(world:World,faction:FactionId) {
  return world.cities.filter(c=>world.war?.owners[c.id]===faction&&factionFront(world,c.id)).map(c=>c.id);
}
function emergency(world:World,id:string) {
  return localCrisis(world,id)||(world.events??[]).some(e=>e.kind==='bandits'&&e.startsAt<=world.tick&&e.endsAt>world.tick&&(e.from===id||e.to===id));
}
// Real, measured overhead. House Vareth maintains a standing frontier organization;
// The Union funds a local emergency response only in a crisis. At most one
// physical unit per faction per three days, no phantom stock or battle buff.
export function advanceFactionEconomy(world: World): World {
  const expenses:FactionExpense[]=[];
  if(!world.war||world.war.winner||world.tick===0||world.tick%3!==0)return {...world,factionExpenses:expenses};
  const cityStates={...world.cityStates};
  for(const faction of ['north','south'] as const){
    const eligible=ownFront(world,faction).filter(id=>faction==='north'||emergency(world,id));
    const goods:GoodId[]=faction==='north'?['fuel','ammo']:['fuel','scrap'];
    const candidates=eligible.flatMap(id=>goods.map(good=>{
      const state=cityStates[id],stock=stockOf(state);
      const reserve=3*dailyDemand(id,good)+(good==='scrap'?(state.repairParts??0):0);
      return {id,good,surplus:stock[good]-reserve};
    })).filter(x=>x.surplus>0).sort((a,b)=>b.surplus-a.surplus||a.id.localeCompare(b.id)||a.good.localeCompare(b.good));
    const selected=candidates[0];if(!selected)continue;
    const {id,good}=selected,state=cityStates[id],stock=stockOf(state);
    cityStates[id]=withStock(state,{...stock,[good]:stock[good]-1});
    expenses.push({cityId:id,faction,good,quantity:1,day:world.tick,reason:faction==='north'?'requisition':'emergency'});
  }
  return {...world,cityStates,factionExpenses:expenses};
}
