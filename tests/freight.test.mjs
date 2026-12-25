import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { advanceFreight, caravanDelayed, MAX_CARGO } from '../src/lib/freight.ts';
import { GOOD_IDS, initialCityState, stockOf, dailyStockUpdate, WAREHOUSE_CAPACITY, withStock, stockPrice } from '../src/lib/markets.ts';
import { advanceWorld, initializeEvents, isRoadClosed } from '../src/lib/worldEvents.ts';
import { expandWorld } from '../src/lib/migration.ts';

const noClosure = () => false;
const road = (from, to, length) => ({ from, to, length, risk: 0 });
const SOURCE = 'ash_depot', TARGET = 'rust_town', VIA = 'metal_hill';
const make = (roads = [road(SOURCE, TARGET, 2)], targetStock = 4) => {
  const ids = [...new Set(roads.flatMap(r => [r.from, r.to]))];
  const cityStates = Object.fromEntries(ids.map(id => {
    const state = initialCityState(id, 5, 0);
    return [id, withStock(state, Object.fromEntries(GOOD_IDS.map(good =>
      [good, good === 'fuel' && id === SOURCE ? 20 : good === 'fuel' && id === TARGET ? targetStock : 12])))];
  }));
  return { seed: 5, tick: 0, cities: ids.map(id => ({ id, name: id, neighbors: [], x: 0, y: 0 })), roads, cityStates, caravans: [] };
};
const stock = (world, city, good = 'fuel') => stockOf(world.cityStates[city])[good];
const total = (world, good) => Object.values(world.cityStates).reduce((sum, c) => sum + stockOf(c)[good], 0) +
  (world.caravans ?? []).filter(c => c.good === good).reduce((sum, c) => sum + c.quantity, 0);
const step = (w, closed = noClosure) => advanceFreight({ ...w, tick: w.tick + 1 }, closed);

test('dispatch removes actual stock, arrival takes the road length, freight conserves goods', () => {
  const start = make();
  let world = step(start);
  const first = world.caravans.find(c => c.origin === SOURCE && c.destination === TARGET);
  assert.ok(first);
  assert.equal(first.quantity, MAX_CARGO);
  assert.equal(first.leg.remaining, 2);
  assert.equal(stock(world, SOURCE), 16);
  assert.equal(stock(world, TARGET), 4);
  world = step(world);
  assert.equal(world.caravans.find(c => c.id === first.id).leg.remaining, 1);
  assert.equal(stock(world, TARGET), 4);
  world = step(world);
  assert.equal(world.caravans.some(c => c.id === first.id), false);
  assert.equal(stock(world, TARGET), 8);
  assert.deepEqual(world.deliveries.find(d => d.caravanId === first.id),
    { caravanId: first.id, cityId: TARGET, good: 'fuel', quantity: 4 });
  for (const good of GOOD_IDS) assert.equal(total(world, good), total(start, good));
  assert.equal(stock(start, SOURCE), 20);
});

test('an active closure freezes cargo on a road, then repairs permit a single delivery', () => {
  let world = step(make());
  const [first] = world.caravans;
  const blocked = () => true;
  world = step(world, blocked);
  assert.ok(caravanDelayed(world, world.caravans[0], blocked));
  assert.equal(world.caravans[0].leg.remaining, 2);
  assert.equal(stock(world, TARGET), 4);
  assert.equal(world.deliveries.length, 0);
  world = step(world, blocked);
  assert.equal(world.caravans.length, 1);
  world = step(world);
  assert.equal(world.caravans.find(c => c.id === first.id).leg.remaining, 1);
  world = step(world);
  assert.equal(world.deliveries.filter(d => d.caravanId === first.id).length, 1);
  assert.equal(stock(world, TARGET), 8);
  world = step(world);
  assert.equal(world.deliveries.some(d => d.caravanId === first.id), false);
});

test('new freight uses an open multi-leg detour; arrival at a junction does not teleport cargo', () => {
  const direct = road(SOURCE, TARGET, 1);
  const roads = [direct, road(SOURCE, VIA, 1), road(VIA, TARGET, 2)];
  const closed = r => r === direct;
  let world = step(make(roads), closed);
  const first = world.caravans.find(c => c.origin === SOURCE && c.destination === TARGET);
  assert.ok(first);
  assert.equal(first.leg.to, VIA);
  world = step(world, closed);
  const atJunction = world.caravans.find(c => c.id === first.id);
  assert.equal(atJunction.cityId, VIA);
  assert.equal(atJunction.leg.to, TARGET);
  assert.equal(atJunction.leg.remaining, 2);
  world = step(world, closed);
  assert.equal(stock(world, TARGET), 4);
  world = step(world, closed);
  assert.equal(stock(world, TARGET), 8);
});

test('full destination retains undelivered cargo; outstanding orders reserve demand', () => {
  const initial = make([road(SOURCE, TARGET, 1)], 10);
  let world = step(initial);
  assert.equal(world.caravans.length, 1);
  assert.equal(world.caravans[0].quantity, 2);
  const first = world.caravans[0];
  const current = world.cityStates[TARGET];
  world = { ...world, cityStates: { ...world.cityStates, [TARGET]: withStock(current, { ...current.stock, fuel: 23 }) } };
  world = step(world);
  assert.equal(stock(world, TARGET), 24);
  assert.equal(world.caravans.find(c => c.id === first.id).quantity, 1);
  assert.equal(world.deliveries[0].quantity, 1);
  world = step(world);
  assert.equal(world.deliveries.length, 0);
  const state = world.cityStates[TARGET];
  world = { ...world, cityStates: { ...world.cityStates, [TARGET]: withStock(state, { ...state.stock, fuel: 22 }) } };
  world = step(world);
  assert.equal(stock(world, TARGET), 23);
  assert.equal(world.caravans.length, 0);
  assert.equal(world.deliveries[0].quantity, 1);
});

test('closure changes actual destination scarcity and price through missed arrivals', () => {
  // A fuel-importing city uses one more unit per day than it produces.
  const world = step(make([road(SOURCE, TARGET, 1)], 7));
  const local = { ...world, cityStates: Object.fromEntries(Object.entries(world.cityStates)
    .map(([id, state]) => [id, dailyStockUpdate(state, world.tick + 1, false)])) };
  const open = step(local);
  const blocked = step(local, () => true);
  assert.equal(stock(blocked, TARGET), 6);
  assert.ok(stock(open, TARGET) > stock(blocked, TARGET));
  assert.equal(stockPrice(TARGET, 'fuel', stock(blocked, TARGET)), 4);
  assert.equal(stockPrice(TARGET, 'fuel', stock(open, TARGET)), 2);
});

test('100 seeded worlds conserve freight at each step, survive migration and never overfill', () => {
  for (let seed = 0; seed < 100; seed++) {
    const { cities, roads } = createWorldGraph();
    let world = initializeEvents({ seed, tick: 0, cities, roads, cityStates: {} }, cities[0].id);
    for (let day = 1; day <= 40; day++) {
      world = advanceWorld(world);
      assert.deepEqual(expandWorld(JSON.parse(JSON.stringify(world))), world);
      const cargo = world.caravans ?? [];
      assert.equal(new Set(cargo.map(c => c.id)).size, cargo.length);
      for (const c of cargo) {
        assert.ok(c.quantity > 0 && c.quantity <= MAX_CARGO && Number.isInteger(c.quantity));
        if (c.leg) assert.ok(c.leg.remaining > 0 && c.leg.remaining <= c.leg.length);
      }
      const freightOnly = advanceFreight({ ...world, tick: world.tick + 1 }, r => isRoadClosed(world, r));
      for (const good of GOOD_IDS) {
        const lost = freightOnly.freightLosses.filter(l => l.tick === freightOnly.tick && l.good === good).reduce((sum,l) => sum + l.quantity, 0);
        assert.equal(total(freightOnly, good) + lost, total(world, good));
      }
      for (const state of Object.values(freightOnly.cityStates)) {
        for (const good of GOOD_IDS) assert.ok(state.stock[good] >= 0 && state.stock[good] <= WAREHOUSE_CAPACITY);
      }
    }
  }
});

test('fresh games dispatch on day zero before the player waits', () => {
  const { cities, roads } = createWorldGraph();
  for (let seed = 0; seed < 100; seed++) {
    const world = initializeEvents({ seed, tick: 0, cities, roads, cityStates: {} }, cities[0].id);
    assert.equal(world.tick, 0);
    assert.ok(world.caravans.length > 0, `no start traffic for seed ${seed}`);
    assert.equal(world.freightLosses.length, 0);
  }
});

test('ambush destroys actual freight once per leg, with seeded evidence and no losses while closed', () => {
  let matches = 0;
  for (let seed = 0; seed < 100; seed++) {
    const initial = { ...make([ { ...road(SOURCE, TARGET, 3), risk: 1 } ]), seed };
    const dispatch = step(initial);
    const first = dispatch.caravans[0];
    const blocked = step(dispatch, () => true);
    assert.equal(blocked.freightLosses.length, 0);
    const next = step(dispatch);
    assert.deepEqual(next, step(dispatch));
    const losses = next.freightLosses.filter(l => l.caravanId === first.id);
    if (losses.length) {
      matches++;
      assert.ok(losses[0].quantity >= 2 && losses[0].quantity <= 4);
      assert.equal(losses[0].destination, TARGET);
    }
    assert.equal(total(next, 'fuel') + next.freightLosses.reduce((sum,l) => sum + l.quantity, 0), total(dispatch, 'fuel'));
    const later = step(next);
    assert.equal(later.freightLosses.filter(l => l.caravanId === first.id).length, losses.length);
  }
  assert.ok(matches > 25 && matches < 85);
});
