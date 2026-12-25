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
