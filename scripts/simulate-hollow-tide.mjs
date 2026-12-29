// Matched seeds, identical initial states and independent scoped RNGs.
// Only one switch differs: the local physical production penalty.
import {newGame} from '../src/lib/playerRules.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {stockPrice, dailyDemand} from '../src/lib/markets.ts';
import {tideState} from '../src/lib/pilotWorld.ts';

const seeds=Number(process.argv[2]??100),days=Number(process.argv[3]??40);
if(!Number.isSafeInteger(seeds)||seeds<1||!Number.isSafeInteger(days)||days<1)throw Error('Usage: node scripts/simulate-hollow-tide.mjs [seeds] [days]');
const targets=[['rust_town','scrap'],['iron_wells','water']];
const stats=()=>Object.fromEntries(targets.map(([id])=>[id,{samples:0,stock:0,scarce:0,plentiful:0,empty:0,arrivedUnits:0,activeSamples:0,activeStock:0}]));
const result={on:stats(),off:stats()};
for(let seed=0;seed<seeds;seed++){
  const {world}=newGame(seed,false,true);let on=world,off=structuredClone(world);
  for(let day=0;day<days;day++){
    if(on.war?.winner||off.war?.winner)break;
    on=advanceWorld(on,{hollowTideLoading:false});off=advanceWorld(off,{hollowTide:false});
    for(const [mode,w] of [['on',on],['off',off]])for(const [id,good] of targets){
      const s=result[mode][id],state=w.cityStates[id],quantity=state.stock[good],price=stockPrice(id,good,quantity,state.repairParts??0,state.clinicDemand??0,state.fireWater??0);
      s.samples++;s.stock+=quantity;s.scarce+=price===4;s.plentiful+=price===1;s.empty+=quantity===0;
      s.arrivedUnits+=(w.deliveries??[]).filter(d=>d.cityId===id&&d.good===good).reduce((n,d)=>n+d.quantity,0);
      if(tideState(w).phase==='active'){s.activeSamples++;s.activeStock+=quantity;}
      if(quantity<0||!Number.isInteger(quantity)||dailyDemand(id,good)<1)throw Error('Invalid economy');
    }
  }
}
const round=n=>Math.round(n*100)/100;
for(const [mode,rows] of Object.entries(result))for(const [id,s] of Object.entries(rows))rows[id]={samples:s.samples,meanStock:round(s.stock/s.samples),scarcePct:round(s.scarce/s.samples*100),plentifulPct:round(s.plentiful/s.samples*100),emptyPct:round(s.empty/s.samples*100),arrivedUnits:s.arrivedUnits,activeMeanStock:round(s.activeStock/Math.max(1,s.activeSamples))};
console.log(JSON.stringify({seeds,days,...result},null,2));
