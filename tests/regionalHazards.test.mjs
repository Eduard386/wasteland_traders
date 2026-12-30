import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy } from '../src/lib/markets.ts';
import { REGIONS, REGION_IDS, roadInRegion, regionRoads, travelDays, createDustStorm, normalizeRegionNotes } from '../src/lib/regions.ts';
import { GANGS, gangForRoad, gangName } from '../src/lib/gangs.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { inRadioRange } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { radioVoiceParts } from '../src/lib/radioVoice.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { resolveTrip } from '../src/lib/travel.ts';
import { ROAD_SERVICE_KINDS, roadServiceQuote } from '../src/lib/roadServices.ts';
const graph=createWorldGraph();
const make=()=>ensureEconomy({seed:448,tick:12,...graph,roads:graph.roads.map(r=>({...r,risk:0})),cityStates:{},events:[]});
test('five regions cross multiple printed roads and can be marked without changing the world',()=>{
  const world=make();
  for(const region of REGION_IDS) {
    const roads=regionRoads(world,region);assert.ok(roads.length>=2,region);
    for(const road of roads)assert.equal(roadInRegion(world,{from:road.to,to:road.from},region),true);
  }
  const notes=normalizeRegionNotes([{region:'flint',effect:'dust-storm'},{region:'flint',effect:'dust-storm'},{region:'x',effect:'dust-storm'}]);
  assert.deepEqual(notes,[{region:'flint',effect:'dust-storm'}]);
  assert.deepEqual(world.events,[]);
});
test('regional storm doubles duration and consumption, including both road directions, and expires',()=>{
  const world=make();const storm=createDustStorm(world);assert.deepEqual(storm,createDustStorm(world));
  const road=regionRoads(world,storm.region)[0],active={...world,events:[storm]};
  assert.equal(travelDays(active,road),2*road.length);
  assert.equal(travelDays({...active,events:[storm,{...storm,id:'other'}]},road),2*road.length);
  assert.equal(travelDays({...active,tick:storm.endsAt},road),road.length);
  const player={cityId:road.from,inv:{water:40}};
  const trip=resolveTrip(active,player,road.to);assert.ok(trip);
  assert.equal(trip.duration,road.length*2);assert.equal(trip.world.tick,world.tick+road.length*2);
  assert.equal(trip.player.inv.water,40-road.length*2);
  assert.equal(trip.player.cityId,road.to);
  assert.ok(roadServiceQuote(world,player,road,'blockade').reason);
  assert.deepEqual(ROAD_SERVICE_KINDS,['patrol','raid']);
});
test('all five regions broadcast only observed start and end, with complete recorded sentences',()=>{
  for(const region of REGION_IDS){
    let world=make();
    const e={kind:'region',effect:'dust-storm',id:'storm:'+region,region,startsAt:world.tick,endsAt:world.tick+3};
    const road=regionRoads(world,region)[0];
    world=publishRadio({...world,events:[e]});
    const start=world.radioReports.find(r=>r.id===e.id+':started');
    assert.ok(start);assert.ok(inRadioRange(world,road.from,start));
    assert.equal(world.radioReports.some(r=>r.id===e.id+':ended'),false);
    assert.equal(radioVoiceParts(reportDescription(world,start).detail).length,1);
    const next=publishRadio({...world,tick:e.endsAt});
    const end=next.radioReports.find(r=>r.id===e.id+':ended');
    assert.ok(end);assert.equal(radioVoiceParts(reportDescription(next,end).detail).length,1);
  }
  assert.equal(Object.keys(REGIONS).length,5);
});
test('all named bands have stable road territories and complete radio coverage',()=>{
  const world=make();assert.equal(Object.keys(GANGS).length,5);
  assert.equal(new Set(graph.roads.map(gangForRoad)).size,5);
  for(const road of graph.roads){
    const gang=gangForRoad(road);assert.equal(gang,gangForRoad({from:road.to,to:road.from}));
    for(const change of ['started','ended']){
      const r={kind:'bandits',id:'gang',day:world.tick,availableAt:world.tick,change,from:road.from,to:road.to,gangId:gang};
      const text=reportDescription(world,r).detail;assert.ok(text.includes(gangName(road,gang)));
      assert.equal(radioVoiceParts(text).length,2);
    }
    const report={kind:'freight_loss',id:'loss',day:world.tick,availableAt:world.tick,from:road.from,to:road.to,good:'food',gangId:gang};
    assert.equal(radioVoiceParts(reportDescription(world,report).detail).length,3);
  }
});

test('NPC freight departing an affected road uses the same doubled leg duration',()=>{
  const world=make(),storm=createDustStorm(world),road=regionRoads(world,storm.region)[0];
  const start={...world,roads:[road],caravans:[{id:'storm-convoy',origin:road.from,destination:road.to,cityId:road.from,good:'food',quantity:3,escorted:true}],freightOrders:{day:world.tick,orders:[]}};
  const normal=advanceFreight(start,()=>false).caravans.find(c=>c.id==='storm-convoy');
  const slowed=advanceFreight({...start,events:[storm]},()=>false).caravans.find(c=>c.id==='storm-convoy');
  assert.equal(normal.leg.length,road.length);
  assert.equal(slowed.leg.length,road.length*2);
  assert.equal(slowed.leg.remaining,road.length*2);
});
