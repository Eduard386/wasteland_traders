// The opening is a real, optional hometown request versus a nearby
// commercial opportunity. Nothing forces the trader to take either one.
import { sameFaction } from './war.ts';
import { createRNG } from './random.ts';
import { CLINIC_DEMAND, dailyDemand, dailyProduction, GOOD_IDS, quoteItem, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import type { ContractOffer, EpidemicEvent, GoodId, Road, World } from './types.ts';

export const isHomeRequest=(world:Pick<World,'opening'>,offer:Pick<ContractOffer,'id'>)=>world.opening?.offerId===offer.id;

export function openingSituation(world:World,start:string,closed:(road:Road)=>boolean):World {
  if(!world.war)return world;
  const rng=createRNG(world.seed,0,'opening-choice');
  const routes=world.roads.filter(r=>(r.from===start||!world.war?.influence&&r.to===start)&&sameFaction(world,r.from,r.to)&&!closed(r)).map(r=>({id:r.from===start?r.to:r.from,days:r.length,tie:rng.next()}))
    .sort((a,b)=>a.days-b.days||a.tie-b.tie);
  if(!routes.length)return world;
  // Prefer a short, open road and a settlement that imports medicine.
  const market=routes.find(r=>r.days===routes[0].days&&dailyProduction(r.id,'medicine')<=dailyDemand(r.id,'medicine'))??routes[0];
  const clinicState=world.cityStates[start],marketState=world.cityStates[market.id];
  const commercialGood=GOOD_IDS.filter(g=>g!=='medicine'&&dailyProduction(market.id,g)>dailyDemand(market.id,g))
    .sort((a,b)=>marketState.stock[b]-marketState.stock[a])[0];
  const rewardGood=GOOD_IDS.filter(g=>g!=='medicine'&&dailyProduction(start,g)>dailyDemand(start,g))
    .sort((a,b)=>clinicState.stock[b]-clinicState.stock[a])[0];
  if(!rewardGood||!commercialGood||clinicState.stock[rewardGood]<4)return world;
  const event:EpidemicEvent={id:`epidemic:0:${start}`,kind:'epidemic',cityId:start,startsAt:0,endsAt:null,severity:2,treatedToday:0};
  const quantity=4,rewardQuantity=2,offerId=`opening:${start}:medicine`;
  const offer:ContractOffer={id:offerId,cityId:start,faction:world.war.owners[start],good:'medicine',quantity,rewardGood,rewardQuantity,offeredAt:0,expiresAt:4,strategic:false,...(world.war?.influence?{civic:'Clinic' as const}:{})};
  // Home has depleted its exchangeable reserves during the outbreak.
  // Another settlement still has a genuine export surplus. Set only
  // initial physical inventories, never special prices or forced trades.
  const homeStock={...clinicState.stock};
  for(const good of GOOD_IDS)homeStock[good]=Math.min(homeStock[good],7);
  homeStock.medicine=0;
  return {...world,opening:{clinic:start,market:market.id,offerId,quantity,rewardGood,rewardQuantity},
    events:[...(world.events??[]),event],cityStates:{...world.cityStates,
      [start]:withStock(clinicState,homeStock,0,clinicState.repairParts,CLINIC_DEMAND),
      [market.id]:withStock(marketState,{...marketState.stock,medicine:0,[commercialGood]:WAREHOUSE_CAPACITY})},
    war:{...world.war,offers:[...world.war.offers,offer]}};
}

// A first-day market rumor is calculated from the actual opening stock,
// never a guaranteed quote or a hidden price override. Compare the same
// physical quantity of medicines on both sides of the choice.
export function openingMarketEstimate(world:World):{good:GoodId;quantity:number}|undefined {
  const o=world.opening;if(!o)return;
  const market=world.cityStates[o.market];
  const budget=quoteItem(market,'medicine',o.quantity,'sell');
  return GOOD_IDS.filter(g=>g!=='medicine'&&dailyProduction(o.market,g)>dailyDemand(o.market,g))
    .map(g=>{
      let quantity=0;
      while(quantity<market.stock[g]&&quoteItem(market,g,quantity+1,'buy')<=budget)quantity++;
      return {good:g,quantity};
    }).sort((a,b)=>b.quantity-a.quantity||a.good.localeCompare(b.good))[0];
}
