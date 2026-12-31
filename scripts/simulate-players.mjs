import { STRATEGIES, simulatePlayer } from './player-strategies.mjs';
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
if(!isMainThread){
 const rows=[];
 for(let i=workerData.start;i<workerData.end;i++)for(const strategy of STRATEGIES)rows.push(simulatePlayer(i,strategy,workerData.days));
 parentPort.postMessage(rows);
}else{
 const seeds=Number(process.argv[2]??1000),days=Number(process.argv[3]??60),offset=Number(process.argv[4]??0),
 workers=Math.min(seeds,Number(process.argv[5]??Math.min(availableParallelism(),8)));
 if(![seeds,days,workers].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(offset)||offset<0)throw Error('Usage: node scripts/simulate-players.mjs [seeds] [days] [seed offset] [workers]');
 const chunks=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{start:offset+Math.floor(i*seeds/workers),end:offset+Math.floor((i+1)*seeds/workers),days}});
  worker.on('message',resolve);worker.on('error',reject);worker.on('exit',code=>{if(code!==0)reject(Error('Simulation worker '+code));});
 })));
 const all=chunks.flat(),median=a=>{const v=[...a].sort((x,y)=>x-y);return (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2;};
 const result={seeds,days,offset,parties:all.length};
 for(const strategy of STRATEGIES){
  const rows=all.filter(r=>r.strategy===strategy),sum=key=>rows.reduce((n,r)=>n+r[key],0);
  result[strategy]={survived:rows.filter(r=>r.alive).length,bankrupt:rows.filter(r=>r.end==='thirst'||r.end==='hunger').length,thirst:rows.filter(r=>r.end==='thirst').length,hunger:rows.filter(r=>r.end==='hunger').length,
   stranded:rows.filter(r=>r.end==='stranded').length,medianDays:median(rows.map(r=>r.days)),
   medianFinalGoods:median(rows.map(r=>r.worth/2)),medianSurvivorGoods:rows.some(r=>r.alive)?median(rows.filter(r=>r.alive).map(r=>r.worth/2)):null,
   trades:sum('trades'),trips:sum('trips'),guards:sum('guards'),guardGoods:sum('guardGoods'),ambushes:sum('ambushes'), 
   blocked:sum('blocked'),losses:sum('losses'),rests:sum('rests'),emptyStockPct:sum('slots')?+(100*sum('emptySlots')/sum('slots')).toFixed(2):null};
 }
 console.log(JSON.stringify(result,null,2));
}
