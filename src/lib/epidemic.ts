import { createRNG } from './random.ts';
import { CLINIC_DEMAND, stockOf, withStock } from './markets.ts';
import type { EpidemicEvent, World } from './types.ts';

const MAX_SEVERITY = 6;
const SPAWN_CHANCE = .08;

export function activeEpidemic(world: World, cityId: string): EpidemicEvent | undefined {
  return world.events?.find((e): e is EpidemicEvent =>
    e.kind === 'epidemic' && e.cityId === cityId && e.endsAt === null && e.startsAt <= world.tick);
}

export function endedEpidemic(world: World, cityId: string): EpidemicEvent | undefined {
  return world.events?.find((e): e is EpidemicEvent =>
    e.kind === 'epidemic' && e.cityId === cityId && e.endsAt === world.tick);
}

function begin(world: World, cityId: string, severity: number, sourceCityId?: string): World {
  if (activeEpidemic(world, cityId) || endedEpidemic(world, cityId)) return world;
  const state = world.cityStates[cityId];
  const outbreak: EpidemicEvent = { id: `epidemic:${world.tick}:${cityId}`, kind: 'epidemic',
    cityId, startsAt: world.tick, endsAt: null, severity, treatedToday: 0,
    ...(sourceCityId ? { sourceCityId } : {}) };
  return { ...world, events: [...(world.events ?? []), outbreak],
    cityStates: { ...world.cityStates, [cityId]: withStock(state, stockOf(state), world.tick, state.repairParts, CLINIC_DEMAND) } };
}

// One seeded initial cause when the world has no ongoing outbreak.
// Water/food shortage makes a city more likely to be the initial location.
// Recovery and worsening thereafter depend on real warehouse stock.
export function advanceEpidemics(world: World): World {
  let next = world;
  const events = (world.events ?? []).filter((e): e is EpidemicEvent => e.kind === 'epidemic');
  if (!events.length && world.cities.length &&
    createRNG(world.seed, world.tick, 'event:spawn:epidemic').bool(SPAWN_CHANCE)) {
    const rng = createRNG(world.seed, world.tick, 'event:epidemic');
    const candidates = world.cities.flatMap(c => {
      const s = stockOf(world.cityStates[c.id]);
      return Array<string>(s.water <= 3 || s.food <= 3 ? 3 : 1).fill(c.id);
    });
    next = begin(world, rng.choice(candidates), rng.int(3, 5));
  }

  for (const event of events) {
    if (event.endsAt !== null || event.startsAt >= world.tick) continue;
    const state = next.cityStates[event.cityId];
    const stock = { ...stockOf(state) };
    const treatedToday = Math.min(CLINIC_DEMAND, stock.medicine);
    stock.medicine -= treatedToday;
    // Abstract fictional rules: losses grow faster than recovery; a partial
    // supply stabilizes only when food and water are not critically scarce.
    const change = treatedToday === CLINIC_DEMAND ? -1 :
      treatedToday === 0 ? 2 : stock.water <= 3 || stock.food <= 3 ? 1 : 0;
    const severity = Math.max(0, Math.min(MAX_SEVERITY, event.severity + change));
    const updated = { ...event, severity, treatedToday, endsAt: severity === 0 ? world.tick : null };
    next = { ...next,
      events: next.events!.map(e => e.id === event.id ? updated : e),
      cityStates: { ...next.cityStates, [event.cityId]: withStock(state, stock, world.tick,
        state.repairParts, severity > 0 ? CLINIC_DEMAND : 0) },
    };
  }
  return next;
}

// Exposure is stored when an actual leg begins. Only arrival can cause a
// new outbreak, including at an intermediate settlement. An undelivered
// or destroyed convoy never creates an arrival. Closure cannot reroll daily.
export function transmitAtArrival(world: World, caravanId: string, from: string, to: string, exposure?: number): World {
  if (!exposure || activeEpidemic(world, to) || endedEpidemic(world, to)) return world;
  const rng = createRNG(world.seed, 0, `epidemic:arrival:${caravanId}:${from}:${to}`);
  return rng.bool(.10 + .03 * exposure) ? begin(world, to, 2, from) : world;
}
