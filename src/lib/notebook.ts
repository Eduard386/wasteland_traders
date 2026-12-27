// Notebook presentation reads immutable records; it does not receive news.
import type { JournalEntry, Player, RadioReport, World } from './types.ts';
import { journalReportText } from './newsText.ts';
import { isCityCrisisReport } from './localNews.ts';
function isRoadThreat(report: RadioReport): boolean {
  return report.kind === 'raiders' || report.kind === 'patrol' || report.kind === 'washout';
}
export interface NotebookItem {
  key: string;
  kind: 'text' | 'radio';
  text: string;
}

// Keep reception order within each channel instead of sorting by geography.
// The original journal entries remain immutable.
export function notebookItems(world: World, entries: readonly JournalEntry[], home?: string): NotebookItem[] {
  const seen = new Set<string>();
  const items: NotebookItem[] = [];
  entries.forEach((entry, index) => {
    const report = entry.report;
    if (entry.kind !== 'radio') {
      const text = noteText(entry);
      if (text) items.push({ key: `note:${index}`, kind: 'text', text });
      return;
    }
    if (!report || report.day > entry.day ||
        (report.day !== entry.day && !isRoadThreat(report) && !isCityCrisisReport(report))) return;
    if (report.kind === 'market' && report.cityId === (entry.cityId ?? home)) return;
    if (seen.has(report.id)) return;
    seen.add(report.id);
    items.push({
      key: `report:${report.id}`,
      kind: isRoadThreat(report) || report.kind === 'freight_loss' ? 'radio' : 'text',
      text: entry.localObservation ? entry.detail : journalReportText(world, report, entry.day),
    });
  });
  // A player should not need to wait through a minute of stock observations
  // before hearing about a closed road. Preserve reception order in each channel.
  return [...items.filter(item => item.kind === 'radio'), ...items.filter(item => item.kind === 'text')];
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

