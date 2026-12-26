import { createRNG } from './random.ts';
import { weightedChoice } from './roadActivity.ts';
import { dailyDemand, ECONOMIES, stockOf, withStock } from './markets.ts';
import type { BreakdownEvent, GoodId, World } from './types.ts';

const INDUSTRIAL_GOODS: readonly GoodId[] = ['fuel', 'ammo', 'scrap', 'medicine'];
const BREAKDOWN_CHANCE = .11;
const SCRAP_RESERVE_DAYS = 2;

export function activeBreakdown(world: World, cityId?: string): BreakdownEvent | undefined {
  return world.events?.find((e): e is BreakdownEvent =>
    e.kind === 'breakdown' && e.startsAt <= world.tick && e.endsAt === null &&
    (cityId === undefined || e.cityId === cityId));
}

export function endedBreakdown(world: World, cityId: string): BreakdownEvent | undefined {
  return world.events?.find((e): e is BreakdownEvent =>
    e.kind === 'breakdown' && e.cityId === cityId && e.endsAt === world.tick);
}

function createBreakdown(world: World): BreakdownEvent | undefined {
  const candidates = world.cities.flatMap(c => (ECONOMIES[c.id]?.produces ?? [])
    .filter(good => INDUSTRIAL_GOODS.includes(good)).map(good => ({ cityId: c.id, good })));
  if (!candidates.length) return undefined;
  const rng = createRNG(world.seed, world.tick, 'event:breakdown');
  // Busy industrial workshops lacking maintenance material are more exposed.
  const chosen = weightedChoice(rng, candidates, candidate => {
    const stock = stockOf(world.cityStates[candidate.cityId]);
    return 1 + Math.max(0, 5 * dailyDemand(candidate.cityId,'scrap') - stock.scrap) / 3;
  })!;
  const { cityId, good } = chosen;
  const partsRequired = rng.int(4, 8);
  return { kind: 'breakdown', id: `breakdown:${world.tick}:${cityId}:${good}`,
    cityId, good, startsAt: world.tick, endsAt: null, partsRequired,
    remainingParts: partsRequired, workDaysRemaining: rng.int(2, 5) };
}

// A single workshop fails at a time in this iteration. Repair progress is
// deterministic once the failure, warehouse stock and freight are known.
// It can stall indefinitely. Parts are consumed once, never refunded.
export function advanceIndustry(world: World): World {
  const events = [...(world.events ?? [])];
  let failure = activeBreakdown(world);
  if (!events.some(e => e.kind === 'breakdown') &&
      createRNG(world.seed, world.tick, 'event:spawn:breakdown').bool(BREAKDOWN_CHANCE)) {
    failure = createBreakdown(world);
    if (failure) events.push(failure);
  }
  if (!failure) return world;

  const next = { ...failure };
  const state = world.cityStates[next.cityId];
  const stock = { ...stockOf(state) };
  if (next.remainingParts > 0) {
    // Do not cannibalise the city's last two days of ordinary scrap usage.
    const spare = Math.max(0, stock.scrap - SCRAP_RESERVE_DAYS * dailyDemand(next.cityId, 'scrap'));
    const installed = Math.min(next.remainingParts, spare);
    stock.scrap -= installed;
    next.remainingParts -= installed;
    // Labour starts on the following day, not on the day parts arrive.
  } else if (world.tick > next.startsAt) {
    next.workDaysRemaining--;
    if (next.workDaysRemaining === 0) next.endsAt = world.tick;
  }
  return { ...world,
    events: events.map(e => e.id === next.id ? next : e),
    cityStates: { ...world.cityStates, [next.cityId]: withStock(state, stock, world.tick, next.remainingParts) },
  };
}
