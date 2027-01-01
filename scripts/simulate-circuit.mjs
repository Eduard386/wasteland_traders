import {capacity,refuel} from '../src/lib/workshop.ts';
// Headless players use the same quotes, contracts, travel and reception as
// the UI. Hidden warehouse/road state is measured only by the observer.
import {newGame,journey,rest,settleFirmBarter,isBankrupt} from '../src/lib/playerRules.ts';
import {quoteGuards,travelFuelCost} from '../src/lib/travel.ts';
import {estimatedRoadRisk,knownCaravans} from '../src/lib/intelligence.ts';
import {receiveNotebook} from '../src/lib/notebookReception.ts';
import {knownMarketRumors} from '../src/lib/marketRumors.ts';
import {proposeBazaarOffer} from '../src/lib/bazaar.ts';
import {createRNG} from '../src/lib/random.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {postedContracts,acceptContract,deliverContract} from '../src/lib/contracts.ts';
import {suppliesNeeded} from '../src/lib/survival.ts';
import {GOOD_IDS} from '../src/lib/markets.ts';

const seeds=Number(process.argv[2]??30),horizon=Number(process.argv[3]??66);
if(!Number.isSafeInteger(seeds)||seeds<1||!Number.isSafeInteger(horizon)||horizon<1)throw Error('Positive integer seeds and horizon required');
const qty=(inv,g)=>inv[g]??0;
const cargo=inv=>Object.values(inv).reduce((a,b)=>a+b,0);
const styles=['random','speculator','cautious','informed'];
const unchallenged=(world,player,city)=>{const rumors=knownMarketRumors(world,player,city);return rumors.filter(r=>!rumors.some(x=>x.good===r.good&&x.condition!==r.condition));};
function perceivedDays(world,player,road){
  const reports=(player.reports??[]).filter(r=>r.kind==='region'&&r.day===world.tick&&r.route?.from===road.from&&r.route.to===road.to);
  return road.length*(reports.some(r=>r.change==='started')&&!reports.some(r=>r.change==='ended')?2:1);
}
function run(seed,style){
  let {world,player}=newGame(seed),moves=0,waits=0,robbed=0,escorted=0,trades=0,deliveries=0,accepted=0;
  const careful=style==='cautious'||style==='informed';
  const informed=style==='informed';
  while(world.tick<horizon&&!isBankrupt(world,player)){
    const rng=createRNG(seed,world.tick,'strategy:'+style);
    const routes=world.roads.filter(r=>r.from===player.cityId);
    const risk=r=>informed?estimatedRoadRisk(player,{...r,risk:.17}):.17;
    const days=r=>informed?perceivedDays(world,player,r):r.length;
    // Use only the offered notebook jobs, held cargo, and heard reports.
    const board=postedContracts(world,player);
    const finish=()=>{
      for(const offer of player.contracts??[]){
        if(offer.cityId!==player.cityId)continue;
        const next=deliverContract(world,player,offer.id);
        if(next){({world,player}=next);deliveries++;}
      }
    };
    finish();
    const undertake=(offer)=>{
      if((player.contracts??[]).length>=2)return;
      const next=acceptContract(world,player,offer.id);
      if(next){({world,player}=next);accepted++;}
    };
    const suitable=(offer,road)=>qty(player.inv,offer.good)>=offer.quantity+
      (offer.good==='fuel'?travelFuelCost(road,world,player):offer.good==='water'?Math.max(1,qty(suppliesNeeded(player,days(road)),'water')):0);
    const routeScore=r=>-days(r)-6*risk(r)+
      (informed?unchallenged(world,player,r.to).reduce((sum,x)=>sum+(x.condition==='scarce'?Math.min(4,qty(player.inv,x.good))*.35:x.good==='fuel'?1:0),0)
        +board.filter(o=>o.cityId===r.to&&suitable(o,r)).length*2
        +(player.contracts??[]).filter(o=>o.cityId===r.to).length*4
        +knownCaravans(world,player).filter(c=>c.to===r.to&&c.good==='fuel').length*.5:0);
    const order=style==='random'||style==='speculator'?rng.choice(routes):[...routes].sort((a,b)=>routeScore(b)-routeScore(a))[0];
    const reserveFuel=travelFuelCost(order,world,player)+(careful?2:0);
    const reserveSupplies=Math.max(careful?2:1,qty(suppliesNeeded(player,days(order)),'water'));
    const opportunities=informed?board.filter(o=>o.cityId===player.cityId||o.cityId===order.to):[];
    const priority=inv=>{
      if(style==='speculator')return cargo(inv)+Math.min(1,qty(inv,'fuel'))+Math.min(1,qty(inv,'water'));
      return cargo(inv)+Math.min(qty(inv,'fuel'),reserveFuel)*4+Math.min(qty(inv,'water'),reserveSupplies)*5+
        (informed?unchallenged(world,player,order.to).filter(r=>r.condition==='scarce'&&!['fuel','water'].includes(r.good)).reduce((n,r)=>n+Math.min(5,qty(inv,r.good))*1.2,0)
          +opportunities.reduce((n,o)=>n+Math.min(o.quantity,qty(inv,o.good))*1.1,0):0);
    };
    let offers=[];
    // Same quote budget for all strategies. A session is not a game limit.
    for(let i=0;i<18;i++){
      const request=opportunities.find(o=>qty(player.inv,o.good)<o.quantity);
      const requested=careful?(qty(player.inv,'water')<reserveSupplies?'water':qty(player.inv,'fuel')<reserveFuel?'fuel':request?.good??null):null;
      const offer=proposeBazaarOffer(world,player,offers,i,requested);if(!offer)break;
      const next=settleFirmBarter(world,player,offer.give,offer.take);
      const safe=next&&qty(next.player.inv,'fuel')>=Math.min(qty(player.inv,'fuel'),travelFuelCost(order,world,player))&&
        qty(next.player.inv,'water')>=Math.min(qty(player.inv,'water'),reserveSupplies);
      const accept=style==='random'?rng.bool(.25):next&&priority(next.player.inv)>priority(player.inv)+.01&&(!careful||safe);
      if(next&&accept){({world,player}=next);trades++;offers.push({...offer,status:'dealt'});}
      else offers.push({...offer,status:'declined'});
    }
    if(careful){
      // Local jobs can be settled now; informed players also accept jobs
      // for their chosen next city when they actually possess the cargo.
      for(const o of (informed?opportunities:board.filter(o=>o.cityId===player.cityId))){
        if(!suitable(o,order))continue;
        undertake(o);
        if(o.cityId===player.cityId)finish();
      }
    }
    const candidate=[order,...routes.filter(r=>r!==order)].find(r=>Math.min(capacity(player),(player.tank??0)+qty(player.inv,'fuel'))>=travelFuelCost(r,world,player));
    if(candidate){
      const need=travelFuelCost(candidate,world,player)-(player.tank??0);
      if(need>0)player=refuel(player,need)??player;
    }
    const quote=candidate&&careful?quoteGuards(world,player,candidate.to):null;
    const guarded=!!quote&&(cargo(player.inv)>14||(informed&&risk(candidate)>.26))&&
      player.tank>=travelFuelCost(candidate,world,player);
    const travel=candidate?journey(world,player,candidate.to,guarded):null;
    if(travel){
      if(guarded)escorted++;
      if(travel.ambushed&&!guarded)robbed++;
      if(travel.player.cityId!==player.cityId)moves++;
      ({world,player}=travel);if(!isBankrupt(world,player))player=receiveNotebook(world,player);
    }else{
      const next=rest(world,player);if(!next)break;({world,player}=next);waits++;
    }
  }
  return {survived:!isBankrupt(world,player)&&world.tick>=horizon,moves,waits,robbed,escorted,trades,deliveries,accepted,day:world.tick,cargo:cargo(player.inv),cause:player.survival?.cause??null};
}
for(const style of styles){
  const results=Array.from({length:seeds},(_,i)=>run(i,style));
  const avg=key=>Number((results.reduce((n,r)=>n+r[key],0)/seeds).toFixed(1));
  console.log(style,JSON.stringify({runs:seeds,survived:results.filter(r=>r.survived).length,avgDay:avg('day'),avgCities:avg('moves'),avgWaits:avg('waits'),avgTrades:avg('trades'),avgDeliveries:avg('deliveries'),avgAccepted:avg('accepted'),avgRobberies:avg('robbed'),avgEscorts:avg('escorted'),avgCargo:avg('cargo'),died:results.filter(r=>r.cause).length}));
}
let delivered=0,robbed=0,empty=0,total=0;
for(let seed=0;seed<seeds;seed++){
  let {world}=newGame(seed);
  for(let d=0;d<horizon;d++){
    world=advanceWorld(world);
    delivered+=world.deliveries.reduce((a,x)=>a+x.quantity,0);
    robbed+=world.freightLosses.filter(x=>x.tick===world.tick).reduce((a,x)=>a+x.quantity,0);
    for(const city of Object.values(world.cityStates))for(const good of GOOD_IDS){total++;if(city.stock[good]===0)empty++;}
  }
}
console.log('market',JSON.stringify({delivered,robbed,emptyRate:(100*empty/total).toFixed(2)+'%'}));
