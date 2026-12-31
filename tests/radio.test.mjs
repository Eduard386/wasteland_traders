import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy } from '../src/lib/markets.ts';
import { roadRisk, guardedRisk, patrolledRisk } from '../src/lib/roadThreat.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { unreadReports, receiveReports, estimatedRoadRisk, lastRaidReport, knownCaravans, inRadioRange, lastWashoutReport, latestThreatReport } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { quoteGuards, resolveTrip } from '../src/lib/travel.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';

function fixture(tick = 3) {
  const { cities, roads } = createWorldGraph();
  const road = roads[0];
  const raid = { id: 'raid:test', kind: 'bandits', startsAt: 3, endsAt: 6, from: road.from, to: road.to };
  const world = ensureEconomy({ seed: 42, tick, cities, roads, cityStates: {}, events: [raid] });
  const player = { cityId: road.from, inv: { water: 10, ammo: 20,fuel:road.length } };
  return { world, road, raid, player };
}

test('new game has genuine day zero broadcasts; no future expiry or duplicate broadcast', () => {
  const { world } = fixture(0);
  const initial = initializeEvents({ ...world, events: [] }, world.cities[0].id);
  const events = initial.radioReports.filter(r=>r.kind!=='caravan' && r.kind!=='market');
  assert.equal(events.length, 3);
  const patrol=events.find(e=>e.kind==='patrol');
  assert.ok(patrol?.routine);
  assert.ok(patrol.from===world.cities[0].id||patrol.to===world.cities[0].id);
  assert.match(reportDescription(initial,patrol).detail,/A patrol is securing the road/);
  assert.doesNotMatch(reportDescription(initial,patrol).detail,/defeated|The risk of attack is lower/);
  assert.ok(initial.radioReports.every(r => r.day === 0 && r.availableAt === 0 && (r.kind === 'caravan' || r.kind === 'market' || r.change === 'started')));
  assert.ok(initial.radioReports.every(r => !Object.hasOwn(r, 'endsAt')));
  assert.deepEqual(publishRadio(initial), initial);
});

test('unheard bandits affect the world immediately; knowledge follows same-day reception', () => {
  let { world, road, raid, player } = fixture();
  world = publishRadio(world);
  assert.ok(roadRisk(world, road) > road.risk);
  assert.equal(estimatedRoadRisk(player, road), road.risk);
  assert.equal(unreadReports({...world,tick:2}, player).length, 0);
  assert.equal(receiveReports({...world,tick:2}, player), player);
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
  assert.equal(unreadReports({...world,tick:raid.endsAt-1}, informed).length, 0);
  assert.equal(unreadReports(world, informed)[0].change, 'ended');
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

test('caravan loss messages have no quantities and survive the loss record expiring', () => {
  let { world, player, road } = fixture(4);
  const loss = { caravanId: 'convoy', from: road.from, to: road.to, destination: road.to, tick: 4, good: 'fuel', quantity: 3 };
  world = publishRadio({ ...world, freightLosses: [loss] });
  assert.equal(unreadReports(world, player).filter(r => r.kind === 'freight_loss').length, 1);
  assert.equal(unreadReports({...world,tick:3}, player).filter(r => r.kind === 'freight_loss').length, 0);
  world = publishRadio({ ...world, tick: 8, freightLosses: [], events: [] });
  const report = unreadReports(world, player).find(r => r.kind === 'freight_loss');
  assert.ok(report);
  assert.equal(Object.hasOwn(report,'quantity'), false);
  assert.match(reportDescription(world, report).detail, /robbed a convoy carrying Fuel Cells/);
  assert.ok(!Object.hasOwn(report,'destination'));
});

test('radio receives only local and directly adjacent city news, or roads touching the current city, in either direction', () => {
  const { world, player, road }=fixture(7);
  const elsewhere=world.cities.find(c=>c.id!==player.cityId && !c.neighbors.includes(player.cityId));
  const remoteRoad=world.roads.find(r=>r.from!==player.cityId && r.to!==player.cityId && (r.from===road.to || r.to===road.to));
  const localCity=(cityId,id)=>({id,day:5,availableAt:6,kind:'drought',change:'started',cityId});
  const localRoad=(r,id)=>({id,day:5,availableAt:6,kind:'washout',change:'started',from:r.from,to:r.to});
  const reports=[localCity(player.cityId,'local'),localCity(road.to,'neighbor'),localCity(elsewhere.id,'remote'),
    localRoad(road,'outgoing'),localRoad({...road,from:road.to,to:road.from},'incoming'),localRoad(remoteRoad,'neighbor-other')];
  const w={...world,radioReports:reports};
  assert.deepEqual(unreadReports(w,player).map(r=>r.id),['local','neighbor','outgoing','incoming']);
  const heard=receiveReports(w,player);
  assert.deepEqual(unreadReports(w,heard),[]);
  assert.deepEqual(unreadReports(w,{...heard,cityId:road.to}).map(r=>r.id), reports.filter(r=>!heard.reports.includes(r)&&inRadioRange(w,road.to,r)).map(r=>r.id));
  assert.equal(heard.reports.length,4);
});

test('a closure and reopening are observed both ways, never from the actual hidden calendar', () => {
  const {world,road,player}=fixture(3);
  const closed={kind:'washout',id:'washout:test',from:road.from,to:road.to,startsAt:3,endsAt:5};
  let w=publishRadio({...world,events:[closed]});
  assert.equal(lastWashoutReport(player,road),undefined);
  w=publishRadio({...w,tick:4});
  const informed=receiveReports(w,player);
  const reversed={...road,from:road.to,to:road.from};
  assert.equal(lastWashoutReport(informed,reversed).change,'started');
  w=publishRadio({...w,tick:5});
  assert.equal(lastWashoutReport(informed,road).change,'started');
  assert.equal(lastWashoutReport(receiveReports(w,informed),road).change,'ended');
  w=publishRadio({...w,tick:6,events:[]});
  assert.equal(lastWashoutReport(receiveReports(w,informed),reversed).change,'ended');
});

test('a caravan sighting is partial, same-day, local and immutable regardless of actual hidden traffic', () => {
  const {world,road,player}=fixture(4);
  const make=(seed)=>({...world,seed,events:[],radioReports:[],caravans:[
    {id:'a',origin:road.from,destination:road.to,cityId:road.from,good:'medicine',quantity:4,leg:{to:road.to,length:road.length,remaining:road.length,departedAt:4}},
    {id:'b',origin:road.to,destination:road.from,cityId:road.to,good:'fuel',quantity:3,leg:{to:road.from,length:road.length,remaining:road.length,departedAt:4}}
  ]});
  let seen=0,unseen=0;
  for(let seed=0;seed<100;seed++){
    const initial=make(seed);
    const w=publishRadio(initial);
    const reports=w.radioReports;
    seen+=reports.length;
    unseen+=2-reports.length;
    assert.equal(knownCaravans(w,player).length,0);
    for(const r of reports){
      assert.equal(r.kind,'caravan');
      assert.equal(r.availableAt,4);
      assert.ok(!Object.hasOwn(r,'quantity'));
      assert.ok(!Object.hasOwn(r,'destination'));
      assert.match(reportDescription(w,r).detail,/^A caravan carrying (Medpacks|Fuel Cells) was spotted travelling from .+ to .+\.$/);
      assert.doesNotMatch(reportDescription(w,r).detail,/\d|×/);
    }
    const heard=receiveReports(w,player);
    assert.deepEqual(knownCaravans(w,heard),reports);
    assert.deepEqual(knownCaravans({...w,caravans:[],freightLosses:[]},heard),reports);
    assert.deepEqual(publishRadio(w),w);
    assert.equal(knownCaravans({...w,tick:w.tick+road.length},heard).length,0);
    assert.equal(unreadReports({...w,tick:w.tick+road.length},player).length,0);
    const different=world.cities.find(c=>c.id!==road.from && c.id!==road.to);
    assert.equal(knownCaravans(w,{...heard,cityId:different.id}).length,0);
    // A missed announcement cannot re-roll on the next day.
    const tomorrow=publishRadio({...w,tick:5});
    assert.deepEqual(tomorrow.radioReports,reports);
  }
  assert.ok(seen>140 && unseen>10 && unseen<60);
});

test('real ranger success reduces actual risk below baseline, report changes estimates only when heard, and withdrawal reverses it', () => {
  const {world,road,player,raid}=fixture(6);
  let w;
  for(let seed=0;seed<100;seed++){
    const candidate=advanceWorld({...world,seed,tick:5,events:[raid]});
    if(candidate.events.some(e=>e.kind==='patrol' && !e.routine && e.from===raid.from && e.to===raid.to)) {w=candidate;break;}
  }
  assert.ok(w);
  const patrol=w.events.find(e=>e.kind==='patrol'&&!e.routine);
  assert.equal(patrol.startsAt,6);
  assert.equal(roadRisk(w,road),patrolledRisk(road.risk));
  assert.equal(roadRisk(w,{...road,from:road.to,to:road.from}),patrolledRisk(road.risk));
  const uninformed={...player,reports:[]};
  assert.equal(estimatedRoadRisk(uninformed,road),road.risk);
  const received=receiveReports({...w,tick:7},uninformed);
  assert.equal(latestThreatReport(received,road).kind,'patrol');
  assert.equal(estimatedRoadRisk(received,road),roadRisk(w,road));
  const cleared=publishRadio({...w,tick:patrol.endsAt,events:[patrol]});
  assert.equal(roadRisk(cleared,road),road.risk);
  assert.equal(estimatedRoadRisk(received,road),patrolledRisk(road.risk));
  assert.equal(estimatedRoadRisk(receiveReports(cleared,received),road),road.risk);
  assert.equal(estimatedRoadRisk(receiveReports({...cleared,tick:patrol.endsAt+1},received),road),road.risk);
});


test('a transit leg is not reported as a delivery bound for its junction',()=>{
  const {world,road}=fixture(4);
  const destination=world.cities.find(c=>c.id!==road.from&&c.id!==road.to).id;
  for(let seed=0;seed<100;seed++){
    const w=publishRadio({...world,seed,events:[],radioReports:[],caravans:[{id:'transit',origin:road.from,destination,cityId:road.from,good:'fuel',quantity:6,leg:{to:road.to,length:road.length,remaining:road.length,departedAt:4}}]});
    assert.ok(!w.radioReports.some(r=>r.kind==='caravan'));
  }
});
