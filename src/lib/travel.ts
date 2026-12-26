import { getRoad } from './graph.ts';
import { estimatedRoadRisk } from './radio.ts';
import { roadRisk, guardedRisk, activeRaid } from './roadThreat.ts';
import { createRNG } from './random.ts';
import { recordTraffic } from './roadActivity.ts';
import { advanceWorld, isRoadClosed } from './worldEvents.ts';
import { getAllPrices, inventoryValue, guardCost } from './values.ts';
import { GOODS, type GoodId, type Inventory, type Player, type World } from './types.ts';

export const rationCount = (inv: Inventory) => (inv.water ?? 0) + (inv.food ?? 0);

// A loaded caravan needs more carriers, provisions and upkeep on the road.
// The first 24 units of non-provision cargo travel at the ordinary rate.
// Extra food/water are reserves, not commercial load; waiting in town is unchanged.
export const cargoUnits = (inv: Inventory) => (inv.fuel ?? 0) + (inv.ammo ?? 0) + (inv.scrap ?? 0) + (inv.medicine ?? 0);
export const travelSuppliesPerDay = (inv: Inventory) => 1 + Math.floor(Math.max(0, cargoUnits(inv) - 1) / 24);
export const travelSupplyCost = (inv: Inventory, days: number) => travelSuppliesPerDay(inv) * days;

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

export interface GuardQuote { items: Inventory; value: number; risk: number; unguardedRisk: number }

// Route length, baseline danger and cargo value determine the fee.
// Reading a report must neither raise the price nor reveal a hidden threat. Never charge
// the rations reserved for the trip. The same quote is deducted on consent.
export function quoteGuards(world: World, player: Player, target: string): GuardQuote | null {
  const road = getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId]?.market;
  if (!road || !market) return null;
  const cargo = consumeRations(player.inv, travelSupplyCost(player.inv, road.length), world.seed, world.tick);
  if (!cargo) return null;
  const risk = estimatedRoadRisk(player, road);
  const cargoValue = inventoryValue(cargo, market);
  const cost = guardCost(cargoValue, road.length, road.risk);
  if (cargoValue < cost) return null;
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
  return { items, value, risk: guardedRisk(risk), unguardedRisk: risk };
}

export interface TripResult { world: World; player: Player; stolenItems: Inventory; ambushed: boolean; blockedOn?: number; guardPayment: Inventory }

// Risk is per attempt, not per day; every outcome advances the same scheduled
// days. Guards reduce probability and conditional losses, never guarantee safety.
export function resolveTrip(world: World, player: Player, target: string, guarded = false): TripResult | null {
  const road = getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId]?.market;
  if (!road || !market || !world.cityStates[target]) return null;
  const inv = consumeRations(player.inv, travelSupplyCost(player.inv, road.length), world.seed, world.tick);
  if (!inv) return null;
  let guardPayment: Inventory = {};
  if (guarded) {
    const quote = quoteGuards(world, player, target);
    if (!quote) return null;
    guardPayment = quote.items;
    for (const [good, count] of Object.entries(quote.items) as [GoodId, number][]) {
      inv[good] = (inv[good] ?? 0) - count;
      if (!inv[good]) delete inv[good];
    }
  }
  const key = [road.from, road.to].sort().join(':');
  const risk = roadRisk(world, road);
  const roll = createRNG(world.seed, world.tick, `robbery:${key}`);
  const ambushed = roll.bool(guarded ? guardedRisk(risk) : risk);
  const stolenItems: Inventory = {};
  if (ambushed) {
    const prices = getAllPrices(market);
    // Variable loss size from the same seeded encounter; escorts limit damage.
    const raid = !!activeRaid(world, road);
    const severity = guarded ? (raid ? .10 : .08) + .20 * roll.next()
      : raid ? .60 + .35 * roll.next() : .30 + .30 * roll.next();
    const targetValue = Math.floor(inventoryValue(inv, market) * severity);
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
  // An attempted route consumes its full planned duration and provisions.
  // A washout encountered before arrival forces a return; a reopening
  // during the same attempt does not teleport the party to its destination.
  let nextWorld = recordTraffic(world, road, inventoryValue(inv, market) + inventoryValue(stolenItems, market));
  let blockedOn: number | undefined;
  for (let day = 0; day < road.length; day++) {
    if (blockedOn === undefined && isRoadClosed(nextWorld, road)) blockedOn = nextWorld.tick;
    nextWorld = advanceWorld(nextWorld);
  }
  return {
    world: nextWorld,
    player: { ...player, cityId: blockedOn === undefined ? target : player.cityId, inv, tradeLimits: { boughtItems: {}, soldItems: {}, lastCityId: blockedOn === undefined ? target : player.cityId } },
    stolenItems, ambushed, blockedOn, guardPayment,
  };
}
