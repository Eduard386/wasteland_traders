import { createWorldGraph } from './graph.ts';
import { ensureEconomy } from './markets.ts';
import { publishRadio } from './radio.ts';
import type { World } from './types.ts';

// Preserve seed, time, inventory, event history and existing stock. Missing
// settlements receive a seeded market; old price-only markets become stocks.
export function expandWorld(world: World): World {
  if (!world.cities.length) return world;
  const { cities, roads } = createWorldGraph();
  // Old broadcasts scheduled for the following day are now receivable today.
  const radioReports = (world.radioReports ?? []).map(r => r.availableAt === r.day + 1 ? { ...r, availableAt: r.day } : r);
  return publishRadio(ensureEconomy({ ...world, cities, roads, radioReports, caravans: world.caravans ?? [], deliveries: world.deliveries ?? [], freightLosses: world.freightLosses ?? [] }));
}
