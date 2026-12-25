import { createRNG } from './random.ts';
import { generateMarketMode } from './markets.ts';
import type { CityMarket, CityState, World, WorldEvent } from './types.ts';

// Prototype: a single local cause can affect multiple goods for several days.
// Price tiers are the existing barter system; real stocks/recovery come later.
export function applyDrought(market: CityMarket): CityMarket {
  const expensive = new Set(market.exp ?? []);
  expensive.add('water');
  expensive.add('food');
  const cheap = (market.cheap ?? []).filter(good => !expensive.has(good));
  return { mode: 'EVENT', cheap, exp: [...expensive] };
}

export function activeDrought(world: World, cityId?: string): WorldEvent | undefined {
  return world.events?.find(event =>
    event.kind === 'drought' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (cityId === undefined || event.cityId === cityId)
  );
}

export function endedDrought(world: World): WorldEvent | undefined {
  return world.events?.find(event => event.kind === 'drought' && event.endsAt === world.tick);
}

function createDrought(world: World, excludeCityId?: string): WorldEvent | undefined {
  const candidates = world.cities.map(city => city.id).filter(id => id !== excludeCityId);
  if (!candidates.length) return undefined;
  const rng = createRNG(world.seed, world.tick, 'event:drought');
  const cityId = rng.choice(candidates);
  return {
    id: `drought:${world.tick}:${cityId}`,
    kind: 'drought',
    cityId,
    startsAt: world.tick,
    endsAt: world.tick + rng.int(2, 5)
  };
}

function applyEvents(world: World): World {
  const cityStates: Record<string, CityState> = {};
  for (const [cityId, state] of Object.entries(world.cityStates)) {
    const normal = state.baseMarket ?? state.market;
    if (activeDrought(world, cityId)) {
      cityStates[cityId] = { ...state, market: applyDrought(normal), baseMarket: normal };
    } else {
      const { baseMarket: _base, ...rest } = state;
      void _base;
      cityStates[cityId] = { ...rest, market: normal };
    }
  }
  return { ...world, cityStates };
}

// A fresh game starts with one report outside the player's starting city.
// Old saves receive their first report when the next day begins.
export function initializeEvents(world: World, startingCityId?: string): World {
  const drought = createDrought(world, startingCityId);
  return applyEvents({ ...world, events: drought ? [drought] : [] });
}

export function advanceWorld(world: World): World {
  const tick = world.tick + 1;
  // Preserve the old neutral-market behavior until the stock economy replaces it.
  const rng = createRNG(world.seed, tick, 'tick');
  const available = world.cities.map(city => city.id);
  const cityStates = { ...world.cityStates };
  for (let i = 0; i < 2 && available.length; i++) {
    const cityId = rng.choice(available);
    available.splice(available.indexOf(cityId), 1);
    cityStates[cityId] = { cityId, market: generateMarketMode(rng), updatedAtTick: tick };
  }

  // Keep an ended event for one day so the player sees a closing report.
  const events = (world.events ?? []).filter(event => event.endsAt >= tick);
  const nextWorld = { ...world, tick, cityStates, events };
  if (events.length === 0 &&
      (world.events === undefined || createRNG(world.seed, tick, 'event:spawn').bool(0.25))) {
    const drought = createDrought(nextWorld);
    if (drought) events.push(drought);
  }
  return applyEvents(nextWorld);
}
