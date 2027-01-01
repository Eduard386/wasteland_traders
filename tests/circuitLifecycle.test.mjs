import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, journey, isBankrupt, settleFirmBarter} from '../src/lib/playerRules.ts';
import {GOOD_IDS, WAREHOUSE_CAPACITY} from '../src/lib/markets.ts';
import {travelFuelCost} from '../src/lib/travel.ts';

test('current store persists a settled trip and never charges again on reload',async()=>{
  const storage=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
  const {useGameStore,gamePhase,SAVE_KEY}=await import('../src/state/store.ts');
  const get=()=>useGameStore.getState();
  get().initializeGame(29);get().beginCampaign();
  const before=get();
  const road=before.world.roads.find(r=>r.from===before.player.cityId);
  const prior=before.world.roads.find(r=>r.to===before.player.cityId);
  assert.equal(get().startTravel(prior.from),false);
  assert.equal(get().startTravel(road.to),true);
  const committed=get();
  assert.ok(committed.world.tick>before.world.tick);
  assert.equal(committed.player.tank,before.player.tank-travelFuelCost(road,before.world,before.player));
  const saved=JSON.parse(storage.get(SAVE_KEY));
  assert.deepEqual(saved.state.trip,JSON.parse(JSON.stringify(committed.trip)));
  assert.equal(get().doTick(),false);
  assert.equal(get().nextBazaarOffer(),false);
  // Rehydrate from actual persisted JSON, with committed outcome unchanged.
  await useGameStore.persist.rehydrate();
  assert.deepEqual(get().player.inv,committed.player.inv);
  assert.equal(get().world.tick,committed.world.tick);
  if(get().trip.encounter){
    assert.equal(get().completeTravel(),false);
    get().pauseEncounter();assert.equal(gamePhase(get()),'encounter');
    get().dismissEncounter();
  }
  assert.equal(get().completeTravel(),true);
  assert.equal(get().completeTravel(),false);
  assert.equal(get().world.tick,committed.world.tick);
  assert.equal(gamePhase(get()),'planning');
  assert.equal(get().doTick(),true);
  assert.equal(get().world.tick,committed.world.tick+1);
});

test('physical market transaction cannot mint goods, overfill stock or accept negative quantities',()=>{
  for(let seed=0;seed<20;seed++){
    const {world,player}=newGame(seed);
    const city=world.cityStates[player.cityId];
    const give=GOOD_IDS.find(g=>(player.inv[g]??0)>0&&city.stock[g]<WAREHOUSE_CAPACITY);
    const take=GOOD_IDS.find(g=>g!==give&&g!=='water'&&city.stock[g]>0);
    assert.ok(give&&take);
    const next=settleFirmBarter(world,player,{[give]:1},{[take]:1});
    assert.ok(next);
    for(const g of GOOD_IDS){
      assert.equal((next.player.inv[g]??0)+next.world.cityStates[player.cityId].stock[g],(player.inv[g]??0)+city.stock[g]);
    }
    assert.equal(settleFirmBarter(world,player,{[give]:-1},{[take]:1}),null);
    assert.equal(settleFirmBarter(world,player,{[give]:1},{[take]:city.stock[take]+1}),null);
  }
});

test('a forward journey can complete five stages and returns to the starting pair',()=>{
  let {world,player}=newGame(19);
  const starting=world.cities.find(c=>c.id===player.cityId);
  const predecessor=world.roads.find(r=>r.to===starting.id);
  const pair=world.cities.find(c=>c.id===predecessor.from).neighbors;
  for(let step=0;step<5;step++){
    const road=world.roads.find(r=>r.from===player.cityId);
    // Test topology/travel independent of market strategy and random loss.
    player={...player,mods:{tank:true},tank:6,inv:{water:12,food:8,fuel:12,ammo:8,scrap:8,medicine:8}};
    const result=journey(world,player,road.to,true);
    assert.ok(result);
    assert.equal(result.player.cityId,road.to);
    assert.equal(isBankrupt(result.world,result.player),false);
    ({world,player}=result);
  }
  assert.ok(pair.includes(player.cityId));
});

test('overlapping patrols publish one route truth, not duplicate or premature clearance',async()=>{
  const {publishRadio}=await import('../src/lib/broadcasts.ts');
  const {localReports,estimatedRoadRisk}=await import('../src/lib/intelligence.ts');
  const {roadRisk}=await import('../src/lib/roadThreat.ts');
  const {world,player}=newGame(12);
  const road=world.roads.find(r=>r.from===player.cityId);
  const event=(id,endsAt)=>({id,kind:'patrol',from:road.from,to:road.to,startsAt:2,endsAt,routine:true});
  for(let seed=0;seed<40;seed++){
    const fixture={...world,seed,tick:5,radioReports:[],events:[event('ending',5),event('live',8),event('live-2',9)]};
    const next=publishRadio(fixture);
    const reports=localReports(next,player.cityId).filter(r=>r.kind==='patrol');
    assert.ok(reports.length>=1&&reports.length<=2);
    assert.ok(reports.some(r=>r.change==='started'));
    if(reports.length===1)assert.equal(estimatedRoadRisk({...player,reports},road),roadRisk(next,road));
    else assert.equal(estimatedRoadRisk({...player,reports},road),road.risk);
    assert.deepEqual(publishRadio(next).radioReports,next.radioReports);
  }
});

test('conflict in a patrol report cannot override a separate confirmed gang report',async()=>{
  const {estimatedRoadRisk}=await import('../src/lib/intelligence.ts');
  const {raisedRaidRisk}=await import('../src/lib/roadThreat.ts');
  const {world,player}=newGame(22);
  const road=world.roads.find(r=>r.from===player.cityId);
  const report=(kind,change,id)=>({id,kind,change,from:road.from,to:road.to,day:4,availableAt:4});
  const reports=[report('patrol','started','a'),report('patrol','ended','b'),report('bandits','started','c')];
  assert.equal(estimatedRoadRisk({...player,reports},road),raisedRaidRisk(road.risk));
  assert.equal(estimatedRoadRisk({...player,reports:[...reports,report('bandits','ended','d')]},road),road.risk);
});

test('escort price scales for large cargo without increasing the small-load rate',async()=>{
  const {guardCost}=await import('../src/lib/values.ts');
  const {quoteGuards}=await import('../src/lib/travel.ts');
  assert.equal(guardCost(16,2,.2,true),guardCost(16,2,.2));
  assert.ok(guardCost(180,2,.2,true)>guardCost(180,2,.2));
  const {world,player}=newGame(32);
  const road=world.roads.find(r=>r.from===player.cityId);
  const loaded={...player,mods:{tank:true},tank:6,inv:{water:4,fuel:road.length,medicine:16,ammo:12,scrap:12,food:12}};
  const quote=quoteGuards(world,loaded,road.to);
  assert.ok(quote);
  assert.equal(quote.items.fuel??0,0);
  const result=journey(world,loaded,road.to,true);
  assert.ok(result);
  assert.deepEqual(result.guardPayment,quote.items);
  assert.equal(result.stolenItems&&Object.keys(result.stolenItems).length,0);
});

test('faction procurement has distinct priorities, without exclusive goods, stock or entry',async()=>{
  const {CIRCUIT_REQUEST_PREFERENCES}=await import('../src/lib/contracts.ts');
  const {availableContracts}=await import('../src/lib/contracts.ts');
  const counts={north:[0,0],south:[0,0]};
  const observed={north:new Set(),south:new Set()};
  for(let seed=0;seed<60;seed++){
    const {world,player}=newGame(seed);
    for(const offer of world.war.offers){
      if(offer.civic)continue;
      const {faction,good,cityId}=offer;
      observed[faction].add(good);
      counts[faction][0]++;
      counts[faction][1]+=Number(CIRCUIT_REQUEST_PREFERENCES[faction].includes(good));
      const stock=world.cityStates[cityId].stock;
      assert.ok(stock[offer.rewardGood]>=offer.rewardQuantity+4);
      assert.ok(stock[good]+offer.quantity<=WAREHOUSE_CAPACITY);
      assert.deepEqual(availableContracts(world,{...player,cityId,reputation:{north:-100,south:-100}}),availableContracts(world,{...player,cityId}));
    }
  }
  for(const faction of ['north','south']){
    assert.equal(observed[faction].size,6);
    assert.ok(counts[faction][1]/counts[faction][0]>.60,JSON.stringify(counts));
  }
});

test('market news uses the current commodity name without redundant Supplies of Supplies',async()=>{
  const {marketReportDetail}=await import('../src/lib/newsText.ts');
  const {world}=newGame(2);
  for(const condition of ['scarce','abundant','adequate'])for(const previous of ['scarce','abundant']){
    const text=marketReportDetail(world,{kind:'market',cityId:world.cities[0].id,good:'water',day:2,condition,previous});
    assert.match(text,/Supplies/);
    assert.doesNotMatch(text,/Supplies of Supplies|Supplies supplies/i);
  }
});

test('old v25 save fields are stripped without resetting live inventory, contract escrow, influence or a committed trip',async()=>{
  const {cleanCircuitWorld,cleanCircuitPlayer,cleanCircuitTrip}=await import('../src/lib/saveCleanup.ts');
  const {world,player}=newGame(42);
  const retired={...world,war:{...world.war,captures:[],nextAttack:'north',nextBattleAt:99,winner:'south'},warSupplyTags:{},roadOrders:[],factionExpenses:[],warSupport:{}};
  const saved=JSON.parse(JSON.stringify(retired));
  const cleaned=cleanCircuitWorld(saved);
  assert.deepEqual(cleaned.war,world.war);
  assert.deepEqual(cleaned.cityStates,world.cityStates);
  assert.deepEqual(cleaned.caravans,world.caravans);
  assert.ok(!('warSupplyTags' in cleaned)&&!('roadOrders' in cleaned)&&!('factionExpenses' in cleaned));
  const cleanedPlayer=cleanCircuitPlayer({...player,roadOrderReceipts:['obsolete']});
  assert.deepEqual(cleanedPlayer.inv,player.inv);
  assert.deepEqual(cleanedPlayer.contracts,player.contracts);
  assert.deepEqual(cleanedPlayer.legacy,player.legacy);
  const trip={from:player.cityId,to:world.roads.find(r=>r.from===player.cityId).to,departedAt:0,duration:2,departureWorld:saved,departureInventory:player.inv,departureReports:player.reports};
  const restored=cleanCircuitTrip(trip);
  assert.equal(restored.to,trip.to);
  assert.deepEqual(restored.departureInventory,trip.departureInventory);
  assert.deepEqual(restored.departureWorld.war,world.war);
});
