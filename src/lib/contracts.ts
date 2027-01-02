import {travelFuelCost} from './regions.ts';
import {capacity} from './workshop.ts';
import { satisfyNeeds, survivalFailure } from './survival.ts';
import { changeReputation } from './reputation.ts';
import { accountCivicStock, recordPlayerSupply } from './civicAid.ts';
import { recordDeliveryMemory, recordFailureMemory } from './legacy.ts';
import { dailyDemand, GOOD_IDS, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import { createRNG } from './random.ts';
import { addJournal, markDeliveryAccepted, markDeliveryResolved } from './journal.ts';
import { FACTION_NAMES, isCircuit, shiftInfluence } from './factions.ts';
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
  return Math.max(0,4*dailyDemand(cityId,good)+extra-s.stock[good]);
};
export function refreshContracts(world:World):World {
  const war=world.war;
  if(!war)return world;
  const offers=war.offers.filter(o=>o.expiresAt>=world.tick&&(!o.id.startsWith('circuit:')||o.quantity>=MIN_CIRCUIT_DELIVERY));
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

// Accepting is deliberately explicit; an ignored offer never harms reputation.
export function availableContracts(world:World,player:Player):ContractOffer[]{
  if(!world.war)return [];
  return world.war.offers.filter(o=>!(world.tick===0&&o.offeredAt===0&&o.civic==='Relief office'&&o.cityId===player.cityId)&&(o.cityId===player.cityId||world.roads.some(r=>r.from===player.cityId&&r.to===o.cityId))&&o.expiresAt>=world.tick&&!player.contracts?.some(c=>c.cityId===o.cityId&&c.faction===o.faction&&c.civic===o.civic)&&world.cityStates[o.cityId].stock[o.rewardGood]>=o.rewardQuantity+2).sort((a,b)=>Number(b.cityId===player.cityId)-Number(a.cityId===player.cityId)||a.expiresAt-b.expiresAt||a.id.localeCompare(b.id));
}
// Keep the reception queue readable. Reserve at least one advertised slot
// for a genuine multi-leg route when one is available.
export function postedContracts(world:World,player:Player):ContractOffer[]{
  const offers=availableContracts(world,player);
    // Advertise one real request per reachable destination, including the
    // current town, rather than using one slot per issuer all in this town.
    const roads=world.roads.filter(r=>r.from===player.cityId);
    let destinations=roads.map(r=>r.to);
    if(world.freeRoutes){
      const draw=createRNG(world.seed,world.tick,`postings:${player.cityId}`);
      // Bound the issuer combinations and keep jobs within tank capacity.
      destinations=roads.filter(r=>travelFuelCost(r,world,player)<=capacity(player))
        .map(r=>({id:r.to,rank:draw.next()})).sort((a,b)=>a.rank-b.rank).slice(0,2).map(r=>r.id);
    }
    destinations.push(player.cityId);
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
export function acceptContract(world:World,player:Player,id:string){
  if((player.contracts?.length??0)>=MAX_ACTIVE_CONTRACTS)return null;
  const offer=availableContracts(world,player).find(o=>o.id===id);
  if(!offer||!world.war)return null;
  const state=world.cityStates[offer.cityId];
  const contract:ActiveContract={...offer,acceptedAt:world.tick};
  // Payment is physically set aside at acceptance; even a later crisis
  // cannot make a promised reward evaporate.
  const next={...world,cityStates:{...world.cityStates,[offer.cityId]:withStock(state,{...state.stock,[offer.rewardGood]:state.stock[offer.rewardGood]-offer.rewardQuantity})},
    war:{...world.war,offers:world.war.offers.filter(o=>o.id!==id)}};
  const updated=markDeliveryAccepted(world,{...player,contracts:[...(player.contracts??[]),contract]},offer);
  return {world:accountCivicStock(world,next),player:updated};
}
export function canDeliver(world:World,player:Player,contract:ActiveContract){
  return !survivalFailure(player)&&contract.cityId===player.cityId&&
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
    const supplied=recordPlayerSupply(world,next,contract.cityId,{[contract.good]:contract.quantity},{});
    if(contract.civic)return {world:supplied,player:updated};
    updated=recordDeliveryMemory(changeReputation(world,updated,contract.faction,12),contract.faction,contract.quantity);
    return {world:shiftInfluence(supplied,contract.cityId,contract.faction,Math.max(2,contract.quantity)),player:updated};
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
function fail(world:World,player:Player,contract:ActiveContract){
  const {cityId,good}=contract;
  const debt=player.fines?.[cityId]??{};
  const fines={...player.fines,[cityId]:{...debt,[good]:(debt[good]??0)+1}};
  const issuer=contract.civic??FACTION_NAMES[contract.faction];
  const updated=note(world,markDeliveryResolved(world,{...player,fines,contracts:player.contracts!.filter(c=>c.id!==contract.id),
    failedContracts:(player.failedContracts??0)+1},contract.id,'failed'),
    `Missed delivery to ${name(world,cityId)} · ${issuer}. Fine on next arrival: ${GOODS[good]} ×1.${contract.civic?'':' Reputation −18.'}`);
  return {world:release(world,contract),player:contract.civic?updated:recordFailureMemory(changeReputation(world,updated,contract.faction,-failurePenalty),contract.cityId)};
}

// Arrival is committed once. Waiting and a forced return are not new stops.
export function settleContracts(world:World,player:Player,from:string):{world:World;player:Player}{
  const city=player.cityId;
  if(from===city)return {world,player};
  const debt={...player.fines?.[city]},inv={...player.inv};
  let next=player;
  for(const good of GOOD_IDS){
    const due=debt[good]??0;
    if(!due)continue;
    const paid=Math.min(due,inv[good]??0);
    if(paid)inv[good]=inv[good]!-paid;
    if(paid===due)delete debt[good];else debt[good]=due-paid;
    next=note(world,next,`${name(world,city)} delivery fine · ${GOODS[good]} ×${paid} paid.${due>paid?` Still owed: ${due-paid}.`:''}`);
  }
  const fines={...player.fines};
  if(Object.keys(debt).length)fines[city]=debt;else delete fines[city];
  let result:{world:World;player:Player}={world,player:{...next,inv,fines}};
  for(const c of player.contracts??[])if(c.cityId!==city)result=fail(result.world,result.player,c);
  return result;
}
