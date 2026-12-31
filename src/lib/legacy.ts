import { addJournal } from './journal.ts';
import { FACTION_NAMES, relation } from './factions.ts';
import { presentResidents } from './residents.ts';
import { GOODS, type CivicAid, type FactionId, type Keepsake, type Player, type PlayerLegacy, type World } from './types.ts';

export const emptyLegacy=():PlayerLegacy=>({towns:{},keepsakes:[],delivered:{north:0,south:0},failed:{}});
export const legacyOf=(player:Player)=>player.legacy??emptyLegacy();
const cityName=(world:World,id:string)=>world.cities.find(c=>c.id===id)?.name??id;
const personalNote=(world:World,player:Player,detail:string)=>addJournal(player,{day:world.tick,kind:'memory',title:'',detail});
const institution:Record<CivicAid['kind'],string>={clinic:'Clinic',workshop:'Workshops',relief:'Relief Committee',fire:'Fire Crew'};
export const awardNames:Record<Keepsake['kind'],string>={faction:'Service Medal',clinic:'Clinic Thank-you Letter',workshop:'Workshop Certificate',relief:'Relief Medal',fire:'Fire Crew Patch'};
export function awardIssuer(world:World,award:Keepsake) {
  return award.kind==='faction'?FACTION_NAMES[award.faction]:`${cityName(world,award.cityId)} ${institution[award.kind]} · ${FACTION_NAMES[award.faction]}`;
}
export const heldKeepsakes=(player:Player)=>legacyOf(player).keepsakes.filter(a=>a.lostAt===undefined);
function issue(world:World,player:Player,award:Keepsake,detail:string):Player {
  const legacy=legacyOf(player);
  if(legacy.keepsakes.some(a=>a.id===award.id))return player;
  return personalNote(world,{...player,legacy:{...legacy,keepsakes:[...legacy.keepsakes,award]}},detail);
}
// A home-clinic letter thanks the trader for the completed delivery itself.
// Its immediate receipt is separate from the later verified medical outcome.
export function issueHomeLetter(world:World,player:Player,cityId:string,faction:FactionId,quantity:number,day=world.tick):Player {
  const award:Keepsake={id:`civic:${cityId}:clinic`,kind:'clinic',cityId,faction,issuedAt:day,reason:`Delivered ${quantity} medpacks requested by the home clinic`};
  return issue(world,player,award,`${cityName(world,cityId)} Clinic gave me a thank-you letter for the medpack delivery.`);
}
// Repair a prior completed opening delivery without granting a duplicate,
// without changing its old payout, and without guessing a captured issuer.
export function restoreHomeLetter(world:World,player:Player):Player {
  const opening=world.opening,quantity=player.legacy?.homeReliefDelivered;
  if(!opening||!quantity)return player;
  const delivery=player.journal?.find(e=>e.delivery?.offer.id===opening.offerId&&e.delivery.resolution?.kind==='delivered')?.delivery;
  return delivery?.resolution?issueHomeLetter(world,player,opening.clinic,delivery.offer.faction,quantity,delivery.resolution.day):player;
}
export function recordDeliveryMemory(player:Player,faction:FactionId,quantity:number):Player {
  const legacy=legacyOf(player);
  return {...player,legacy:{...legacy,delivered:{...legacy.delivered,[faction]:legacy.delivered[faction]+quantity}}};
}
export function recordFailureMemory(player:Player,cityId:string):Player {
  const legacy=legacyOf(player);
  return {...player,legacy:{...legacy,failed:{...legacy.failed,[cityId]:(legacy.failed[cityId]??0)+1}}};
}
export function receiveRecognition(world:World,player:Player):Player {
  const owner=world.war?.owners[player.cityId];
  if(!owner)return player;
  let next=player;
  const city=cityName(world,player.cityId);
  // Outside the opening letter, civic gifts are issued once per institution, never for flipping
  // stock or merely delivering a contract. All actual successful aid is
  // retained for the epilogue even when that institution already gave a keepsake.
  for(const aid of world.civicAid??[]){
    if(aid.cityId!==player.cityId||aid.status!=='earned'||!aid.issuer)continue;
    const id=`civic:${aid.cityId}:${aid.kind}`;
    const reason=aid.kind==='clinic'?'Provided medicine used in effective treatment during an outbreak':aid.kind==='workshop'?'Provided replacement parts used in a completed repair':aid.kind==='fire'?'Supplied water used to contain a warehouse fire':'Replenished dangerously low provisions through a full day';
    const award:Keepsake={id,kind:aid.kind,cityId:aid.cityId,faction:aid.issuer,issuedAt:world.tick,reason,aidId:aid.id};
    next=issue(world,next,award,`${city} ${institution[aid.kind]} gave me a ${awardNames[aid.kind].toLowerCase()}. ${reason}. (${GOODS[aid.good]} ×${aid.used})`);
  }
  for(const faction of (['north','south'] as const))if(relation(next,faction)==='trusted'){
    const award:Keepsake={id:`faction:${faction}`,kind:'faction',cityId:player.cityId,faction,issuedAt:world.tick,reason:'Recognized as a trusted ally'};
    next=issue(world,next,award,`${FACTION_NAMES[faction]} awarded me its service medal. It is not for sale.`);
  }
  return next;
}
// Calls at committed arrival only. Visiting the same city twice in one day
// (possible in fixtures) never increments the count twice.
export function rememberArrival(world:World,player:Player):Player {
  if(!world.war)return player;
  const faction=world.war.owners[player.cityId],city=player.cityId;
  const legacy=legacyOf(player),prior=legacy.towns[city],same=legacy.lastVisit?.cityId===city&&legacy.lastVisit.day===world.tick;
  if(same)return receiveRecognition(world,player);
  const residents=presentResidents(world,city),present=residents.map(r=>r.id);
  const absent=(prior?.knownResidents??[]).filter(id=>!present.includes(id));
  const updated={...legacy,lastVisit:{cityId:city,day:world.tick},towns:{...legacy.towns,[city]:{
    visits:(prior?.visits??0)+1,firstDay:prior?.firstDay??world.tick,lastDay:world.tick,lastOwner:faction,
    knownResidents:[...new Set([...(prior?.knownResidents??[]),...present])],absentResidents:absent}}};
  return receiveRecognition(world,{...player,legacy:updated});
}
// Local recognition is allowed after every daily step without a new visit.
export function localLegacy(world:World,player:Player):Player {
  if(!world.war||!player.legacy)return player;
  return receiveRecognition(world,player);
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
  if(visited)lines.push(`You visited ${visited} of 12 settlements. ${new Set(absent).size? `${new Set(absent).size} familiar residents were last known to have left their towns.` : 'You made your own way through the basin.'}`);
  const retained=heldKeepsakes(player).length,lost=legacy.keepsakes.length-retained;
  if(retained||lost)lines.push(`You kept ${retained} ${retained===1?'keepsake':'keepsakes'}; ${lost} official ${lost===1?'decoration was':'decorations were'} revoked.`);
  return lines;
}
