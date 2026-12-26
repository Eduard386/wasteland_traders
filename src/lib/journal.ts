import { GOODS, type Inventory, type GoodId, type JournalEntry, type Player, type RadioReport, type World } from './types.ts';
import { inRadioRange, localReports, receiveReports, reportDescription } from './radio.ts';

export const cityName = (world: World, id: string) => world.cities.find(c => c.id === id)?.name ?? id;
export const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';

export function addJournal(player: Player, entry: JournalEntry): Player {
  const entries = [...(player.journal ?? []), { ...entry, cityId: entry.cityId ?? player.cityId }];
  // Keep the existing retention target, but never split the oldest retained day.
  const boundary = entries[Math.max(0, entries.length - 300)].day;
  return { ...player, journal: entries.filter(item => item.day >= boundary) };
}

export function recordReport(world: World, player: Player, report: RadioReport): Player {
  if ((player.journal ?? []).some(entry => entry.day === world.tick && entry.cityId === player.cityId && entry.report?.id === report.id)) return player;
  return addJournal(player, { day: world.tick, kind: 'radio', title: '',
    detail: reportDescription(world, report).detail, report });
}

// A daily journal is not the lifetime intelligence archive. On arrival,
// receive all eligible intelligence for the map, but record only observations
// made today. No radio reception is simulated while travelling.
export function receiveJournalRadio(world: World, player: Player): Player {
  const bulletin = localReports(world, player.cityId).filter(report => report.day === world.tick);
  return bulletin.reduce((next, report) => recordReport(world, next, report), receiveReports(world, player));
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
  const groups = new Map<string, { heading: string; reports: RadioReport[]; road: boolean; cityId?: string }>();
  for (const entry of entries) {
    const report = entry.report;
    if (entry.kind !== 'radio' || !report || report.day !== entry.day) continue;
    const road = 'from' in report;
    const ids = road ? [report.from, report.to].sort() : [report.cityId];
    const key = (road ? 'road:' : 'city:') + ids.join(':');
    const group = groups.get(key) ?? { heading: ids.map(id => cityName(world, id)).join(' — '), road, reports: [], cityId: road ? undefined : ids[0] };
    if (!group.reports.some(r => r.id === report.id)) group.reports.push(report);
    groups.set(key, group);
  }
  return [...groups.entries()].sort(([,a], [,b]) => Number(a.road) - Number(b.road) ||
    Number(b.cityId === home) - Number(a.cityId === home) || a.heading.localeCompare(b.heading)).map(([key, group]) => {
    const lines: string[] = [];
    const market = new Map<string, Set<string>>();
    const sightings = new Map<string, Set<string>>();
    const losses = new Set<string>();
    for (const report of group.reports) {
      if (report.kind === 'market') {
        const label = report.condition === 'scarce' ? 'Shortage' : report.condition === 'abundant' ? 'Plentiful supplies' :
          report.previous === 'scarce' ? 'Shortage eased' : 'Surplus diminished';
        const goods = market.get(label) ?? new Set<string>();
        goods.add(GOODS[report.good]);
        market.set(label, goods);
      } else if (report.kind === 'caravan') {
        const direction = `${cityName(world, report.from)} → ${cityName(world, report.to)}`;
        const goods = sightings.get(direction) ?? new Set<string>();
        goods.add(GOODS[report.good]);
        sightings.set(direction, goods);
      } else if (report.kind === 'freight_loss') {
        losses.add(GOODS[report.good]);
      } else {
        lines.push(reportDescription(world, report).detail);
      }
    }
    if (losses.size) lines.push(`Convoy attacks reported; cargo: ${[...losses].join(', ')}.`);
    for (const [label, goods] of market) lines.push(`${label}: ${[...goods].join(', ')}.`);
    for (const [direction, goods] of sightings) lines.push(`Caravan sightings (${direction}): ${[...goods].join(', ')}.`);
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
  if (entry.kind === 'travel') return entry.detail.match(/Ambushed; lost .*\.$/)?.[0] ?? '';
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
  if (!world.cities.length || player.journalVersion === 2) return player;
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
