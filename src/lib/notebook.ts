// Notebook presentation reads immutable records; it does not receive news.
import { isHomeRequest } from './opening.ts';
import { GOODS, type ContractOffer, type DeliveryRecord, type JournalEntry, type Player, type RadioReport, type World } from './types.ts';
import { cityName, journalReportText } from './newsText.ts';
import { isCityCrisisReport } from './localNews.ts';
import { canEnter, FACTION_NAMES, relation, factionOf } from './war.ts';
import { syncDailyDeliveries } from './journal.ts';
import { newsSpeech, type NewsSpeech } from './newsSpeech.ts';
import { radioVoiceParts } from './radioVoice.ts';
import { regionalDispatchKey } from './regions.ts';
import { RADIO_WAR_BANK } from './radioWarBank.ts';
function isRoadThreat(report: RadioReport): boolean {
  return report.kind==='region' || report.kind === 'bandits' || report.kind === 'patrol' || report.kind === 'washout' || report.kind === 'capture';
}
export type NotebookItem = {
  key: string;
  text: string;
  prewritten?: true;
} & ({kind: 'text'|'radio';speech?:NewsSpeech;regional?:{fullText:string;recording?:string}} | {kind:'delivery';delivery:DeliveryRecord;prewritten?:true;carried?:true});

export function deliveryText(world: World, offer: ContractOffer): string {
  return [
    isHomeRequest(world,offer)?`Delivery (${cityName(world,offer.cityId)} · Home clinic)`:`Delivery (${cityName(world,offer.cityId)} · ${FACTION_NAMES[offer.faction]})`,
    `${GOODS[offer.good]} ×${offer.quantity} needed. Payment: ${GOODS[offer.rewardGood]} ×${offer.rewardQuantity}.`,
    'Six days to deliver.',
    ...(offer.strategic?['Frontline supply; rival will strongly object.']:[]),
    'Accept delivery',
  ].join('\n');
}

// The order is a persisted receipt sequence, NOT a channel sort. Entries
// appended later (including late reports archived on earlier pages) follow
// already written notes. Stable keys use the original record position.
export function notebookItems(world: World, entries: readonly JournalEntry[], home?: string): NotebookItem[] {
  const seen = new Set<string>();
  const items: NotebookItem[] = [];
  let spokenIndex = 0;
  const ordered=entries.map((entry,index)=>({entry,index})).sort((a,b)=>a.entry.day-b.entry.day||
    (a.entry.notebookOrder??Infinity)-(b.entry.notebookOrder??Infinity)||a.index-b.index);
  ordered.forEach(({entry,index}) => {
    if(entry.kind==='delivery'&&entry.delivery){
      // Keep acceptance/resolution on the record, but do not reveal any
      // future outcome while the departure desk is frozen during a trip.
      const {offer,acceptedAt,resolution}=entry.delivery;
      const delivery={offer,...(acceptedAt!==undefined&&acceptedAt<=world.tick?{acceptedAt}:{}),
        ...(resolution&&resolution.day<=world.tick?{resolution}:{})};
      // A carried contract was already accepted before this day's page.
      // Keep it fully written at the top even after it is resolved.
      const carried=delivery.acceptedAt!==undefined&&(delivery.acceptedAt<entry.day||entry.delivery.copied===true);
      const prewritten=entry.immediate===true||carried;
      items.push({key:`delivery:${offer.id}`,kind:'delivery',delivery,text:deliveryText(world,offer),
        ...(prewritten?{prewritten:true as const}:{}),...(carried?{carried:true as const}:{})});
      return;
    }
    const report = entry.report;
    if (entry.kind !== 'radio') {
      const text = noteText(entry);
      if (text) items.push({ key: `note:${index}`, kind: 'text', text, ...(entry.immediate?{prewritten:true as const}:{}) });
      return;
    }
    if (!report || report.day > entry.day ||
        (report.day !== entry.day && !isRoadThreat(report) && !isCityCrisisReport(report) && report.kind!=='freight_loss')) return;
    if (report.kind === 'market' && report.cityId === (entry.cityId ?? home)) return;
    if (seen.has(report.id)) return;
    seen.add(report.id);
    const text=entry.localObservation ? entry.detail : journalReportText(world, report, entry.day);
    if(report.kind==='region'){
      const key=regionalDispatchKey(report.region,report.effect,report.change);
      items.push({key:`report:${report.id}`,kind:'text',text,regional:{fullText:text,...(RADIO_WAR_BANK[key]?{recording:key}:{})}});
      return;
    }
    const radioHasRecording=radioVoiceParts(text).length>0;
    items.push({
      key: `report:${report.id}`,
      kind: (isRoadThreat(report) || report.kind === 'freight_loss') && radioHasRecording ? 'radio' : 'text',
      text,
      ...(!isRoadThreat(report) && report.kind!=='freight_loss' && !(entry.localObservation && report.kind==='breakdown' && entry.detail.includes('Replacement parts are installed')) ? {speech:newsSpeech(report, entry.day + spokenIndex++)} : {}),
    });
  });
  // Stable partition: carried contracts precede fresh reception without
  // changing the established relative order of either group.
  const carried=(item:NotebookItem)=>item.kind==='delivery'&&item.carried===true;
  return [...items.filter(carried),...items.filter(item=>!carried(item)&&item.prewritten&&item.kind==='text'),...items.filter(item=>!carried(item)&&item.prewritten&&item.kind!=='text'),...items.filter(item=>!carried(item)&&!item.prewritten&&item.kind==='text'&&item.regional),...items.filter(item=>!carried(item)&&!item.prewritten&&!(item.kind==='text'&&item.regional))];
}

// An intercepted historical broadcast belongs to the day it describes, not
// the reception day. First-hand observations describe what's happening now.
export function notebookPageDay(entry: JournalEntry): number {
  const report = entry.report;
  if (entry.kind === 'radio' && report && !entry.localObservation &&
      report.kind!=='region' && report.day < entry.day && (isRoadThreat(report) || isCityCrisisReport(report) || report.kind==='freight_loss')) {
    return report.day;
  }
  return entry.day;
}

export function journalDays(entries: readonly JournalEntry[]) {
  const days = new Map<number, JournalEntry[]>();
  for (const entry of entries) {
    const day = notebookPageDay(entry);
    const group = days.get(day) ?? [];
    group.push(entry);
    days.set(day, group);
  }
  return Array.from(days, ([day, entries]) => ({
    // A late broadcast must not invent a visit to its reception city on
    // an earlier day. Only entries actually recorded that day establish it.
    day, entries, cityId: entries.find(e => e.day === day && e.cityId)?.cityId,
  })).sort((a, b) => b.day - a.day);
}

export type NotebookPage =
  { kind: 'day'; day: number; cityId?: string; entries: JournalEntry[] };

// Always begin on today's page, even on a day with no news.
// Skip days with no notes, including empty transit days. A previously heard
// late broadcast may create an archive page without an invented city visit.
export function notebookPages(world: Pick<World, 'tick'|'war'>, player: Player): NotebookPage[] {
  // During the trip animation, the visible world is still at departure.
  // Filter by actual reception time before relocating late broadcasts.
  const received={...player,journal:(player.journal??[]).filter(entry=>entry.day<=world.tick)};
  const records=syncDailyDeliveries(world,received).journal??[];
  const days=journalDays(records.filter(entry=>!entry.delivery||
    (relation(player,entry.delivery.offer.faction)!=='hostile'&&canEnter(world,player,entry.delivery.offer.cityId)&&
      (entry.day!==world.tick||entry.delivery.acceptedAt!==undefined||!world.war||entry.delivery.offer.faction===factionOf(world,player.cityId)))));
  if (days[0]?.day !== world.tick) {
    days.unshift({ day: world.tick, cityId: player.cityId, entries: [] });
  } else {
    days[0].cityId ??= player.cityId;
  }
  const pages: NotebookPage[] = days.map(group => ({ kind: 'day', ...group }));
  return pages;
}

export function noteText(entry: JournalEntry): string {
  if (entry.kind === 'start' || entry.kind === 'delivery') return '';
  if (entry.kind === 'travel') {
    if (entry.detail.startsWith('Entry denied')) return entry.detail;
    if (entry.detail.startsWith('The road to ') && (entry.detail.includes(' was washed out.')||entry.detail.includes(' was blocked.'))) return entry.detail;
    return entry.detail.match(/Ambushed; .*\.$/)?.[0] ?? '';
  }
  if (entry.kind === 'wait') return 'Rested for a day.';
  if (entry.kind === 'radio') return entry.report ? entry.detail : '';
  return entry.detail;
}

