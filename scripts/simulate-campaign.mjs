// Paired campaign benchmark. Policies act only on received reports, public
// topology and local quotes. Run identical seeds before/after rule changes.
import { FULL_POLICY, simulatePlayer } from './player-strategies.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
const arms={
  'cautious': ['cautious',FULL_POLICY],
  'aggressive': ['aggressive',{...FULL_POLICY,reserve:1,diversity:0}],
  'uninformed': ['cautious',{...FULL_POLICY,marketNews:false,caravanNews:false,roadNews:false}],
  'contract-only': ['cautious',{...FULL_POLICY,contracts:'only'}],
  'hybrid': ['cautious',{...FULL_POLICY,contracts:'hybrid'}],
  'no-caravan-news': ['cautious',{...FULL_POLICY,caravanNews:false}],
  'no-guards': ['cautious',{...FULL_POLICY,guards:false}],
  'no-reserve': ['cautious',{...FULL_POLICY,reserve:0}],
  'no-detours': ['cautious',{...FULL_POLICY,detours:false}],
  'no-diversity': ['cautious',{...FULL_POLICY,diversity:0}],
};
if(!isMainThread){
  const rows=[];
  for(let seed=workerData.start;seed<workerData.end;seed++)for(const arm of workerData.arms){
    const [strategy,policy]=arms[arm];
    rows.push({...simulatePlayer(seed,strategy,workerData.days,policy),arm});
  }
  parentPort.postMessage(rows);
}else{
  const seeds=Number(process.argv[2]??32),days=Number(process.argv[3]??120),offset=Number(process.argv[4]??6000);
  const names=process.argv[5]?.split(',')??Object.keys(arms);
  if(![seeds,days].every(n=>Number.isSafeInteger(n)&&n>0)||names.some(n=>!arms[n]))throw Error('Invalid campaign benchmark parameters');
  const workers=Math.min(seeds,availableParallelism(),8);
  const groups=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{start:offset+Math.floor(i*seeds/workers),end:offset+Math.floor((i+1)*seeds/workers),days,arms:names}});
    worker.on('message',resolve);worker.on('error',reject);worker.on('exit',n=>{if(n)reject(Error('Worker '+n));});
  })));
  const all=groups.flat(), median=values=>{const a=values.sort((a,b)=>a-b);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null;};
  const results=Object.fromEntries(names.map(name=>{
    const rows=all.filter(r=>r.arm===name), sum=k=>rows.reduce((s,r)=>s+r[k],0), hostile=rows.flatMap(r=>Object.values(r.firstHostile));
    return [name,{won:rows.filter(r=>r.end==='war-finished').length,unresolved:rows.filter(r=>r.end==='horizon').length,
      bankrupt:rows.filter(r=>r.end==='thirst'||r.end==='hunger').length,thirst:rows.filter(r=>r.end==='thirst').length,hunger:rows.filter(r=>r.end==='hunger').length,exiled:rows.filter(r=>r.end==='exiled').length,enemyVictory:rows.filter(r=>r.end==='enemy-victory').length,stranded:rows.filter(r=>r.end==='stranded').length,
      medianDay:median(rows.map(r=>r.days+1)),medianGoods:median(rows.map(r=>r.worth/2)),trips:sum('trips'),profitStops:sum('profitStops'),ordinaryProfitStops:sum('ordinaryProfitStops'),profitTrades:sum('profitTrades'),allBarters:sum('trades'),contractTrips:sum('contractStops'),accepted:sum('accepted'),completed:sum('completed'),failed:sum('failed'),contractNetUnits:sum('contractNetUnits'),
      firstHostileMedianDay:median(hostile.map(h=>h.day)),firstHostileMedianTowns:median(hostile.map(h=>h.towns)),hostileEvents:hostile.length,robberies:sum('robberies'),losses:sum('losses')}];
  }));
  const pairs=names.filter(n=>n!=='cautious').filter(()=>names.includes('cautious')).map(name=>{
    const a=all.filter(r=>r.arm==='cautious'),b=new Map(all.filter(r=>r.arm===name).map(r=>[r.seed,r]));
    return {arm:name,onlyCautious:a.filter(r=>r.end==='war-finished'&&b.get(r.seed).end!=='war-finished').length,onlyOther:a.filter(r=>r.end!=='war-finished'&&b.get(r.seed).end==='war-finished').length};
  });
  console.log(JSON.stringify({seeds,days,offset,parties:all.length,results,pairs},null,2));
}
