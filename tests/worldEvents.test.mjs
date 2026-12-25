import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { getAllPrices } from '../src/lib/values.ts';
import {
  activeDrought, endedDrought, advanceWorld, initializeEvents, applyDrought,
  activeWashout, endedWashout, isRoadClosed,
} from '../src/lib/worldEvents.ts';
import { resolveTrip, quoteGuards } from '../src/lib/travel.ts';

function makeWorld(seed) {
  const { cities, roads } = createWorldGraph();
  const cityStates = Object.fromEntries(cities.map(city => [city.id, {
    cityId: city.id,
    market: { mode: 'CHEAP_EXP', cheap: ['water'], exp: ['ammo'] },
    updatedAtTick: 0,
  }]));
  return { seed, tick: 0, cities, roads, cityStates };
}

test('drought has linked price effects without mutating the normal market', () => {
  const market = { mode: 'CHEAP_EXP', cheap: ['water', 'fuel'], exp: ['ammo'] };
  const prices = getAllPrices(applyDrought(market));
  assert.deepEqual(prices, { water: 4, food: 4, fuel: 1, ammo: 4, scrap: 2, medicine: 2 });
  assert.deepEqual(market.cheap, ['water', 'fuel']);
  assert.deepEqual(market.exp, ['ammo']);
});

test('initial cause is reproducible, local, persists, and has an exclusive end', () => {
  for (let seed = 0; seed < 1000; seed++) {
    const source = makeWorld(seed);
    let world = initializeEvents(source, source.cities[0].id);
    assert.deepEqual(world, initializeEvents(source, source.cities[0].id));
    const event = activeDrought(world);
    assert.ok(event);
    assert.notEqual(event.cityId, source.cities[0].id);
    assert.ok(event.endsAt >= 2 && event.endsAt <= 4);
    for (const city of world.cities) {
      if (city.id !== event.cityId) {
        assert.deepEqual(world.cityStates[city.id], source.cityStates[city.id]);
      }
    }
    const saved = JSON.stringify(world);
    while (world.tick < event.endsAt) {
      assert.deepEqual(activeDrought(world), event);
      const state = world.cityStates[event.cityId];
      const prices = getAllPrices(state.market);
      assert.equal(prices.water, 4);
      assert.equal(prices.food, 4);
      assert.ok(state.baseMarket);
      const next = advanceWorld(world);
      assert.equal(next.tick, world.tick + 1);
      assert.deepEqual(next, advanceWorld(JSON.parse(JSON.stringify(world))));
      world = next;
    }
    assert.equal(JSON.stringify(initializeEvents(source, source.cities[0].id)), saved);
    assert.equal(activeDrought(world), undefined);
    assert.deepEqual(endedDrought(world), event);
    assert.equal(world.cityStates[event.cityId].baseMarket, undefined);
    assert.equal(endedDrought(advanceWorld(world)), undefined);
  }
});

test('old saved world receives a cause only as time advances', () => {
  const oldSave = makeWorld(1234);
  const next = advanceWorld(oldSave);
  assert.equal(next.tick, 1);
  assert.ok(activeDrought(next));
  assert.equal(oldSave.events, undefined);
  assert.equal(oldSave.tick, 0);
});

test('an expiring cause restores the underlying market, not its affected prices', () => {
  // Both worlds share the identical daily-roll stream. Compare
  // the same day with and without the causal overlay.
  const world = makeWorld(7);
  const eventWorld = initializeEvents(world, world.cities[0].id);
  const event = activeDrought(eventWorld);
  const expiring = { ...eventWorld, tick: event.endsAt - 1 };
  const baseline = {
    ...expiring,
    cityStates: Object.fromEntries(Object.entries(expiring.cityStates).map(([id, state]) => {
      const { baseMarket, ...rest } = state;
      return [id, { ...rest, market: baseMarket ?? state.market }];
    })),
  };
  const restored = advanceWorld(expiring);
  assert.deepEqual(restored.cityStates, advanceWorld(baseline).cityStates);
});

test('washout is deterministic and closes a single edge until it reopens', () => {
  for (let seed = 0; seed < 300; seed++) {
    let world = initializeEvents(makeWorld(seed), 'rust_town');
    const washout = activeWashout(world);
    assert.ok(washout);
    assert.ok(washout.endsAt >= 2 && washout.endsAt <= 4);
    assert.deepEqual(washout, activeWashout(initializeEvents(makeWorld(seed), 'rust_town')));
    const road = world.roads.find(r => r.from === washout.from && r.to === washout.to);
    assert.ok(road);
    while (world.tick < washout.endsAt) {
      assert.equal(world.roads.filter(r => isRoadClosed(world, r)).length, 1);
      assert.equal(isRoadClosed(world, { from: road.to, to: road.from }), true);
      const player = { cityId: road.from, inv: { water: 20, ammo: 20 } };
      assert.equal(resolveTrip(world, player, road.to), null);
      assert.equal(resolveTrip(world, player, road.to, true), null);
      assert.equal(quoteGuards(world, player, road.to), null);
      assert.equal(resolveTrip(world, { ...player, cityId: road.to }, road.from), null);
      const alternate = world.roads.find(r => !isRoadClosed(world, r) && (r.from === road.from || r.to === road.from));
      assert.ok(alternate);
      const nextCity = alternate.from === road.from ? alternate.to : alternate.from;
      assert.ok(resolveTrip(world, player, nextCity));
      world = advanceWorld(world);
    }
    assert.equal(isRoadClosed(world, road), false);
    assert.deepEqual(endedWashout(world), washout);
    assert.ok(resolveTrip(world, { cityId: road.from, inv: { water: 20, ammo: 20 } }, road.to));
  }
});

test('legacy save introduces the first washout without changing existing day until advance', () => {
  const source = makeWorld(42);
  const next = advanceWorld(source);
  assert.ok(activeWashout(next));
  assert.equal(next.washoutIntroduced, true);
  assert.equal(source.tick, 0);
  assert.equal(next.tick, 1);
});
