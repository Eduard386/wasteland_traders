import { expandedSettlement } from './settlementSetting.ts';
import { localFactionCulture } from './factionCulture.ts';
import { canEnter } from './war.ts';
import { localLegacy, rememberHomeNews } from './legacy.ts';
// Receipt is a single daily batch: collect the local reports, snapshots of
// contracts, and any first-hand travel/rest observations. Shuffle once with
// an isolated deterministic stream and persist order on the records.
import { pilotNote, tideDispatchNotice, tideState } from './pilotWorld.ts';
import { postedContracts } from './contracts.ts';
import { addJournal, receiveJournalRadio, recordDelivery, syncDailyDeliveries } from './journal.ts';
import { createRNG } from './random.ts';
import type { Player, World } from './types.ts';

export function receiveNotebook(world: World, player: Player): Player {
  let next=rememberHomeNews(world,syncDailyDeliveries(world,receiveJournalRadio(world,localLegacy(world,player))));
  // A local observation, not information about remote stocks or private reports.
  const observation=pilotNote(world,next.cityId);
  const local=expandedSettlement(next.cityId)?.observation;
  const culture=localFactionCulture(world,next.cityId)?.observation;
  const dispatch=canEnter(world,next,next.cityId)?tideDispatchNotice(world,next.cityId):undefined;
  // Only one new setting note per reception. Describe a phenomenon before
  // routine scenery; once learned, a faction's general policy is not repeated.
  const receivedDispatch=dispatch&&next.journal?.some(e=>e.detail===dispatch.detail&&world.tick-e.day<5);
  const newDispatch=dispatch&&!receivedDispatch?dispatch.detail:undefined;
  const newLocal=local&&!next.journal?.some(e=>e.detail===local&&e.cityId===next.cityId)?local:undefined;
  const newCulture=culture&&!next.journal?.some(e=>e.detail===culture)&&canEnter(world,next,next.cityId)?culture:undefined;
  const newObservation=observation&&!next.journal?.some(e=>e.detail===observation.detail&&e.cityId===next.cityId&&(observation.key.startsWith('pilot-intro:')||world.tick-e.day<5))?observation.detail:undefined;
  const detail=newObservation??(tideState(world).phase==='warning'?newDispatch:undefined)??newLocal??newDispatch??newCulture;
  // Re-running reception must not introduce a second setting note on the
  // same city/day. Other regular news and contracts still follow their rules.
  const settingNotes=[observation?.detail,local,dispatch?.detail,culture].filter(Boolean);
  if(detail&&!next.journal?.some(e=>e.day===world.tick&&e.cityId===next.cityId&&settingNotes.includes(e.detail))){
    next=addJournal(next,{day:world.tick,cityId:next.cityId,kind:'memory',title:'',detail});
  }
  if(world.war&&!world.war.winner){
    const posted=postedContracts(world,next);
    if(world.war.influence){
      const ids=new Set(posted.map(o=>o.id));
      // A saved game can contain yesterday's old city-first board. Replace
      // only today's unaccepted postings, never accepted or resolved jobs.
      next={...next,journal:(next.journal??[]).filter(n=>n.day!==world.tick||!n.delivery||
        n.delivery.acceptedAt!==undefined||n.delivery.resolution||ids.has(n.delivery.offer.id))};
    }
    for(const offer of posted){
      next=recordDelivery(world,next,offer);
      if(world.tick===0&&offer.id===world.opening?.offerId)next={...next,journal:next.journal?.map(e=>e.day===0&&e.delivery?.offer.id===offer.id?{...e,immediate:true}:e)};
    }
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
