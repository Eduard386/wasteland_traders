import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy, dailyStockUpdate, droughtDamage } from '../src/lib/markets.ts';
import {
  activeDrought, endedDrought, advanceWorld, initializeEvents,
  activeWashout, endedWashout, isRoadClosed,
} from '../src/lib/worldEvents.ts';
import { activeHarvest } from '../src/lib/harvest.ts';
import { advanceFires } from '../src/lib/fire.ts';
import { activeEpidemic } from '../src/lib/epidemic.ts';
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

test('drought destroys both ration stocks without mutating the original', () => {
  const state = ensureEconomy(makeWorld(7)).cityStates.rust_town;
  const damaged = droughtDamage(state, 0);
  assert.equal(damaged.stock.water, Math.floor(state.stock.water / 2));
  assert.equal(damaged.stock.food, Math.floor(state.stock.food / 2));
  for (const good of ['ammo', 'fuel', 'scrap', 'medicine']) assert.equal(damaged.stock[good], state.stock[good]);
  assert.deepEqual(state, ensureEconomy(makeWorld(7)).cityStates.rust_town);
});

test('initial cause is reproducible, local, persists, and ends without magically refilling stocks', () => {
  for (let seed = 0; seed < 300; seed++) {
    const source = ensureEconomy({ ...makeWorld(seed), roads: [] });
    let world = initializeEvents(source, source.cities[0].id);
    assert.deepEqual(world, initializeEvents(source, source.cities[0].id));
    const event = activeDrought(world);
    assert.ok(event);
    assert.notEqual(event.cityId, source.cities[0].id);
    assert.ok(event.endsAt >= 2 && event.endsAt <= 4);
    for (const city of world.cities) {
      if (city.id !== event.cityId) assert.deepEqual(world.cityStates[city.id], source.cityStates[city.id]);
    }
    assert.deepEqual(world.cityStates[event.cityId], droughtDamage(source.cityStates[event.cityId], 0));
    const saved = JSON.stringify(world);
    while (world.tick < event.endsAt) {
      assert.deepEqual(activeDrought(world), event);

      const next = advanceWorld(world);
      assert.equal(next.tick, world.tick + 1);
      assert.deepEqual(next, advanceWorld(JSON.parse(JSON.stringify(world))));
      // Concurrent epidemics also reduce local production. Verify the combined
      // drought and labour effects rather than assuming independent stock rolls.
      const afterFire = advanceFires({...world, tick: next.tick, events: world.events.filter(e => e.endsAt === null || e.endsAt >= next.tick)}).cityStates[event.cityId];
      const expected = dailyStockUpdate(afterFire, next.tick, next.tick < event.endsAt, undefined, activeEpidemic(next, event.cityId)?.severity);
      const extra = activeHarvest(next, event.cityId)?.lastYield;
      assert.equal(next.cityStates[event.cityId].stock.water, expected.stock.water - (extra?.water ?? 0));
      assert.equal(next.cityStates[event.cityId].stock.food, expected.stock.food + (extra?.food ?? 0));
      world = next;
    }
    assert.equal(JSON.stringify(initializeEvents(source, source.cities[0].id)), saved);
    assert.equal(activeDrought(world), undefined);
    assert.deepEqual(endedDrought(world), event);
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

test('expiry restores normal production, not lost reserves', () => {
  const source = ensureEconomy({ ...makeWorld(7), roads: [] });
  const eventWorld = initializeEvents(source, source.cities[0].id);
  const event = activeDrought(eventWorld);
  const expiring = { ...eventWorld, tick: event.endsAt - 1 };
  const next = advanceWorld(expiring);
  const afterFire = advanceFires({...expiring, tick: next.tick, events: expiring.events.filter(e => e.endsAt === null || e.endsAt >= next.tick)}).cityStates[event.cityId];
  const expected = dailyStockUpdate(afterFire, next.tick, false, undefined, activeEpidemic(next, event.cityId)?.severity);
  const extra = activeHarvest(next, event.cityId)?.lastYield;
  assert.equal(next.cityStates[event.cityId].stock.water, expected.stock.water - (extra?.water ?? 0));
  assert.equal(next.cityStates[event.cityId].stock.food, expected.stock.food + (extra?.food ?? 0));
  assert.equal(activeDrought(next), undefined);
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
      for (const guarded of [false,true]) {
        const result = resolveTrip(world, player, road.to, guarded);
        assert.equal(result.blockedOn,world.tick);
        assert.equal(result.player.cityId,road.from);
        assert.equal(result.world.tick,world.tick+road.length);
      }
      assert.ok(quoteGuards(world, player, road.to));
      assert.equal(resolveTrip(world, { ...player, cityId: road.to }, road.from).player.cityId,road.to);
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
