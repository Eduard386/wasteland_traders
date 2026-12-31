// Cargo exposure is marked at the departure city's marginal stock price.
// Unlike a barter quote, this is a valuation of carried goods, not a promise
// that the warehouse can absorb all of them. All prices share unitPrice.
import type { GoodId, CityState, Inventory } from './types.ts';
import { GOOD_IDS, unitPrice } from './markets.ts';

export function inventoryValue(inv: Inventory, city: CityState): number {
  return GOOD_IDS.reduce((value, good) => value + (inv[good] ?? 0) * unitPrice(city, good), 0);
}
export function getAllPrices(city: CityState): Record<GoodId, 1 | 2 | 4> {
  return Object.fromEntries(GOOD_IDS.map(good => [good, unitPrice(city, good)])) as Record<GoodId, 1 | 2 | 4>;
}
export function guardCost(routeValue: number, length: number, risk: number, circuit = false): number {
  // Rich loads require more escort capacity. Small cargo keeps the existing
  // affordable rate; the old campaign formula remains readable for fixtures.
  return Math.ceil(length * .12 + risk * .75 + routeValue * .015 + (circuit ? Math.max(0,routeValue-20)*.015 : 0));
}
