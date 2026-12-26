import { getRoad } from './graph.ts';
import { createRNG } from './random.ts';
import { activeEpidemic, transmitAtArrival } from './epidemic.ts';
import { activeFire } from './fire.ts';
import { activeBreakdown } from './industry.ts';
import { roadRisk, freightRisk } from './roadThreat.ts';
import { dailyDemand, dailyProduction, GOOD_IDS, stockOf, WAREHOUSE_CAPACITY, withStock } from './markets.ts';
import { GOODS, type Caravan, type FreightDelivery, type FreightLoss, type GoodId, type Road, type World } from './types.ts';

// Provisional parameters; balance can be tuned without changing causality.
// One outstanding caravan per exporting city, at most four units per caravan.
export const MAX_CARGO = 4;
const EXPORT_RESERVE_DAYS = 8;
const TARGET_RESERVE_DAYS = 6;
type RoadClosed = (road: Road) => boolean;
interface Route { days: number; first: { to: string; length: number } }

// Dijkstra over currently passable roads; tie-breaking is deterministic by
// city ID and edge order. Recomputed only when a caravan reaches a settlement.
function routeFinder(world: World, closed: RoadClosed) {
  const ids = world.cities.map(city => city.id).sort();
  const roads = world.roads.filter(road => !closed(road));
  const cache = new Map<string, Map<string, Route>>();
  return (from: string, to: string): Route | undefined => {
    if (!cache.has(from)) {
      const routes = new Map<string, Route>();
      const pending = new Set(ids);
      const distances = new Map([[from, 0]]);
      while (pending.size) {
        const next = [...pending].reduce((best, id) =>
          (distances.get(id) ?? Infinity) < (distances.get(best) ?? Infinity) ? id : best);
        const days = distances.get(next);
        if (days === undefined) break;
        pending.delete(next);
        for (const road of roads) {
          const neighbor = road.from === next ? road.to : road.to === next ? road.from : undefined;
          if (!neighbor || !pending.has(neighbor)) continue;
          const candidate = days + road.length;
          if (candidate >= (distances.get(neighbor) ?? Infinity)) continue;
          const first = next === from ? { to: neighbor, length: road.length } : routes.get(next)!.first;
          distances.set(neighbor, candidate);
          routes.set(neighbor, { days: candidate, first });
        }
      }
      cache.set(from, routes);
    }
    return cache.get(from)?.get(to);
  };
}

export function caravanDelayed(world: World, caravan: Caravan, closed: RoadClosed): boolean {
  if (!caravan.leg) return caravan.cityId !== caravan.destination;
  const road = getRoad(caravan.cityId, caravan.leg.to, world.roads);
  return !road || closed(road);
}

export function cargoSummary(cargo: Pick<Caravan, 'good' | 'quantity'>[]): string {
  const totals = new Map<GoodId, number>();
  for (const item of cargo) totals.set(item.good, (totals.get(item.good) ?? 0) + item.quantity);
  return GOOD_IDS.filter(good => totals.has(good)).map(good => `${GOODS[good]} ×${totals.get(good)}`).join(', ');
}

// Advance one day's freight after the local production/consumption step.
// The operation is pure: each unit remains at a warehouse, in a caravan, or is recorded as lost.
// A blocked leg freezes in place; at junctions a fresh open route is chosen.
// At the destination, cargo which cannot fit remains queued, not destroyed.
export function advanceFreight(world: World, closed: RoadClosed): World {
  let cityStates = { ...world.cityStates };
  let events = world.events;
  const epidemicWorld = () => ({ ...world, events, cityStates });
  const exposureAt = (cityId: string) => activeEpidemic(epidemicWorld(), cityId)?.severity;
  const legFor = (cityId: string, first: Route['first']) => {
    const exposure = exposureAt(cityId);
    return { ...first, remaining: first.length, departedAt: world.tick, ...(exposure ? { exposure } : {}) };
  };
  const caravans: Caravan[] = [];
  const deliveries: FreightDelivery[] = [];
  const freightLosses: FreightLoss[] = (world.freightLosses ?? []).filter(loss => loss.tick >= world.tick - 2);
  const route = routeFinder(world, closed);

  for (const original of world.caravans ?? []) {
    const caravan: Caravan = { ...original, leg: original.leg && { ...original.leg } };
    if (caravan.leg) {
      if (caravanDelayed(world, caravan, closed)) {
        caravans.push(caravan);
        continue;
      }
      // One hazard roll on the first day of each leg, never on a closure
      // delay or on subsequent days of the same leg.
      if (caravan.leg.remaining === caravan.leg.length) {
        const road = getRoad(caravan.cityId, caravan.leg.to, world.roads);
        if (road) {
          const rng = createRNG(world.seed, world.tick, `freight:ambush:${caravan.id}:${caravan.cityId}:${caravan.leg.to}`);
          if (rng.bool(freightRisk(roadRisk(world, road)))) {
            const quantity = rng.int(Math.ceil(caravan.quantity / 2), caravan.quantity + 1);
            freightLosses.push({ caravanId: caravan.id, from: caravan.cityId, to: caravan.leg.to,
              destination: caravan.destination, good: caravan.good, quantity, tick: world.tick });
            caravan.quantity -= quantity;
            if (!caravan.quantity) continue;
          }
        }
      }
      caravan.leg.remaining--;
      if (caravan.leg.remaining > 0) {
        caravans.push(caravan);
        continue;
      }
      const arrived = transmitAtArrival(epidemicWorld(), caravan.id, caravan.cityId, caravan.leg.to, caravan.leg.exposure);
      events = arrived.events;
      cityStates = arrived.cityStates;
      caravan.cityId = caravan.leg.to;
      delete caravan.leg;
    }
    if (caravan.cityId === caravan.destination) {
      const state = cityStates[caravan.destination];
      const stock = stockOf(state);
      const quantity = Math.min(caravan.quantity, WAREHOUSE_CAPACITY - stock[caravan.good]);
      if (quantity > 0) {
        cityStates[caravan.destination] = withStock(state, { ...stock, [caravan.good]: stock[caravan.good] + quantity });
        deliveries.push({ caravanId: caravan.id, cityId: caravan.destination, good: caravan.good, quantity });
        caravan.quantity -= quantity;
      }
      if (caravan.quantity > 0) caravans.push(caravan);
    } else {
      const next = route(caravan.cityId, caravan.destination);
      if (next) caravan.leg = legFor(caravan.cityId, next.first);
      caravans.push(caravan);
    }
  }

  // Outstanding orders count against demand, preventing infinite shipments
  // to a city while its road is closed or its warehouse is full.
  const incoming = new Map<string, number>();
  const key = (cityId: string, good: GoodId) => `${cityId}:${good}`;
  const addIncoming = (c: Caravan) => incoming.set(key(c.destination, c.good), (incoming.get(key(c.destination, c.good)) ?? 0) + c.quantity);
  caravans.forEach(addIncoming);

  // Ownership follows the original dispatch city, not the current junction.
  // Existing multi-caravan saves drain naturally; never destroy their cargo.
  const busyOrigins = new Set(caravans.map(caravan => caravan.origin));
  const ids = world.cities.map(city => city.id).sort();
  for (const origin of ids) {
    if (busyOrigins.has(origin)) continue;
    const originState = cityStates[origin];
    const sourceStock = stockOf(originState);
    let best: { destination: string; good: GoodId; quantity: number; score: number; route: Route } | undefined;
    const offlineGood = activeBreakdown(world, origin)?.good;
    for (const good of GOOD_IDS) {
      if (good === offlineGood || activeFire(world, origin)?.goods.includes(good)) continue; // retain local reserves during the outage
      if (dailyProduction(origin, good) <= dailyDemand(origin, good)) continue;
      const available = sourceStock[good] - EXPORT_RESERVE_DAYS * dailyDemand(origin, good)
        - (good === 'scrap' ? originState.repairParts ?? 0 : good === 'medicine' ? 2 * (originState.clinicDemand ?? 0) : good === 'water' ? originState.fireWater ?? 0 : 0);
      if (available <= 0) continue;
      for (const destination of ids) {
        if (destination === origin) continue;
        const demand = dailyDemand(destination, good);
        const repairDemand = good === 'scrap' ? cityStates[destination].repairParts ?? 0 : 0;
        const clinicReserve = good === 'medicine' ? 3 * (cityStates[destination].clinicDemand ?? 0) : 0;
        const fireDemand = good === 'water' ? cityStates[destination].fireWater ?? 0 : 0;
        const deficit = TARGET_RESERVE_DAYS * demand + repairDemand + clinicReserve + fireDemand
          - stockOf(cityStates[destination])[good] - (incoming.get(key(destination, good)) ?? 0);
        if (deficit <= 0) continue;
        const path = route(origin, destination);
        if (!path) continue;
        const quantity = Math.min(MAX_CARGO, available, deficit);
        // Shortage relative to daily use comes first, travel cost second.
        // A small shipment isn't sent when a larger equally useful one exists.
        const score = (deficit / demand + quantity / MAX_CARGO) / (1 + .2 * (path.days - 1));
        if (!best || score > best.score) best = { destination, good, quantity, score, route: path };
      }
    }
    if (best) {
      const { destination, good, quantity, route: path } = best;
      cityStates[origin] = withStock(originState, { ...sourceStock, [good]: sourceStock[good] - quantity });
      const caravan: Caravan = {
        id: `freight:${world.tick}:${origin}`, origin, destination, good, quantity, cityId: origin,
        leg: legFor(origin, path.first),
      };
      caravans.push(caravan);
      addIncoming(caravan);
    }
  }
  return { ...world, ...(events ? { events } : {}), cityStates, caravans, deliveries, freightLosses };
}
