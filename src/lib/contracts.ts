import { satisfyNeeds, survivalFailure } from './survival.ts';
import { changeReputation } from './reputation.ts';
import { accountCivicStock, recordPlayerSupply } from './civicAid.ts';
import { isHomeRequest } from './opening.ts';
import { legacyOf, issueHomeLetter, receiveRecognition, recordDeliveryMemory, recordFailureMemory } from './legacy.ts';
import { factionPolicy } from './factionEconomy.ts';
import { dailyDemand, dailyProduction, GOOD_IDS, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import { createRNG } from './random.ts';
import { addJournal, markDeliveryAccepted, markDeliveryResolved } from './journal.ts';
import { canEnter, FACTION_NAMES, factionOf, isFront, relation, rival, isCircuit, shiftInfluence } from './war.ts';
import { GOODS, type ActiveContract, type ContractOffer, type GoodId, type Player, type World } from './types.ts';

export const MAX_ACTIVE_CONTRACTS=2;
export const MIN_CIRCUIT_DELIVERY=3;
export const MAX_CIRCUIT_DELIVERY=6;
// Different institutions value different supplies, but real needs and
// payment capacity always gate requests. Neither side owns the market.
export const CIRCUIT_REQUEST_PREFERENCES:Readonly<Record<'north'|'south'|'civic',readonly GoodId[]>>={
  north:['fuel','ammo','scrap'],
  south:['water','food','medicine'],
  civic:[],
};

const failurePenalty=18;
const name=(world:World,id:string)=>world.cities.find(c=>c.id===id)?.name??id;
const note=(world:World,player:Player,detail:string)=>addJournal(player,{day:world.tick,kind:'contract',title:'',detail});
const urgentNeed=(world:World,cityId:string,good:GoodId)=>{
  const s=world.cityStates[cityId];
  const extra=good==='scrap'?(s.repairParts??0):good==='water'?s.fireWater??0:good==='medicine'?(s.clinicDemand??0)*3:0;
  return Math.max(0,4*dailyDemand(cityId,good)+extra+(isFront(world,cityId)&&['ammo','fuel'].includes(good)?3:0)-s.stock[good]);
};
export function refreshContracts(world:World):World {
  const war=world.war;
  if(!war||war.winner)return world;
  const offers=war.offers.filter(o=>o.expiresAt>=world.tick&&(isCircuit(world)||factionOf(world,o.cityId)===o.faction)&&
    (!isCircuit(world)||!o.id.startsWith('circuit:')||o.quantity>=MIN_CIRCUIT_DELIVERY));
  if(isCircuit(world)){
    for(const city of world.cities){
      const stock=world.cityStates[city.id].stock;
      const rng=createRNG(world.seed,world.tick,`circuit-orders:${city.id}`);
      for(const issuer of ['north','south','civic'] as const){
        if(offers.some(o=>o.cityId===city.id&&(o.civic?issuer==='civic':o.faction===issuer)))continue;
        const needs=GOOD_IDS.filter(g=>urgentNeed(world,city.id,g)>=1||stock[g]<=5*dailyDemand(city.id,g)||world.tick===0).sort((a,b)=>{
          const preference=(g:GoodId)=>CIRCUIT_REQUEST_PREFERENCES[issuer].includes(g)?2:0;
          return (urgentNeed(world,city.id,b)+preference(b))-(urgentNeed(world,city.id,a)+preference(a));
        });
        if(!needs.length||!rng.bool(.85))continue;
        // A meaningful consignment, not a one-unit errand. Both the cargo
        // and the promised payment must fit the real destination warehouse.
        const candidates=needs.flatMap(good=>{
          const rewardGood=GOOD_IDS.filter(g=>g!==good&&stock[g]-4>=Math.ceil(MIN_CIRCUIT_DELIVERY*1.5))
            .sort((a,b)=>stock[b]-stock[a])[0];
          if(!rewardGood)return [];
          const capacity=Math.min(MAX_CIRCUIT_DELIVERY,WAREHOUSE_CAPACITY-stock[good],Math.floor((stock[rewardGood]-4)/1.5));
          if(capacity<MIN_CIRCUIT_DELIVERY)return [];
          return [{good,rewardGood,capacity}];
        });
        if(!candidates.length)continue;
        const pool=candidates.slice(0,3);
        const preferred=pool.filter(c=>CIRCUIT_REQUEST_PREFERENCES[issuer].includes(c.good));
        const {good,rewardGood,capacity}=rng.choice([...pool,...preferred]);
        const quantity=Math.min(capacity,Math.max(MIN_CIRCUIT_DELIVERY,rng.int(3,5),urgentNeed(world,city.id,good)+2));
        const rewardQuantity=Math.min(stock[rewardGood]-4,Math.ceil(quantity*rng.choice([1.5,1.75,2])));
        const civic=issuer==='civic'?(good==='medicine'?'Clinic':good==='scrap'?'Workshop':'Relief office'):undefined;
        offers.push({id:`circuit:${world.tick}:${city.id}:${issuer}:large`,cityId:city.id,faction:issuer==='civic'?'north':issuer,good,quantity,rewardGood,rewardQuantity,offeredAt:world.tick,expiresAt:world.tick+4,strategic:false,...(civic?{civic}: {})});
      }
    }
    return {...world,war:{...war,offers}};
  }
  const occupied=new Set(offers.map(o=>o.cityId));
  for(const city of world.cities){
    if(occupied.has(city.id))continue;
    const stock=world.cityStates[city.id].stock, faction=factionOf(world,city.id)!;
    const rng=createRNG(world.seed,world.tick,`contract:${city.id}`);
    // Each town publishes at most one dated request, funded by a local
    // production surplus. No RNG can conjure a reward without real stock.
    if(!rng.bool(.40))continue;
    const needs=GOOD_IDS.map(g=>({g,need:urgentNeed(world,city.id,g)})).filter(n=>n.need>=2)
      .sort((a,b)=>b.need-a.need||a.g.localeCompare(b.g));
    for(const {g,need} of needs){
      const quantity=Math.min(5,Math.max(3,need+1));
      const strategic=isFront(world,city.id)&&(g==='fuel'||g==='ammo');
      // A delivery is an economic/political choice, not a guaranteed mint.
      // Offers span below-par, par and premium physical-unit payouts. The
      // actual trading value depends on markets, cargo and travel provisions.
      const multiplier=rng.choice(factionPolicy(world,city.id).contractMultipliers)+(strategic ? .10 : 0);
      const payment=Math.max(2,Math.round(quantity*multiplier));
      const possible=GOOD_IDS.filter(x=>x!==g&&dailyProduction(city.id,x)>dailyDemand(city.id,x)&&stock[x]-6>=payment)
        .sort((a,b)=>stock[b]-stock[a]||a.localeCompare(b));
      if(!possible.length)continue;
      const rewardGood=possible[0], rewardQuantity=payment;
      offers.push({id:`order:${world.tick}:${city.id}:${g}`,cityId:city.id,faction,good:g,quantity,rewardGood,rewardQuantity,
        offeredAt:world.tick,expiresAt:world.tick+rng.int(2,5),strategic});
      break;
    }
  }
  return {...world,war:{...war,offers}};
}

// Reachable destinations within four travel days leave at least two days of
// slack on the six-day contract. Don't use hidden road hazards in this search.
export const CONTRACT_TRAVEL_BUDGET = 4;
export function deliveryReach(world: World, player: Player): Map<string, number> {
  const distance = new Map<string, number>([[player.cityId, 0]]);
  const visited = new Set<string>();
  while (true) {
    const next = [...distance].filter(([id]) => !visited.has(id)).sort((a,b) => a[1]-b[1])[0];
    if (!next) break;
    const [id, days] = next;
    visited.add(id);
    for (const road of world.roads) {
      const destination = road.from === id ? road.to : !isCircuit(world)&&road.to === id ? road.from : undefined;
      if (!destination || !canEnter(world, player, destination)) continue;
      const cost = days + road.length;
      if (cost <= CONTRACT_TRAVEL_BUDGET && cost < (distance.get(destination) ?? Infinity)) distance.set(destination, cost);
    }
  }
  distance.delete(player.cityId);
  return distance;
}

// Accepting is deliberately explicit; an ignored offer never harms reputation.
export function availableContracts(world:World,player:Player):ContractOffer[]{
  if(!world.war||world.war.winner||!canEnter(world,player,player.cityId))return [];
  const reachable=deliveryReach(world,player);
  if(isCircuit(world))return world.war.offers.filter(o=>!(world.tick===0&&o.offeredAt===0&&o.civic==='Relief office'&&o.cityId===player.cityId)&&(o.cityId===player.cityId||world.roads.some(r=>r.from===player.cityId&&r.to===o.cityId))&&o.expiresAt>=world.tick&&!player.contracts?.some(c=>c.cityId===o.cityId&&c.faction===o.faction&&c.civic===o.civic)&&world.cityStates[o.cityId].stock[o.rewardGood]>=o.rewardQuantity+2).sort((a,b)=>Number(b.cityId===player.cityId)-Number(a.cityId===player.cityId)||a.expiresAt-b.expiresAt||a.id.localeCompare(b.id));
  return world.war.offers.filter(o=>(reachable.has(o.cityId)||isHomeRequest(world,o)&&o.cityId===player.cityId)&&o.expiresAt>=world.tick&&
    factionOf(world,player.cityId)===o.faction&&factionOf(world,o.cityId)===o.faction&&canEnter(world,player,o.cityId)&&
    !player.contracts?.some(c=>c.cityId===o.cityId)&&world.cityStates[o.cityId].stock[o.rewardGood]>=o.rewardQuantity+2)
    .sort((a,b)=>Number(b.strategic)-Number(a.strategic)||((reachable.get(a.cityId)??0)-(reachable.get(b.cityId)??0))||a.expiresAt-b.expiresAt||a.id.localeCompare(b.id));
}
// Keep the reception queue readable. Reserve at least one advertised slot
// for a genuine multi-leg route when one is available.
export function postedContracts(world:World,player:Player):ContractOffer[]{
  const offers=availableContracts(world,player);
  if(isCircuit(world)){
    // Advertise one real request per reachable destination, including the
    // current town, rather than using one slot per issuer all in this town.
    const destinations=[...world.roads.filter(r=>r.from===player.cityId).map(r=>r.to),player.cityId];
    const groups=destinations.map(id=>offers.filter(o=>o.cityId===id)).filter(g=>g.length);
    let combinations:ContractOffer[][]=[[]];
    for(const group of groups)combinations=combinations.flatMap(slots=>group.map(offer=>[...slots,offer]));
    const issuer=(offer:ContractOffer)=>offer.civic?'civic':offer.faction;
    const score=(slots:ContractOffer[])=>new Set(slots.map(issuer)).size*4+
      Number(slots.some(o=>!o.civic&&o.faction==='north'))+Number(slots.some(o=>!o.civic&&o.faction==='south'));
    const best=Math.max(...combinations.map(score));
    const rng=createRNG(world.seed,world.tick,`contract-board:${player.cityId}`);
    return rng.choice(combinations.filter(slots=>score(slots)===best));
  }
  const direct=world.cities.find(city=>city.id===player.cityId)?.neighbors??[];
  const distant=offers.find(offer=>offer.cityId!==player.cityId&&!direct.includes(offer.cityId));
  const opening=world.tick===0?offers.find(o=>o.id===world.opening?.offerId):undefined;
  const selected=opening?[opening,...offers.filter(o=>o.id!==opening.id).slice(0,2)]:offers.slice(0,3);
  if(distant&&selected.length===3&&!selected.some(offer=>offer.cityId!==player.cityId&&!direct.includes(offer.cityId)))selected[2]=distant;
  return selected;
}
export function acceptContract(world:World,player:Player,id:string){
  if((player.contracts?.length??0)>=MAX_ACTIVE_CONTRACTS)return null;
  const offer=availableContracts(world,player).find(o=>o.id===id);
  if(!offer||!world.war)return null;
  const state=world.cityStates[offer.cityId];
  const contract:ActiveContract={...offer,acceptedAt:world.tick,dueAt:world.tick+6};
  // Payment is physically set aside at acceptance; even a later crisis
  // cannot make a promised reward evaporate.
  const next={...world,cityStates:{...world.cityStates,[offer.cityId]:withStock(state,{...state.stock,[offer.rewardGood]:state.stock[offer.rewardGood]-offer.rewardQuantity})},
    war:{...world.war,offers:world.war.offers.filter(o=>o.id!==id)}};
  const updated=markDeliveryAccepted(world,{...player,contracts:[...(player.contracts??[]),contract]},offer);
  return {world:accountCivicStock(world,next),player:updated};
}
export function canDeliver(world:World,player:Player,contract:ActiveContract){
  return !world.war?.winner&&!survivalFailure(player)&&world.tick<=contract.dueAt&&contract.cityId===player.cityId&&
    canEnter(world,player,player.cityId)&&(isCircuit(world)||factionOf(world,contract.cityId)===contract.faction)&&
    (player.inv[contract.good]??0)>=contract.quantity&&world.cityStates[contract.cityId].stock[contract.good]+contract.quantity<=WAREHOUSE_CAPACITY;
}
export function deliverContract(world:World,player:Player,id:string){
  const contract=player.contracts?.find(c=>c.id===id);
  if(!contract||!canDeliver(world,player,contract))return null;
  const state=world.cityStates[contract.cityId];
  const inv={...player.inv,[contract.good]:(player.inv[contract.good]??0)-contract.quantity,
    [contract.rewardGood]:(player.inv[contract.rewardGood]??0)+contract.rewardQuantity};
  if(!inv[contract.good])delete inv[contract.good];
  const next={...world,cityStates:{...world.cityStates,[contract.cityId]:withStock(state,{...state.stock,[contract.good]:state.stock[contract.good]+contract.quantity})}};
  let updated:Player=markDeliveryResolved(world,{...player,inv,contracts:player.contracts!.filter(c=>c.id!==id),completedContracts:(player.completedContracts??0)+1},id,'delivered');
  updated=satisfyNeeds(updated,world.tick);
  // The neighbors' one-time civilian request is neither a military
  // delivery nor a political contract. It uses the same physical escrow.
  if(isHomeRequest(world,contract)){
    const legacy=legacyOf(updated);
    updated={...updated,legacy:{...legacy,homeReliefDelivered:contract.quantity}};
    return {world:recordPlayerSupply(world,next,contract.cityId,{[contract.good]:contract.quantity},{}),player:issueHomeLetter(next,updated,contract.cityId,contract.faction,contract.quantity)};
  }
  if(isCircuit(world)){
    const supplied=recordPlayerSupply(world,next,contract.cityId,{[contract.good]:contract.quantity},{});
    if(contract.civic)return {world:supplied,player:updated};
    updated=recordDeliveryMemory(changeReputation(world,updated,contract.faction,12),contract.faction,contract.quantity);
    return {world:shiftInfluence(supplied,contract.cityId,contract.faction,Math.max(2,contract.quantity)),player:receiveRecognition(supplied,updated)};
  }
  updated=changeReputation(world,updated,contract.faction,contract.strategic?15:12);
  // All contracted supplies strengthen a side, although military goods on
  // the frontier are a stronger political signal. Ordinary barter stays neutral.
  updated=changeReputation(world,updated,rival(contract.faction),contract.strategic?-12:-8);
  updated=recordDeliveryMemory(updated,contract.faction,contract.quantity);
  return cancelHostileContracts(recordPlayerSupply(world,next,contract.cityId,{[contract.good]:contract.quantity},{}),receiveRecognition(next,updated));
}

function release(world:World,contract:ActiveContract){
  const state=world.cityStates[contract.cityId];
  // The escrow is a separate physical cache. If the warehouse has filled,
  // unused reward beyond capacity is discarded; never create extra stock.
  const n=Math.min(contract.rewardQuantity,WAREHOUSE_CAPACITY-state.stock[contract.rewardGood]);
  return {...world,cityStates:{...world.cityStates,[contract.cityId]:withStock(state,{...state.stock,[contract.rewardGood]:state.stock[contract.rewardGood]+n})}};
}
// Migrate the retired introductory delivery without affecting ordinary city
// requests, existing rewards, reputation, or the player's cargo.
export function removeIntroDelivery(world:World,player:Player):{world:World;player:Player}{
  if(!isCircuit(world))return {world,player};
  const start=player.homeCityId??player.journal?.find(n=>n.kind==='start')?.cityId??(world.tick===0?player.cityId:undefined);
  const retired=(offer:ContractOffer)=>offer.id===world.opening?.offerId||
    (offer.offeredAt===0&&offer.cityId===start&&offer.civic==='Relief office');
  let next=world;
  for(const contract of player.contracts??[])if(retired(contract))next=release(next,contract);
  const war=next.war!;
  const clean={...next,war:{...war,offers:war.offers.filter(o=>!retired(o))}};
  delete clean.opening;
  return {world:clean,player:{...player,contracts:player.contracts?.filter(c=>!retired(c)),
    journal:player.journal?.filter(n=>!(n.delivery&&retired(n.delivery.offer))&&
      !(n.day===0&&n.kind==='memory'&&n.detail.includes('Mae needs four medpacks')))}};
}
function fail(world:World,player:Player,contract:ActiveContract,captured:boolean){
  const updated=note(world,markDeliveryResolved(world,{...player,contracts:player.contracts!.filter(c=>c.id!==contract.id),
    failedContracts:(player.failedContracts??0)+Number(!captured)},contract.id,captured?'voided':'failed'),captured?
    `The contract in ${name(world,contract.cityId)} was voided after the town changed hands. No blame attached.`:
    isHomeRequest(world,contract)?'The clinic request expired without delivery. Its payment was returned to the warehouse.':
    contract.civic ? `The ${contract.civic} request in ${name(world,contract.cityId)} expired. Its payment was returned to the warehouse.` :
    `Failed to deliver ${GOODS[contract.good]} to ${name(world,contract.cityId)}. ${FACTION_NAMES[contract.faction]} has lost confidence in you.`);
  return {world:release(world,contract),player:captured||contract.civic||isHomeRequest(world,contract)?updated:recordFailureMemory(changeReputation(world,updated,contract.faction,-failurePenalty),contract.cityId)};
}
// Closing gates voids the already accepted orders immediately, releases their
// physical payment once, and never secretly penalizes an impossible delivery.
export function cancelHostileContracts(world:World,player:Player):{world:World;player:Player}{
  let result={world,player};
  if(isCircuit(world))return result;
  for(const c of player.contracts??[]){
    if(relation(result.player,c.faction)!=='hostile'&&canEnter(result.world,result.player,c.cityId))continue;
    const next=markDeliveryResolved(result.world,{...result.player,contracts:result.player.contracts!.filter(order=>order.id!==c.id)},c.id,'voided');
    result={world:release(result.world,c),player:note(result.world,next,'An accepted delivery was cancelled when hostile gates closed. Its payment was returned to the warehouse. No additional penalty.')};
  }
  return result;
}
export function settleContracts(world:World,player:Player):{world:World;player:Player}{
  let result=cancelHostileContracts(world,player);
  for(const c of result.player.contracts??[]){
    const captured=world.war?.captures.some(event=>event.cityId===c.cityId&&event.day>c.acceptedAt&&event.day<=c.dueAt)??false;
    if(!result.player.contracts?.some(order=>order.id===c.id))continue;
    if(captured||world.tick>c.dueAt){
      const failed=fail(result.world,result.player,c,captured);
      result=cancelHostileContracts(failed.world,failed.player);
    }
  }
  return cancelHostileContracts(result.world,result.player);
}
