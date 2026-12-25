import { getRoad } from './graph.ts';
import { createRNG } from './random.ts';
import { advanceWorld, isRoadClosed } from './worldEvents.ts';
import { getAllPrices, inventoryValue } from './values.ts';
import { GOODS, type GoodId, type Inventory, type Player, type World } from './types.ts';

export const rationCount = (inv: Inventory) => (inv.water ?? 0) + (inv.food ?? 0);

// A journey reserves all rations at departure. Waiting uses the same rule.
export function consumeRations(inv: Inventory, days: number, seed: number, tick: number): Inventory | null {
  if (!Number.isInteger(days) || days < 1 || rationCount(inv) < days) return null;
  const result = { ...inv };
  for (let day = 0; day < days; day++) {
    const water = result.water ?? 0;
    const food = result.food ?? 0;
    const good = water && food
      ? (createRNG(seed, tick + day, 'resource').bool(0.5) ? 'water' : 'food')
      : water ? 'water' : 'food';
    result[good] = (result[good] ?? 0) - 1;
    if (!result[good]) delete result[good];
  }
  return result;
}

export interface GuardQuote { items: Inventory; value: number }

// Preserve the current 25% fee model for now, but never charge the rations
// needed by the selected road. Quoted items are exactly what is deducted.
export function quoteGuards(world: World, player: Player, target: string): GuardQuote | null {
  const road = getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId]?.market;
  if (!road || !market || isRoadClosed(world, road)) return null;
  const cargo = consumeRations(player.inv, road.length, world.seed, world.tick);
  if (!cargo) return null;
  const cost = Math.floor(inventoryValue(cargo, market) / 4);
  if (cost < 1) return null;
  const prices = getAllPrices(market);
  const goods = (Object.keys(GOODS) as GoodId[]).sort((a, b) => prices[b] - prices[a]);
  const items: Inventory = {};
  let value = 0;
  for (const good of goods) {
    const count = Math.min(cargo[good] ?? 0, Math.floor((cost - value) / prices[good]));
    if (count > 0) {
      items[good] = count;
      value += count * prices[good];
    }
  }
  if (value < cost) {
    const good = [...goods].reverse().find(g => (cargo[g] ?? 0) > (items[g] ?? 0));
    if (!good) return null;
    items[good] = (items[good] ?? 0) + 1;
    value += prices[good];
  }
  return { items, value };
}

export interface TripResult { world: World; player: Player; stolenItems: Inventory; ambushed: boolean }

// Risk is per journey, not per day; every outcome advances the same number
// of days. Guards still guarantee safety until the dedicated balance pass.
export function resolveTrip(world: World, player: Player, target: string, guarded = false): TripResult | null {
  const road = getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId]?.market;
  if (!road || !market || !world.cityStates[target] || isRoadClosed(world, road)) return null;
  const inv = consumeRations(player.inv, road.length, world.seed, world.tick);
  if (!inv) return null;
  if (guarded) {
    const quote = quoteGuards(world, player, target);
    if (!quote) return null;
    for (const [good, count] of Object.entries(quote.items) as [GoodId, number][]) {
      inv[good] = (inv[good] ?? 0) - count;
      if (!inv[good]) delete inv[good];
    }
  }
  const key = [road.from, road.to].sort().join(':');
  const ambushed = !guarded && createRNG(world.seed, world.tick, `robbery:${key}`).bool(road.risk);
  const stolenItems: Inventory = {};
  if (ambushed) {
    const prices = getAllPrices(market);
    const targetValue = Math.floor(inventoryValue(inv, market) * 2 / 3);
    const goods = (Object.keys(GOODS) as GoodId[]).sort((a, b) => prices[b] - prices[a]);
    let stolenValue = 0;
    for (const good of goods) {
      const count = Math.min(inv[good] ?? 0, Math.floor((targetValue - stolenValue) / prices[good]));
      if (count > 0) {
        stolenItems[good] = count;
        stolenValue += count * prices[good];
      }
    }
    // A successful ambush takes at least one unit if cargo remains.
    if (!stolenValue) {
      const good = [...goods].reverse().find(g => (inv[g] ?? 0) > 0);
      if (good) stolenItems[good] = 1;
    }
    for (const [good, count] of Object.entries(stolenItems) as [GoodId, number][]) {
      inv[good] = (inv[good] ?? 0) - count;
      if (!inv[good]) delete inv[good];
    }
  }
  let nextWorld = world;
  for (let day = 0; day < road.length; day++) nextWorld = advanceWorld(nextWorld);
  return {
    world: nextWorld,
    player: { ...player, cityId: target, inv, tradeLimits: { boughtItems: {}, soldItems: {}, lastCityId: target } },
    stolenItems, ambushed,
  };
}
