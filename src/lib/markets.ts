import { GOODS, type CityMarket, type CityState, type GoodId, type Inventory, type Stock, type World } from './types.ts';
import { createRNG } from './random.ts';

export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
export const WAREHOUSE_CAPACITY = 24;
export const CLINIC_DEMAND = 2;

interface CityEconomy {
  produces: GoodId[];
  needs: GoodId[];
}

// Ordinary goods have small local production. Specializations create persistent
// surpluses and import needs, rather than random prices at unrelated markets.
export const ECONOMIES: Record<string, CityEconomy> = {
  rust_town: { produces: ['scrap'], needs: ['fuel'] },
  metal_hill: { produces: ['scrap', 'ammo'], needs: ['food'] },
  iron_wells: { produces: ['water'], needs: ['ammo'] },
  ash_depot: { produces: ['fuel'], needs: ['medicine'] },
  dusty_oasis: { produces: ['water', 'food'], needs: ['scrap'] },
  bottle_cap_canyon: { produces: ['food', 'medicine'], needs: ['fuel'] },
  salt_flats: { produces: ['fuel'], needs: ['water'] },
  cinder_crossing: { produces: ['ammo', 'medicine'], needs: ['food'] },
};
export function dailyDemand(cityId: string, good: GoodId): number {
  return ECONOMIES[cityId]?.needs.includes(good) ? 2 : 1;
}

export function dailyProduction(cityId: string, good: GoodId): number {
  return ECONOMIES[cityId]?.produces.includes(good) ? 3 : 1;
}

// Price is in the old game's barter units. Relative supply, not a random
// tier roll, determines price. A quote is evaluated for each unit traded.
export function stockPrice(cityId: string, good: GoodId, count: number, repairParts = 0, clinicDemand = 0, fireWater = 0): 1 | 2 | 4 {
  const demand = dailyDemand(cityId, good) + (good === 'medicine' ? clinicDemand : 0);
  // Repair parts compete with ordinary demand; they are NOT phantom goods.
  // Price counts stock remaining after the outstanding one-time requirement.
  const available = Math.max(0, count - (good === 'scrap' ? repairParts : good === 'water' ? fireWater : 0));
  return available <= 3 * demand ? 4 : available >= 10 * demand ? 1 : 2;
}

export function marketFromStock(cityId: string, stock: Stock, repairParts = 0, clinicDemand = 0, fireWater = 0): CityMarket {
  return {
    mode: 'STOCK',
    cheap: GOOD_IDS.filter(good => stockPrice(cityId, good, stock[good], repairParts, clinicDemand, fireWater) === 1),
    exp: GOOD_IDS.filter(good => stockPrice(cityId, good, stock[good], repairParts, clinicDemand, fireWater) === 4),
  };
}

function stockRecord(get: (good: GoodId) => number): Stock {
  return Object.fromEntries(GOOD_IDS.map(good => [good, get(good)])) as Stock;
}
export function initialCityState(cityId: string, seed: number, tick: number): CityState {
  const rng = createRNG(seed, tick, `stock:init:${cityId}`);
  const stock = stockRecord(good => {
    const economy = ECONOMIES[cityId];
    return economy?.produces.includes(good) ? rng.int(12, 16) :
      economy?.needs.includes(good) ? rng.int(3, 7) : rng.int(6, 10);
  });
  return { cityId, stock, market: marketFromStock(cityId, stock), updatedAtTick: tick };
}

// Old saves have price tiers but no stocks. Choose quantities consistent
// with those quotes, retaining elapsed time, inventory, and world events.
export function stockOf(state: CityState): Stock {
  if (state.stock) return state.stock;
  return stockRecord(good => {
    const demand = dailyDemand(state.cityId, good);
    return state.market.cheap?.includes(good) ? 10 * demand + 1 :
      state.market.exp?.includes(good) ? 3 * demand : 6 * demand;
  });
}

export function withStock(state: CityState, stock: Stock, tick = state.updatedAtTick, repairParts = state.repairParts ?? 0, clinicDemand = state.clinicDemand ?? 0, fireWater = state.fireWater ?? 0): CityState {
  return { cityId: state.cityId, stock, market: marketFromStock(state.cityId, stock, repairParts, clinicDemand, fireWater),
    updatedAtTick: tick, ...(repairParts > 0 ? { repairParts } : {}), ...(clinicDemand > 0 ? { clinicDemand } : {}), ...(fireWater > 0 ? { fireWater } : {}) };
}

export function ensureEconomy(world: World): World {
  const cityStates = Object.fromEntries(world.cities.map(city => {
    const state = world.cityStates[city.id];
    const failure = world.events?.find(e => e.kind === 'breakdown' && e.cityId === city.id && e.endsAt === null);
    const repairParts = failure?.kind === 'breakdown' ? failure.remainingParts : 0;
    const clinicDemand = world.events?.some(e => e.kind === 'epidemic' && e.cityId === city.id && e.endsAt === null) ? CLINIC_DEMAND : 0;
    const fire = world.events?.find(e => e.kind === 'fire' && e.cityId === city.id && e.endsAt === null);
    const fireWater = fire?.kind === 'fire' ? fire.remainingWater : 0;
    const existing = state ?? initialCityState(city.id, world.seed, world.tick);
    return [city.id, withStock(existing, stockOf(existing), existing.updatedAtTick, repairParts, clinicDemand, fireWater)];
  }));
  return { ...world, cityStates };
}

// On the first day a drought destroys existing water and food reserves.
// Subsequent drought days suppress their production. No price override.
export function droughtDamage(state: CityState, tick: number): CityState {
  const stock = { ...stockOf(state) };
  for (const good of ['water', 'food'] as const) stock[good] = Math.floor(stock[good] / 2);
  return withStock(state, stock, tick);
}

export function dailyStockUpdate(state: CityState, tick: number, drought: boolean, offlineGood?: GoodId, epidemicSeverity = 0): CityState {
  const stock = stockOf(state);
  const next = stockRecord(good => {
    const demand = dailyDemand(state.cityId, good);
    let production = dailyProduction(state.cityId, good);
    if (epidemicSeverity > 0 && production > demand) production = Math.max(1, production - (epidemicSeverity >= 4 ? 2 : 1));
    const affected = drought && (good === 'water' || good === 'food');
    if (good === offlineGood) production = 0;
    else if (affected) production = Math.floor(production / 2);
    // When local production normally meets demand, extra recovery effort adds
    // at most one unit/day until an ordinary reserve has been rebuilt.
    else if (epidemicSeverity === 0 && production === demand && stock[good] < 6 * demand) production++;
    return Math.max(0, Math.min(WAREHOUSE_CAPACITY, stock[good] + production - demand));
  });
  return withStock(state, next, tick);
}

// Identical price for traversing a stock boundary in either direction:
// buy at stock n, sell back at stock n-1 -> same total, even across tiers.
export function quoteItem(state: CityState, good: GoodId, count: number, side: 'buy' | 'sell'): number {
  const stock = stockOf(state)[good];
  let value = 0;
  for (let i = 0; i < count; i++) value += stockPrice(state.cityId, good, side === 'buy' ? stock - i : stock + i + 1, state.repairParts ?? 0, state.clinicDemand ?? 0, state.fireWater ?? 0);
  return value;
}

export function quoteBasket(state: CityState, items: Inventory, side: 'buy' | 'sell'): number {
  return Object.entries(items).reduce((value, [good, count]) =>
    value + quoteItem(state, good as GoodId, count, side), 0);
}

export function exchangeStock(state: CityState, give: Inventory, take: Inventory): CityState {
  const before = stockOf(state);
  const stock = stockRecord(good => before[good] + (give[good] ?? 0) - (take[good] ?? 0));
  return withStock(state, stock);
}
