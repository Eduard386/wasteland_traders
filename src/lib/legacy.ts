import { addJournal } from './journal.ts';
import { FACTION_NAMES, canEnter, relation, rival } from './war.ts';
import { presentResidents, residentsOf } from './residents.ts';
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
// Only the issuing authority can take its own medal. A rival town never
// confiscates it. A missed delivery alone is not evidence of enemy aid.
export function medalRevocation(world:World,player:Player,cityId:string):Keepsake|undefined {
  if(world.war?.influence)return undefined;
  const faction=world.war?.owners[cityId];
  if(!faction||!canEnter(world,player,cityId)||relation(player,faction)==='trusted')return;
  const enemy=rival(faction);
  return heldKeepsakes(player).find(a=>a.kind==='faction'&&a.faction===faction&&Math.max(
    legacyOf(player).delivered[enemy]-(a.rivalDeliveriesAtIssue??0),
    (world.warSupport?.[enemy]?.units??0)-(a.rivalBattleSuppliesAtIssue??0))>=8);
}
function loseDecorations(world:World,player:Player):Player {
  const award=medalRevocation(world,player,player.cityId);
  if(!award)return player;
  const legacy=legacyOf(player);
  return personalNote(world,{...player,legacy:{...legacy,keepsakes:legacy.keepsakes.map(a=>a.id===award.id?{...a,lostAt:world.tick,lossReason:'revoked'}:a)}},
    `${cityName(world,player.cityId)}: ${FACTION_NAMES[award.faction]} took back my service medal after I supplied its enemies. They no longer trust me.`);
}
export function receiveRecognition(world:World,player:Player):Player {
  const owner=world.war?.owners[player.cityId];
  if(!owner||!canEnter(world,player,player.cityId))return player;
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
  for(const faction of (world.war?.influence?['north','south'] as const:[owner]))if(relation(next,faction)==='trusted'){
    const award:Keepsake={id:`faction:${faction}`,kind:'faction',cityId:player.cityId,faction,issuedAt:world.tick,reason:'Recognized as a trusted ally',rivalDeliveriesAtIssue:legacyOf(next).delivered[rival(faction)],rivalBattleSuppliesAtIssue:world.warSupport?.[rival(faction)]?.units??0};
    next=issue(world,next,award,`${FACTION_NAMES[faction]} awarded me its service medal. It is not for sale.`);
  }
  return next;
}
// Calls at committed arrival only. Visiting the same city twice in one day
// (possible in fixtures) never increments the count twice.
export function rememberArrival(world:World,player:Player):Player {
  if(!world.war||!canEnter(world,player,player.cityId))return player;
  const faction=world.war.owners[player.cityId],city=player.cityId;
  const legacy=legacyOf(player),prior=legacy.towns[city],same=legacy.lastVisit?.cityId===city&&legacy.lastVisit.day===world.tick;
  if(same)return receiveRecognition(world,player);
  const residents=presentResidents(world,city),present=residents.map(r=>r.id);
  const absent=(prior?.knownResidents??[]).filter(id=>!present.includes(id));
  const newlyAbsent=absent.filter(id=>!prior?.absentResidents.includes(id));
  const returned=(prior?.absentResidents??[]).filter(id=>present.includes(id));
  const updated={...legacy,lastVisit:{cityId:city,day:world.tick},towns:{...legacy.towns,[city]:{
    visits:(prior?.visits??0)+1,firstDay:prior?.firstDay??world.tick,lastDay:world.tick,lastOwner:faction,
    knownResidents:[...new Set([...(prior?.knownResidents??[]),...present])],absentResidents:absent}}};
  let next:Player={...player,legacy:updated};
  for(const id of newlyAbsent){const resident=residentsOf(city,world).find(r=>r.id===id);if(resident)next=personalNote(world,next,`${resident.name}, the ${resident.role}, left ${cityName(world,city)} after it changed hands. I hope they're safe.`);}
  for(const id of returned){const resident=residentsOf(city,world).find(r=>r.id===id);if(resident)next=personalNote(world,next,`${resident.name} has returned to ${cityName(world,city)}.`);}
  return receiveRecognition(world,loseDecorations(world,next));
}
// Waiting in an occupied city can also change its rulers. Local recognition
// is allowed after every committed daily step; it cannot count another visit.
export function localLegacy(world:World,player:Player):Player {
  if(!world.war||!canEnter(world,player,player.cityId)||!player.legacy)return player;
  const prior=player.legacy.towns[player.cityId];
  if(!world.war.influence&&prior&&prior.lastOwner!==world.war.owners[player.cityId])return rememberArrival(world,player);
  return receiveRecognition(world,loseDecorations(world,player));
}
// A personal reflection follows a received capture report, not the hidden
// ownership map. Never invent an injury or claim knowledge of absent people.
export function rememberHomeNews(world:World,player:Player):Player {
  if(!player.homeCityId)return player;
  const legacy=legacyOf(player);
  const seen=new Set(legacy.homeCaptureReports??[]);
  let next=player;
  for(const report of player.reports??[]){
    if(report.kind!=='capture'||report.cityId!==player.homeCityId||seen.has(report.id))continue;
    const again=seen.size>0;
    seen.add(report.id);
    next=personalNote(world,next,again?'Home has changed hands again. I should check on Mae and Len.':'Home. I need to find out whether Mae and Len are safe.');
  }
  return next===player?player:{...next,legacy:{...legacy,homeCaptureReports:[...seen]}};
}
export function campaignLegacy(world:World,player:Player):string[] {
  const legacy=legacyOf(player),lines:string[]=[];
  const earned=(world.civicAid??[]).filter(a=>a.status==='earned');
  const towns=[...new Set(earned.map(a=>a.cityId))];
  if(towns.length)lines.push(`Your supplies directly helped ${towns.map(id=>cityName(world,id)).join(', ')} treat patients, resolve emergencies or replenish critical reserves.`);
  else lines.push('No verified civilian assistance was directly credited to your supplies.');
  if(player.homeCityId){
    const home=player.homeCityId,owner=world.war?.owners[home],town=legacy.towns[home];
    const changes=world.war?.captures.filter(c=>c.cityId===home).length??0;
    lines.push(`Your home, ${cityName(world,home)}, ${owner?`ended under ${FACTION_NAMES[owner]} control`:'survived'}${changes?` after changing hands ${changes} ${changes===1?'time':'times'}`:''}. ${canEnter(world,player,home)?'Its gates remained open to you.':'You could no longer return.'}`);
    if(legacy.homeReliefDelivered)lines.push(`You delivered ${legacy.homeReliefDelivered} medpacks to your own clinic.`);
    if(town?.absentResidents.includes('home-mae'))lines.push('Mae was last known to have left home. Her fate is unknown.');
  }
  for(const faction of ['north','south'] as const){
    const support=world.warSupport?.[faction];
    if(support?.units)lines.push(`${FACTION_NAMES[faction]} used ${support.units} of your fuel cells or charge packs in ${support.battles} ${support.battles===1?'battle':'battles'}.`);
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
