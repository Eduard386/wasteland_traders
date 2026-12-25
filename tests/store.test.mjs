import assert from 'node:assert/strict';
import test from 'node:test';

const memory = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: key => memory.delete(key),
  },
});
const { useGameStore } = await import('../src/state/store.ts');
const { withStock, quoteItem, WAREHOUSE_CAPACITY } = await import('../src/lib/markets.ts');

test('a trip is saved before animation and callbacks cannot advance time again', async () => {
  const store = useGameStore;
  store.getState().initializeGame(123);
  const initial = store.getState();
  store.setState({ world: { ...initial.world, roads: initial.world.roads.map(r => ({ ...r, risk: 1 })) },
    player: { ...initial.player, inv: { water: 3, food: 2, ammo: 8 } }, currentScreen: 'map' });
  assert.equal(store.getState().startTravel('bottle_cap_canyon'), true);
  const resolved = store.getState();
  assert.equal(resolved.world.tick, 2);
  assert.equal(resolved.player.cityId, 'bottle_cap_canyon');
  assert.equal(resolved.currentScreen, 'travel');
  assert.equal(resolved.isRobbed, true);
  assert.equal(store.getState().startTravel('salt_flats'), false);
  const saved = JSON.parse(memory.get('wasteland-traders-save')).state;
  assert.deepEqual(saved.player, resolved.player);
  assert.equal(saved.world.tick, 2);
  assert.equal(saved.currentScreen, 'travel');
  await store.persist.rehydrate();
  assert.equal(store.getState().currentScreen, 'travel');
  assert.deepEqual(store.getState().player, resolved.player);
  store.getState().completeTravel();
  assert.equal(store.getState().currentScreen, 'robbed');
  store.getState().completeTravel();
  store.getState().completeRobbery();
  store.getState().completeRobbery();
  assert.equal(store.getState().world.tick, 2);
  assert.deepEqual(store.getState().player, resolved.player);
  assert.equal(store.getState().currentScreen, 'city');
});

test('equal-value barter works; invalid offers cannot alter inventory', () => {
  const store = useGameStore;
  store.getState().initializeGame(123);
  const { world, player } = store.getState();
  store.setState({
    player: { ...player, inv: { ammo: 4, food: 1 } },
    world: { ...world, cityStates: { ...world.cityStates, [player.cityId]: { cityId: player.cityId, market: { mode: 'ALL2' }, updatedAtTick: 0 } } }
  });
  const before = store.getState().player;
  for (const [give, take] of [[{ ammo: -1 }, { food: 1 }], [{ ammo: 1 }, { food: 0 }], [{ ammo: 1 }, { ammo: 1 }], [{ ammo: 1 }, { food: 1.5 }], [{ ammo: 1 }, { food: 2 }], [{ ammo: 5 }, { food: 1 }]]) {
    assert.equal(store.getState().proposeTrade(give, take), false);
    assert.equal(store.getState().executeTrade(give, take), false);
    assert.deepEqual(store.getState().player, before);
  }
  assert.equal(store.getState().proposeTrade({ ammo: 1 }, { food: 1 }), true);
  assert.equal(store.getState().executeTrade({ ammo: 1 }, { food: 1 }), true);
  assert.deepEqual(store.getState().player.inv, { ammo: 3, food: 2 });
  assert.equal(store.getState().world.tick, 0);
});

test('barter uses finite stock, warehouse capacity, and immediately reprices while conserving goods', () => {
  const store = useGameStore;
  store.getState().initializeGame(123);
  const { world, player } = store.getState();
  const city = world.cityStates[player.cityId];
  const current = withStock(city, { ...city.stock, ammo: 0, food: 4, scrap: WAREHOUSE_CAPACITY });
  store.setState({ player: { ...player, inv: { ammo: 12, food: 1, scrap: 2 } },
    world: { ...world, cityStates: { ...world.cityStates, [player.cityId]: current } } });
  const before = store.getState();
  assert.equal(store.getState().executeTrade({ ammo: 12 }, { food: 5 }), false);
  assert.equal(store.getState().executeTrade({ scrap: 1 }, { food: 1 }), false);
  assert.equal(store.getState().executeTrade({ food: 1 }, { ammo: 1 }), false);
  assert.equal(store.getState().world, before.world);
  assert.equal(store.getState().executeTrade({ ammo: 3 }, { food: 2 }), true);
  const after = store.getState();
  const next = after.world.cityStates[player.cityId];
  assert.equal(next.stock.food, 2);
  assert.equal(next.stock.ammo, 3);
  assert.equal(quoteItem(current, 'food', 1, 'buy'), 2);
  assert.equal(quoteItem(next, 'food', 1, 'buy'), 4);
  for (const good of ['ammo', 'food', 'scrap']) {
    assert.equal(current.stock[good] + (before.player.inv[good] ?? 0), next.stock[good] + (after.player.inv[good] ?? 0));
  }
  assert.equal(after.world.tick, before.world.tick);
});
