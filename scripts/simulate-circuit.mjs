import {newGame,journey,rest,settleFirmBarter,isBankrupt} from '../src/lib/playerRules.ts';
import {quoteGuards,travelFuelCost} from '../src/lib/travel.ts';
import {estimatedRoadRisk} from '../src/lib/intelligence.ts';
import {receiveNotebook} from '../src/lib/notebookReception.ts';
import {knownMarketRumors} from '../src/lib/marketRumors.ts';
import {proposeBazaarOffer} from '../src/lib/bazaar.ts';
import {createRNG} from '../src/lib/random.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {postedContracts,acceptContract,deliverContract} from '../src/lib/contracts.ts';
import {GOOD_IDS} from '../src/lib/markets.ts';
const seeds=Number(process.argv[2]??30),horizon=66;
const value=(inv,g)=>inv[g]??0;
const amount=inv=>Object.values(inv).reduce((a,b)=>a+b,0);
const unchallenged=(world,player,city)=>{const rumors=knownMarketRumors(world,player,city);return rumors.filter(r=>!rumors.some(x=>x.good===r.good&&x.condition!==r.condition));};
function run(seed,style){
  let {world,player}=newGame(seed,true,false,true),moves=0,waits=0,robbed=0,gifts=0;
  while(world.tick<horizon&&!isBankrupt(world,player)){
    if(style==='cautious'){
      for(const offer of postedContracts(world,player).filter(o=>o.cityId===player.cityId)){
        if(value(player.inv,offer.good)<offer.quantity||['fuel','water'].includes(offer.good))continue;
        const accepted=acceptContract(world,player,offer.id);if(!accepted)continue;
        const delivered=deliverContract(accepted.world,accepted.player,offer.id);if(delivered)({world,player}=delivered);
      }
    }
    const routes=world.roads.filter(r=>r.from===player.cityId);
    const rng=createRNG(seed,world.tick,'strategy:'+style);
    const risk=r=>style==='cautious'?estimatedRoadRisk(player,r):r.risk;
    const open=routes;
    const order=style==='random'?rng.choice(open.length?open:routes):[...(open.length?open:routes)].sort((a,b)=>a.length-b.length+5*(risk(a)-risk(b))
      -(unchallenged(world,player,a.to).some(o=>o.good==='fuel'&&o.condition==='abundant')?1:0)+(unchallenged(world,player,b.to).some(o=>o.good==='fuel'&&o.condition==='abundant')?1:0))[0];
    // Simulate actual merchant quotes (not unlimited omniscient purchases).
    const rumors=unchallenged(world,player,order.to);
    const opportunities=style==='cautious'?postedContracts(world,player).filter(o=>o.cityId===player.cityId||o.cityId===order.to):[];
    const priority=inv=>Math.min(value(inv,'fuel'),order.length+2)*3.2+Math.min(value(inv,'water'),2)*4+amount(inv)*1.0+(style==='cautious'?rumors.filter(o=>o.condition==='scarce'&&!['fuel','water'].includes(o.good)).reduce((n,r)=>n+Math.min(5,value(inv,r.good))*1.8,0)+opportunities.reduce((n,o)=>n+Math.min(o.quantity,value(inv,o.good))*1.4,0):0);
    let offers=[];
    for(let i=0;i<30;i++){
      const request=opportunities.find(o=>value(player.inv,o.good)<o.quantity);
      const requested=value(player.inv,'water')<1?'water':value(player.inv,'fuel')<order.length?'fuel':request?.good??null;
      const offer=proposeBazaarOffer(world,player,offers,i,requested);if(!offer)break;
      const next=settleFirmBarter(world,player,offer.give,offer.take);
      if(next&&priority(next.player.inv)>priority(player.inv)+.01){({world,player}=next);offers.push({...offer,status:'dealt'});}
      else offers.push({...offer,status:'declined'});
    }
    if(style==='cautious')for(const offer of postedContracts(world,player).filter(o=>o.cityId===player.cityId)){
      if(value(player.inv,offer.good)<offer.quantity||offer.good==='fuel'&&value(player.inv,'fuel')-offer.quantity<order.length||offer.good==='water'&&value(player.inv,'water')-offer.quantity<1)continue;
      const accepted=acceptContract(world,player,offer.id);if(!accepted)continue;
      const delivered=deliverContract(accepted.world,accepted.player,offer.id);if(delivered)({world,player}=delivered);
    }
    const candidate=[order,...routes.filter(r=>r!==order)].find(r=>value(player.inv,'fuel')>=travelFuelCost(r));
    const guard=candidate&&quoteGuards(world,player,candidate.to);
    const travel=candidate?journey(world,player,candidate.to,style==='cautious'&&risk(candidate)>.26&&!!guard):null;
    if(travel){if(travel.ambushed)robbed++;if(travel.player.cityId!==player.cityId)moves++;if((travel.player.giftDays?.[travel.player.cityId]??-1)>(player.giftDays?.[travel.player.cityId]??-1))gifts++;({world,player}=travel);if(!isBankrupt(world,player))player=receiveNotebook(world,player);}
    else {const next=rest(world,player);if(!next)break;({world,player}=next);waits++;}
  }
  return {survived:!isBankrupt(world,player)&&world.tick>=horizon,moves,waits,robbed,gifts,day:world.tick};
}
for(const style of ['cautious','random']){
  const results=Array.from({length:seeds},(_,i)=>run(i,style));
  console.log(style,{runs:seeds,survived:results.filter(r=>r.survived).length,avgCities:(results.reduce((n,r)=>n+r.moves,0)/seeds).toFixed(1),avgWaits:(results.reduce((n,r)=>n+r.waits,0)/seeds).toFixed(1),avgDay:(results.reduce((n,r)=>n+r.day,0)/seeds).toFixed(1)});
}
let delivered=0,robbed=0,empty=0,total=0;
for(let seed=0;seed<seeds;seed++){
  let {world}=newGame(seed,true,false,true);
  for(let d=0;d<horizon;d++){
    world=advanceWorld(world);
    delivered+=world.deliveries.reduce((a,x)=>a+x.quantity,0);
    robbed+=world.freightLosses.filter(x=>x.tick===world.tick).reduce((a,x)=>a+x.quantity,0);
    for(const city of Object.values(world.cityStates))for(const good of GOOD_IDS){total++;if(city.stock[good]===0)empty++;}
  }
}
console.log('market',{delivered,robbed,emptyRate:(100*empty/total).toFixed(2)+'%'});
