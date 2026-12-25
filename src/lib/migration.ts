import { createWorldGraph } from './graph.ts';
import { ensureEconomy } from './markets.ts';
import type { World } from './types.ts';

// Preserve seed, time, inventory, event history and existing stock. Missing
// settlements receive a seeded market; old price-only markets become stocks.
export function expandWorld(world: World): World {
  if (!world.cities.length) return world;
  const { cities, roads } = createWorldGraph();
  return ensureEconomy({ ...world, cities, roads, caravans: world.caravans ?? [], deliveries: world.deliveries ?? [], freightLosses: world.freightLosses ?? [] });
}
