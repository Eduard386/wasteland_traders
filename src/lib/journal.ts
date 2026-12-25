import { GOODS, type Inventory, type GoodId, type JournalEntry, type Player, type World } from './types.ts';
export const cityName = (world: World, id: string) => world.cities.find(c => c.id === id)?.name ?? id;
export const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';
export function addJournal(player: Player, entry: JournalEntry): Player {
  return { ...player, journal: [...(player.journal ?? []), entry].slice(-300) };
}
