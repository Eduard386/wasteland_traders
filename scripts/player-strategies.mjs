// Headless agents see only the local market, topology and received reports.
// They use the exact exported barter, wait, trip and bankruptcy rules.
import { GOOD_IDS, ECONOMIES, quoteItem, stockOf, WAREHOUSE_CAPACITY, dailyDemand, dailyProduction, stockPrice } from '../src/lib/markets.ts';
import { barter, canTrade, isBankrupt, journey, newGame, rest } from '../src/lib/playerRules.ts';
import { rationCount, quoteGuards, travelSupplyCost } from '../src/lib/travel.ts';
import { estimatedRoadRisk, lastWashoutReport, notebookKnowledge, latestThreatReport } from '../src/lib/intelligence.ts';
import { createRNG } from '../src/lib/random.ts';
import { canEnter, isExiled, relation, ownsCount } from '../src/lib/war.ts';
import { travelDays, needleflyBlocked } from '../src/lib/regions.ts';
import { acceptContract, deliverContract, deliveryReach, availableContracts } from '../src/lib/contracts.ts';
import { receiveNotebook } from '../src/lib/notebookReception.ts';
const FOOD = ['food','water'];
const COMMERCIAL = GOOD_IDS.filter(g=>!FOOD.includes(g));

// The ablation benchmark changes one explicit policy setting at a time.
// These are decision heuristics, not extra game rules.
export const FULL_POLICY = Object.freeze({marketNews:true, caravanNews:true, roadNews:true, guards:true, reserve:2, detours:true, diversity:.75, strictAvoid:false});
export function cargoConcentration(inv) {
  const units=COMMERCIAL.map(g=>qty(inv,g)), total=units.reduce((a,b)=>a+b,0);
  return total ? units.reduce((sum,n)=>sum+(n/total)**2,0) : 0;
}
function diversityCost(inv,weight) {
  if(!weight)return 0;
  const commercial=COMMERCIAL.reduce((sum,g)=>sum+qty(inv,g),0);
  return weight*commercial*Math.max(0,cargoConcentration(inv)-1/COMMERCIAL.length);
}
export const STRATEGIES = ['cautious', 'aggressive', 'random', 'fixed-cycle', 'uninformed'];
const CYCLE = ['rust_town','metal_hill','bottle_cap_canyon','dusty_oasis'];
const qty = (inv,g)=>inv[g]??0;
const count = inv=>Object.values(inv).reduce((a,b)=>a+b,0);
const meanWorth = inv=>2*count(inv); // fixed basket unit index; not a live market quote
const side = (road,city)=>road.from===city ? road.to : road.from;

// A random starting city can be outside the old four-town cycle. Follow
// shortest travel-day routes to the cycle before repeating it. No market
// knowledge or hidden events are used for this approach.
export function fixedCycleRoads(world, cityId, roads) {
  const index=CYCLE.indexOf(cityId);
  if(index>=0) return roads.filter(r=>side(r,cityId)===CYCLE[(index+1)%CYCLE.length]);
  const distance=Object.fromEntries(world.cities.map(c=>[c.id,CYCLE.includes(c.id)?0:Infinity]));
  for(let i=0;i<world.cities.length;i++) for(const r of world.roads) {
    distance[r.from]=Math.min(distance[r.from],r.length+distance[r.to]);
    distance[r.to]=Math.min(distance[r.to],r.length+distance[r.from]);
  }
  return roads.filter(r=>r.length+distance[side(r,cityId)]===distance[cityId]);
}


// Deliberately imprecise remote forecast, derived from heard rumors and usual
// production. Knowledge is never read from remote cityStates or world.events.
function forecastStock(player,target,good,tick,memory,roads=[],arrival=tick,caravanNews=false) {
  const report=(player.reports??[]).filter(r=>r.kind==='market'&&r.cityId===target&&r.good===good&&tick-r.day<=4)
    .sort((a,b)=>b.day-a.day)[0];
  const d=dailyDemand(target,good), known=memory?.[target];
  const remembered=known&&tick-known.day<=4&&(!report||known.day>=report.day);
  let stock=remembered?known.stock[good]+(arrival-known.day)*(dailyProduction(target,good)-d):
    report?.condition==='scarce'?2*d:report?.condition==='abundant'?11*d:
    ECONOMIES[target]?.produces.includes(good)?15:ECONOMIES[target]?.needs.includes(good)?3*d:7;
  // Expect a modest shipment, not actual cargo quantity or guaranteed arrival.
  if(caravanNews)for(const r of player.reports??[]){
    if(r.kind!=='caravan'||r.to!==target||r.good!==good||r.day>tick||tick-r.day>4)continue;
    const road=roads.find(x=>side(x,r.from)===r.to&&(x.from===r.from||x.to===r.from));
    if(!road)continue;
    const eta=r.day+road.length;
    if(eta>arrival||eta<=Math.max(remembered?known.day:-1,report?.day??-1)||eta<tick-1)continue;
    if((player.reports??[]).some(l=>l.kind==='freight_loss'&&l.from===r.from&&l.to===r.to&&l.good===good&&l.day>=r.day))continue;
    if(reportedClosed(player,road,tick))continue;
    stock+=3;
  }
  return Math.max(0,Math.min(WAREHOUSE_CAPACITY,stock));
}
const forecastFor=(player,target,tick,memory,roads,arrival,caravanNews)=>Object.fromEntries(GOOD_IDS.map(g=>[g,forecastStock(player,target,g,tick,memory,roads,arrival,caravanNews)]));
function valueAt(inv,target,forecast){
  let value=0;
  for(const g of GOOD_IDS){
    const stock=forecast[g];
    for(let i=1;i<=qty(inv,g);i++)value+=stock+i>WAREHOUSE_CAPACITY?0.5:stockPrice(target,g,stock+i);
  }
  return value;
}
function reportedClosed(player, road, tick) {
  const r=lastWashoutReport(player,road);
  return r?.change==='started' && tick-r.day<=4;
}

// Offer exact legal goods, cheapest opportunity-cost first. Preserve a
// minimum ration buffer. Never inspect remote inventories.
function makeOffer(world,player,good,amount,reserve,target,forecast,exact=false,protect={}) {
  const city=world.cityStates[player.cityId], stock=stockOf(city);
  amount=Math.min(amount,stock[good]);
  if (amount<=0) return null;
  const futures=target?Object.fromEntries(GOOD_IDS.map(g=>[g,stockPrice(target,g,forecast[g]+1)])):null;
  for (let n=amount;n>(exact?amount-1:0);n--) {
    const give={}, take={[good]:n};
    const cost=quoteItem(city,good,n,'buy');
    let value=0, rations=rationCount(player.inv);
    while (value<cost) {
      const options=GOOD_IDS.filter(g=>g!==good&&qty(player.inv,g)-qty(protect,g)>qty(give,g)&&stock[g]+qty(give,g)<WAREHOUSE_CAPACITY&&(!FOOD.includes(g)||rations>reserve))
        .map(g=>{
          const price=quoteItem(city,g,qty(give,g)+1,'sell')-quoteItem(city,g,qty(give,g),'sell');
          const future=futures?.[g]??2;
          return {g,price,score:price/future};
        }).sort((a,b)=>b.score-a.score);
      const item=options[0];if (!item) break;
      if (item.score<=0) break;
      give[item.g]=qty(give,item.g)+1;value+=item.price;
      if (FOOD.includes(item.g)) rations--;
    }
    if (value>=cost&&canTrade(world,player,give,take)) return {give,take};
  }
  return null;
}

function provision(state,desired,metrics,target,forecast,protect={}) {
  for(let i=0;i<2&&rationCount(state.player.inv)<desired;i++) {
    const city=state.world.cityStates[state.player.cityId], stock=stockOf(city);
    const choices=FOOD.filter(g=>stock[g]>0).sort((a,b)=>quoteItem(city,a,1,'buy')-quoteItem(city,b,1,'buy'));
    let result;
    for(const good of choices) {
      const offer=makeOffer(state.world,state.player,good,desired-rationCount(state.player.inv),rationCount(state.player.inv),target,forecast,false,protect);
      if(offer&&(result=barter(state.world,state.player,offer.give,offer.take))) break;
    }
    if(!result)break;
    metrics.trades++;state=result;
  }
  return state;
}

// Bounded lookahead in the current market, using only dated intelligence.
// The result contains actual executable local transactions, not a quote
// from a hidden destination. A policy may choose a poor route anyway.
export function plan(state,road,strategy,memory,policy,contract) {
  const to=side(road,state.player.cityId), reserve=policy?.reserve??(strategy==='cautious'?2:1);
  const m={trades:0,profitTrades:0};
  const informed=strategy!=='fixed-cycle'&&strategy!=='uninformed';
  const notes=notebookKnowledge(state.player);
  const marketNews=policy?.marketNews??informed, roadNews=policy?.roadNews??informed;
  const diversity=policy?.diversity??0;
  const forecast=forecastFor(marketNews?notes:{...state.player,reports:[]},to,state.world.tick,memory,state.world.roads,state.world.tick+road.length,marketNews&&(policy?.caravanNews??informed));
  const protect=contract?{[contract.good]:contract.quantity}:{};
  const rationCargo=contract&&FOOD.includes(contract.good)?contract.quantity:0;
  if(rationCargo&&qty(state.player.inv,contract.good)<rationCargo+travelSupplyCost(state.player.inv,road.length)){
    const missing=rationCargo+travelSupplyCost(state.player.inv,road.length)-qty(state.player.inv,contract.good);
    const offer=makeOffer(state.world,state.player,contract.good,missing,travelSupplyCost(state.player.inv,road.length),to,forecast,true,protect);
    const stocked=offer&&barter(state.world,state.player,offer.give,offer.take);
    if(stocked){state=stocked;m.trades++;}
  }
  let next=provision(state,travelSupplyCost(state.player.inv,road.length)+reserve+rationCargo,m,to,forecast,protect);
  if(rationCount(next.player.inv)<travelSupplyCost(next.player.inv,road.length))return null;
  for(let exchange=0;exchange<(policy?.contracts==='only'?0:2);exchange++){
    const {world,player}=next, baseline=valueAt(player.inv,to,forecast)-diversityCost(player.inv,diversity);
    let best=null,bestValue=baseline+.1;
    for(const g of GOOD_IDS){
      const stock=stockOf(world.cityStates[player.cityId])[g];
      for(const n of [1,2,3,4,6,8,12,16,24].filter(n=>n<=stock)){
        const offer=makeOffer(world,player,g,n,travelSupplyCost(player.inv,road.length)+reserve+rationCargo,to,forecast,true,protect);
        if(!offer)continue;
        const inv={...player.inv};
        for(const g of GOOD_IDS)inv[g]=qty(inv,g)-qty(offer.give,g)+qty(offer.take,g);
        if (rationCount(inv)<travelSupplyCost(inv,road.length)) continue;
        const worth=valueAt(inv,to,forecast)-2*Math.max(0,travelSupplyCost(inv,road.length)-travelSupplyCost(player.inv,road.length));
        // Preserve diverse goods for barter and the reserve as the
        // portfolio grows; selling a crate in a full city has limited value.
        const score=worth-diversityCost(inv,diversity);
        if(score>bestValue){bestValue=score;best=offer;}
      }
    }
    if(!best)break;
    next=barter(next.world,next.player,best.give,best.take);m.trades++;m.profitTrades++;
  }
  const {world,player}=next, knowledge=roadNews?notes:{...player,reports:[]};
  // A human cannot know the precise physical road hazard. Use an ordinary
  // baseline and the latest dated notebook report, with stale reports fading.
  const threat=latestThreatReport(knowledge,road), age=threat?world.tick-threat.day:Infinity;
  const prior={...road,risk:.17};
  const risk=roadNews && age<=6 ? estimatedRoadRisk(knowledge,prior) : prior.risk;
  const quote=(policy?.guards??informed)?quoteGuards(world,player,to):null;
  const before=valueAt(player.inv,to,forecast);
  const charge=quote?valueAt(quote.items,to,forecast):Infinity;
  const severity=threat?.kind==='bandits'&&threat.change==='started'&&age<=6?.875:.65;
  const cautious=strategy==='cautious';
  // Catastrophic inventory loss and a forced return matter more to a
  // survival-first trader than marginal expected trading profit.
  const benefit=before*risk*(severity+.15);
  const guarded=(!contract||qty(player.inv,contract.good)-qty(quote?.items??{},contract.good)>=contract.quantity)&& (policy?.guards??informed)&&!!quote&&rationCount(player.inv)-rationCount(quote.items)>=travelSupplyCost(player.inv,road.length)+Math.min(reserve,1)&&charge<=benefit*(cautious?1.05:.16)&&(!cautious||risk>=.12);
  const remaining=before-(guarded?charge:0)-2*travelSupplyCost(player.inv,road.length)-diversityCost(player.inv,diversity);
  const detours=policy?.detours??informed;
  const score=remaining*(1-(detours?risk:0)*(guarded?0:cautious?1.3:severity*.55))-
    road.length*(cautious?1.4:.4)-
    (detours&&reportedClosed(knowledge,road,world.tick)?(cautious?80:20):0);
  return {state:next,to,guarded,score,trades:m.trades,profitTrades:m.profitTrades};
}

function distanceTo(world,player,target) {
  const distance=Object.fromEntries(world.cities.map(c=>[c.id,c.id===target?0:Infinity]));
  for(let i=0;i<world.cities.length;i++)for(const r of world.roads){
    if(canEnter(world,player,r.from))distance[r.to]=Math.min(distance[r.to],r.length+distance[r.from]);
    if(canEnter(world,player,r.to))distance[r.from]=Math.min(distance[r.from],r.length+distance[r.to]);
  }
  return distance;
}

function chooseContract(state,mode,metrics,memory,policy,replenishOnly=false) {
  const {world,player}=state;
  if(player.contracts?.length){
    const c=player.contracts[0], needed=Math.max(0,c.quantity-qty(player.inv,c.good));
    if(!needed)return state;
    const offer=makeOffer(world,player,c.good,needed,1,null,null,true);
    const stocked=offer&&qty(offer.take,c.good)===needed?barter(world,player,offer.give,offer.take):null;
    if(stocked){metrics.trades++;metrics.procurementTrades++;return stocked;}
    return state;
  }
  if(replenishOnly)return state;
  const posted=new Set((player.journal??[]).filter(e=>e.delivery&&!e.delivery.resolution).map(e=>e.delivery.offer.id));
  const distance=deliveryReach(world,player);
  let plannedRoute;
  if(mode==='hybrid'){
    const choices=world.roads.filter(r=>(r.from===player.cityId||r.to===player.cityId)&&canEnter(world,player,side(r,player.cityId)))
      .map(r=>plan(state,r,'cautious',memory,policy)).filter(Boolean).sort((a,b)=>b.score-a.score);
    plannedRoute=choices[0]?.to;
    if(!plannedRoute||count(player.inv)<16)return state;
  }
  const candidates=availableContracts(world,player).filter(o=>posted.has(o.id)).map(o=>{
    const days=o.cityId===player.cityId?0:distance.get(o.cityId);
    if(days===undefined)return null;
    const needed=Math.max(0,o.quantity-qty(player.inv,o.good));
    const offer=needed?makeOffer(world,player,o.good,needed,travelSupplyCost(player.inv,days)+1,null,null,true):null;
    if(needed&&(!offer||qty(offer.take,o.good)!==needed))return null;
    const forecast=forecastFor(notebookKnowledge(player),o.cityId,world.tick,memory,world.roads,world.tick+days,policy.caravanNews);
    const gain=o.rewardQuantity*stockPrice(o.cityId,o.rewardGood,forecast[o.rewardGood]+1)-o.quantity*stockPrice(o.cityId,o.good,forecast[o.good]+1)-days*2;
    // Baseline and revised policies are identical. Hybrid also values political
    // support and accepts break-even deliveries, but not every losing order.
    if(mode==='hybrid'&&(o.cityId!==plannedRoute||needed||gain< -5&&o.rewardQuantity<o.quantity||
      FOOD.includes(o.good)&&qty(player.inv,o.good)<o.quantity+travelSupplyCost(player.inv,days)+1))return null;
    const factionScore=player.reputation?.[o.faction]??0;
    return {o,offer,score:(o.rewardQuantity-o.quantity)*3-days*2+gain*.25+factionScore*.025-needed};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
  for(const {o,offer} of candidates){
    const stocked=offer?barter(world,player,offer.give,offer.take):state;
    if(!stocked)continue;
    const accepted=acceptContract(stocked.world,stocked.player,o.id);
    if(!accepted)continue;
    if(offer){metrics.trades++;metrics.procurementTrades++;}
    metrics.accepted++;
    if(o.cityId===player.cityId){
      const done=deliverContract(accepted.world,accepted.player,o.id);
      if(done){metrics.deliveryStops++;metrics.contractNetUnits+=o.rewardQuantity-o.quantity;return done;}
    }
    return accepted;
  }
  return state;
}

export function simulatePlayer(seed, strategy, horizon=60, policy, checkpoints=[]) {
  if (!STRATEGIES.includes(strategy)) throw Error('Unknown strategy');
  let state=newGame(seed), end='horizon';
  const memory={};
  const startWorth=meanWorth(state.player.inv);
  const metrics={trades:0,profitTrades:0,procurementTrades:0,profitStops:0,ordinaryProfitStops:0,deliveryStops:0,contractStops:0,accepted:0,contractNetUnits:0,trips:0,ambushes:0,blocked:0,guards:0,guardGoods:0,losses:0,rests:0,days:0,emptySlots:0,slots:0,reports:0,raids:0};
  const seen=new Set();
  const visited=new Set([state.player.cityId]);
  const snapshots={};
  const checkpoint=()=>{
    for(const day of checkpoints) if(state.world.tick>=day&&!snapshots[day]) snapshots[day]={
      arrivedAt:state.world.tick, alive:!isBankrupt(state.world,state.player), goods:count(state.player.inv),
      rations:rationCount(state.player.inv), trips:metrics.trips, trades:metrics.trades, rests:metrics.rests, cities:visited.size,
      concentration:cargoConcentration(state.player.inv),
    };
  };
  let reserveSum=0, concentrationSum=0, commercialTrips=0, varietySum=0, robberies=0, lossEpisodes=0,
    paidProvisions=0, actualRaidTrips=0, patrolledTrips=0, knownDangerTrips=0, knownClosedTrips=0;
  const firstHostile={};
  const observeHostility=()=>{for(const f of ['north','south'])if(!firstHostile[f]&&relation(state.player,f)==='hostile')firstHostile[f]={day:state.world.tick+1,towns:ownsCount(state.world,f)};};
  while(state.world.tick<horizon) {
    let {world,player}=state;
    if(world.war?.winner){end='war-finished';break;}
    if(isExiled(world,player)){end='exiled';break;}
    if(isBankrupt(world,player)){end='bankruptcy';break;}
    if(policy?.contracts){
      state=chooseContract(state,policy.contracts,metrics,memory,policy,true);
      ({world,player}=state);
      let delivered=false;
      for(const c of player.contracts??[]){
        const done=deliverContract(state.world,state.player,c.id);
        if(done){state=done;metrics.contractNetUnits+=c.rewardQuantity-c.quantity;delivered=true;}
      }
      if(delivered)metrics.deliveryStops++;
      observeHostility();
      if(isExiled(state.world,state.player)){end='exiled';break;}
      // Do not post new offers: only previously received journal records.
      state=chooseContract(state,policy.contracts,metrics,memory,policy);
      ({world,player}=state);
    }
    const active=player.contracts?.[0];
    const distances=active?distanceTo(world,player,active.cityId):null;
    const rng=createRNG(seed,world.tick,'policy:'+strategy);
    memory[player.cityId]={stock:{...stockOf(world.cityStates[player.cityId])},day:world.tick};
    const roads=world.roads.filter(r=>(r.from===player.cityId||r.to===player.cityId)&&!needleflyBlocked(world,r)&&travelDays(world,r)<=horizon-world.tick&&canEnter(world,player,side(r,player.cityId))).map(r=>({...r,length:travelDays(world,r)}));
    let choice,guarded=false;
    if(strategy==='random'){
      const candidates=[...roads].sort((a,b)=>a.length-b.length);
      const target=candidates.length?rng.choice(candidates):null;
      if(target){
        state=provision(state,travelSupplyCost(state.player.inv,target.length),metrics);
        const viable=candidates.filter(r=>travelSupplyCost(state.player.inv,r.length)<=rationCount(state.player.inv));
        const road=viable.includes(target)?target:viable[0];
        if(road){
          choice={to:side(road,state.player.cityId)};
          const goods=GOOD_IDS.filter(g=>stockOf(state.world.cityStates[state.player.cityId])[g]>0);
          if(goods.length){
            const offer=makeOffer(state.world,state.player,rng.choice(goods),rng.int(1,4),travelSupplyCost(state.player.inv,road.length));
            if(offer){const next=barter(state.world,state.player,offer.give,offer.take);if(next&&rationCount(next.player.inv)>=travelSupplyCost(next.player.inv,road.length)){state=next;metrics.trades++;}}
          }
          guarded=!!quoteGuards(state.world,state.player,choice.to)&&rng.bool(.2);
        }
      }
    }else{
      const eligible=strategy==='fixed-cycle'?fixedCycleRoads(world,player.cityId,roads):roads;
      let alternatives=eligible.map(road=>plan(state,road,strategy,memory,policy,active)).filter(Boolean).sort((a,b)=>{
        if(distances&&active.cityId!==player.cityId){
          const da=distances[a.to]+eligible.find(r=>side(r,player.cityId)===a.to).length,db=distances[b.to]+eligible.find(r=>side(r,player.cityId)===b.to).length;
          if(da!==db)return da<db?-1:1;
        }
        return b.score-a.score;
      });
      if(policy?.strictAvoid&&policy.roadNews){
        const notes=notebookKnowledge(player);
        const safer=alternatives.filter(candidate=>{
          const road=eligible.find(r=>side(r,player.cityId)===candidate.to);
          const threat=latestThreatReport(notes,road);
          return !reportedClosed(notes,road,world.tick)&&
            !(threat?.kind==='bandits'&&threat.change==='started'&&world.tick-threat.day<=6);
        });
        if(safer.length)alternatives=safer;
      }
      if(alternatives.length){
        const best=alternatives[0];state=best.state;choice=best;guarded=best.guarded;metrics.trades+=best.trades;metrics.profitTrades+=best.profitTrades;if(best.profitTrades){metrics.profitStops++;if(!active)metrics.ordinaryProfitStops++;}
      }
    }
    if(!choice){
      state=provision(state,1,metrics);
      if(isBankrupt(state.world,state.player)){end='bankruptcy';break;}
      const next=rest(state.world,state.player);if(!next){end='stranded';break;}
      metrics.rests++;state=next;checkpoint();continue;
    }
    ({world,player}=state);
    memory[player.cityId]={stock:{...stockOf(world.cityStates[player.cityId])},day:world.tick};
    const route=roads.find(r=>side(r,player.cityId)===choice.to);
    const report=latestThreatReport(notebookKnowledge(player),route);
    if(report?.kind==='bandits'&&report.change==='started'&&world.tick-report.day<=6)knownDangerTrips++;
    if(reportedClosed(notebookKnowledge(player),route,world.tick))knownClosedTrips++;
    const physical=(kind)=>world.events?.some(e=>e.kind===kind&&e.startsAt<=world.tick&&world.tick<e.endsAt&&
      ((e.from===route.from&&e.to===route.to)||(e.from===route.to&&e.to===route.from)));
    if(physical('bandits'))actualRaidTrips++;
    if(physical('patrol'))patrolledTrips++;
    reserveSum+=rationCount(player.inv)-travelSupplyCost(player.inv,route.length);
    const variety=COMMERCIAL.filter(g=>qty(player.inv,g)>0).length;
    if(variety){commercialTrips++;concentrationSum+=cargoConcentration(player.inv);varietySum+=variety;}
    const result=journey(world,player,choice.to,guarded);
    if(!result)throw Error('Policy attempted invalid trip');
    metrics.trips++;if(active)metrics.contractStops++;
    if(guarded){metrics.guards++;metrics.guardGoods+=count(result.guardPayment);paidProvisions+=rationCount(result.guardPayment);}
    if(result.ambushed){metrics.ambushes++;metrics.losses+=count(result.stolenItems);if(!guarded)robberies++;if(count(result.stolenItems)>0)lossEpisodes++;}
    if(result.blockedOn!==undefined)metrics.blocked++;
    // Identical journal and radio reception to the actual game.
    state={world:result.world,player:receiveNotebook(result.world,result.player)};
    visited.add(state.player.cityId);checkpoint();
    for(const event of state.world.events??[])if(event.kind==='bandits'&&!seen.has(event.id)){seen.add(event.id);metrics.raids++;}
    for(const city of Object.values(state.world.cityStates))for(const good of GOOD_IDS){metrics.slots++;if(stockOf(city)[good]===0)metrics.emptySlots++;}
  }
  if(state.world.war?.winner)end='war-finished';
  else if(isExiled(state.world,state.player))end='exiled';
  else if(isBankrupt(state.world,state.player))end='bankruptcy';
  observeHostility();
  if(end==='war-finished'&&relation(state.player,state.world.war.winner)==='hostile')end='enemy-victory';
  metrics.days=state.world.tick;
  metrics.reports=state.player.reports?.length??0;
  return {seed,strategy,end,alive:end==='horizon'||end==='war-finished',startWorth,worth:meanWorth(state.player.inv),rations:rationCount(state.player.inv),...metrics,completed:state.player.completedContracts??0,failed:state.player.failedContracts??0,firstHostile,snapshots,visited:visited.size,
    reserveSum,concentrationSum,commercialTrips,varietySum,robberies,lossEpisodes,paidProvisions,actualRaidTrips,patrolledTrips,knownDangerTrips,knownClosedTrips};
}

// A lower bound on the exploitability of a pure survival deadline: stay in
// the starting town, buy only the immediately needed provisions when empty,
// and wait. No profit-seeking barter, travel or notebook use.
export function simulateStationary(seed,horizon=66,checkpoints=[]) {
  let state=newGame(seed);
  const snapshots={},metrics={trades:0};
  for(let day=0;day<horizon;day++){
    state=provision(state,1,metrics);
    const next=rest(state.world,state.player);
    if(!next)break;
    state=next;
    for(const mark of checkpoints)if(state.world.tick===mark)snapshots[mark]={alive:!isBankrupt(state.world,state.player),goods:count(state.player.inv)};
  }
  return {seed,days:state.world.tick,alive:state.world.tick===horizon&&!isBankrupt(state.world,state.player),snapshots,trades:metrics.trades};
}
