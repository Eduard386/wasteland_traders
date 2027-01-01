import { FACTION_NAMES, relation } from './factions.ts';
import { presentResidents } from './residents.ts';
import { type FactionId, type Player, type PlayerLegacy, type World } from './types.ts';

export const emptyLegacy=():PlayerLegacy=>({towns:{},delivered:{north:0,south:0},failed:{}});
export const legacyOf=(player:Player)=>player.legacy??emptyLegacy();
const cityName=(world:World,id:string)=>world.cities.find(c=>c.id===id)?.name??id;
export function recordDeliveryMemory(player:Player,faction:FactionId,quantity:number):Player {
  const legacy=legacyOf(player);
  return {...player,legacy:{...legacy,delivered:{...legacy.delivered,[faction]:legacy.delivered[faction]+quantity}}};
}
export function recordFailureMemory(player:Player,cityId:string):Player {
  const legacy=legacyOf(player);
  return {...player,legacy:{...legacy,failed:{...legacy.failed,[cityId]:(legacy.failed[cityId]??0)+1}}};
}
// Calls at committed arrival only. Visiting the same city twice in one day
// (possible in fixtures) never increments the count twice.
export function rememberArrival(world:World,player:Player):Player {
  if(!world.war)return player;
  const faction=world.war.owners[player.cityId],city=player.cityId;
  const legacy=legacyOf(player),prior=legacy.towns[city],same=legacy.lastVisit?.cityId===city&&legacy.lastVisit.day===world.tick;
  if(same)return player;
  const residents=presentResidents(world,city),present=residents.map(r=>r.id);
  const absent=(prior?.knownResidents??[]).filter(id=>!present.includes(id));
  const updated={...legacy,lastVisit:{cityId:city,day:world.tick},towns:{...legacy.towns,[city]:{
    visits:(prior?.visits??0)+1,firstDay:prior?.firstDay??world.tick,lastDay:world.tick,lastOwner:faction,
    knownResidents:[...new Set([...(prior?.knownResidents??[]),...present])],absentResidents:absent}}};
  return {...player,legacy:updated};
}
export function campaignLegacy(world:World,player:Player):string[] {
  const legacy=legacyOf(player),lines:string[]=[];
  const earned=(world.civicAid??[]).filter(a=>a.status==='earned');
  const towns=[...new Set(earned.map(a=>a.cityId))];
  if(towns.length)lines.push(`Your supplies directly helped ${towns.map(id=>cityName(world,id)).join(', ')} treat patients, resolve emergencies or replenish critical reserves.`);
  else lines.push('No verified civilian assistance was directly credited to your supplies.');
  for(const faction of ['north','south'] as const){
    if(legacy.delivered[faction])lines.push(`${legacy.delivered[faction]} contracted supply units delivered to ${FACTION_NAMES[faction]}.`);
    if(relation(player,faction)==='trusted')lines.push(`${FACTION_NAMES[faction]} trusted you as an ally.`);
    else if(relation(player,faction)==='hostile')lines.push(`${FACTION_NAMES[faction]} no longer trusted you.`);
  }
  const visited=Object.keys(legacy.towns).length,absent=Object.values(legacy.towns).flatMap(t=>t.absentResidents);
  if(visited)lines.push(`You visited ${visited} of ${world.cities.length} settlements. ${new Set(absent).size? `${new Set(absent).size} familiar residents were last known to have left their towns.` : 'You made your own way through the basin.'}`);
  return lines;
}
