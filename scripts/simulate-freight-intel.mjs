// Diagnostic only: after each simulated day, compare actual unloads and
// marginal stock tiers. No live freight data is given to a player policy.
import { newGame } from '../src/lib/playerRules.ts';
import { advanceWorld } from '../src/lib/worldEvents.ts';
import { stockPrice } from '../src/lib/markets.ts';
const seeds=Number(process.argv[2]??40),days=Number(process.argv[3]??80),offset=Number(process.argv[4]??8000);
if(![seeds,days].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Expected positive integers');
let finalLegs=0,sightings=0,eligible=0,onTime=0,units=0,unloads=0,marketBatches=0,tierShifts=0,shortageRelief=0;
for(let seed=offset;seed<offset+seeds;seed++){
  let {world}=newGame(seed);
  const pending=[];
  for(let i=0;i<=days;i++){
    if(i>0)world=advanceWorld(world);
    const groups=new Map();
    for(const d of world.deliveries??[]){
      if(i===0)continue;
      units+=d.quantity;unloads++;
      const key=d.cityId+':'+d.good;
      const prev=groups.get(key);
      groups.set(key,{...d,quantity:d.quantity+(prev?.quantity??0)});
    }
    for(const d of groups.values()){
      const state=world.cityStates[d.cityId];
      const price=n=>stockPrice(d.cityId,d.good,n,state.repairParts,state.clinicDemand,state.fireWater);
      // Hold remaining daily flows constant; estimate the direct price effect
      // of the real delivered units, not an alternate simulated economy.
      const after=price(state.stock[d.good]),before=price(Math.max(0,state.stock[d.good]-d.quantity));
      marketBatches++;if(after<before)tierShifts++;if(before===4&&after<4)shortageRelief++;
    }
    for(const p of pending.filter(p=>p.eta===world.tick)){
      eligible++;
      if(world.deliveries?.some(d=>d.caravanId===p.id&&d.cityId===p.to&&d.good===p.good))onTime++;
    }
    for(const c of world.caravans??[]){
      const leg=c.leg;
      if(!leg||leg.to!==c.destination||leg.departedAt!==world.tick)continue;
      finalLegs++;
      const id=`sighting:${c.id}:${world.tick}:${c.cityId}:${leg.to}`;
      if(world.radioReports?.some(r=>r.id===id)){
        sightings++;pending.push({id:c.id,to:leg.to,good:c.good,eta:world.tick+leg.length});
      }
    }
    if(world.war?.winner)break;
  }
}
console.log(JSON.stringify({seeds,days,offset,finalLegs,sightings,eligible,onTime,unloads,units,meanUnits:units/unloads,marketBatches,tierShifts,shortageRelief},null,2));
