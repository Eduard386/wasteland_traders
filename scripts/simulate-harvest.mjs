// Paired no-player worlds, identical starting seeds and topology: measure
// the marginal effect of enabling the entire harvest mechanic. Later world
// states may diverge because stocks affect crisis recovery and freight.
import { createWorldGraph } from '../src/lib/graph.ts';
import { advanceWorld, initializeEvents } from '../src/lib/worldEvents.ts';
import { activeHarvest } from '../src/lib/harvest.ts';
import { stockPrice } from '../src/lib/markets.ts';

const seeds = Number(process.argv[2] ?? 50);
const days = Number(process.argv[3] ?? 60);
if (![seeds, days].every(n=>Number.isSafeInteger(n) && n>0)) throw new Error('Usage: node scripts/simulate-harvest.mjs [seeds] [days]');
const {cities,roads}=createWorldGraph();
const stats=()=>({
  windows:0,windowDays:0,fullYieldDays:0,partialYieldDays:0,noYieldDays:0,
  extraFood:0,waterUsed:0,
  constraints:{drought:0,fire:0,labour:0,water:0,storage:0},
  emptyFoodCityDays:0,cheapFoodCityDays:0,foodDelivered:0,foodLost:0,
});
const modes={harvest:stats(),control:stats()};
for(let seed=0;seed<seeds;seed++){
  for(const [mode,m] of Object.entries(modes)){
    let world=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},cities[0].id);
    for(let day=1;day<=days;day++){
      world=advanceWorld(world,{harvest:mode==='harvest'});
      const event=activeHarvest(world);
      if(event){
        if(event.startsAt===world.tick)m.windows++;
        m.windowDays++;
        const y=event.lastYield;
        m.extraFood+=y.food;
        m.waterUsed+=y.water;
        if(y.food===2)m.fullYieldDays++;
        else if(y.food===1)m.partialYieldDays++;
        else m.noYieldDays++;
        if(y.constraint)m.constraints[y.constraint]++;
      }
      for(const state of Object.values(world.cityStates)){
        if(state.stock.food===0)m.emptyFoodCityDays++;
        if(stockPrice(state.cityId,'food',state.stock.food)===1)m.cheapFoodCityDays++;
      }
      m.foodDelivered+=world.deliveries.filter(d=>d.good==='food').reduce((sum,d)=>sum+d.quantity,0);
      m.foodLost+=world.freightLosses.filter(l=>l.good==='food' && l.tick===world.tick).reduce((sum,l)=>sum+l.quantity,0);
    }
  }
}
console.log(JSON.stringify({seeds,days,...modes},null,2));
