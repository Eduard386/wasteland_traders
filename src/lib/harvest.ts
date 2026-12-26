import { createRNG } from './random.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';
import { activeBreakdown } from './industry.ts';
import { dailyDemand, ECONOMIES, stockOf, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import type { HarvestConstraint, HarvestEvent, World } from './types.ts';

const SPAWN_CHANCE = .12;
const WATER_RESERVE_DAYS = 4;
const EXTRA_FOOD = 2;

export function activeHarvest(world: World, cityId?: string): HarvestEvent | undefined {
  return world.events?.find((e): e is HarvestEvent =>
    e.kind === 'harvest' && e.startsAt <= world.tick && e.endsAt > world.tick &&
    (cityId === undefined || e.cityId === cityId));
}

export function endedHarvest(world: World, cityId: string): HarvestEvent | undefined {
  return world.events?.find((e): e is HarvestEvent =>
    e.kind === 'harvest' && e.endsAt === world.tick && e.cityId === cityId);
}

function droughtAt(world: World, cityId: string): boolean {
  return !!world.events?.some(e => e.kind === 'drought' && e.cityId === cityId &&
    e.startsAt <= world.tick && e.endsAt > world.tick);
}

// Run after ordinary daily production/consumption and emergency resource use,
// before freight. Weather creates capacity, not a guaranteed stock or price.
export function advanceHarvest(world: World): World {
  const events = [...(world.events ?? [])];
  let harvest = activeHarvest(world);
  if (!harvest) {
    if (events.some(e => e.kind === 'harvest') ||
        !createRNG(world.seed, world.tick, 'event:spawn:harvest').bool(SPAWN_CHANCE)) return world;
    const eligible = world.cities.filter(c => ECONOMIES[c.id]?.produces.includes('food') && !droughtAt(world,c.id));
    if (!eligible.length) return world;
    const rng = createRNG(world.seed, world.tick, 'event:harvest');
    const cityId = rng.choice(eligible).id;
    harvest = { kind: 'harvest', id: `harvest:${world.tick}:${cityId}`, cityId,
      startsAt: world.tick, endsAt: world.tick + rng.int(3,6) };
    events.push(harvest);
  }
  if (harvest.lastYield?.day === world.tick) return world;
  const { cityId } = harvest;
  const state = world.cityStates[cityId];
  const stock = stockOf(state);
  const severity = activeEpidemic(world,cityId)?.severity ?? 0;
  let constraint: HarvestConstraint | undefined;
  let food = 0;
  if (droughtAt(world,cityId)) constraint = 'drought';
  else if (activeFire(world,cityId)?.goods.includes('food')) constraint = 'fire';
  else if (severity >= 4 || activeBreakdown(world,cityId)?.good === 'food') constraint = 'labour';
  else if (stock.water <= WATER_RESERVE_DAYS * dailyDemand(cityId,'water') + (state.fireWater ?? 0)) constraint = 'water';
  else {
    const capacity = severity > 0 ? 1 : EXTRA_FOOD;
    food = Math.min(capacity, WAREHOUSE_CAPACITY - stock.food);
    if (food < capacity) constraint = 'storage';
    else if (severity > 0) constraint = 'labour';
  }

  const water = food > 0 ? 1 : 0;
  const next: HarvestEvent = { ...harvest, lastYield: { day: world.tick, food, water, ...(constraint ? {constraint} : {}) } };
  return {
    ...world,
    events: events.map(e => e.id === next.id ? next : e),
    cityStates: food > 0
      ? { ...world.cityStates, [cityId]: withStock(state, { ...stock, food: stock.food + food, water: stock.water - water }, world.tick) }
      : world.cityStates,
  };
}
