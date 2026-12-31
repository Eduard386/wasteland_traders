// Paired single-factor ablation, with a 2x2 reading/escort control.
// No hidden state is used to choose actions. Hidden outcomes are observed
// only after a route has been chosen, for diagnostic metrics.
import { FULL_POLICY, simulatePlayer, simulateStationary } from './player-strategies.mjs';
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const ARMS = Object.freeze({
  full: {},
  'no-notebook': {marketNews:false,caravanNews:false,roadNews:false},
  'no-guards': {guards:false},
  'no-reserve': {reserve:0},
  'no-detours': {detours:false},
  'no-diversity': {diversity:0},
  'no-notebook-or-guards': {marketNews:false,caravanNews:false,roadNews:false,guards:false},
  'market-only': {roadNews:false},
  'roads-only': {marketNews:false,caravanNews:false},
  'reserve-one': {reserve:1},
  'reserve-four': {reserve:4},
  'light-diversity': {diversity:.25},
  'strong-diversity': {diversity:1.5},
  'strict-detours': {strictAvoid:true},
  'no-guards-no-detours': {guards:false,detours:false},
});
const CORE_ARMS=Object.keys(ARMS).slice(0,9);
export const policyFor = name => ({...FULL_POLICY,...ARMS[name]});
const comparisons = [
  ['full','no-notebook','notebook (with optional escorts)'],
  ['no-guards','no-notebook-or-guards','notebook (without escorts)'],
  ['full','no-guards','escorts (with notebook)'],
  ['no-notebook','no-notebook-or-guards','escorts (without notebook)'],
  ['full','no-reserve','two extra provisions'],
  ['full','no-detours','danger-aware route scoring'],
  ['full','no-diversity','cargo diversification'],
  ['full','roads-only','market news, conditional on road news'],
  ['full','market-only','road news, conditional on market news'],
  ['reserve-one','no-reserve','one extra provision'],
  ['reserve-four','no-reserve','four extra provisions'],
  ['light-diversity','no-diversity','light cargo diversification'],
  ['strong-diversity','no-diversity','strong cargo diversification'],
  ['strict-detours','full','strict avoidance of known raids and closures'],
  ['no-guards','no-guards-no-detours','danger-aware route scoring without escorts'],
];
const median = a => {
  if(!a.length)return null;
  const v=[...a].sort((x,y)=>x-y);
  return (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2;
};
const round = n => +n.toFixed(3);
const ratio = (n,d)=>d ? round(n/d) : null;
// Normal approximation to paired differences; discordant-pair counts
// are provided separately. Descriptive interval, not independent binomial CIs.
export function pairedDifference(a,b,key='alive') {
  if(a.length!==b.length||!a.length||a.some((r,i)=>r.seed!==b[i].seed))throw Error('Unpaired seeds');
  const delta=a.map((r,i)=>Number(r[key])-Number(b[i][key]));
  const n=delta.length, plus=delta.filter(x=>x===1).length,minus=delta.filter(x=>x===-1).length;
  const mean=delta.reduce((s,d)=>s+d,0)/n;
  const variance=n>1?delta.reduce((s,d)=>s+(d-mean)**2,0)/(n-1):0;
  const margin=1.96*Math.sqrt(variance/n);
  return {onlyWith:plus,onlyWithout:minus,both:a.filter((r,i)=>r[key]&&b[i][key]).length,
    neither:a.filter((r,i)=>!r[key]&&!b[i][key]).length,
    deltaPP:round(mean*100),approx95PP:[round((mean-margin)*100),round((mean+margin)*100)]};
}
function aggregate(rows,checkpoints) {
  const sum=k=>rows.reduce((n,r)=>n+r[k],0), survived=rows.filter(r=>r.alive);
  const trips=sum('trips');
  return {survived:survived.length,bankrupt:rows.filter(r=>r.end==='thirst'||r.end==='hunger').length,thirst:rows.filter(r=>r.end==='thirst').length,hunger:rows.filter(r=>r.end==='hunger').length,
    stranded:rows.filter(r=>r.end==='stranded').length,medianDays:median(rows.map(r=>r.days)),
    medianFinalGoods:median(rows.map(r=>r.worth/2)),medianSurvivorGoods:median(survived.map(r=>r.worth/2)),
    trips,guards:sum('guards'),guardGoods:sum('guardGoods'),guardRate:ratio(sum('guards')*100,trips),
    robberyRate:ratio(sum('robberies')*100,trips),lossGoodsPer100Trips:ratio(sum('losses')*100,trips),
    guardGoodsPer100Trips:ratio(sum('guardGoods')*100,trips),guardProvisions:sum('paidProvisions'),
    blockedPer100Trips:ratio(sum('blocked')*100,trips),activeRaidPer100Trips:ratio(sum('actualRaidTrips')*100,trips),
    patrolledPer100Trips:ratio(sum('patrolledTrips')*100,trips),knownRaidPer100Trips:ratio(sum('knownDangerTrips')*100,trips),
    knownClosedPer100Trips:ratio(sum('knownClosedTrips')*100,trips),
    meanExtraRations:ratio(sum('reserveSum'),trips),
    meanCargoConcentration:ratio(sum('concentrationSum'),sum('commercialTrips')),
    meanCommercialTypes:ratio(sum('varietySum'),sum('commercialTrips')),
    milestones:Object.fromEntries(checkpoints.map(day=>{
      const reached=rows.filter(r=>r.snapshots[day]?.alive);
      const snap=reached.map(r=>r.snapshots[day]);
      return [day,{solvent:reached.length,medianTrips:median(snap.map(s=>s.trips)),medianTrades:median(snap.map(s=>s.trades)),
        medianGoods:median(snap.map(s=>s.goods)),medianCities:median(snap.map(s=>s.cities)),
        startGoodsAndThreeRations:reached.filter(r=>r.snapshots[day].goods>=r.startWorth/2&&r.snapshots[day].rations>=3).length}];
    }))
  };
}
async function main() {
  if(!isMainThread){
    const rows=[];
    for(let seed=workerData.start;seed<workerData.end;seed++){
      for(const arm of workerData.arms){
        rows.push({...simulatePlayer(seed,'cautious',workerData.days,policyFor(arm),workerData.checkpoints),arm});
      }
    }
    parentPort.postMessage(rows);
    return;
  }
  const seeds=Number(process.argv[2]??100),days=Number(process.argv[3]??66),offset=Number(process.argv[4]??2000),
    workers=Math.min(seeds,Number(process.argv[5]??Math.min(availableParallelism(),8))),
    profile=process.argv[6]??'core', arms=profile==='sensitivity'?Object.keys(ARMS):CORE_ARMS;
  if(![seeds,days,workers].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(offset)||offset<0||!['core','sensitivity'].includes(profile))throw Error('Usage: node scripts/simulate-habits.mjs [seeds] [days] [offset] [workers] [core|sensitivity]');
  const checkpoints=[...new Set([10,15,20,30,45,days].filter(day=>day<=days))];
  const chunks=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{start:offset+Math.floor(i*seeds/workers),end:offset+Math.floor((i+1)*seeds/workers),days,checkpoints,arms}});
    worker.on('message',resolve);worker.on('error',reject);worker.on('exit',code=>{if(code!==0)reject(Error('Simulation worker '+code));});
  })));
  const all=chunks.flat(), groups=Object.fromEntries(arms.map(arm=>[arm,all.filter(r=>r.arm===arm).sort((a,b)=>a.seed-b.seed)]));
  const passive=Array.from({length:seeds},(_,i)=>simulateStationary(offset+i,days,checkpoints));
  console.log(JSON.stringify({seeds,days,offset,profile,parties:all.length,policy:FULL_POLICY,
    stationaryControl:{parties:passive.length,medianDays:median(passive.map(r=>r.days)),survived:passive.filter(r=>r.alive).length,
      milestones:Object.fromEntries(checkpoints.map(day=>[day,passive.filter(r=>r.snapshots[day]?.alive).length]))},
    arms:Object.fromEntries(Object.entries(groups).map(([name,rows])=>[name,{changes:ARMS[name],...aggregate(rows,checkpoints)}])),
    pairs:comparisons.filter(([a,b])=>groups[a]&&groups[b]).map(([a,b,name])=>({name,with:a,without:b,...pairedDifference(groups[a],groups[b])}))},null,2));
}
if(!isMainThread||process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))await main();
