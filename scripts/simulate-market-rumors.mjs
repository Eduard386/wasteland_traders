// Measure the fidelity and useful lifetime of genuine dated signals in the
// autonomous economy. Future world state is used ONLY by this test harness.
import { createWorldGraph } from '../src/lib/graph.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';
import { marketCondition } from '../src/lib/marketRumors.ts';
import { unreadReports, receiveReports } from '../src/lib/intelligence.ts';

const seeds=Number(process.argv[2]??50), days=Number(process.argv[3]??60);
if (![seeds,days].every(n=>Number.isSafeInteger(n)&&n>0)) throw new Error('Usage: node scripts/simulate-market-rumors.mjs [seeds] [days]');
const {cities,roads}=createWorldGraph();
const metrics={reports:0,scarce:0,abundant:0,adequate:0,wrongAtObservation:0,
  comparedAfterOne:0,changedAfterOne:0,comparedAfterThree:0,changedAfterThree:0,
  rustTownReceivableReports:0,rustTownDays:0,maxMarketReportsPerReception:0};
for(let seed=0;seed<seeds;seed++){
  let w=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},cities[0].id);
  let listener={cityId:'rust_town',inv:{},reports:[]};
  for(let day=0;day<=days;day++){
    const reports=w.radioReports.filter(r=>r.kind==='market');
    for(const r of reports){
      const age=day-r.day;
      const actual=marketCondition(w.cityStates[r.cityId],r.good);
      if(age===0){
        metrics.reports++;
        metrics[r.condition]++;
        if(actual!==r.condition)metrics.wrongAtObservation++;
      }else if(age===1){
        metrics.comparedAfterOne++;
        if(actual!==r.condition)metrics.changedAfterOne++;
      }else if(age===3){
        metrics.comparedAfterThree++;
        if(actual!==r.condition)metrics.changedAfterThree++;
      }
    }
    const count=unreadReports(w,listener).filter(r=>r.kind==='market').length;
    metrics.rustTownReceivableReports+=count;
    metrics.rustTownDays++;
    metrics.maxMarketReportsPerReception=Math.max(metrics.maxMarketReportsPerReception,count);
    listener=receiveReports(w,listener);
    if(day<days)w=advanceWorld(w);
  }
}
console.log(JSON.stringify({seeds,days,...metrics},null,2));
