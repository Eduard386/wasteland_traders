import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { activityKey, roadActivity, recordTraffic, decayTraffic, raidSpawnChance, raidRouteWeight, weightedChoice } from '../src/lib/roadActivity.ts';
import { createRNG } from '../src/lib/random.ts';
import { sameFaction, initialWar } from '../src/lib/war.ts';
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

test('headless strategies reproduce a seeded game and reach a terminal condition without invalid actions',()=>{
  for(const strategy of ['cautious','aggressive','random','fixed-cycle','uninformed']){
    const a=simulatePlayer(8,strategy,12);
    assert.deepEqual(a,simulatePlayer(8,strategy,12));
    assert.ok(a.days<=12&&a.days>=0);
    assert.ok(['horizon','thirst','hunger','stranded'].includes(a.end));
    assert.ok(a.trades>=0&&a.trips>=0);
  }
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

test('fixed-cycle benchmark reaches its loop from every random starting city',async()=>{
  const {fixedCycleRoads}=await import('../scripts/player-strategies.mjs');
  const world=createWorldGraph();
  const cycle=['rust_town','metal_hill','bottle_cap_canyon','dusty_oasis'];
  for(const origin of world.cities){
    let city=origin.id;
    const visited=new Set();
    while(!cycle.includes(city)){
      assert.ok(!visited.has(city));
      visited.add(city);
      const roads=world.roads.filter(r=>r.from===city||r.to===city);
      const next=fixedCycleRoads(world,city,roads)[0];
      assert.ok(next);
      city=next.from===city?next.to:next.from;
    }
    const next=fixedCycleRoads(world,city,world.roads.filter(r=>r.from===city||r.to===city));
    assert.equal(next.length,1);
    assert.equal(next[0].from===city?next[0].to:next[0].from,cycle[(cycle.indexOf(city)+1)%cycle.length]);
  }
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
    assert.ok(player.journal.some(e=>e.report?.kind==='patrol'&&e.report.routine&&e.report.change==='started'));
    for(let day=0;day<22;day++){
      const active=world.events.filter(e=>e.startsAt<=world.tick&&e.endsAt>world.tick);
      const patrols=active.filter(e=>e.kind==='patrol'),raids=active.filter(e=>e.kind==='bandits');
      assert.ok(patrols.length<=3);
      assert.ok(raids.length<=2);
      assert.equal(new Set([...patrols,...raids].map(activityKey)).size,patrols.length+raids.length);
      for(const patrol of patrols){
        const road=world.roads.find(r=>activityKey(r)===activityKey(patrol));
        assert.ok(road);
        assert.ok(sameFaction(world,road.from,road.to));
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

test('routine and post-raid patrols cannot operate across faction borders, but gangs can',async()=>{
  const graph=createWorldGraph();
  const {activePatrol,roadRisk}=await import('../src/lib/roadThreat.ts');
  const frontier=graph.roads[0];
  for(let seed=0;seed<40;seed++){
    const base={...graph,seed,tick:5,cityStates:{}};
    const war={...initialWar(base),nextBattleAt:100};
    const world={...base,war,events:[{kind:'bandits',id:'border-raid',from:frontier.from,to:frontier.to,startsAt:1,endsAt:6}]};
    assert.equal(sameFaction(world,frontier.from,frontier.to),false);
    const next=advanceWorld(world);
    assert.ok(next.events.filter(e=>e.kind==='patrol').every(e=>sameFaction(next,e.from,e.to)));
    assert.ok(!next.radioReports.some(e=>e.kind==='patrol'&&e.change==='started'&&activityKey(e)===activityKey(frontier)));
    const invalid={...world,events:[{kind:'patrol',id:'invalid',from:frontier.from,to:frontier.to,startsAt:1,endsAt:10}]};
    assert.equal(activePatrol(invalid,frontier),undefined);
    assert.equal(roadRisk(invalid,frontier),frontier.risk);
    const withdrawn=advanceWorld(invalid);
    assert.equal(withdrawn.events.find(e=>e.id==='invalid').endsAt,withdrawn.tick);
    assert.ok(withdrawn.radioReports.some(e=>e.id==='invalid:ended'&&e.day===withdrawn.tick));
  }
});

test('a real capture withdraws patrols from roads that become frontier roads on the same day',async()=>{
  const {newGame}=await import('../src/lib/playerRules.ts');
  let observed=false;
  for(let seed=0;seed<80&&!observed;seed++){
    const {world}=newGame(seed);
    const base={...world,tick:3,war:{...world.war,nextBattleAt:4},events:world.roads.filter(r=>sameFaction(world,r.from,r.to)).map(r=>({
      kind:'patrol',id:'fixture:'+activityKey(r),from:r.from,to:r.to,startsAt:1,endsAt:10,routine:true
    }))};
    const next=advanceWorld(base);
    if(!next.war.lastBattle?.captured)continue;
    const changed=base.events.filter(e=>!sameFaction(next,e.from,e.to));
    assert.ok(changed.length>0);
    for(const event of changed){
      assert.equal(next.events.find(e=>e.id===event.id).endsAt,next.tick);
      assert.ok(next.radioReports.some(r=>r.id===event.id+':ended'&&r.day===next.tick));
    }
    assert.ok(next.events.filter(e=>e.kind==='patrol'&&e.endsAt>next.tick).every(e=>sameFaction(next,e.from,e.to)));
    observed=true;
  }
  assert.ok(observed,'fixture must exercise an actual city capture');
});
