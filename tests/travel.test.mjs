import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph, getRoad } from '../src/lib/graph.ts';
import { inventoryValue } from '../src/lib/values.ts';
import { rationCount, quoteGuards, resolveTrip, travelFuelCost } from '../src/lib/travel.ts';
import { advanceNeeds, satisfyNeeds, survivalFailure } from '../src/lib/survival.ts';
import { roadRisk, guardedRisk } from '../src/lib/roadThreat.ts';
import { advanceWorld } from '../src/lib/worldEvents.ts';
import { recordTraffic } from '../src/lib/roadActivity.ts';

function makeWorld(seed = 7) {
  const { cities, roads } = createWorldGraph();
  const cityStates = Object.fromEntries(cities.map(city => [city.id, {
    cityId: city.id, stock: Object.fromEntries(['water','food','fuel','ammo','scrap','medicine'].map(g=>[g,6])), updatedAtTick: 0,
  }]));
  return { seed, tick: 0, cities, roads, cityStates, events: [] };
}

test('twelve settlements, twenty-one undirected roads, no bridge isolates a settlement', () => {
  const { cities, roads } = createWorldGraph();
  assert.equal(cities.length, 12);
  assert.equal(roads.length, 21);
  assert.equal(new Set(roads.map(r => [r.from, r.to].sort().join(':'))).size, 21);
  for (const city of cities) {
    assert.ok(city.x > 0 && city.x < 1 && city.y > 0 && city.y < 1);
    assert.ok(city.neighbors.length >= 2);
    for (const neighbor of city.neighbors) {
      assert.ok(getRoad(city.id, neighbor, roads));
      assert.ok(cities.find(c => c.id === neighbor).neighbors.includes(city.id));
    }
  }
  for (const removed of roads) {
    const remaining = roads.filter(r => r !== removed);
    const visited = new Set([cities[0].id]);
    for (let i = 0; i < cities.length; i++) for (const road of remaining) {
      if (visited.has(road.from)) visited.add(road.to);
      if (visited.has(road.to)) visited.add(road.from);
    }
    assert.equal(visited.size, 12);
  }
});

test('food and water have independent clocks and missing provisions do not instantly end play', () => {
  let p={cityId:'rust_town',inv:{food:1,water:1,ammo:5}};
  for(let day=1;day<=3;day++)p=advanceNeeds(p,day);
  assert.deepEqual(p.inv,{food:1,ammo:5});
  assert.equal(p.survival.days.water,0);
  p=advanceNeeds(p,4);
  assert.deepEqual(p.inv,{ammo:5});
  for(let day=5;day<=6;day++)p=advanceNeeds(p,day);
  assert.equal(p.survival.notices.at(-1).kind,'missing');
  assert.equal(survivalFailure(p),undefined);
  const stocked=satisfyNeeds({...p,inv:{...p.inv,water:1}},6);
  assert.deepEqual(stocked.inv,{ammo:5});
  assert.equal(stocked.survival.days.water,0);
  assert.equal(stocked.survival.notices.at(-1).kind,'consumed');
  p=advanceNeeds(advanceNeeds(p,7),8);
  assert.equal(survivalFailure(p),'thirst');
});
test('every route spends its length in fuel and elapsed days', () => {
  const world = makeWorld();
  const safe = { ...world, roads: world.roads.map(r => ({ ...r, risk: 0 })) };
  for (const road of safe.roads) {
    for (const [from, to] of [[road.from, road.to], [road.to, road.from]]) {
      const player = { cityId: from, inv: { water: 5, food: 5, scrap: 5, fuel:road.length } };
      const result = resolveTrip(safe, player, to);
      assert.ok(result);
      assert.equal(result.player.cityId, to);
      assert.equal(result.world.tick, road.length);
      assert.equal(result.player.inv.fuel,undefined);
      assert.equal(rationCount(result.player.inv),10-Math.floor(road.length/3)-Math.floor(road.length/4));
      assert.equal(result.player.inv.scrap, 5);
      let expected = recordTraffic(safe,road,inventoryValue({...player.inv,fuel:0},safe.cityStates[from]));
      for (let i = 0; i < road.length; i++) expected = advanceWorld(expected);
      assert.deepEqual(result.world, expected);
      assert.equal(resolveTrip(safe, { ...player, inv: { water: 20, fuel: road.length - 1 } }, to), null);
    }
  }
  assert.equal(resolveTrip(safe, { cityId: 'rust_town', inv: { water: 10 } }, 'ash_depot'), null);
});

test('ambush and guard payment never consume reserved rations twice', () => {
  let guardedAmbushes = 0, attacks = 0, returns = 0;
  for (let seed = 0; seed < 1000; seed++) {
    const world = makeWorld(seed);
    const dangerous = { ...world, roads: world.roads.map(r => ({ ...r, risk: 1 })) };
    const player = { cityId: 'metal_hill', inv: { water: 1, food: 1, fuel:3, ammo: 5, scrap: 2 }, survival:{days:{water:0,food:1},notices:[]} };
    const result = resolveTrip(dangerous, player, 'salt_flats');
    assert.equal(result.world.tick, 3);
    assert.equal(rationCount(result.player.inv), 0);
    if (result.blockedOn !== undefined) {
      assert.equal(result.ambushed,false);
      assert.deepEqual(result.stolenItems,{});
      assert.equal(result.player.cityId,player.cityId);
    } else {
      assert.ok(result.ambushed);
      attacks++;
      if (result.returnedAfterAmbush) returns++;
      assert.ok(Object.keys(result.stolenItems).length);
      assert.equal(result.player.cityId,result.returnedAfterAmbush ? player.cityId : 'salt_flats');
    }
    for (const good of ['ammo', 'scrap']) {
      assert.equal((result.player.inv[good] ?? 0) + (result.stolenItems[good] ?? 0), player.inv[good]);
    }
    assert.deepEqual(result, resolveTrip(dangerous, player, 'salt_flats'));
    const quote = quoteGuards(dangerous, player, 'salt_flats');
    assert.ok(quote);
    assert.equal(rationCount(quote.items), 0);
    const guarded = resolveTrip(dangerous, player, 'salt_flats', true);
    assert.ok(guarded);
    assert.equal(quote.risk, 0.4);
    if (guarded.ambushed) guardedAmbushes++;
    assert.deepEqual(guarded.stolenItems,{});
    assert.equal(guarded.returnedAfterAmbush,false);
    assert.equal(guarded.player.cityId,guarded.blockedOn !== undefined ? player.cityId : 'salt_flats');
    assert.equal(guarded.world.tick, 3);
    assert.equal(rationCount(guarded.player.inv), 0);
    for (const good of ['ammo', 'scrap']) {
      assert.equal((guarded.player.inv[good] ?? 0) + (quote.items[good] ?? 0) + (guarded.stolenItems[good] ?? 0), player.inv[good]);
    }
  }
  assert.ok(guardedAmbushes > attacks*.3 && guardedAmbushes < attacks*.5);
  assert.ok(returns > attacks*.44 && returns < attacks*.56, `${returns}/${attacks} turnbacks`);
});

test('gang presence raises the same road hazard in either direction and ends on schedule', () => {
  const world = makeWorld();
  const road = world.roads[0];
  const event = { id: 'raid_test', kind: 'bandits', from: road.from, to: road.to, startsAt: 2, endsAt: 5 };
  const active = { ...world, tick: 3, events: [event] };
  assert.ok(roadRisk(active, road) > road.risk);
  assert.equal(roadRisk(active, road), roadRisk(active, {...road, from: road.to, to: road.from}));
  assert.equal(guardedRisk(roadRisk(active, road)), roadRisk(active, road) * .4);
  assert.equal(roadRisk({ ...active, tick: 5 }, road), road.risk);
  assert.equal(roadRisk({ ...active, tick: 1 }, road), road.risk);
});

test('hidden and reported closures never change escort quotes; failed trips spend supplies and fees', () => {
  const world = makeWorld(3);
  const road = world.roads[0];
  const player = {cityId:road.from,inv:{food:10,ammo:12,fuel:road.length},reports:[]};
  const safe = {...world,roads:world.roads.map(r=>({...r,risk:0}))};
  const blocked = {...safe,events:[{kind:'washout',id:'flood',from:road.from,to:road.to,startsAt:0,endsAt:1}]};
  const quote = quoteGuards(safe,player,road.to);
  assert.ok(quote);
  assert.deepEqual(quoteGuards(blocked,player,road.to),quote);
  const result=resolveTrip(blocked,player,road.to,true);
  assert.equal(result.blockedOn,0);
  assert.equal(result.player.cityId,road.from);
  assert.equal(result.world.tick,road.length);
  assert.deepEqual(result.guardPayment,quote.items);
  for (const good of ['food','ammo']) {
    assert.equal((result.player.inv[good]??0)+(quote.items[good]??0)+(good==='food'?Math.floor(road.length/4):0),player.inv[good]);
  }
  assert.deepEqual(resolveTrip(blocked,player,road.to,true),result);
  assert.equal(resolveTrip(blocked,{...player,inv:{food:20,fuel:road.length-1}},road.to),null);
});

test('a closure encountered on a later day also forces a return, reopening cannot undo it', () => {
  const world=makeWorld(9), road=world.roads[0];
  const w={...world,roads:world.roads.map(r=>({...r,risk:0})),events:[
    {kind:'washout',id:'future',from:road.from,to:road.to,startsAt:1,endsAt:2}
  ]};
  const trip=resolveTrip(w,{cityId:road.from,inv:{food:10,water:10,fuel:road.length}},road.to);
  assert.equal(trip.blockedOn,1);
  assert.equal(trip.player.cityId,road.from);
  assert.equal(trip.world.tick,road.length);
});

test('large loads use the same distance-based fuel and guards cannot take the required fuel or provisions', () => {
  const world = makeWorld(9);
  const safe = { ...world, roads: world.roads.map(r => ({ ...r, risk: 0 })) };
  const player = { cityId:'rust_town', inv:{food:1,water:1,fuel:2,medicine:25},survival:{days:{food:2,water:1},notices:[]} };
  const road = getRoad('rust_town','bottle_cap_canyon',safe.roads);
  assert.equal(travelFuelCost(road),2);
  assert.equal(resolveTrip(safe,{...player,inv:{...player.inv,fuel:1}},road.to),null);
  const quote=quoteGuards(safe,player,road.to);
  assert.ok(quote);
  assert.equal(quote.items.fuel,undefined);
  assert.equal(rationCount(quote.items),0);
  for(const guarded of [false,true]) {
    const trip=resolveTrip(safe,player,road.to,guarded);
    assert.ok(trip);
    assert.equal(rationCount(trip.player.inv),0);
    assert.equal(trip.player.inv.fuel,undefined);
    assert.equal(trip.world.tick,2);
    assert.equal(trip.player.inv.medicine,25-(guarded?quote.items.medicine??0:0));
  }
});
test('active gangs cause more severe cargo loss than ordinary opportunistic robbery', () => {
  for (let seed = 0; seed < 30; seed++) {
    const world = makeWorld(seed);
    const road = world.roads.find(r => r.length === 1);
    const dangerous = {...world, roads: world.roads.map(r => ({...r, risk: 1}))};
    const raid = {kind:'bandits', id:'test-raid', from:road.from, to:road.to, startsAt:0, endsAt:4};
    const player = {cityId:road.from, inv:{fuel:1, ammo:24}};
    const ordinary = resolveTrip(dangerous, player, road.to);
    const occupied = resolveTrip({...dangerous, events:[raid]}, player, road.to);
    assert.ok(ordinary.ambushed && occupied.ambushed);
    assert.ok(ordinary.stolenItems.ammo >= 12 && ordinary.stolenItems.ammo <= 19);
    assert.ok(occupied.stolenItems.ammo >= 18 && occupied.stolenItems.ammo <= 24);
    assert.ok(occupied.stolenItems.ammo >= ordinary.stolenItems.ammo);
  }
});

test('escort tender minimizes overpayment without taking reserved provisions', () => {
  const world = makeWorld(2);
  const road = world.roads.find(r=>r.length===1);
  const player = {cityId:road.from, inv:{fuel:1, food:1, ammo:2, scrap:2},survival:{days:{water:0,food:3},notices:[]}};
  const quote = quoteGuards(world,player,road.to);
  assert.ok(quote);
  assert.equal(rationCount(quote.items),0);
  assert.equal(quote.value,2);
  assert.equal(Object.values(quote.items).reduce((a,b)=>a+b,0),1);
});
