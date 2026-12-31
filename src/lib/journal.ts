// Journal records immutable local observations and dated received news.
import { cityInRegion, radioInterference } from './regions.ts';
import type { ContractOffer, DeliveryRecord, JournalEntry, Player, RadioReport, World } from './types.ts';
import { latestThreatReport, lastWashoutReport, localReports, receiveReports } from './intelligence.ts';
import { sameFaction } from './war.ts';
import { journalReportText } from './newsText.ts';
import { isCityCrisisReport, localCityNews } from './localNews.ts';
export function addJournal(player: Player, entry: JournalEntry): Player {
  const previous = player.journal ?? [];
  const maxOrder = previous.reduce((max,note)=>note.day===entry.day&&note.notebookOrder!==undefined?Math.max(max,note.notebookOrder):max,-1);
  const entries = [...previous, { ...entry, cityId: entry.cityId ?? player.cityId,
    ...(maxOrder>=0&&entry.notebookOrder===undefined?{notebookOrder:maxOrder+1}:{}) }];
  // Keep the existing retention target, but never split the oldest retained day.
  const boundary = entries[Math.max(0, entries.length - 300)].day;
  return { ...player, journal: entries.filter(item => item.day >= boundary) };
}

// A delivery request is written once per day, with the exact posted terms.
// The same offer may be reprinted on a later day while it is still actionable.
export function recordDelivery(world: Pick<World,'tick'>, player: Player, offer: ContractOffer, acceptedAt?: number, resolution?:DeliveryRecord['resolution']): Player {
  const existing=(player.journal??[]).find(entry=>entry.day===world.tick&&entry.delivery?.offer.id===offer.id);
  if(existing?.delivery){
    const prior=existing.delivery;
    if((acceptedAt===undefined||existing.delivery.acceptedAt===acceptedAt)&&(!resolution||existing.delivery.resolution?.kind===resolution.kind&&existing.delivery.resolution.day===resolution.day))return player;
    return {...player,journal:player.journal!.map(entry=>entry===existing?{...entry,delivery:{...prior,
      ...(acceptedAt!==undefined?{acceptedAt}:{}),...(resolution?{resolution}:{})}}:entry)};
  }
  const {id,cityId,faction,good,quantity,rewardGood,rewardQuantity,offeredAt,expiresAt,strategic,civic}=offer;
  const snapshot={id,cityId,faction,good,quantity,rewardGood,rewardQuantity,offeredAt,expiresAt,strategic,...(civic?{civic}:{})};
  return addJournal(player,{day:world.tick,kind:'delivery',title:'',detail:'',
    delivery:{offer:snapshot,...(acceptedAt!==undefined?{acceptedAt,copied:true as const}:{}),...(resolution?{resolution}:{})}});
}
// Active orders are authoritative. Restore a missing or stale daily snapshot
// without changing its position. Closed orders from the journey remain visible
// as already-written status updates, even when no longer in player.contracts.
export function syncDailyDeliveries(world: Pick<World,'tick'>, player: Player): Player {
  let next=player;
  for(const active of player.contracts??[]){
    next=recordDelivery(world,next,active,active.acceptedAt);
    if(next.journal?.some(entry=>entry.delivery?.offer.id===active.id&&entry.delivery.acceptedAt!==active.acceptedAt)){
      next={...next,journal:next.journal.map(entry=>entry.delivery?.offer.id===active.id?
        {...entry,delivery:{...entry.delivery,acceptedAt:active.acceptedAt}}:entry)};
    }
  }
  const resolved=new Set<string>();
  for(const entry of player.journal??[]){
    const delivery=entry.delivery;
    if(!delivery?.resolution||delivery.resolution.day!==world.tick||delivery.acceptedAt===undefined||resolved.has(delivery.offer.id))continue;
    resolved.add(delivery.offer.id);
    next=recordDelivery(world,next,delivery.offer,delivery.acceptedAt,delivery.resolution);
  }
  return next;
}

export function markDeliveryAccepted(world:World,player:Player,offer:ContractOffer):Player {
  const next=recordDelivery(world,player,offer,world.tick);
  return {...next,journal:next.journal!.map(entry=>entry.delivery?.offer.id===offer.id?
    {...entry,delivery:{...entry.delivery,acceptedAt:world.tick}}:entry)};
}
export function markDeliveryResolved(world:World,player:Player,id:string,kind:NonNullable<DeliveryRecord['resolution']>['kind']):Player {
  return {...player,journal:(player.journal??[]).map(entry=>entry.delivery?.offer.id===id?
    {...entry,delivery:{...entry.delivery,resolution:{kind,day:world.tick}}}:entry)};
}

export function recordReport(world: World, player: Player, report: RadioReport): Player {
  // The market in the settlement where the trader stands is visible directly.
  // Keep received intelligence in player.reports, but do not duplicate it here.
  if (report.kind === 'market' && (report.cityId === player.cityId||!sameFaction(world,player.cityId,report.cityId))) return player;
  // The only deliberate roadblocks are paid by the trader: the contractor's
  // handwritten receipt announces the start, not a duplicate flood radio clip.
  if(report.kind==='washout'&&report.blockade&&report.change==='started')return player;
  if ((player.journal ?? []).some(entry => entry.day === world.tick && entry.cityId === player.cityId && entry.report?.id === report.id)) return player;
  return addJournal(player, { day: world.tick, kind: 'radio', title: '',
    detail: journalReportText(world, report, world.tick), report });
}

// Routine news belongs to today only. The notebook is also the player's only
// road intelligence feed: include the latest previously unrecorded threat or
// patrol on an adjacent road when heard late, explicitly dated. A withdrawal
// matters if the notebook previously reported the corresponding threat.
// Never invent a current status or reprint an old, superseded start.
export function receiveJournalRadio(world: World, player: Player): Player {
  const local = localReports(world, player.cityId);
  const journalReports = (player.journal ?? []).flatMap(entry => entry.report ? [entry.report] : []);
  const recorded = new Set(journalReports.map(report => report.id));
  const bulletin = local.filter(report => report.day === world.tick && (report.kind!=='region'||!recorded.has(report.id)));
  for(const report of local)if(report.kind==='capture'&&report.day<world.tick&&!recorded.has(report.id))bulletin.push(report);
  const localPlayer = { ...player, reports: local };
  const journalPlayer = { ...player, reports: journalReports };
  for (const road of world.roads) {
    if (road.from !== player.cityId && road.to !== player.cityId) continue;
    for (const latest of [latestThreatReport(localPlayer, road), lastWashoutReport(localPlayer, road)]) {
      if (!latest || (latest.kind !== 'bandits' && latest.kind !== 'patrol' && latest.kind !== 'washout') ||
          latest.day >= world.tick || recorded.has(latest.id)) continue;
      const previous = latest.kind === 'washout' ? lastWashoutReport(journalPlayer, road) : latestThreatReport(journalPlayer, road);
      if (latest.change === 'started' ||
          (previous?.kind === latest.kind && previous.change === 'started')) bulletin.push(latest);
    }
  }
  for(const report of local){
    if(report.kind!=='region'||report.day>=world.tick||recorded.has(report.id))continue;
    const current=local.filter(r=>r.kind==='region'&&r.region===report.region&&r.effect===report.effect).sort((a,b)=>b.day-a.day)[0];
    if(current?.id!==report.id)continue;
    if(report.change==='started'||recorded.has(report.id.replace(/:ended$/,':started')))bulletin.push(report);
  }
  if(world.war?.influence&&!radioInterference(world,player.cityId)){
    for(const report of world.radioReports??[]){
      if(report.kind!=='freight_loss'||report.availableAt>world.tick||recorded.has(report.id)||bulletin.includes(report))continue;
      const caravanId=report.id.match(/^loss:(.*):\d+:[^:]+:[^:]+$/)?.[1];
      if(local.includes(report)||caravanId&&journalReports.some(r=>r.kind==='caravan'&&r.id.startsWith(`sighting:${caravanId}:`)))bulletin.push(report);
    }
  }
  // When reception returns, catch up on delayed freight-loss dispatches.
  // Keep the original observation date, rather than promising current danger.
  const cleared=(world.events??[]).filter(e=>e.kind==='region'&&e.effect==='sunstatic'&&e.endsAt===world.tick&&cityInRegion(world,e.region,player.cityId));
  if(cleared.length){
    const since=Math.min(...cleared.map(e=>e.startsAt));
    for(const report of local)if(report.kind==='freight_loss'&&report.day>=since&&report.day<world.tick&&!recorded.has(report.id))bulletin.push(report);
  }
  // Catch up on a nearby ongoing crisis only once, from the available
  // broadcasts, and label its original date. Never announce a superseded start.
  const available = new Set(local.map(report => report.id));
  for (const report of local) {
    if (!isCityCrisisReport(report) || report.cityId === player.cityId ||
        report.day >= world.tick || recorded.has(report.id)) continue;
    const startId = report.id.replace(/:ended$/, ':started');
    const endId = report.id.replace(/:started$/, ':ended');
    if ((report.change === 'started' && !available.has(endId)) ||
        (report.change === 'ended' && recorded.has(startId))) bulletin.push(report);
  }
  let next = bulletin.reduce((next, report) => recordReport(world, next, report), receiveReports(world, player));
  for (const { report, detail } of localCityNews(world, player.cityId)) {
    const entries = next.journal ?? [];
    const index = entries.findIndex(entry => entry.day === world.tick && entry.cityId === player.cityId && entry.report?.id === report.id);
    if (index >= 0) {
      // Upgrade same-day general news to a first-hand observation, of the crisis. Reloads and later trades never rewrite the recorded snapshot.
      if (!entries[index].localObservation) {
        next = { ...next, journal: entries.map((entry, i) => i === index ? { ...entry, localObservation: true, detail } : entry) };
      }
    } else {
      next = addJournal(next, { day: world.tick, kind: 'radio', title: '', detail, report, localObservation: true });
    }
  }
  return next;
}

