// Notebook presentation groups the immutable records; does not receive news.
import { GOODS, type GoodId, type JournalEntry, type MarketRumor, type Player, type RadioReport, type CaravanSighting, type World } from './types.ts';
import { cityName, reportDescription, journalReportText, marketReportDetail } from './newsText.ts';
import { isCityCrisisReport } from './localNews.ts';
function isRoadThreat(report: RadioReport): boolean {
  return report.kind === 'raiders' || report.kind === 'patrol' || report.kind === 'washout';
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
    // Do not repeat the local market; use the location of the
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
  { kind: 'day'; day: number; cityId?: string; entries: JournalEntry[] };

// Always begin on today's page, even on a day with no news.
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
  return entry.detail;
}

