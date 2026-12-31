import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { activityKey, roadActivity, recordTraffic, decayTraffic, raidSpawnChance, raidRouteWeight, weightedChoice } from '../src/lib/roadActivity.ts';
import { createRNG } from '../src/lib/random.ts';
import { advanceWorld } from '../src/lib/worldEvents.ts';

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
    let w={...graph,seed,tick:5,cityStates:{},
      events:[{kind:'patrol',id:'patrol',from:hot.from,to:hot.to,startsAt:4,endsAt:10}]};
    for(let i=0;i<10;i++)w=recordTraffic(w,hot,30);
    const next=advanceWorld(w);
    assert.deepEqual(next,advanceWorld(JSON.parse(JSON.stringify(w))));
    for(const event of next.events.filter(e=>e.kind==='bandits')){
      starts++;assert.notEqual(activityKey(event),activityKey(hot));
    }
  }
  assert.ok(starts>0);
});

test('a second gang can occupy a different road, but never a patrolled road or duplicate an active gang',()=>{
  const graph=createWorldGraph(),first=graph.roads[0],hot=graph.roads[1],watched=graph.roads[2];
  let second=0;
  for(let seed=0;seed<120;seed++){
    let w={...graph,seed,tick:5,cityStates:{},events:[
      {kind:'bandits',id:'first',from:first.from,to:first.to,startsAt:4,endsAt:10},
      {kind:'patrol',id:'patrol',from:watched.from,to:watched.to,startsAt:4,endsAt:10}
    ]};
    for(let i=0;i<10;i++)w=recordTraffic(w,hot,40);
    const next=advanceWorld(w),active=next.events.filter(e=>e.kind==='bandits'&&e.endsAt>next.tick);
    assert.ok(active.length<=2);
    assert.equal(new Set(active.map(activityKey)).size,active.length);
    assert.ok(active.every(e=>activityKey(e)!==activityKey(watched)));
    if(active.length===2){
      second++;
      const more=advanceWorld(next);
      assert.ok(more.events.filter(e=>e.kind==='bandits'&&e.endsAt>more.tick).length<=2);
    }
  }
  assert.ok(second>10);
});

test('routine patrols exist without gang defeats, remain bounded, and leave unprotected routes', async()=>{
  const {newGame}=await import('../src/lib/playerRules.ts');
  const {roadRisk,activePatrol}=await import('../src/lib/roadThreat.ts');
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const {isRoadClosed}=await import('../src/lib/worldEvents.ts');
  let routineStarts=0,raidStarts=0,localStarts=0;
  for(let seed=0;seed<24;seed++){
    let {world,player}=newGame(seed);
    const routine=world.events.find(e=>e.kind==='patrol'&&e.routine);
    assert.ok(routine);
    assert.ok(routine.from===player.cityId||routine.to===player.cityId);
    if(routine.from===player.cityId)assert.ok(player.journal.some(e=>e.report?.kind==='patrol'&&e.report.routine&&e.report.change==='started'));
    for(let day=0;day<22;day++){
      const active=world.events.filter(e=>e.startsAt<=world.tick&&e.endsAt>world.tick);
      const patrols=active.filter(e=>e.kind==='patrol'),raids=active.filter(e=>e.kind==='bandits');
      assert.ok(patrols.length<=3);
      assert.ok(raids.length<=2);
      assert.equal(new Set([...patrols,...raids].map(activityKey)).size,patrols.length+raids.length);
      for(const patrol of patrols){
        const road=world.roads.find(r=>activityKey(r)===activityKey(patrol));
        assert.ok(road);
        assert.equal(roadRisk(world,road),road.risk*.15);
        if(patrol.startsAt===world.tick){
          assert.equal(isRoadClosed(world,road),false);
          if(patrol.routine)routineStarts++;
        }
      }
      raidStarts+=raids.filter(e=>e.startsAt===world.tick).length;
      localStarts+=player.journal.filter(e=>e.day===world.tick&&e.report?.kind==='patrol'&&e.report.change==='started').length;
      assert.ok(world.roads.some(r=>!activePatrol(world,r)));
      if(day===5)assert.deepEqual(advanceWorld(world),advanceWorld(JSON.parse(JSON.stringify(world))));
      world=advanceWorld(world);
      player=receiveJournalRadio(world,player);
    }
  }
  assert.ok(routineStarts>100);
  assert.ok(raidStarts>25);
  assert.ok(localStarts>40);
});

test('a world without active road patrols gets a routine patrol on its next simulated day',async()=>{
  const graph=createWorldGraph();
  const world={...graph,seed:99,tick:20,cityStates:{},events:[]};
  const next=advanceWorld(world);
  const patrol=next.events.find(e=>e.kind==='patrol'&&e.routine);
  assert.ok(patrol);
  assert.equal(patrol.startsAt,21);
  assert.ok(next.radioReports.some(r=>r.kind==='patrol'&&r.routine&&r.change==='started'));
});
