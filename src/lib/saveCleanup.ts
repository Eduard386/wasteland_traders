import type { Player, World } from './types.ts';
import type { TripPresentation } from './tripPresentation.ts';

// Keep the v25 storage key and physical state. Discard retired flags rather
// than allowing an old save (including an in-flight departure) to revive them.
export function cleanCircuitWorld(world:World):World {
  const clean={...world} as World & Record<string,unknown>;
  for(const key of ['factionExpenses','roadOrders','warSupplyTags','warSupport'])delete clean[key];
  if(world.war)clean.war={owners:world.war.owners,influence:world.war.influence,offers:world.war.offers};
  clean.events=world.events?.filter(e=>e.kind!=='washout'&&(e.kind!=='region'||e.effect==='dust-storm'));
  clean.radioReports=world.radioReports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route));
  return clean;
}
export function cleanCircuitPlayer(player:Player):Player {
  const clean={...player} as Player & Record<string,unknown>;
  delete clean.roadOrderReceipts;
  if(player.legacy){
    const {towns,lastVisit,delivered,failed,homeReliefDelivered}=player.legacy;
    clean.legacy={towns,delivered,failed,...(lastVisit?{lastVisit}:{}),...(homeReliefDelivered===undefined?{}:{homeReliefDelivered})};
  }
  clean.reports=player.reports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route));
  clean.journal=player.journal?.filter(n=>!n.report||n.report.kind!=='capture'&&n.report.kind!=='washout'&&(n.report.kind!=='region'||n.report.effect==='dust-storm'&&!!n.report.route));
  return clean;
}
export function cleanCircuitTrip(trip:TripPresentation|null):TripPresentation|null {
  return trip?{...trip,departureWorld:cleanCircuitWorld(trip.departureWorld),departureReports:trip.departureReports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route))}:null;
}

import { createCircuitGraph } from './graph.ts';
const successor=(id:string)=>id==='dunham'?'rust_town':id==='marlow'?'metal_hill':id;
const retained=(id:string)=>successor(id)===id;
const keepCities=<T>(record:Record<string,T>)=>Object.fromEntries(Object.entries(record).filter(([id])=>retained(id)));

// Old trips are already settled. Keep the departure snapshot for playback only.
export function migrateCircuit(world:World,player:Player){
  if(!world.war?.influence||!world.cities.some(c=>!retained(c.id)))return {world,player};
  const graph=createCircuitGraph();
  const cityId=successor(player.cityId);
  const moved:World={...world,...graph,cityStates:keepCities(world.cityStates),
    war:{owners:keepCities(world.war.owners),influence:keepCities(world.war.influence),offers:world.war.offers.filter(o=>retained(o.cityId))},
    caravans:world.caravans?.map(c=>{
      const at=successor(c.cityId);
      return {...c,origin:successor(c.origin),destination:successor(c.destination),cityId:at,
        leg:c.leg&&graph.roads.some(r=>r.from===at&&r.to===c.leg?.to)?c.leg:undefined};
    }),
    events:world.events?.filter(e=>'cityId' in e?retained(e.cityId):'from' in e?retained(e.from)&&retained(e.to):true),
    freightOutfits:world.freightOutfits&&keepCities(world.freightOutfits),
    freightOrders:undefined,freightExpenses:[],freightLosses:[],deliveries:[],radioReports:[],roadActivity:{},
    civicAid:world.civicAid?.filter(a=>retained(a.cityId))};
  const contracts=player.contracts?.map(c=>retained(c.cityId)?c:{...c,cityId:successor(c.cityId),dueAt:Math.max(world.tick+6,c.dueAt)});
  const updated:Player={...player,cityId,homeCityId:player.homeCityId&&successor(player.homeCityId),contracts,reports:[],
    journal:player.journal?.filter(n=>n.day!==world.tick||(!n.report&&(!n.delivery||n.delivery.resolution))).map(n=>n.day===world.tick?{...n,cityId}:n)};
  return {world:moved,player:updated};
}
