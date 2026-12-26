import { GOODS, type Inventory, type GoodId, type JournalEntry, type Player, type World } from './types.ts';
export const cityName = (world: World, id: string) => world.cities.find(c => c.id === id)?.name ?? id;
export const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';
export function addJournal(player: Player, entry: JournalEntry): Player {
  const entries = [...(player.journal ?? []), entry];
  // Keep the existing retention target, but never split the oldest retained day.
  // A particularly busy day may legitimately contain more than 300 entries.
  const boundary = entries[Math.max(0, entries.length - 300)].day;
  return { ...player, journal: entries.filter(item => item.day >= boundary) };
}

// The newest day is read first. Entries on a day retain their actual order.
export function journalDays(entries: readonly JournalEntry[]) {
  const days = new Map<number, JournalEntry[]>();
  for (const entry of entries) {
    const group = days.get(entry.day) ?? [];
    group.push(entry);
    days.set(entry.day, group);
  }
  return Array.from(days, ([day, entries]) => ({ day, entries })).sort((a, b) => b.day - a.day);
}
