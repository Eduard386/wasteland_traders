import { createRNG } from './random.ts';
import { weightedChoice } from './roadActivity.ts';
import { stockOf, withStock } from './markets.ts';
import type { FireEvent, GoodId, World } from './types.ts';

const WAREHOUSES: GoodId[][] = [['food', 'medicine'], ['fuel', 'ammo']];
const IGNITION_CHANCE = .06;

export function activeFire(world: World, cityId?: string): FireEvent | undefined {
  return world.events?.find((e): e is FireEvent =>
    e.kind === 'fire' && e.endsAt === null && e.startsAt <= world.tick &&
    (cityId === undefined || e.cityId === cityId));
}

export function endedFire(world: World, cityId: string): FireEvent | undefined {
  return world.events?.find((e): e is FireEvent =>
    e.kind === 'fire' && e.cityId === cityId && e.endsAt === world.tick);
}

// A warehouse ignition is a single random cause. Thereafter actual water
// and remaining stock determine the outcome; repair never restores goods.
export function advanceFires(world: World): World {
  const events = [...(world.events ?? [])];
  let fire = activeFire(world);
  let damageRate = .25;
  if (!fire) {
    if (events.some(e => e.kind === 'fire') ||
        !createRNG(world.seed, world.tick, 'event:spawn:fire').bool(IGNITION_CHANCE)) return world;
    const rng = createRNG(world.seed, world.tick, 'event:fire');
    const candidates = world.cities.flatMap(city => {
      const stock = stockOf(world.cityStates[city.id]);
      return WAREHOUSES.filter(goods => goods.some(g => stock[g] > 0))
        .map(goods => ({ cityId: city.id, goods }));
    });
    if (!candidates.length) return world;
    const { cityId, goods } = weightedChoice(rng, candidates, candidate => {
      const stock = stockOf(world.cityStates[candidate.cityId]);
      // More combustible cargo and dry warehouses raise exposure; an
      // empty warehouse cannot start an inventory fire.
      return 1 + candidate.goods.reduce((sum,g)=>sum+stock[g],0)/16 + (stock.water<=3?1:0);
    })!;
    damageRate = rng.int(50, 76) / 100;
    const waterRequired = Math.ceil(damageRate * 8);
    fire = { kind: 'fire', id: `fire:${world.tick}:${cityId}`, cityId,
      startsAt: world.tick, endsAt: null, goods: [...goods], waterRequired,
      remainingWater: waterRequired, destroyed: {} };
    events.push(fire);
  } else if (fire.startsAt === world.tick) {
    return world; // ignition damage has already been recorded
  }

  const next = { ...fire, destroyed: { ...fire.destroyed } };
  const state = world.cityStates[fire.cityId];
  const stock = { ...stockOf(state) };
  if (world.tick > fire.startsAt) {
    const supplied = Math.min(stock.water, next.remainingWater);
    stock.water -= supplied;
    next.remainingWater -= supplied;
    if (next.remainingWater === 0) next.endsAt = world.tick;
  }
  if (next.endsAt === null) {
    for (const good of fire.goods) {
      const lost = Math.ceil(stock[good] * damageRate);
      stock[good] -= lost;
      next.destroyed[good] = (next.destroyed[good] ?? 0) + lost;
    }
  }
  return { ...world, events: events.map(e => e.id === next.id ? next : e),
    cityStates: { ...world.cityStates, [next.cityId]: withStock(state, stock, world.tick,
      state.repairParts, state.clinicDemand, next.remainingWater) } };
}
