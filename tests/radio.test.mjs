import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy } from '../src/lib/markets.ts';
import { roadRisk, guardedRisk } from '../src/lib/roadThreat.ts';
import { publishRadio, unreadReports, receiveReports, estimatedRoadRisk, lastRaidReport, reportDescription } from '../src/lib/radio.ts';
import { quoteGuards, resolveTrip } from '../src/lib/travel.ts';
import { initializeEvents } from '../src/lib/worldEvents.ts';
import { expandWorld } from '../src/lib/migration.ts';

function fixture(tick = 3) {
  const { cities, roads } = createWorldGraph();
  const road = roads[0];
  const raid = { id: 'raid:test', kind: 'raiders', startsAt: 3, endsAt: 6, from: road.from, to: road.to };
  const world = ensureEconomy({ seed: 42, tick, cities, roads, cityStates: {}, events: [raid] });
  const player = { cityId: road.from, inv: { water: 10, ammo: 20 } };
  return { world, road, raid, player };
}

test('new game has genuine day zero broadcasts; no future expiry or duplicate broadcast', () => {
  const { world } = fixture(0);
  const initial = initializeEvents({ ...world, events: [] }, world.cities[0].id);
  assert.equal(initial.radioReports.length, 2);
  assert.ok(initial.radioReports.every(r => r.day === 0 && r.availableAt === 0 && r.change === 'started'));
  assert.ok(initial.radioReports.every(r => !Object.hasOwn(r, 'endsAt')));
  assert.deepEqual(publishRadio(initial), initial);
  assert.deepEqual(expandWorld(initial), initial);
});

test('unheard raiders affect the world immediately; knowledge follows next-day broadcast', () => {
  let { world, road, raid, player } = fixture();
  world = publishRadio(world);
  assert.ok(roadRisk(world, road) > road.risk);
  assert.equal(estimatedRoadRisk(player, road), road.risk);
  assert.equal(unreadReports(world, player).length, 0);
  assert.equal(receiveReports(world, player), player);
  world = publishRadio({ ...world, tick: 4 });
  assert.equal(unreadReports(world, player).length, 1);
  const informed = receiveReports(world, player);
  assert.equal(unreadReports(world, informed).length, 0);
  assert.equal(estimatedRoadRisk(informed, road), roadRisk(world, road));
  assert.equal(estimatedRoadRisk(informed, { ...road, from: road.to, to: road.from }), roadRisk(world, road));
  assert.equal(lastRaidReport(informed, road).day, raid.startsAt);
  assert.equal(receiveReports(world, informed), informed);
  world = publishRadio({ ...world, tick: raid.endsAt });
  assert.equal(roadRisk(world, road), road.risk);
  assert.ok(estimatedRoadRisk(informed, road) > road.risk, 'knowledge must not read actual expiry');
  assert.equal(unreadReports(world, informed).length, 0);
  world = publishRadio({ ...world, events: [], tick: raid.endsAt + 1 });
  assert.equal(unreadReports(world, informed)[0].change, 'ended');
  assert.equal(estimatedRoadRisk(receiveReports(world, informed), road), road.risk);
});

test('reading radio changes neither real encounter nor escort price, only the estimate', () => {
  let { world, player, road } = fixture(4);
  world = publishRadio(world);
  const informed = receiveReports(world, player);
  const before = quoteGuards(world, player, road.to);
  const after = quoteGuards(world, informed, road.to);
  assert.deepEqual(before.items, after.items);
  assert.equal(before.value, after.value);
  assert.equal(before.risk, guardedRisk(road.risk));
  assert.equal(after.risk, guardedRisk(roadRisk(world, road)));
  for (const guarded of [false, true]) {
    const a = resolveTrip(world, player, road.to, guarded);
    const b = resolveTrip(world, informed, road.to, guarded);
    assert.deepEqual(a.world, b.world);
    assert.deepEqual(a.player.inv, b.player.inv);
    assert.equal(a.ambushed, b.ambushed);
    assert.deepEqual(a.stolenItems, b.stolenItems);
  }
});

test('caravan messages report actual quantities with delay and survive the loss record expiring', () => {
  let { world, player, road } = fixture(4);
  const loss = { caravanId: 'convoy', from: road.from, to: road.to, destination: road.to, tick: 4, good: 'fuel', quantity: 3 };
  world = publishRadio({ ...world, freightLosses: [loss] });
  assert.equal(unreadReports(world, player).filter(r => r.kind === 'freight_loss').length, 0);
  world = publishRadio({ ...world, tick: 8, freightLosses: [], events: [] });
  const report = unreadReports(world, player).find(r => r.kind === 'freight_loss');
  assert.ok(report);
  assert.equal(report.quantity, 3);
  assert.match(reportDescription(world, report).detail, /Fuel ×3 lost/);
});
