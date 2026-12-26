import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { GOOD_IDS, WAREHOUSE_CAPACITY, initialCityState, dailyStockUpdate, stockPrice, marketFromStock, stockOf, withStock, quoteItem, exchangeStock, dailyDemand, dailyProduction } from '../src/lib/markets.ts';
import { getAllPrices } from '../src/lib/values.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';

test('specializations create surplus and shortage, demand changes value at equal stocks', () => {
  const city = initialCityState('rust_town', 3, 0);
  assert.ok(city.stock.scrap > city.stock.fuel);
  assert.equal(dailyProduction(city.cityId, 'scrap'), 3);
  assert.equal(dailyDemand(city.cityId, 'fuel'), 2);
  const next = dailyStockUpdate(city, 1, false);
  assert.equal(next.stock.scrap, city.stock.scrap + 2);
  assert.equal(next.stock.fuel, city.stock.fuel - 1);
  assert.equal(stockPrice('rust_town', 'fuel', 5), 4);
  assert.equal(stockPrice('rust_town', 'scrap', 5), 2);
});

test('stock price is monotone and any same-city round trip across tiers has zero profit', () => {
  for (const city of createWorldGraph().cities) for (const good of GOOD_IDS) {
    let prior = 4;
    for (let n = 0; n <= WAREHOUSE_CAPACITY; n++) {
      const price = stockPrice(city.id, good, n);
      assert.ok(price <= prior);
      prior = price;
      const state = initialCityState(city.id, 1, 0);
      const start = withStock(state, { ...state.stock, [good]: n });
      for (let count = 1; count <= n; count++) {
        const paid = quoteItem(start, good, count, 'buy');
        const after = exchangeStock(start, {}, { [good]: count });
        assert.equal(quoteItem(after, good, count, 'sell'), paid);
        assert.deepEqual(exchangeStock(after, { [good]: count }, {}), start);
      }
    }
  }
});

test('seeded daily economy stays bounded, reproducible and derives all prices from stock', () => {
  const { cities, roads } = createWorldGraph();
  for (let seed = 0; seed < 100; seed++) {
    let world = initializeEvents({ cities, roads, seed, tick: 0, cityStates: {} }, cities[0].id);
    for (let day = 0; day < 60; day++) {
      for (const state of Object.values(world.cityStates)) {
        assert.equal(state.updatedAtTick, world.tick);
        assert.deepEqual(state.market, marketFromStock(state.cityId, stockOf(state), state.repairParts ?? 0, state.clinicDemand ?? 0, state.fireWater ?? 0));
        for (const good of GOOD_IDS) {
          const quantity = state.stock[good];
          assert.ok(Number.isInteger(quantity) && quantity >= 0 && quantity <= WAREHOUSE_CAPACITY);
          assert.equal(getAllPrices(state.market)[good], stockPrice(state.cityId, good, quantity, state.repairParts ?? 0, state.clinicDemand ?? 0, state.fireWater ?? 0));
        }
      }
      const next = advanceWorld(world);
      assert.deepEqual(next, advanceWorld(JSON.parse(JSON.stringify(world))));
      world = next;
    }
  }
});
