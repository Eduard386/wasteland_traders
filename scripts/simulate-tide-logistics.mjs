// Matched experiment: initial state identical across modes. Compare no Tide,
// production only, and production + bulk-loading suspension. Count physical
// shipment units, not impressions or prices assigned outside the economy.
import {newGame} from '../src/lib/playerRules.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {stockPrice, dailyDemand, ECONOMIES} from '../src/lib/markets.ts';
import {tideState} from '../src/lib/pilotWorld.ts';
const seeds=Number(process.argv[2]??100),days=Number(process.argv[3]??40);
if(!Number.isSafeInteger(seeds)||seeds<1||!Number.isSafeInteger(days)||days<1)throw Error('Usage: node scripts/simulate-tide-logistics.mjs [seeds] [days]');
const targets=[['rust_town','scrap'],['iron_wells','water']];
const options={noTide:{hollowTide:false},production:{hollowTideLoading:false},loading:{}};
const rows=()=>Object.fromEntries(targets.map(([id])=>[id,{samples:0,stock:0,scarce:0,importerSamples:0,importerScarce:0,newLoads:0,loadUnits:0,activeLoads:0,activeLoadUnits:0,arrivals:0}]));
const result=Object.fromEntries(Object.keys(options).map(mode=>[mode,rows()]));
for(let seed=0;seed<seeds;seed++){
  const {world}=newGame(seed,false,true);
  const sims=Object.fromEntries(Object.keys(options).map(mode=>[mode,structuredClone(world)]));
  for(let day=0;day<days;day++){
    if(Object.values(sims).some(w=>w.war?.winner))break;
    for(const [mode,w] of Object.entries(sims)){
      const next=advanceWorld(w,options[mode]);sims[mode]=next;
      for(const [id,good] of targets){
        const s=result[mode][id],state=next.cityStates[id],quantity=state.stock[good];
        s.samples++;s.stock+=quantity;s.scarce+=stockPrice(id,good,quantity,state.repairParts??0,state.clinicDemand??0,state.fireWater??0)===4;
        const loads=next.caravans.filter(c=>c.origin===id&&c.good===good&&c.id===`freight:${next.tick}:${id}`);
        const units=loads.reduce((sum,c)=>sum+c.quantity,0);
        s.newLoads+=loads.length;s.loadUnits+=units;
        if(tideState(next).phase==='active'){s.activeLoads+=loads.length;s.activeLoadUnits+=units;}
        s.arrivals+=(next.deliveries??[]).filter(d=>d.good===good&&d.caravanId.endsWith(':'+id)).reduce((n,d)=>n+d.quantity,0);
        for(const [importer,economy] of Object.entries(ECONOMIES)){
          if(!economy.needs.includes(good))continue;
          const m=next.cityStates[importer];s.importerSamples++;
          s.importerScarce+=stockPrice(importer,good,m.stock[good],m.repairParts??0,m.clinicDemand??0,m.fireWater??0)===4;
        }
        if(quantity<0||!Number.isInteger(quantity)||dailyDemand(id,good)<1)throw Error('Invalid economy');
      }
    }
  }
}
const round=n=>Math.round(n*100)/100;
for(const rows of Object.values(result))for(const [id,s] of Object.entries(rows))rows[id]={
  samples:s.samples,meanStock:round(s.stock/s.samples),scarcePct:round(s.scarce/s.samples*100),
  importerScarcePct:round(s.importerScarce/s.importerSamples*100),newLoads:s.newLoads,
  loadUnits:s.loadUnits,activeLoads:s.activeLoads,activeLoadUnits:s.activeLoadUnits,deliveredUnits:s.arrivals,
};
console.log(JSON.stringify({seeds,days,...result},null,2));
