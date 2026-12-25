import { createWorldGraph } from './graph.ts';
import { generateMarketMode } from './markets.ts';
import { createRNG } from './random.ts';
import type { World } from './types.ts';

// Preserve current markets, seed, time, inventory and event history. Only
// missing settlements get a new market, seeded at the existing game day.
export function expandWorld(world: World): World {
  if (!world.cities.length) return world;
  const { cities, roads } = createWorldGraph();
  const cityStates = { ...world.cityStates };
  for (const city of cities) {
    if (!cityStates[city.id]) {
      cityStates[city.id] = {
        cityId: city.id,
        market: generateMarketMode(createRNG(world.seed, world.tick, `migration:market:${city.id}`)),
        updatedAtTick: world.tick,
      };
    }
  }
  return { ...world, cities, roads, cityStates };
}
