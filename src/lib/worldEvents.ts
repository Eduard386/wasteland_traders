import { createRNG } from './random.ts';
import { decayTraffic, raidRouteWeight, raidSpawnChance, weightedChoice } from './roadActivity.ts';
import { activeBreakdown, advanceIndustry } from './industry.ts';
import { activeEpidemic, advanceEpidemics } from './epidemic.ts';
import { advanceHarvest } from './harvest.ts';
import { advanceFires } from './fire.ts';
import { activePatrol, activeRaid } from './roadThreat.ts';
import { publishMarketRumors } from './marketRumors.ts';
import { publishRadio } from './radio.ts';
import { advanceFreight } from './freight.ts';
import { dailyStockUpdate, droughtDamage, ensureEconomy } from './markets.ts';
import type { World, DroughtEvent, WashoutEvent, RaidEvent, Road } from './types.ts';

export function activeDrought(world: World, cityId?: string): DroughtEvent | undefined {
  return world.events?.find((event): event is DroughtEvent =>
    event.kind === 'drought' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (cityId === undefined || event.cityId === cityId)
  );
}

export function endedDrought(world: World): DroughtEvent | undefined {
  return world.events?.find((event): event is DroughtEvent => event.kind === 'drought' && event.endsAt === world.tick);
}

function createDrought(world: World, excludeCityId?: string): DroughtEvent | undefined {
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

// A flood closes an actual road in both directions. The event does not
// change topology: other roads remain usable and the closed edge reopens.
export function activeWashout(world: World, road?: Pick<Road, 'from' | 'to'>): WashoutEvent | undefined {
  return world.events?.find((event): event is WashoutEvent =>
    event.kind === 'washout' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (!road || (road.from === event.from && road.to === event.to) ||
      (road.from === event.to && road.to === event.from))
  );
}

export function endedWashout(world: World): WashoutEvent | undefined {
  return world.events?.find((event): event is WashoutEvent => event.kind === 'washout' && event.endsAt === world.tick);
}

export function isRoadClosed(world: World, road: Pick<Road, 'from' | 'to'>): boolean {
  return !!activeWashout(world, road);
}

function createWashout(world: World): WashoutEvent | undefined {
  if (!world.roads.length) return undefined;
  const rng = createRNG(world.seed, world.tick, 'event:washout');
  const road = rng.choice(world.roads);
  return {
    id: `washout:${world.tick}:${[road.from, road.to].sort().join(':')}`,
    kind: 'washout',
    from: road.from, to: road.to,
    startsAt: world.tick, endsAt: world.tick + rng.int(2, 5),
  };
}

function createRaid(world: World): RaidEvent | undefined {
  const open = world.roads.filter(road => !isRoadClosed(world, road) && !activePatrol(world, road) && !activeRaid(world, road));
  if (!open.length) return undefined;
  const rng = createRNG(world.seed, world.tick, 'event:raiders');
  const road = weightedChoice(rng, open, r => raidRouteWeight(world,r));
  if (!road) return undefined;
  return {
    id: `raiders:${world.tick}:${[road.from, road.to].sort().join(':')}`,
    kind: 'raiders', from: road.from, to: road.to,
    startsAt: world.tick, endsAt: world.tick + rng.int(4, 8)
  };
}

// A fresh game starts with reports outside the player's starting city.
export function initializeEvents(world: World, startingCityId?: string): World {
  const drought = createDrought(world, startingCityId);
  const washout = createWashout(world);
  const initial = ensureEconomy(world);
  if (drought) initial.cityStates[drought.cityId] = droughtDamage(initial.cityStates[drought.cityId], world.tick);
  const started: World = {
    ...initial, events: [...(drought ? [drought] : []), ...(washout ? [washout] : [])],
    washoutIntroduced: true, caravans: [], deliveries: [], freightLosses: [], radioReports: [],
  };
  return publishRadio(publishMarketRumors(advanceFreight(started, road => isRoadClosed(started, road))));
}

export function advanceWorld(world: World, options: { harvest?: boolean } = {}): World {
  const tick = world.tick + 1;
  let nextWorld = decayTraffic({ ...ensureEconomy(world), tick });
  // Keep ended events for one day so the player sees a closing report.
  const events = (world.events ?? []).filter(event => event.endsAt === null || event.endsAt >= tick);
  nextWorld.events = events;
  if (!events.some(event => event.kind === 'drought') &&
      (world.events === undefined || createRNG(world.seed, tick, 'event:spawn').bool(0.16))) {
    const drought = createDrought(nextWorld);
    if (drought) {
      events.push(drought);
      nextWorld.cityStates[drought.cityId] = droughtDamage(nextWorld.cityStates[drought.cityId], tick);
    }
  }
  if (!events.some(event => event.kind === 'washout') &&
      (!world.washoutIntroduced || createRNG(world.seed, tick, 'event:spawn:washout').bool(0.12))) {
    const washout = createWashout(nextWorld);
    if (washout) events.push(washout);
  }
  // A ranger victory is a real, temporary favorable cause after a raid.
  // The reduction applies to NPCs and players before any broadcast is heard.
  for (const raid of events.filter((e): e is RaidEvent => e.kind === 'raiders' && e.endsAt === tick)) {
    const rng = createRNG(world.seed, tick, `event:patrol:${raid.id}`);
    if (rng.bool(.75)) events.push({ kind: 'patrol', id: `patrol:${raid.id}`,
      from: raid.from, to: raid.to, startsAt: tick, endsAt: tick + rng.int(3, 7) });
  }
  if (events.filter(event => event.kind === 'raiders' && event.endsAt > tick).length < 2 &&
      createRNG(world.seed, tick, 'event:spawn:raiders').bool(raidSpawnChance(nextWorld, nextWorld.roads.filter(road => !isRoadClosed(nextWorld, road) && !activePatrol(nextWorld, road) && !activeRaid(nextWorld, road))))) {
    const raid = createRaid(nextWorld);
    if (raid) events.push(raid);
  }
  nextWorld.washoutIntroduced = true;
  nextWorld = advanceEpidemics(advanceIndustry(advanceFires(nextWorld)));
  for (const [cityId, state] of Object.entries(nextWorld.cityStates)) {
    nextWorld.cityStates[cityId] = dailyStockUpdate(state, tick, !!activeDrought(nextWorld, cityId), activeBreakdown(nextWorld, cityId)?.good, activeEpidemic(nextWorld, cityId)?.severity);
  }
  if (options.harvest !== false) nextWorld = advanceHarvest(nextWorld);
  return publishRadio(publishMarketRumors(advanceFreight(nextWorld, road => isRoadClosed(nextWorld, road))));
}
