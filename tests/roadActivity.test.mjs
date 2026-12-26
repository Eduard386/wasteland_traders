import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { activityKey, roadActivity, recordTraffic, decayTraffic, raidSpawnChance, raidRouteWeight, weightedChoice } from '../src/lib/roadActivity.ts';
import { createRNG } from '../src/lib/random.ts';
import { advanceWorld } from '../src/lib/worldEvents.ts';
import { simulatePlayer } from '../scripts/player-strategies.mjs';

test('real traffic in both directions attracts raids, and idle corridors cool down',()=>{
  const graph=createWorldGraph(), road=graph.roads[0];
  const quiet={...graph,seed:1,tick:0,cityStates:{}};
  let busy=quiet;
  for(let i=0;i<8;i++)busy=recordTraffic(busy,i%2?{...road,from:road.to,to:road.from}:road,20);
  assert.equal(roadActivity(busy,road).trips,8);
  assert.equal(roadActivity(busy,road).cargoValue,160);
  assert.equal(roadActivity(quiet,road).trips,0);
  assert.ok(raidSpawnChance(busy,graph.roads)>raidSpawnChance(quiet,graph.roads));
  let hotSelections=0;
  for(let seed=0;seed<200;seed++){
    const chosen=weightedChoice(createRNG(seed,1,'test'),graph.roads,r=>raidRouteWeight(busy,r));
    if(activityKey(chosen)===activityKey(road))hotSelections++;
  }
  assert.ok(hotSelections>150);
  for(let i=0;i<50;i++)busy=decayTraffic(busy);
  assert.equal(roadActivity(busy,road).trips,0);
  assert.equal(raidSpawnChance(busy,graph.roads),raidSpawnChance(quiet,graph.roads));
});

test('traffic is persisted in the world, deterministic, and patrolled roads are ineligible for new raids',()=>{
  const graph=createWorldGraph(),hot=graph.roads[0];
  let starts=0;
  for(let seed=0;seed<80;seed++){
    let w={...graph,seed,tick:5,cityStates:{},washoutIntroduced:true,
      events:[{kind:'patrol',id:'patrol',from:hot.from,to:hot.to,startsAt:4,endsAt:10}]};
    for(let i=0;i<10;i++)w=recordTraffic(w,hot,30);
    const next=advanceWorld(w);
    assert.deepEqual(next,advanceWorld(JSON.parse(JSON.stringify(w))));
    for(const event of next.events.filter(e=>e.kind==='raiders')){
      starts++;assert.notEqual(activityKey(event),activityKey(hot));
    }
  }
  assert.ok(starts>0);
});

test('headless strategies reproduce a seeded game and reach a terminal condition without invalid actions',()=>{
  for(const strategy of ['cautious','aggressive','random','fixed-cycle','uninformed']){
    const a=simulatePlayer(8,strategy,12);
    assert.deepEqual(a,simulatePlayer(8,strategy,12));
    assert.ok(a.days<=12&&a.days>=0);
    assert.ok(['horizon','bankruptcy','stranded'].includes(a.end));
    assert.ok(a.trades>=0&&a.trips>=0);
  }
});

test('a second gang can occupy a different road, but never a patrolled road or duplicate an active gang',()=>{
  const graph=createWorldGraph(),first=graph.roads[0],hot=graph.roads[1],watched=graph.roads[2];
  let second=0;
  for(let seed=0;seed<120;seed++){
    let w={...graph,seed,tick:5,cityStates:{},washoutIntroduced:true,events:[
      {kind:'raiders',id:'first',from:first.from,to:first.to,startsAt:4,endsAt:10},
      {kind:'patrol',id:'patrol',from:watched.from,to:watched.to,startsAt:4,endsAt:10}
    ]};
    for(let i=0;i<10;i++)w=recordTraffic(w,hot,40);
    const next=advanceWorld(w),active=next.events.filter(e=>e.kind==='raiders'&&e.endsAt>next.tick);
    assert.ok(active.length<=2);
    assert.equal(new Set(active.map(activityKey)).size,active.length);
    assert.ok(active.every(e=>activityKey(e)!==activityKey(watched)));
    if(active.length===2){
      second++;
      const more=advanceWorld(next);
      assert.ok(more.events.filter(e=>e.kind==='raiders'&&e.endsAt>more.tick).length<=2);
    }
  }
  assert.ok(second>10);
});
