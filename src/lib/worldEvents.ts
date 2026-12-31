import { createDustStorm, createRegionEvent, needleflyBlocked, regionalDemand } from './regions.ts';
import { gangForRoad } from './gangs.ts';
import { tideProductionLoss } from './pilotWorld.ts';
import { advanceRoadServices } from './roadServices.ts';
import { accountCivicStock } from './civicAid.ts';
import { openingSituation } from './opening.ts';
import { advanceFactionEconomy } from './factionEconomy.ts';
import { advanceWar, sameFaction } from './war.ts';
import { refreshContracts } from './contracts.ts';
import { createRNG } from './random.ts';
import { activityKey, decayTraffic, raidPressure, raidRouteWeight, raidSpawnChance, weightedChoice } from './roadActivity.ts';
import { activeBreakdown, advanceIndustry } from './industry.ts';
import { activeEpidemic, advanceEpidemics } from './epidemic.ts';
import { advanceHarvest } from './harvest.ts';
import { advanceFires } from './fire.ts';
import { activePatrol, activeRaid, MAX_PATROLS } from './roadThreat.ts';
import { publishMarketRumors } from './marketRumors.ts';
import { publishRadio } from './broadcasts.ts';
import { advanceFreight } from './freight.ts';
import { dailyStockUpdate, droughtDamage, ensureEconomy, withStock } from './markets.ts';
import type { World, DroughtEvent, WashoutEvent, RaidEvent, PatrolEvent, Road } from './types.ts';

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
  return !!activeWashout(world, road)||needleflyBlocked(world,road);
}

function createRaid(world: World): RaidEvent | undefined {
  const open = world.roads.filter(road => !isRoadClosed(world, road) && !activePatrol(world, road) && !activeRaid(world, road));
  if (!open.length) return undefined;
  const rng = createRNG(world.seed, world.tick, 'event:bandits');
  const road = weightedChoice(rng, open, r => raidRouteWeight(world,r));
  if (!road) return undefined;
  return {
    id: `bandits:${world.tick}:${[road.from, road.to].sort().join(':')}`,
    kind: 'bandits', gangId: gangForRoad(road), from: road.from, to: road.to,
    startsAt: world.tick, endsAt: world.tick + rng.int(4, 8)
  };
}

// Patrols have their own schedule, not just a response to gangs.
// A limited force prioritizes busy corridors without securing every road.
const patrolCount = (world: World) =>
  (world.events ?? []).filter(e => e.kind === 'patrol' && e.startsAt <= world.tick && e.endsAt > world.tick).length;

function createRoutinePatrol(world: World, startingCityId?: string): PatrolEvent | undefined {
  const eligible = world.roads.filter(road => sameFaction(world, road.from, road.to) && !isRoadClosed(world, road) && !activePatrol(world, road) && !activeRaid(world, road));
  const local = startingCityId ? eligible.filter(r => r.from === startingCityId || r.to === startingCityId) : [];
  const rng = createRNG(world.seed, world.tick, 'event:patrol:routine');
  const road = weightedChoice(rng, local.length ? local : eligible, r => 1 + Math.sqrt(raidPressure(world, r)));
  return road ? {
    kind: 'patrol', id: `patrol:routine:${world.tick}:${activityKey(road)}`, routine: true,
    from: road.from, to: road.to, startsAt: world.tick, endsAt: world.tick + rng.int(4, 8),
  } : undefined;
}

// A fresh game has local road intelligence as well as reports about other towns.
export function initializeEvents(world: World, startingCityId?: string, opening = false): World {
  const drought = createDrought(world, startingCityId);
  const storm = createDustStorm(world);
  const initial = ensureEconomy(world);
  if (drought) initial.cityStates[drought.cityId] = droughtDamage(initial.cityStates[drought.cityId], world.tick);
  const started: World = {
    ...initial, events: [...(drought ? [drought] : []), ...(storm ? [storm] : [])],
    caravans: [], deliveries: [], freightLosses: [], radioReports: [],
  };
  const patrol = createRoutinePatrol(started, startingCityId);
  if (patrol) started.events!.push(patrol);
  const ready=opening&&startingCityId?openingSituation(started,startingCityId,road=>isRoadClosed(started,road)):started;
  return refreshContracts(publishRadio(publishMarketRumors(advanceFreight(ready, road => isRoadClosed(ready, road)))));
}

export function advanceWorld(world: World, options: { harvest?: boolean; hollowTide?: boolean; hollowTideLoading?: boolean } = {}): World {
  if (world.war?.winner) return world;
  const tick = world.tick + 1;
  let nextWorld = decayTraffic({ ...ensureEconomy(world), tick });
  // Keep ended events for one day so the player sees a closing report.
  const events = (world.events ?? []).filter(event => event.endsAt === null || event.endsAt >= tick);
  nextWorld.events = events;
  if (!events.some(event => event.kind === 'drought') &&
      createRNG(world.seed, tick, 'event:spawn').bool(0.16)) {
    const drought = createDrought(nextWorld);
    if (drought) {
      events.push(drought);
      const damaged={...nextWorld,cityStates:{...nextWorld.cityStates,[drought.cityId]:droughtDamage(nextWorld.cityStates[drought.cityId],tick)}};
      nextWorld=accountCivicStock(nextWorld,damaged);
    }
  }
  if (events.filter(event=>event.kind==='region'&&event.endsAt>tick).length<2) {
    const rng=createRNG(world.seed,tick,'event:spawn:regional');
    // One shared cap and cadence; insect closures are deliberately uncommon.
    if(rng.bool(.24)){
      const effect=rng.choice(['dust-storm','dust-storm','dust-storm','needlefly','sunstatic','glasswind','sporefall'] as const);
      if(effect!=='needlefly'||!events.some(e=>e.kind==='region'&&e.effect==='needlefly'&&e.endsAt>tick)){
        const event=createRegionEvent(nextWorld,effect);if(event)events.push(event);
      }
    }
  }
  if(!nextWorld.war?.influence)nextWorld=advanceRoadServices(nextWorld);
  nextWorld=accountCivicStock(nextWorld,advanceFires(nextWorld),'fire');
  nextWorld=accountCivicStock(nextWorld,advanceIndustry(nextWorld),'workshop');
  nextWorld=accountCivicStock(nextWorld,advanceEpidemics(nextWorld),'clinic');
  const daily={...nextWorld,cityStates:Object.fromEntries(Object.entries(nextWorld.cityStates).map(([cityId,state])=>[cityId,dailyStockUpdate(state,tick,!!activeDrought(nextWorld,cityId),activeBreakdown(nextWorld,cityId)?.good,activeEpidemic(nextWorld,cityId)?.severity,options.hollowTide===false?undefined:tideProductionLoss(nextWorld,cityId))]))};
  nextWorld=accountCivicStock(nextWorld,daily,'relief');
  // Supplies are physically consumed, not just relabeled as scarce.
  const regionalStock=Object.fromEntries(Object.entries(nextWorld.cityStates).map(([id,state])=>{
    const need=regionalDemand(nextWorld,id);
    if(!need.medicine&&!need.scrap)return [id,state];
    return [id,withStock(state,{...state.stock,medicine:Math.max(0,state.stock.medicine-need.medicine),scrap:Math.max(0,state.stock.scrap-need.scrap)})];
  }));
  nextWorld=accountCivicStock(nextWorld,{...nextWorld,cityStates:regionalStock},'relief');
  if (options.harvest !== false && !nextWorld.war?.influence) nextWorld=accountCivicStock(nextWorld,advanceHarvest(nextWorld));
  if(!nextWorld.war?.influence){
    nextWorld=accountCivicStock(nextWorld,advanceFactionEconomy(nextWorld));
    nextWorld=accountCivicStock(nextWorld,advanceWar(nextWorld,road=>isRoadClosed(nextWorld,road)),'battle');
  }
  const roadEvents = [...(nextWorld.events ?? [])];
  nextWorld.events = roadEvents;
  // The frontier can change today. Withdraw existing patrols immediately
  // and let the normal end-of-event radio report announce their departure.
  for (const [index, event] of roadEvents.entries()) {
    if (event.kind === 'patrol' && event.endsAt > tick &&
        !sameFaction(nextWorld, event.from, event.to)) {
      roadEvents[index] = { ...event, endsAt: tick };
    }
  }
  // A patrol victory is a real, temporary favorable cause after a raid.
  // The reduction applies to NPCs and players before any broadcast is heard.
  for (const raid of roadEvents.filter((e): e is RaidEvent => e.kind === 'bandits' && e.endsAt === tick)) {
    const rng = createRNG(world.seed, tick, `event:patrol:${raid.id}`);
    if (sameFaction(nextWorld, raid.from, raid.to) && patrolCount(nextWorld) < MAX_PATROLS && !isRoadClosed(nextWorld, raid) && !activePatrol(nextWorld, raid) && !activeRaid(nextWorld, raid) && rng.bool(.9)) {
      roadEvents.push({ kind: 'patrol', id: `patrol:${raid.id}`,
        from: raid.from, to: raid.to, startsAt: tick, endsAt: tick + rng.int(4, 8) });
    }
  }
  const patrolling = patrolCount(nextWorld);
  if (patrolling < MAX_PATROLS && (patrolling === 0 || createRNG(world.seed, tick, 'event:spawn:patrol').bool(.42))) {
    const patrol = createRoutinePatrol(nextWorld);
    if (patrol) roadEvents.push(patrol);
  }
  if (roadEvents.filter(event => event.kind === 'bandits' && event.endsAt > tick).length < 2 &&
      createRNG(world.seed, tick, 'event:spawn:bandits').bool(raidSpawnChance(nextWorld, nextWorld.roads.filter(road => !isRoadClosed(nextWorld, road) && !activePatrol(nextWorld, road) && !activeRaid(nextWorld, road))))) {
    const raid = createRaid(nextWorld);
    if (raid) roadEvents.push(raid);
  }
  return refreshContracts(publishRadio(publishMarketRumors(accountCivicStock(nextWorld,advanceFreight(nextWorld, road => isRoadClosed(nextWorld, road), {hollowTideLoading:options.hollowTide!==false&&options.hollowTideLoading!==false})))));
}
