// Journal records immutable local observations and dated received news.
import type { ContractOffer, DeliveryRecord, JournalEntry, Player, RadioReport, World } from './types.ts';
import { latestThreatReport, lastWashoutReport, localReports, receiveReports } from './intelligence.ts';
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
export function recordDelivery(world: World, player: Player, offer: ContractOffer, acceptedAt?: number): Player {
  if ((player.journal??[]).some(entry=>entry.day===world.tick&&entry.delivery?.offer.id===offer.id)) return player;
  const {id,cityId,faction,good,quantity,rewardGood,rewardQuantity,offeredAt,expiresAt,strategic}=offer;
  const snapshot={id,cityId,faction,good,quantity,rewardGood,rewardQuantity,offeredAt,expiresAt,strategic};
  return addJournal(player,{day:world.tick,kind:'delivery',title:'',detail:'',
    delivery:{offer:snapshot,...(acceptedAt!==undefined?{acceptedAt}:{})}});
}
export function markDeliveryAccepted(world:World,player:Player,offer:ContractOffer):Player {
  const recorded=player.journal?.some(entry=>entry.delivery?.offer.id===offer.id);
  const next=recorded?player:recordDelivery(world,player,offer);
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
  if (report.kind === 'market' && report.cityId === player.cityId) return player;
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
  const bulletin = local.filter(report => report.day === world.tick);
  const journalReports = (player.journal ?? []).flatMap(entry => entry.report ? [entry.report] : []);
  const recorded = new Set(journalReports.map(report => report.id));
  for(const report of local)if(report.kind==='capture'&&report.day<world.tick&&!recorded.has(report.id))bulletin.push(report);
  const localPlayer = { ...player, reports: local };
  const journalPlayer = { ...player, reports: journalReports };
  for (const road of world.roads) {
    if (road.from !== player.cityId && road.to !== player.cityId) continue;
    for (const latest of [latestThreatReport(localPlayer, road), lastWashoutReport(localPlayer, road)]) {
      if (!latest || (latest.kind !== 'raiders' && latest.kind !== 'patrol' && latest.kind !== 'washout') ||
          latest.day >= world.tick || recorded.has(latest.id)) continue;
      const previous = latest.kind === 'washout' ? lastWashoutReport(journalPlayer, road) : latestThreatReport(journalPlayer, road);
      if (latest.change === 'started' ||
          (previous?.kind === latest.kind && previous.change === 'started')) bulletin.push(latest);
    }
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

