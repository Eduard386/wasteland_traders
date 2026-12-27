import { GOODS, type Inventory, type GoodId, type JournalEntry, type MarketRumor, type Player, type RadioReport, type CaravanSighting, type World } from './types.ts';
import { inRadioRange, latestThreatReport, lastWashoutReport, localReports, marketReportDetail, receiveReports, reportDescription } from './radio.ts';
import { dayLabel } from './reportDates.ts';
import { renameLegacyPlaceNames } from './graph.ts';
import { isCityCrisisReport, localCityNews } from './localNews.ts';

export const cityName = (world: World, id: string) => world.cities.find(c => c.id === id)?.name ?? id;
export const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';

export function addJournal(player: Player, entry: JournalEntry): Player {
  const entries = [...(player.journal ?? []), { ...entry, cityId: entry.cityId ?? player.cityId }];
  // Keep the existing retention target, but never split the oldest retained day.
  const boundary = entries[Math.max(0, entries.length - 300)].day;
  return { ...player, journal: entries.filter(item => item.day >= boundary) };
}

// A dated road-threat observation can remain valuable when first heard a
// day or two later. Keep its source date separate from the notebook day.
function isRoadThreat(report: RadioReport): boolean {
  return report.kind === 'raiders' || report.kind === 'patrol' || report.kind === 'washout';
}

function journalReportText(world: World, report: RadioReport, receptionDay: number): string {
  const detail = reportDescription(world, report).detail;
  return report.day < receptionDay ? `Report from ${dayLabel(report.day)}: ${detail}` : detail;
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
      // Upgrade same-day general news to a first-hand observation, including
      // old saves. Reloads and later trades never rewrite the recorded snapshot.
      if (!entries[index].localObservation) {
        next = { ...next, journal: entries.map((entry, i) => i === index ? { ...entry, localObservation: true, detail } : entry) };
      }
    } else {
      next = addJournal(next, { day: world.tick, kind: 'radio', title: '', detail, report, localObservation: true });
    }
  }
  return next;
}

export interface JournalNewsGroup {
  key: string;
  heading: string;
  lines: string[];
}

// City news is grouped by the place it concerns, not by reception location.
// Road intelligence belongs to one undirected road, with sighting directions
// preserved. Summarize repeated routine sightings without hiding incidents.
export function journalNewsGroups(world: World, entries: readonly JournalEntry[], home?: string): JournalNewsGroup[] {
  const groups = new Map<string, { heading: string; reports: { report: RadioReport; receptionDay: number; localDetail?: string }[]; road: boolean; cityId?: string }>();
  for (const entry of entries) {
    const report = entry.report;
    if (entry.kind !== 'radio' || !report || report.day > entry.day ||
        (report.day !== entry.day && !isRoadThreat(report) && !isCityCrisisReport(report))) continue;
    // Also hide redundant entries in existing saves; use the location of the
    // dated observation, not the player's current location on a later day.
    if (report.kind === 'market' && report.cityId === (entry.cityId ?? home)) continue;
    const road = 'from' in report;
    const ids = road ? [report.from, report.to].sort() : [report.cityId];
    const key = (road ? 'road:' : 'city:') + ids.join(':');
    const group = groups.get(key) ?? { heading: ids.map(id => cityName(world, id)).join(' — '), road, reports: [], cityId: road ? undefined : ids[0] };
    if (!group.reports.some(r => r.report.id === report.id)) group.reports.push({ report, receptionDay: entry.day, ...(entry.localObservation ? { localDetail: entry.detail } : {}) });
    groups.set(key, group);
  }
  return [...groups.entries()].sort(([,a], [,b]) => Number(a.road) - Number(b.road) ||
    Number(b.cityId === home) - Number(a.cityId === home) || a.heading.localeCompare(b.heading)).map(([key, group]) => {
    const lines: string[] = [];
    const market = new Map<string, MarketRumor[]>();
    const sightings = new Map<string, CaravanSighting[]>();
    const losses: Extract<RadioReport, { kind: 'freight_loss' }>[] = [];
    for (const { report, receptionDay, localDetail } of group.reports) {
      if (localDetail !== undefined) { lines.push(localDetail); continue; }
      if (report.kind === 'market') {
        const condition = report.condition === 'adequate' ? `adequate:${report.previous}` : report.condition;
        const reports = market.get(condition) ?? [];
        reports.push(report);
        market.set(condition, reports);
      } else if (report.kind === 'caravan') {
        const direction = `${report.from}:${report.to}`;
        const reports = sightings.get(direction) ?? [];
        reports.push(report);
        sightings.set(direction, reports);
      } else if (report.kind === 'freight_loss') {
        losses.push(report);
      } else {
        lines.push(journalReportText(world, report, receptionDay));
      }
    }
    const goodsList = (reports: {good: GoodId}[]) =>
      new Intl.ListFormat('en', { style: 'long', type: 'conjunction' })
        .format([...new Set(reports.map(report => GOODS[report.good]))]);
    if (losses.length === 1) lines.push(reportDescription(world, losses[0]).detail);
    else if (losses.length > 1) {
      const { from, to } = losses[0];
      lines.push(`Convoys carrying ${goodsList(losses)} were attacked on the road between ${cityName(world, from)} and ${cityName(world, to)}.`);
    }
    for (const reports of market.values()) {
      const first = reports[0];
      lines.push(marketReportDetail(world, first, reports.map(report => report.good)));
    }
    for (const reports of sightings.values()) {
      const first = reports[0];
      lines.push(reports.length === 1
        ? reportDescription(world, first).detail
        : `Caravans carrying ${goodsList(reports)} were spotted travelling from ${cityName(world, first.from)} to ${cityName(world, first.to)}.`);
    }
    return { key, heading: group.heading, lines };
  });
}

export function journalDays(entries: readonly JournalEntry[]) {
  const days = new Map<number, JournalEntry[]>();
  for (const entry of entries) {
    const group = days.get(entry.day) ?? [];
    group.push(entry);
    days.set(entry.day, group);
  }
  return Array.from(days, ([day, entries]) => ({
    day, entries, cityId: entries.find(e => e.cityId)?.cityId,
  })).sort((a, b) => b.day - a.day);
}

export type NotebookPage =
  | { kind: 'day'; day: number; cityId?: string; entries: JournalEntry[] }
  | { kind: 'legacy'; reports: RadioReport[] };

// Always begin on today's page, even in an older save with no entry today.
// Skip days with no notes (e.g. days in transit), and never assign dates to
// observations whose reception time could not be recovered.
export function notebookPages(world: Pick<World, 'tick'>, player: Player): NotebookPage[] {
  const days = journalDays(player.journal ?? []).filter(group => group.day <= world.tick);
  if (days[0]?.day !== world.tick) {
    days.unshift({ day: world.tick, cityId: player.cityId, entries: [] });
  } else {
    days[0].cityId ??= player.cityId;
  }
  const pages: NotebookPage[] = days.map(group => ({ kind: 'day', ...group }));
  if (player.legacyRadio?.length) pages.push({ kind: 'legacy', reports: player.legacyRadio });
  return pages;
}

export function noteText(entry: JournalEntry): string {
  if (entry.kind === 'start') return '';
  if (entry.kind === 'travel') {
    if (entry.detail.startsWith('The road to ') && entry.detail.includes(' was washed out.')) return entry.detail;
    return entry.detail.match(/Ambushed; .*\.$/)?.[0] ?? '';
  }
  if (entry.kind === 'wait') return 'Rested for a day.';
  if (entry.kind === 'radio') return entry.report ? entry.detail : '';
  if (entry.kind === 'barter') {
    const legacy = entry.detail.match(/^Gave (.*); received (.*)\.$/);
    return legacy ? `Exchanged ${legacy[1]} for ${legacy[2]}.` : entry.detail;
  }
  return entry.detail;
}

// Upgrade old saves without moving news to a guessed day or city.
// Old radio entries contain batch counts, while old reports retain reception
// order (excluding direct road inspections). Match the retained suffix only.
export function migrateJournal(world: World, player: Player): Player {
  if (!world.cities.length) return player;
  // Older saves contain generated prose in addition to the stable IDs.
  // Refresh it before any legacy location inference, including v2 journals.
  const renamed = player.journal?.map(entry => {
    const title = renameLegacyPlaceNames(entry.title);
    const detail = renameLegacyPlaceNames(entry.detail);
    return title === entry.title && detail === entry.detail ? entry : { ...entry, title, detail };
  });
  if (renamed?.some((entry, i) => entry !== player.journal?.[i])) player = { ...player, journal: renamed };
  if (player.journalVersion === 2) return player;
  const original = player.journal ?? [];
  if (!original.length) {
    // Pre-journal save: only the current settlement/day is known.
    return { ...player, journalVersion: 2, journal: [{ day: world.tick, cityId: player.cityId, kind: 'start', title: '', detail: '' }],
      legacyRadio: player.legacyRadio ?? player.reports ?? [] };
  }

  const archived = (player.reports ?? []).filter(r => r.source !== 'inspection');
  let end = archived.length;
  const assigned = new Set<string>();
  const batches = new Map<number, RadioReport[]>();
  const legacy = original.map(entry => {
    if (entry.cityId) return { ...entry };
    const text = entry.kind === 'travel' ? entry.title.split(' → ').at(-1) ?? ''
      : entry.kind === 'barter' ? entry.title.split(' · ').at(-1) ?? '' : entry.detail;
    const city = world.cities.find(c => text.includes(c.name));
    return { ...entry, cityId: city?.id };
  });
  // A day can contain several notes, but the player cannot travel twice
  // without advancing time. Resolve location from another note on that day.
  for (const entry of legacy) {
    entry.cityId ??= legacy.find(other => other.day === entry.day && other.cityId)?.cityId;
    if (!entry.cityId && entry.day === world.tick) entry.cityId = player.cityId;
  }
  for (let i = legacy.length - 1; i >= 0; i--) {
    const entry = legacy[i];
    if (entry.kind !== 'radio' || entry.report) continue;
    const count = Number(entry.detail.match(/^(\d+) transmission\(s\) received/)?.[1] ?? 0);
    const start = Math.max(0, end - count);
    const reports = archived.slice(start, end);
    end = start;
    if (entry.cityId && reports.every(r => r.availableAt <= entry.day && inRadioRange(world, entry.cityId!, r))) {
      batches.set(i, reports);
      reports.forEach(r => assigned.add(r.id));
    }
  }
  const journal: JournalEntry[] = legacy.flatMap((entry, i) => {
    if (entry.kind === 'radio' && !entry.report) {
      return (batches.get(i) ?? []).map(report => ({ ...entry, report, title: '', detail: reportDescription(world, report).detail }));
    }
    return [{ ...entry, detail: entry.kind === 'barter' ? noteText(entry) : entry.detail }];
  });
  // Keep unknown-date observations readable, not silently discarded.
  const legacyRadio = [...(player.legacyRadio ?? []), ...(player.reports ?? []).filter(r => !assigned.has(r.id) && !journal.some(e => e.report?.id === r.id))];
  return { ...player, journalVersion: 2, journal, legacyRadio: [...new Map(legacyRadio.map(r => [r.id, r])).values()] };
}
