// Receipt is a single daily batch: collect the local reports, snapshots of
// contracts, and any first-hand travel/rest observations. Shuffle once with
// an isolated deterministic stream and persist order on the records.
import { availableContracts } from './contracts.ts';
import { receiveJournalRadio, recordDelivery } from './journal.ts';
import { createRNG } from './random.ts';
import type { Player, World } from './types.ts';

export function receiveNotebook(world: World, player: Player): Player {
  let next=receiveJournalRadio(world,player);
  if(world.war&&!world.war.winner){
    for(const active of next.contracts??[])next=recordDelivery(world,next,active,active.acceptedAt);
    for(const offer of availableContracts(world,next))next=recordDelivery(world,next,offer);
  }
  const journal=next.journal??[];
  const batch=journal.flatMap((entry,index)=>entry.day===world.tick&&entry.notebookOrder===undefined?[index]:[]);
  if(!batch.length)return next;
  const rng=createRNG(world.seed,world.tick,`notebook-order:${player.cityId}`);
  for(let i=batch.length-1;i>0;i--){
    const j=rng.int(0,i+1);
    [batch[i],batch[j]]=[batch[j],batch[i]];
  }
  const firstOrder=journal.reduce((max,entry)=>entry.day===world.tick&&entry.notebookOrder!==undefined?Math.max(max,entry.notebookOrder+1):max,0);
  const order=new Map(batch.map((index,i)=>[index,firstOrder+i]));
  return {...next,journal:journal.map((entry,index)=>order.has(index)?{...entry,notebookOrder:order.get(index)}:entry)};
}
