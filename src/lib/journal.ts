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

// A town's daily bulletin is not the lifetime intelligence archive. Repeat
// still-relevant observations on a new page, but do not keep repeating old
// endings or freight losses; never show the start of an already-ended event
// as new news. The once-per-day/town journal key makes re-entry/reload safe.
export function receiveJournalRadio(world: World, player: Player): Player {
  const local = localReports(world, player.cityId);
  const heard = new Set((player.reports ?? []).map(report => report.id));
  const ended = new Set(local.filter(r => 'change' in r && r.change === 'ended')
    .map(r => r.id.replace(/:ended$/, ':started')));
  const bulletin = local.filter(r => {
    if ('change' in r && r.change === 'started') return !ended.has(r.id);
    if (r.kind === 'market' || r.kind === 'caravan') return true;
    return !heard.has(r.id) || r.day === world.tick;
  });
  return bulletin.reduce((next, report) => recordReport(world, next, report), receiveReports(world, player));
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
