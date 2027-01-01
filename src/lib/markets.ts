import { GOODS, type CityState, type GoodId, type Inventory, type Stock, type World } from './types.ts';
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
  metal_hill: { produces: ['scrap', 'ammo'], needs: ['water'] },
  iron_wells: { produces: ['water'], needs: ['ammo'] },
  ash_depot: { produces: ['fuel'], needs: ['medicine'] },
  dusty_oasis: { produces: ['water', 'food'], needs: ['scrap'] },
  bottle_cap_canyon: { produces: ['food', 'medicine'], needs: ['fuel'] },
  salt_flats: { produces: ['fuel', 'ammo'], needs: ['water'] },
  cinder_crossing: { produces: ['ammo', 'medicine'], needs: ['water'] },
  dunham: { produces: ['fuel'], needs: ['medicine'] },
  marlow: { produces: ['ammo'], needs: ['water'] },
  brookfield: { produces: ['food', 'water'], needs: ['fuel'] },
  garrison: { produces: ['scrap', 'medicine'], needs: ['food'] },
};
export function dailyDemand(cityId: string, good: GoodId): number {
  return ECONOMIES[cityId]?.needs.includes(good) ? 2 : 1;
}

export function dailyProduction(cityId: string, good: GoodId): number {
  return ECONOMIES[cityId]?.produces.includes(good) ? (good === 'fuel' ? 5 : good === 'water' ? 4 : 3) : 1;
}

// Price is in internal barter units. Relative supply, not a random
// tier roll, determines price. A quote is evaluated for each unit traded.
export function stockPrice(cityId: string, good: GoodId, count: number, repairParts = 0, clinicDemand = 0, fireWater = 0, circuit=false): 1 | 2 | 4 {
  const demand = dailyDemand(cityId, good) + (good === 'medicine' ? clinicDemand : 0);
  // Repair parts compete with ordinary demand; they are NOT phantom goods.
  // Price counts stock remaining after the outstanding one-time requirement.
  const available = Math.max(0, count - (good === 'scrap' ? repairParts : good === 'water' ? fireWater : 0));
  // Fuel is a recurring operating expense, not purely speculative cargo.
  // Keep regular refuelling affordable, while dry depots still charge a premium.
  return available <= (good === 'fuel' ? 2 : 3) * demand ? 4 : available >= (good === 'fuel' ? (circuit?5:7) : good === 'water'&&circuit ? 7 : 10) * demand ? 1 : 2;
}

function stockRecord(get: (good: GoodId) => number): Stock {
  return Object.fromEntries(GOOD_IDS.map(good => [good, get(good)])) as Stock;
}
export function initialCityState(cityId: string, seed: number, tick: number): CityState {
  const rng = createRNG(seed, tick, `stock:init:${cityId}`);
  const stock = stockRecord(good => {
    const economy = ECONOMIES[cityId];
    if (good === 'water') return economy?.produces.includes(good) ? rng.int(15,20) : rng.int(8,13);
    if (good === 'fuel') return economy?.produces.includes(good) ? rng.int(16, 20) : economy?.needs.includes(good) ? rng.int(6, 10) : rng.int(9, 13);
    return economy?.produces.includes(good) ? rng.int(12, 16) :
      economy?.needs.includes(good) ? rng.int(3, 7) : rng.int(6, 10);
  });
  return { cityId, stock, updatedAtTick: tick };
}

export const stockOf = (state: CityState): Stock => state.stock;

export function withStock(state: CityState, stock: Stock, tick = state.updatedAtTick, repairParts = state.repairParts ?? 0, clinicDemand = state.clinicDemand ?? 0, fireWater = state.fireWater ?? 0): CityState {
  return { cityId: state.cityId, stock, ...(state.circuit?{circuit:true as const}:{}),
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
  for (const good of ['water'] as const) stock[good] = Math.floor(stock[good] / 2);
  return withStock(state, stock, tick);
}

export function dailyStockUpdate(state: CityState, tick: number, drought: boolean, offlineGood?: GoodId, epidemicSeverity = 0, localProductionLoss?: {good:GoodId;units:number}): CityState {
  const stock = stockOf(state);
  const next = stockRecord(good => {
    const demand = dailyDemand(state.cityId, good);
    let production = dailyProduction(state.cityId, good);
    // The port now services fuel cells and the foundry runs a second ammo shift.
    if(state.circuit && state.cityId==="rust_town" && good==="fuel") production+=2;
    if(state.circuit && state.cityId==="metal_hill" && good==="ammo") production++;
    if (epidemicSeverity > 0 && production > demand) production = Math.max(1, production - (epidemicSeverity >= 4 ? 2 : 1));
    const affected = drought && good === 'water';
    if (good === offlineGood) production = 0;
    else if (affected) production = Math.floor(production / 2);
    // When local production normally meets demand, extra recovery effort adds
    // at most one unit/day until an ordinary reserve has been rebuilt.
    else if (epidemicSeverity === 0 && good === 'fuel' && stock[good] < 3 * demand && production < demand)
      production = demand + 1; // emergency collection / local cell refurbishment
    else if (epidemicSeverity === 0 && production === demand && stock[good] < 6 * demand) production++;
    if(localProductionLoss?.good===good)production=Math.max(0,production-localProductionLoss.units);
    return Math.max(0, Math.min(WAREHOUSE_CAPACITY, stock[good] + production - demand));
  });
  return withStock(state, next, tick);
}

// Identical price for traversing a stock boundary in either direction:
// buy at stock n, sell back at stock n-1 -> same total, even across tiers.
export const unitPrice = (state: CityState, good: GoodId, stock = state.stock[good]) =>
  stockPrice(state.cityId, good, stock, state.repairParts ?? 0, state.clinicDemand ?? 0, state.fireWater ?? 0, state.circuit);

export function quoteItem(state: CityState, good: GoodId, count: number, side: 'buy' | 'sell'): number {
  const stock = stockOf(state)[good];
  let value = 0;
  for (let i = 0; i < count; i++) value += unitPrice(state, good, side === 'buy' ? stock - i : stock + i + 1);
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
