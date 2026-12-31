import { travelDays } from './regions.ts';
import { gangForRoad } from './gangs.ts';
import { tideLoadingSuspended } from './pilotWorld.ts';
import { factionPolicy, factionFreightPriority } from './factionEconomy.ts';
import { sameFaction } from './war.ts';
import { getRoad } from './graph.ts';
import { createRNG } from './random.ts';
import { activeEpidemic, transmitAtArrival } from './epidemic.ts';
import { activeFire } from './fire.ts';
import { activeBreakdown } from './industry.ts';
import { roadRisk, freightRisk, raisedRaidRisk, patrolledRisk } from './roadThreat.ts';
import { recordTraffic } from './roadActivity.ts';
import { dailyDemand, dailyProduction, GOOD_IDS, stockOf, WAREHOUSE_CAPACITY, withStock, quoteItem } from './markets.ts';
import { GOODS, type Caravan, type FreightDelivery, type FreightLoss, type FreightOrder, type FreightOutfit, type FreightExpense, type GoodId, type Road, type World } from './types.ts';

export const MAX_CARGO = 6;
const TARGET_RESERVE_DAYS = 6;
const REPLACEMENT_SCRAP = 2;
type RoadClosed = (road: Road) => boolean;
interface Route { days: number; distance: number; cost: number; risk: number; first: { to: string; length: number } }
export type FreightStyle = 'cautious'|'balanced'|'reckless';
export function freightStyle(seed: number, origin: string): FreightStyle {
  return createRNG(seed,0,`outfit:${origin}`).choice(['cautious','balanced','reckless'] as const);
}
const emptyOutfit = (): FreightOutfit => ({generation:1,launches:0,delivered:0,lost:0,failedContracts:0,replacementNeeded:false});

// Real orders describe yesterday's deficit, not live stocks. On the first
// dispatch of a fresh world only, take a snapshot of today's demand.
export function freightOrders(world: World): FreightOrder[] {
  return world.cities.flatMap(city => GOOD_IDS.flatMap(good => {
    const state=world.cityStates[city.id], demand=dailyDemand(city.id,good);
    const additional=good==='scrap'?state.repairParts??0:good==='medicine'?3*(state.clinicDemand??0):good==='water'?state.fireWater??0:0;
    const quantity=Math.max(0,TARGET_RESERVE_DAYS*demand+additional-stockOf(state)[good]);
    return quantity?[{cityId:city.id,good,quantity}]:[];
  }));
}

// Physical closures are shared with freight dispatchers. Danger, however,
// is inferred from the local radio archive and ordinary road risk. Different
// outfits can rationally choose different paths or make costly mistakes.
function routeFinder(world: World, closed: RoadClosed) {
  const ids=world.cities.map(city=>city.id).sort(), roads=world.roads.filter(road=>!closed(road)&&sameFaction(world,road.from,road.to));
  const cache=new Map<string,Map<string,Route>>();
  return (from:string,to:string,style:FreightStyle):Route|undefined=>{
    const key=`${from}:${style}`;
    if(!cache.has(key)){
      const routes=new Map<string,Route>(),pending=new Set(ids), distances=new Map([[from,0]]);
      const riskWeight=(style==='cautious'?9:style==='balanced'?3:0)*factionPolicy(world,from).routeRiskScale;
      const estimates=new Map(roads.map(r=>{
        // Freight dispatchers have their own yesterday's local road watch,
        // independent of the player's public radio publication/archive.
        const local=r.from===from||r.to===from;
        const yesterday=local?(world.events??[]).find(e=>
          (e.kind==='bandits'||e.kind==='patrol')&&e.startsAt<world.tick&&e.endsAt>=world.tick&&
          ((e.from===r.from&&e.to===r.to)||(e.from===r.to&&e.to===r.from))):undefined;
        return [r,yesterday?.kind==='bandits'?raisedRaidRisk(r.risk):yesterday?.kind==='patrol'?patrolledRisk(r.risk):r.risk];
      }));
      while(pending.size){
        const next=[...pending].reduce((best,id)=>(distances.get(id)??Infinity)<(distances.get(best)??Infinity)?id:best);
        const cost=distances.get(next);if(cost===undefined)break;
        pending.delete(next);
        for(const road of roads){
          const neighbor=road.from===next?road.to:road.to===next?road.from:undefined;
          if(!neighbor||!pending.has(neighbor))continue;
          const risk=estimates.get(road)!;
          const days=travelDays(world,road);
          const candidate=cost+days+riskWeight*risk;
          if(candidate>=(distances.get(neighbor)??Infinity))continue;
          const prior=routes.get(next);
          const first=next===from?{to:neighbor,length:days}:prior!.first;
          distances.set(neighbor,candidate);
          routes.set(neighbor,{days:(prior?.days??0)+days,distance:(prior?.distance??0)+road.length,cost:candidate,
            risk:1-(1-(prior?.risk??0))*(1-risk),first});
        }
      }
      cache.set(key,routes);
    }
    return cache.get(key)?.get(to);
  };
}

export function caravanDelayed(world: World, caravan: Caravan, closed: RoadClosed): boolean {
  if (!caravan.leg) return caravan.cityId !== caravan.destination;
  const road = getRoad(caravan.cityId, caravan.leg.to, world.roads);
  return !road || closed(road);
}

export function cargoSummary(cargo: Pick<Caravan, 'good' | 'quantity'>[]): string {
  const totals = new Map<GoodId, number>();
  for (const item of cargo) totals.set(item.good, (totals.get(item.good) ?? 0) + item.quantity);
  return GOOD_IDS.filter(good => totals.has(good)).map(good => `${GOODS[good]} ×${totals.get(good)}`).join(', ');
}

// Pure daily freight step. Every cargo unit stays in stock or a convoy, or
// is explicitly lost/spent. No NPC currency or teleporting stock.
export function advanceFreight(world: World, closed: RoadClosed, options: { hollowTideLoading?: boolean } = {}): World {
  let cityStates = { ...world.cityStates };
  let events = world.events, activityWorld=world;
  const outfits=Object.fromEntries(world.cities.map(city=>[city.id,{...(world.freightOutfits?.[city.id]??emptyOutfit())}]));
  const expenses:FreightExpense[]=[];
  const expense=(origin:string,good:GoodId,quantity:number,reason:FreightExpense['reason'])=>{
    if(quantity<=0)return;
    const state=cityStates[origin],stock=stockOf(state);
    cityStates[origin]=withStock(state,{...stock,[good]:stock[good]-quantity});
    expenses.push({origin,good,quantity,reason});
  };
  const epidemicWorld = () => ({ ...world, events, cityStates });
  const legFor = (cityId: string, first: Route['first']) => {
    const exposure=activeEpidemic(epidemicWorld(),cityId)?.severity;
    return {...first,remaining:first.length,departedAt:world.tick,...(exposure?{exposure}:{})};
  };
  const caravans: Caravan[] = [],deliveries: FreightDelivery[] = [];
  const freightLosses: FreightLoss[] = (world.freightLosses ?? []).filter(loss=>loss.tick>=world.tick-2);
  const route=routeFinder(world,closed);
  const returnPurchases=new Map<string,number>();
  // A convoy can barter its delivery for a small return load. Its payment
  // is the real stock received by the town, not an invented currency.
  function buyReturnCargo(caravan:Caravan,style:FreightStyle):Caravan|undefined{
    if(!world.war?.influence||caravan.returning||caravan.origin===caravan.cityId||!caravan.deliveryCredit)return;
    const city=caravan.cityId,path=route(city,caravan.origin,style);
    if(!path)return;
    const state=cityStates[city],stock=stockOf(state);
    const fuel=Math.ceil(path.distance/2), water=Math.ceil(path.days/3);
    if(stock.fuel-fuel<5*dailyDemand(city,'fuel')+2||stock.water-water<7*dailyDemand(city,'water')+2)return;
    const provisionCost=quoteItem(state,'fuel',fuel,'buy')+quoteItem(state,'water',water,'buy');
    const budget=caravan.deliveryCredit-provisionCost;
    if(budget<=0)return;
    const afterProvisions=withStock(state,{...stock,fuel:stock.fuel-fuel,water:stock.water-water});
    const proposals=GOOD_IDS.flatMap(good=>{
      if(good===caravan.good||dailyProduction(city,good)<=dailyDemand(city,good))return [];
      const available=afterProvisions.stock[good];
      // All arriving outfits share a daily purchase allowance; leave at
      // least three cheap units for local traders and the player.
      const cap=Math.min(3-(returnPurchases.get(city)??0),Math.floor(available/5),MAX_CARGO);
      let quantity=0;
      for(let n=1;n<=cap;n++){
        if(available<n+3||quoteItem(afterProvisions,good,n+3,'buy')!==n+3||quoteItem(afterProvisions,good,n,'buy')>budget)break;
        quantity=n;
      }
      if(!quantity)return [];
      const demand=dailyDemand(caravan.origin,good);
      const score=quoteItem(cityStates[caravan.origin],good,1,'buy')+Math.max(0,8*demand-cityStates[caravan.origin].stock[good])/demand;
      return [{good,quantity,score}];
    }).sort((a,b)=>b.score-a.score||b.quantity-a.quantity);
    const pick=proposals[0];if(!pick)return;
    expense(city,'fuel',fuel,'fuel');
    expense(city,'water',water,'provisions');
    const updated=cityStates[city], current=stockOf(updated);
    cityStates[city]=withStock(updated,{...current,[pick.good]:current[pick.good]-pick.quantity});
    returnPurchases.set(city,(returnPurchases.get(city)??0)+pick.quantity);
    return {id:`${caravan.id}:return`,origin:caravan.origin,destination:caravan.origin,cityId:city,
      good:pick.good,quantity:pick.quantity,returning:true,escorted:caravan.escorted,leg:legFor(city,path.first)};
  }
  const politicalRoute=world.war&&!world.war.influence?routeFinder(world,()=>false):undefined;
  // Snapshot from the preceding freight step is intentionally stale, even
  // when a player has since supplied the destination.
  const orders=world.freightOrders?.orders??freightOrders(world);

  for(const original of world.caravans??[]){
    const caravan:Caravan={...original};
    if(original.leg)caravan.leg={...original.leg};else delete caravan.leg;
    const owner=outfits[caravan.origin]??(outfits[caravan.origin]=emptyOutfit());
    const style=freightStyle(world.seed,caravan.origin);
    // A newly hostile border stops a convoy before the next crossing. Its
    // real cargo stays on the accessible side and is redirected locally.
    if(world.war&&!world.war.influence){
      if(caravan.leg&&!sameFaction(world,caravan.cityId,caravan.leg.to))delete caravan.leg;
      if(caravan.cityId!==caravan.destination&&(!sameFaction(world,caravan.cityId,caravan.destination)||!politicalRoute!(caravan.cityId,caravan.destination,style))){
        caravan.destination=caravan.cityId;delete caravan.leg;owner.failedContracts++;
      }
    }
    if(caravan.leg){
      if(caravanDelayed(world,caravan,closed)){caravans.push(caravan);continue;}
      if(caravan.leg.remaining===caravan.leg.length){
        const road=getRoad(caravan.cityId,caravan.leg.to,world.roads);
        if(road){
          const value=quoteItem(cityStates[caravan.cityId],caravan.good,caravan.quantity,'sell');
          activityWorld=recordTraffic(activityWorld,road,value);
          const rng=createRNG(world.seed,world.tick,`freight:ambush:${caravan.id}:${caravan.cityId}:${caravan.leg.to}`);
          const risk=caravan.escorted===false?roadRisk(world,road)*.85:freightRisk(roadRisk(world,road));
          if(rng.bool(risk)){
            const quantity=world.war?.influence?caravan.quantity:rng.int(Math.ceil(caravan.quantity/2),caravan.quantity+1);
            freightLosses.push({caravanId:caravan.id,from:caravan.cityId,to:caravan.leg.to,destination:caravan.destination,
              good:caravan.good,quantity,tick:world.tick,gangId:gangForRoad(road)});
            caravan.quantity-=quantity;owner.lost+=quantity;
            if(!caravan.quantity){
              owner.failedContracts++;owner.replacementNeeded=true;
              owner.insolventSince=world.tick;
              continue;
            }
          }
        }
      }
      caravan.leg.remaining--;
      if(caravan.leg.remaining>0){caravans.push(caravan);continue;}
      const arrived=transmitAtArrival(epidemicWorld(),caravan.id,caravan.cityId,caravan.leg.to,caravan.leg.exposure);
      events=arrived.events;cityStates=arrived.cityStates;
      caravan.cityId=caravan.leg.to;delete caravan.leg;
    }
    if(caravan.cityId===caravan.destination){
      const state=cityStates[caravan.destination],stock=stockOf(state);
      const quantity=Math.min(caravan.quantity,WAREHOUSE_CAPACITY-stock[caravan.good]);
      if(quantity>0){
        if(world.war?.influence&&!caravan.returning)caravan.deliveryCredit=(caravan.deliveryCredit??0)+quoteItem(state,caravan.good,quantity,'sell');
        cityStates[caravan.destination]=withStock(state,{...stock,[caravan.good]:stock[caravan.good]+quantity});
        deliveries.push({caravanId:caravan.id,cityId:caravan.destination,good:caravan.good,quantity});
        caravan.quantity-=quantity;owner.delivered+=quantity;
        caravan.waitingDays=0;
      }
      if(caravan.quantity>0){
        caravan.waitingDays=(caravan.waitingDays??0)+1;
        // A mistaken contract can tie up the business. After a long queue,
        // go home or seek another dated order rather than wait forever.
        if(caravan.waitingDays>=4){
          const alternatives=orders.filter(o=>o.good===caravan.good&&o.cityId!==caravan.cityId&&o.quantity>0)
            .map(o=>({o,path:route(caravan.cityId,o.cityId,style)})).filter(o=>o.path)
            .sort((a,b)=>a.path!.cost-b.path!.cost);
          const target=alternatives[0]?.o.cityId??caravan.origin;
          const path=route(caravan.cityId,target,style);
          if(path&&target!==caravan.cityId){
            owner.failedContracts++;caravan.destination=target;caravan.leg=legFor(caravan.cityId,path.first);caravan.waitingDays=0;
          }
        }
        caravans.push(caravan);
      }else{
        const back=buyReturnCargo(caravan,style);
        if(back)caravans.push(back);
      }
    }else{
      const next=route(caravan.cityId,caravan.destination,style);
      if(next)caravan.leg=legFor(caravan.cityId,next.first);
      caravans.push(caravan);
    }
  }

  const incoming=new Map<string,number>(),key=(cityId:string,good:GoodId)=>`${cityId}:${good}`;
  const addIncoming=(c:Caravan)=>incoming.set(key(c.destination,c.good),(incoming.get(key(c.destination,c.good))??0)+c.quantity);
  caravans.forEach(addIncoming);
  const busyOrigins=new Set(caravans.map(caravan=>caravan.origin));
  const ids=world.cities.map(city=>city.id).sort();
  for(const origin of ids){
    if(busyOrigins.has(origin))continue;
    const owner=outfits[origin],style=freightStyle(world.seed,origin);
    const sourceStock=stockOf(cityStates[origin]),policy=factionPolicy(world,origin);
    // An outfit whose cart was lost can operate again only after the city
    // funds physical replacement from available scrap above its own reserve.
    if(owner.replacementNeeded&&sourceStock.scrap<REPLACEMENT_SCRAP+2*dailyDemand(origin,'scrap')+(cityStates[origin].repairParts??0))continue;
    let best:{destination:string;good:GoodId;quantity:number;score:number;route:Route;fuel:number;water:number;food:number}|undefined;
    const offlineGood=activeBreakdown(world,origin)?.good;
    const rng=createRNG(world.seed,world.tick,`freight:dispatch:${origin}`);
    for(const good of GOOD_IDS){
      if(good===offlineGood||activeFire(world,origin)?.goods.includes(good))continue;
      if(options.hollowTideLoading!==false&&tideLoadingSuspended(world,origin,good))continue;
      if(dailyProduction(origin,good)<=dailyDemand(origin,good))continue;
      const source=cityStates[origin];
      const available=sourceStock[good]-policy.reserveDays*dailyDemand(origin,good)
        -(good==='scrap'?(source.repairParts??0)+(owner.replacementNeeded?REPLACEMENT_SCRAP:0):good==='medicine'?2*(source.clinicDemand??0):good==='water'?source.fireWater??0:0);
      if(available<=0)continue;
      for(const order of orders){
        if(order.good!==good||order.cityId===origin)continue;
        const destination=order.cityId,demand=dailyDemand(destination,good);
        const deliveredToday=deliveries.filter(d=>d.cityId===destination&&d.good===good).reduce((n,d)=>n+d.quantity,0);
        const deficit=order.quantity-(incoming.get(key(destination,good))??0)-deliveredToday;
        if(deficit<=0)continue;
        const path=route(origin,destination,style);if(!path)continue;
        // Physical convoy supplies: fuel by distance, separate food and
        // water by travel time at the abstract NPC logistics scale.
        const fuel=Math.ceil(path.distance/2), water=Math.ceil(path.days/(world.war?.influence?3:4)), food=world.war?.influence?0:Math.ceil(path.days/5);
        const freeFuel=Math.max(0,sourceStock.fuel-2*dailyDemand(origin,'fuel'));
        const freeFood=Math.max(0,sourceStock.food-2*dailyDemand(origin,'food'));
        const freeWater=Math.max(0,sourceStock.water-2*dailyDemand(origin,'water')-(source.fireWater??0));
        const quantity=Math.min(MAX_CARGO,available,deficit,good==='fuel'?freeFuel-fuel:good==='water'?freeWater-water:good==='food'?freeFood-food:MAX_CARGO);
        if(quantity<=0||freeFuel< fuel||freeFood<food||freeWater<water)continue;
        const score=(deficit/demand+quantity/MAX_CARGO)/(1+.2*(path.days-1)+(style==='cautious'?path.risk*2:style==='balanced'?path.risk*.6:0))
          *(style==='reckless'?.75+.5*rng.next():1)*factionFreightPriority(world,destination,good);
        if(!best||score>best.score)best={destination,good,quantity,score,route:path,fuel,water,food};
      }
    }
    if(best){
      const {destination,good,quantity,route:path,fuel,water,food}=best;
      if(owner.replacementNeeded){
        expense(origin,'scrap',REPLACEMENT_SCRAP,'replacement');
        owner.generation++;owner.replacementNeeded=false;delete owner.insolventSince;
      }
      const source=cityStates[origin],stock=stockOf(source);
      cityStates[origin]=withStock(source,{...stock,[good]:stock[good]-quantity});
      expense(origin,'fuel',fuel,'fuel');
      expense(origin,'water',water,'provisions');
      expense(origin,'food',food,'provisions');
      const current=cityStates[origin],s=stockOf(current);
      const escorted=style!=='reckless'&&path.risk>=(style==='cautious'?.10:.25)*policy.escortRiskScale&&s.ammo>2*dailyDemand(origin,'ammo');
      if(escorted)expense(origin,'ammo',1,'escort');
      const caravan:Caravan={id:`freight:${world.tick}:${origin}`,origin,destination,good,quantity,cityId:origin,
        leg:legFor(origin,path.first),escorted};
      owner.launches++;caravans.push(caravan);addIncoming(caravan);
    }
  }
  const next={...activityWorld,...(events?{events}:{}),cityStates,caravans,deliveries,freightLosses,freightOutfits:outfits,freightExpenses:expenses};
  return {...next,freightOrders:{day:world.tick,orders:freightOrders(next)}};
}
