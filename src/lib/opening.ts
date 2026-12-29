// A seeded dilemma, not a forced quest: two real markets, a funded relief
// request, and the trader can ignore either. The world remains free to evolve.
import { createRNG } from './random.ts';
import { CLINIC_DEMAND, dailyDemand, dailyProduction, GOOD_IDS, withStock } from './markets.ts';
import type { ContractOffer, EpidemicEvent, Road, World } from './types.ts';

export function openingSituation(world:World,start:string,closed:(road:Road)=>boolean):World {
  if(!world.war)return world;
  const rng=createRNG(world.seed,0,'opening-choice');
  const routes=world.roads.filter(r=>(r.from===start||r.to===start)&&!closed(r)).map(r=>({id:r.from===start?r.to:r.from,days:r.length,tie:rng.next()}))
    .sort((a,b)=>a.days-b.days||a.tie-b.tie);
  if(!routes.length)return world;
  const clinic=routes.find(r=>dailyProduction(r.id,'medicine')<=dailyDemand(r.id,'medicine'))??routes[0];
  const market=routes.find(r=>r.id!==clinic.id)??{id:start,days:0};
  const clinicState=world.cityStates[clinic.id],marketState=world.cityStates[market.id];
  const rewardGood=GOOD_IDS.filter(g=>g!=='medicine'&&dailyProduction(clinic.id,g)>dailyDemand(clinic.id,g))
    .sort((a,b)=>clinicState.stock[b]-clinicState.stock[a])[0];
  // All current non-medicine-producing settlements have a specialty.
  if(!rewardGood||clinicState.stock[rewardGood]<4)return world;
  const event:EpidemicEvent={id:`epidemic:0:${clinic.id}`,kind:'epidemic',cityId:clinic.id,startsAt:0,endsAt:null,severity:2,treatedToday:0};
  const quantity=4,rewardQuantity=2,offerId=`opening:${clinic.id}:medicine`;
  const offer:ContractOffer={id:offerId,cityId:clinic.id,faction:world.war.owners[clinic.id],good:'medicine',quantity,rewardGood,rewardQuantity,offeredAt:0,expiresAt:4,strategic:false};
  return {...world,opening:{clinic:clinic.id,market:market.id,offerId,quantity,rewardGood,rewardQuantity},
    events:[...(world.events??[]),event],cityStates:{...world.cityStates,
      [clinic.id]:withStock(clinicState,{...clinicState.stock,medicine:1},0,clinicState.repairParts,CLINIC_DEMAND),
      [market.id]:withStock(marketState,{...marketState.stock,medicine:Math.min(marketState.stock.medicine,2)})},
    war:{...world.war,offers:[...world.war.offers,offer]}};
}
