import {expandedSettlement} from '../src/lib/settlementSetting.ts';
import {localFactionCulture} from '../src/lib/factionCulture.ts';
import {pilotNote,tideDispatchNotice} from '../src/lib/pilotWorld.ts';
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
const { useGameStore, gamePhase, SAVE_KEY } = await import('../src/state/store.ts');
const { unreadReports } = await import('../src/lib/intelligence.ts');
const { withStock, quoteItem, WAREHOUSE_CAPACITY } = await import('../src/lib/markets.ts');
const startGame = seed => {
  useGameStore.getState().initializeGame(seed);
  useGameStore.getState().beginCampaign();
};

test('a trip is saved before animation and callbacks cannot advance time again', async () => {
  const store = useGameStore;
  startGame(123);
  const initial = store.getState();
  store.setState({ world: { ...initial.world, events: [], roads: initial.world.roads.map(r => ({ ...r, risk: 1 })) },
    player: { ...initial.player, inv: { water: 3, food: 2, ammo: 8, fuel:2 } }, escortOpen: false });
  assert.equal(store.getState().startTravel('bottle_cap_canyon'), true);
  const resolved = store.getState();
  assert.equal(resolved.world.tick, 2);
  assert.deepEqual(resolved.notebookArrivals, initial.notebookArrivals);
  assert.equal(resolved.daylight,initial.daylight);
  assert.equal(resolved.player.cityId, 'bottle_cap_canyon');
  assert.equal(gamePhase(resolved), 'travelling');
  assert.deepEqual([resolved.trip.from,resolved.trip.to,resolved.trip.departedAt,resolved.trip.duration],
    ['rust_town','bottle_cap_canyon',0,2]);
  assert.equal(resolved.trip.departureWorld.tick,0);
  assert.deepEqual(resolved.trip.departureInventory,{water:3,food:2,ammo:8,fuel:2});
  store.getState().setEscortOpen(false);
  assert.equal(gamePhase(store.getState()), 'travelling');
  assert.equal(store.getState().executeTrade({ammo:1},{food:1}),false);
  assert.equal(resolved.trip.encounter.phase,'approaching');
  assert.equal(resolved.trip.encounter.guarded,false);
  assert.ok(Object.keys(resolved.trip.encounter.stolenItems).length);
  assert.equal(resolved.player.journal.at(-1).kind, 'travel');
  assert.match(resolved.player.journal.at(-1).detail, /Ambushed/);
  assert.equal(store.getState().startTravel('salt_flats'), false);
  const saved = JSON.parse(memory.get(SAVE_KEY)).state;
  assert.deepEqual(saved.player, resolved.player);
  assert.equal(saved.world.tick, 2);
  assert.ok(saved.trip);
  assert.equal(Object.hasOwn(saved,'currentScreen'),false);
  assert.deepEqual(saved.trip, resolved.trip);
  await store.persist.rehydrate();
  assert.equal(gamePhase(store.getState()), 'travelling');
  assert.deepEqual(store.getState().player, resolved.player);
  assert.deepEqual(store.getState().trip,resolved.trip);
  store.getState().completeTravel();
  assert.equal(gamePhase(store.getState()), 'travelling');
  assert.equal(store.getState().trip.encounter.phase,'approaching');
  store.getState().pauseEncounter();
  store.getState().pauseEncounter();
  assert.equal(store.getState().trip.encounter.phase,'paused');
  await store.persist.rehydrate();
  assert.equal(store.getState().trip.encounter.phase,'paused');
  assert.deepEqual(store.getState().player,resolved.player);
  store.getState().completeTravel();
  assert.equal(gamePhase(store.getState()), 'encounter');
  store.getState().dismissEncounter();
  store.getState().dismissEncounter();
  assert.equal(store.getState().trip.encounter.phase,'resolved');
  await store.persist.rehydrate();
  assert.equal(store.getState().trip.encounter.phase,'resolved');
  store.getState().completeTravel();
  assert.equal(store.getState().world.tick, 2);
  assert.ok(store.getState().notebookArrivals[2] >= initial.notebookArrivals[0]);
  const arrivalLight=store.getState().daylight;
  assert.notEqual(arrivalLight,initial.daylight);
  store.getState().completeTravel();
  await store.persist.rehydrate();
  assert.equal(store.getState().daylight,arrivalLight);
  const arrived = store.getState().player;
  assert.deepEqual(arrived.inv, resolved.player.inv);
  assert.deepEqual(arrived.cityId, resolved.player.cityId);
  // Receipt assigns the day's display-order metadata without changing
  // earlier pages or the chronology of the journal itself.
  assert.deepEqual(arrived.journal.slice(0, resolved.player.journal.length).map(({notebookOrder,...e})=>e),resolved.player.journal.map(({notebookOrder,...e})=>e));
  const received = arrived.journal.slice(resolved.player.journal.length);
  assert.ok(received.length > 0);
  assert.ok(received.every(e => (e.delivery||e.report&&e.report.day <= 2||e.kind==='memory'&&[expandedSettlement('bottle_cap_canyon')?.observation,tideDispatchNotice(resolved.world,'bottle_cap_canyon')?.detail,localFactionCulture(resolved.world,'bottle_cap_canyon')?.observation].includes(e.detail)) && e.day === 2 && e.cityId === 'bottle_cap_canyon'));
  assert.ok(received.filter(e=>e.report&&e.report.day<e.day).every(e=>['drought','epidemic','fire','breakdown','harvest','patrol','bandits','region','washout','capture'].includes(e.report.kind)));
  assert.equal(new Set(arrived.reports.map(r => r.id)).size, arrived.reports.length);
  assert.equal(gamePhase(store.getState()), 'planning');
  assert.equal(unreadReports(resolved.world, arrived).length,0);
});

test('equal-value barter works; invalid offers cannot alter inventory', () => {
  const store = useGameStore;
  startGame(123);
  const { world, player } = store.getState();
  store.setState({
    player: { ...player, inv: { ammo: 4, food: 1 } },
    world: { ...world, cityStates: { ...world.cityStates, [player.cityId]: { cityId: player.cityId, stock: {water:6,food:6,fuel:8,ammo:6,scrap:6,medicine:6}, updatedAtTick: 0 } } }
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
  assert.deepEqual(store.getState().player.journal,before.journal);
});

test('barter uses finite stock, warehouse capacity, and immediately reprices while conserving goods', () => {
  const store = useGameStore;
  startGame(123);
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

test('radio is automatic at town entry and after waiting, localized, idempotent and persisted', async () => {
  const store = useGameStore;
  startGame(123);
  const started = store.getState();
  assert.equal(started.player.journal[0].kind, 'start');
  assert.ok(started.player.reports.length > 0);
  assert.equal(started.player.journal.filter(e=>!e.delivery&&e.kind!=='memory').length, started.player.reports.filter(r=>r.kind!=='market' || r.cityId!==started.player.cityId).length + 1);
  assert.ok(started.player.journal.slice(1).every(e => (e.report||e.delivery||e.kind==='memory'&&(e.immediate||[pilotNote(started.world,started.player.cityId)?.detail,tideDispatchNotice(started.world,started.player.cityId)?.detail,expandedSettlement(started.player.cityId)?.observation,localFactionCulture(started.world,started.player.cityId)?.observation].includes(e.detail))) && e.cityId === started.player.cityId && e.day === 0));
  assert.equal(unreadReports(started.world, started.player).length, 0);
  const report = { id: 'later', day: 0, availableAt: 1, kind: 'drought', change: 'started', cityId: started.player.cityId };
  const remoteCity = started.world.cities.find(c => c.id !== started.player.cityId && !c.neighbors.includes(started.player.cityId));
  const remote={...report,id:'remote',cityId:remoteCity.id};
  store.setState({world: {...started.world, radioReports: [...started.world.radioReports,report,remote]}});
  store.getState().setEscortOpen(true);
  assert.equal(store.getState().doTick(),false);
  assert.equal(store.getState().world.tick,0);
  store.getState().setEscortOpen(false);
  assert.equal(store.getState().player.reports.some(r=>r.id===report.id),false);
  assert.equal(store.getState().doTick(), true);
  const received=store.getState();
  assert.equal(received.world.tick,1);
  assert.ok(received.player.journal.some(e=>e.kind==='wait' && e.day===1));
  assert.ok(received.player.reports.some(r=>r.id===report.id));
  assert.ok(!received.player.reports.some(r=>r.id===remote.id));
  const note=received.player.journal.find(e=>e.report?.id===report.id);
  assert.equal(note,undefined);
  assert.ok(received.player.journal.filter(e=>e.kind==='radio' && e.day===1).every(e=>e.report.day===1||e.localObservation===true));
  assert.equal(unreadReports(received.world,received.player).length,0);
  store.getState().setEscortOpen(true);
  store.getState().setEscortOpen(false);
  assert.equal(store.getState().player,received.player);
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().player, received.player);
  startGame(321);
  const reset=store.getState().player;
  assert.ok(reset.reports.every(r=>r.id!==report.id));
  assert.equal(reset.journal[0].kind,'start');
  assert.equal(reset.journal.filter(e=>!e.delivery&&e.kind!=='memory').length,reset.reports.filter(r=>r.kind!=='market' || r.cityId!==reset.cityId).length+1);
});

test('a washed-out journey costs time and supplies, returns home and survives reload', async () => {
  const store=useGameStore;
  startGame(123);
  const {world,player}=store.getState();
  const road=world.roads.find(r=>r.from===player.cityId);
  const events=[{kind:'washout',id:'test',from:road.from,to:road.to,startsAt:0,endsAt:1}];
  store.setState({world:{...world,events,roads:world.roads.map(r=>({...r,risk:0}))},player:{...player,inv:{food:6,water:2,fuel:road.length},reports:[]},escortOpen:false});
  assert.equal(store.getState().startTravel(road.to),true);
  const after=store.getState();
  assert.equal(after.world.tick,road.length);
  assert.deepEqual(after.player.inv,{food:6,water:2-Math.floor(road.length/3)});
  assert.equal(after.player.cityId,player.cityId);
  assert.equal(gamePhase(after), 'travelling');
  assert.equal(after.trip.blockedOn,0);
  assert.equal(after.trip.to,road.to);
  assert.equal(after.player.reports.at(-1).source,'inspection');
  assert.equal(after.player.reports.at(-1).change,'started');
  assert.match(after.player.journal.at(-1).detail,/washed out.*Returned/);
  assert.equal(store.getState().startTravel(road.to),false);
  await store.persist.rehydrate();
  assert.equal(store.getState().world.tick,road.length);
  assert.equal(store.getState().player.cityId,player.cityId);
  store.getState().completeTravel();
  store.getState().completeTravel();
  assert.equal(store.getState().world.tick,road.length);
  assert.equal(gamePhase(store.getState()), 'planning');
});

test('manual map notes persist, add independently, erase, age and reset without altering world or player', async () => {
  const { roadKey } = await import('../src/lib/mapNotes.ts');
  const store = useGameStore;
  startGame(444);
  const before = store.getState();
  const [a, b] = before.world.roads.map(roadKey);
  store.getState().placeNote('rangers', a);
  assert.deepEqual(store.getState().mapNotes, [{ roadId: a, kind: 'rangers', markedAt: 0 }]);
  store.getState().placeNote('rangers', 'nonexistent');
  store.getState().placeNote('bogus', b);
  assert.equal(store.getState().mapNotes.length, 1);
  assert.equal(store.getState().world, before.world);
  assert.equal(store.getState().player, before.player);
  store.getState().placeNote('caravan', a);
  store.getState().placeNote('bandits', b);
  store.getState().placeNote('rangers', b);
  assert.ok(store.getState().mapNotes.some(n => n.kind === 'rangers' && n.roadId === b));
  assert.ok(store.getState().mapNotes.some(n => n.kind === 'rangers' && n.roadId === a));
  store.getState().removeNote('rangers', a);
  assert.ok(!store.getState().mapNotes.some(n => n.kind === 'rangers' && n.roadId === a));
  const saved = JSON.parse(memory.get(SAVE_KEY)).state;
  assert.deepEqual(saved.mapNotes, store.getState().mapNotes);
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().mapNotes, saved.mapNotes);
  assert.equal(store.getState().doTick(), true);
  assert.equal(store.getState().mapNotes.find(n => n.kind === 'rangers' && n.roadId === b).markedAt, 0);
  store.getState().placeNote('rangers', a);
  assert.equal(store.getState().mapNotes.find(n => n.kind === 'rangers' && n.roadId === a).markedAt, 1);
  store.getState().removeNote('bandits', b);
  assert.ok(!store.getState().mapNotes.some(n => n.kind === 'bandits'));
  const marked = store.getState().mapNotes;
  const state = store.getState();
  const road = state.world.roads.find(r => r.from === state.player.cityId || r.to === state.player.cityId);
  const dest = road.from === state.player.cityId ? road.to : road.from;
  store.setState({ world: {...state.world, events: [], roads: state.world.roads.map(r => ({...r,risk:0}))},
    player: {...state.player, inv: {food: 20, ammo: 5,fuel:5}} });
  assert.equal(gamePhase(store.getState()), 'planning');
  assert.equal(store.getState().startTravel(dest), true);
  assert.deepEqual(store.getState().mapNotes, marked);
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().mapNotes, marked);
  store.getState().completeTravel();
  assert.equal(gamePhase(store.getState()), 'planning');
  assert.equal(store.getState().player.cityId, dest);
  startGame(445);
  assert.deepEqual(store.getState().mapNotes, []);
});

test('regional pencil circles persist independently, erase, and reset',async()=>{
  const store=useGameStore;startGame(512);
  const before=store.getState();
  before.toggleRegionNote('flint','dust-storm');
  store.getState().toggleRegionNote('salt','dust-storm');
  assert.equal(store.getState().world,before.world);
  assert.equal(store.getState().player,before.player);
  const marks=store.getState().regionNotes;
  assert.equal(marks.length,2);
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().regionNotes,marks);
  store.getState().toggleRegionNote('flint','dust-storm');
  assert.deepEqual(store.getState().regionNotes,[{region:'salt',effect:'dust-storm'}]);
  startGame(513);
  assert.deepEqual(store.getState().regionNotes,[]);
});

test('return and guarded encounter phases persist without rerolling or double payment', async () => {
  const { resolveTrip } = await import('../src/lib/travel.ts');
  const store=useGameStore;
  for (const guarded of [false,true]) {
    let fixture;
    for (let seed=0;seed<512;seed++) {
      startGame(seed);
      const {world,player}=store.getState();
      if(player.cityId!=='rust_town') continue;
      const dangerous={...world,events:[],roads:world.roads.map(r=>({...r,risk:1}))};
      const ready={...player,inv:{food:10,ammo:7,scrap:5,fuel:4}};
      const result=resolveTrip(dangerous,ready,'metal_hill',guarded);
      if(result?.ambushed && (guarded || result.returnedAfterAmbush)){
        fixture={world:dangerous,player:ready,result};break;
      }
    }
    assert.ok(fixture);
    store.setState({world:fixture.world,player:fixture.player,escortOpen:guarded});
    assert.equal(store.getState().startTravel('metal_hill',guarded),true);
    const saved=store.getState();
    assert.equal(saved.trip.encounter.guarded,guarded);
    assert.equal(saved.trip.encounter.returned,!guarded);
    assert.equal(saved.player.cityId,guarded?'metal_hill':'rust_town');
    assert.deepEqual(saved.player.inv,fixture.result.player.inv);
    if(guarded) {
      assert.deepEqual(saved.trip.encounter.stolenItems,{});
      assert.match(saved.player.journal.at(-1).detail,/guards repelled.*No goods stolen/);
    } else {
      assert.ok(Object.keys(saved.trip.encounter.stolenItems).length);
      assert.match(saved.player.journal.at(-1).detail,/Ambushed by The .*; lost.*Returned to Vardesh/);
    }
    store.getState().pauseEncounter();
    await store.persist.rehydrate();
    assert.equal(store.getState().trip.encounter.phase,'paused');
    store.getState().dismissEncounter();
    await store.persist.rehydrate();
    assert.equal(store.getState().trip.encounter.phase,'resolved');
    store.getState().completeTravel();
    store.getState().completeTravel();
    const after=store.getState();
    assert.equal(gamePhase(after), 'planning');
    assert.equal(after.player.cityId,saved.player.cityId);
    assert.equal(after.world.tick,saved.world.tick);
    assert.deepEqual(after.player.inv,saved.player.inv);
  }
});

test('new games start in all twelve settlements; the selected start and its journal survive reload', async () => {
  const {newGame} = await import('../src/lib/playerRules.ts');
  const counts = new Map();
  for(let seed=0;seed<256;seed++) {
    const {world,player} = newGame(seed);
    counts.set(player.cityId, (counts.get(player.cityId)??0)+1);
    assert.ok(world.cities.some(city=>city.id===player.cityId));
    assert.ok(world.cityStates[player.cityId]);
    assert.equal(player.journal[0].kind,'start');
    assert.equal(player.journal[0].cityId,player.cityId);
    assert.ok(player.journal.every(entry=>entry.cityId===player.cityId));
    assert.equal(player.inv.water,2);
    assert.equal(player.inv.food,2)
    assert.equal(player.inv.fuel,5);;
  }
  assert.equal(counts.size,12);
  assert.ok([...counts.values()].every(count=>count>=8&&count<=38),JSON.stringify([...counts]));
  assert.deepEqual(newGame(42),newGame(42));
  const store=useGameStore;
  startGame(0);
  assert.notEqual(store.getState().player.cityId,'rust_town');
  const state=store.getState();
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().player,state.player);
  assert.equal(store.getState().world.seed,state.world.seed);
});

test('a bankrupt saved game remains bankrupt on reload and New Game resets its run',async()=>{
  const store=useGameStore;
  startGame(0);
  const {world,player}=store.getState();
  store.setState({world:{...world,tick:9},player:{...player,inv:{},survival:{days:{water:5,food:0},notices:[],cause:'thirst'}}});
  assert.equal(gamePhase(store.getState()),'bankrupt');
  await store.persist.rehydrate();
  assert.equal(gamePhase(store.getState()),'bankrupt');
  assert.equal(store.getState().world.tick,9);
  startGame(1);
  const after=store.getState();
  assert.equal(gamePhase(after),'planning');
  assert.equal(after.world.tick,0);
  assert.notEqual(after.player.cityId,player.cityId);
  assert.equal(after.player.journal[0].kind,'start');
  assert.equal(after.player.journal[0].cityId,after.player.cityId);
  assert.equal(after.trip,null);
  assert.deepEqual(after.mapNotes,[]);
});

test('old schema is not loaded; current save stores world, player, trip, personal notes and notebook arrival times',async()=>{
  const store=useGameStore;
  store.persist.clearStorage();
  memory.set('wasteland-traders-save',JSON.stringify({state:{world:{tick:999}}}));
  startGame(19);
  const saved=JSON.parse(memory.get(SAVE_KEY)).state;
  assert.deepEqual(Object.keys(saved).sort(),['bazaarOffers','bazaarQuiet','bazaarRequested','bazaarSequence','daylight','introPending','mapNotes','notebookArrivals','notesPausedAt','player','regionNotes','trip','world']);
  await store.persist.rehydrate();
  assert.equal(store.getState().world.tick,0);
  assert.equal(store.getState().world.seed,19);
});

test('notebook clocks begin on rest or arrival and survive reload without resetting', async () => {
  const store=useGameStore;
  startGame(123);
  const opened=store.getState().notebookArrivals[0];
  const beforeLight=store.getState().daylight;
  assert.ok(opened>0);
  assert.equal(store.getState().doTick(),true);
  assert.equal(store.getState().daylight,beforeLight);
  const days=store.getState().notebookArrivals;
  assert.equal(days[0],opened);
  assert.ok(days[1]>=opened);
  await store.persist.rehydrate();
  assert.deepEqual(store.getState().notebookArrivals,days);
  startGame(123);
  assert.deepEqual(Object.keys(store.getState().notebookArrivals),['0']);
});

test('the new-campaign briefing blocks play, survives reload, and starts the reception clock only when accepted',async()=>{
  const store=useGameStore;
  store.getState().initializeGame(123);
  const initial=store.getState();
  assert.equal(gamePhase(initial),'briefing');
  assert.deepEqual(initial.notebookArrivals,{});
  assert.equal(initial.doTick(),false);
  assert.equal(initial.startTravel('metal_hill'),false);
  assert.equal(initial.executeTrade({ammo:1},{food:1}),false);
  initial.placeNote('rangers', 'metal_hill:rust_town');
  assert.deepEqual(store.getState().mapNotes,[]);
  await store.persist.rehydrate();
  assert.equal(gamePhase(store.getState()),'briefing');
  const before=Date.now();
  store.getState().beginCampaign();
  const began=store.getState();
  assert.equal(gamePhase(began),'planning');
  assert.ok(began.notebookArrivals[0]>=before);
  assert.deepEqual(began.world,initial.world);
  assert.deepEqual(began.player,initial.player);
  store.getState().beginCampaign();
  await store.persist.rehydrate();
  assert.equal(gamePhase(store.getState()),'planning');
  assert.deepEqual(store.getState().notebookArrivals,began.notebookArrivals);
  store.getState().initializeGame(321);
  assert.equal(gamePhase(store.getState()),'briefing');
  assert.deepEqual(store.getState().notebookArrivals,{});
});

test('accepted Drelan order stays checked across real store travel, reload and payment', async () => {
  const store=useGameStore;
  const {receiveNotebook}=await import('../src/lib/notebookReception.ts');
  const {notebookPages,notebookItems}=await import('../src/lib/notebook.ts');
  const {notebookTimeline,revealedNotes}=await import('../src/lib/notebookTimeline.ts');
  const {journey}=await import('../src/lib/playerRules.ts');
  const {acceptContract}=await import('../src/lib/contracts.ts');
  const {factionOf}=await import('../src/lib/war.ts');
  const from='rust_town',to='metal_hill';
  let fixture;
  for(let seed=1;seed<100;seed++){
    startGame(seed);
    const state=store.getState();
    const offer={id:'mill-creek-food',cityId:to,faction:factionOf(state.world,to),good:'food',quantity:5,rewardGood:'ammo',rewardQuantity:6,offeredAt:0,expiresAt:4,strategic:false};
    const world={...state.world,events:[],roads:state.world.roads.map(r=>({...r,risk:0})),war:{...state.world.war,offers:[offer]},
      cityStates:{...state.world.cityStates,[to]:{...state.world.cityStates[to],stock:{...state.world.cityStates[to].stock,food:2,ammo:20}}}};
    const player=receiveNotebook(world,{...state.player,cityId:from,inv:{food:9,water:5,fuel:5},journal:[],contracts:[],reputation:{north:0,south:0}});
    const accepted=acceptContract(world,player,offer.id);
    if(!accepted)continue;
    const result=journey(accepted.world,accepted.player,to);
    if(result&&!result.ambushed&&!result.blockedOn&&!result.denied&&result.player.cityId===to&&result.player.contracts?.some(c=>c.id===offer.id)){
      fixture={world,player,offer};break;
    }
  }
  assert.ok(fixture);
  const {world,player,offer}=fixture;
  store.setState({world,player,trip:null,escortOpen:false,introPending:false});
  assert.equal(store.getState().acceptOrder(offer.id),true);
  assert.equal(store.getState().acceptOrder(offer.id),false);
  const accepted=store.getState();
  assert.equal(accepted.player.journal.find(e=>e.delivery?.offer.id===offer.id).delivery.acceptedAt,0);
  await store.persist.rehydrate();
  assert.equal(store.getState().player.contracts[0].id,offer.id);
  assert.equal(store.getState().startTravel(to),true);
  assert.equal(store.getState().player.cityId,to);
  await store.persist.rehydrate();
  assert.equal(store.getState().completeTravel(),true);
  assert.equal(store.getState().completeTravel(),false);
  const arrived=store.getState();
  const page=notebookPages(arrived.world,arrived.player)[0];
  const visible=revealedNotes(notebookTimeline(notebookItems(arrived.world,page.entries,page.cityId),arrived.notebookArrivals[page.day]),arrived.notebookArrivals[page.day]);
  const request=visible.find(item=>item.key==='delivery:'+offer.id);
  assert.equal(request.delivery.acceptedAt,0);
  assert.equal(request.prewritten,true);
  assert.equal(store.getState().deliverOrder(offer.id),true);
  assert.equal(store.getState().deliverOrder(offer.id),false);
  const delivered=store.getState();
  assert.equal(delivered.player.journal.find(e=>e.day===delivered.world.tick&&e.delivery?.offer.id===offer.id).delivery.resolution.kind,'delivered');
  assert.equal(delivered.player.inv.ammo,offer.rewardQuantity);
});

test('real conquests are committed, globally reported once, and survive a reload; recapture does not rewrite history',async()=>{
  const {factionOf,canEnter,captureSentence}=await import('../src/lib/war.ts');
  const {RADIO_WAR_BANK}=await import('../src/lib/radioWarBank.ts');
  const {notebookPages,notebookItems}=await import('../src/lib/notebook.ts');
  const {radioVoiceParts}=await import('../src/lib/radioVoice.ts');
  startGame(3);
  const store=useGameStore;
  const initial=store.getState();
  store.setState({player:{...initial.player,inv:{water:30,food:30}}});
  const captures=[];
  for(let day=1;day<=10;day++){
    const before=store.getState().world;
    assert.equal(store.getState().doTick(),true);
    const after=store.getState();
    for(const capture of after.world.war.captures.slice(before.war.captures.length)){
      assert.equal(factionOf(before,capture.cityId),capture.from);
      assert.equal(factionOf(after.world,capture.cityId),capture.to);
      const reportId=`capture:${capture.day}:${capture.cityId}`;
      const journal=after.player.journal.filter(e=>e.report?.id===reportId);
      assert.equal(journal.length,1);
      assert.equal(journal[0].report.faction,capture.to);
      const page=notebookPages(after.world,after.player).find(p=>p.day===capture.day);
      const item=notebookItems(after.world,page.entries).find(i=>i.key===`report:${reportId}`);
      const name=after.world.cities.find(c=>c.id===capture.cityId).name;
      const sentence=captureSentence(capture.to,name);
      assert.equal(item.text,`Report from Day ${capture.day+1}: ${sentence}`);
      const recorded=RADIO_WAR_BANK[sentence]?sentence:undefined;
      assert.equal(item.kind,recorded?'radio':'text');
      assert.equal(radioVoiceParts(item.text).at(-1),recorded);
      assert.equal(canEnter(after.world,{...after.player,reputation:{[capture.to]:-30}},capture.cityId),false);
      captures.push({capture,reportId,sentence,recorded});
    }
    await store.persist.rehydrate();
    assert.deepEqual(store.getState().world.war.owners,after.world.war.owners);
  }
  const {world,player}=store.getState();
  const recapture=captures.find(({capture},i)=>captures.slice(i+1).some(c=>c.capture.cityId===capture.cityId));
  assert.ok(recapture);
  assert.notEqual(factionOf(world,recapture.capture.cityId),recapture.capture.to);
  assert.equal(player.journal.filter(e=>e.report?.id===recapture.reportId).length,1);
  const historicalPage=notebookPages(world,player).find(p=>p.day===recapture.capture.day);
  const historical=notebookItems(world,historicalPage.entries).find(i=>i.key===`report:${recapture.reportId}`);
  assert.equal(radioVoiceParts(historical.text).at(-1),recapture.recorded);
  assert.match(historical.text,/^Report from Day /);
});

test('capture during a multi-day journey updates the actual owner and current map on arrival, with an archived dated report',async()=>{
  const {deskView}=await import('../src/lib/tripPresentation.ts');
  const {factionOf}=await import('../src/lib/war.ts');
  const {notebookPages,notebookItems}=await import('../src/lib/notebook.ts');
  startGame(3);
  const store=useGameStore;
  store.setState({player:{...store.getState().player,inv:{food:30,water:30,fuel:5}}});
  for(let day=0;day<3;day++)assert.equal(store.getState().doTick(),true);
  const before=store.getState();
  assert.equal(before.player.cityId,'iron_wells');
  assert.equal(factionOf(before.world,'iron_wells'),'south');
  // Freeze presentation on departure but commit the actual simulation once.
  assert.ok(store.getState().startTravel('ash_depot'));
  let journey=store.getState();
  assert.ok(journey.world.war.captures.some(c=>c.cityId==='iron_wells'&&c.to==='north'));
  assert.equal(factionOf(journey.world,'iron_wells'),'north');
  assert.equal(factionOf(deskView(journey.world,journey.player,journey.trip).world,'iron_wells'),'south');
  await store.persist.rehydrate();
  journey=store.getState();
  if(journey.trip.encounter){store.getState().pauseEncounter();store.getState().dismissEncounter();}
  assert.equal(store.getState().completeTravel(),true);
  const arrived=store.getState();
  assert.equal(arrived.trip,null);
  assert.equal(factionOf(deskView(arrived.world,arrived.player,arrived.trip).world,'iron_wells'),'north');
  const pages=notebookPages(arrived.world,arrived.player);
  assert.ok(pages[0].entries.every(e=>e.report?.kind!=='capture'||e.report.day===arrived.world.tick));
  const historic=pages.find(p=>p.day===4);
  assert.ok(notebookItems(arrived.world,historic.entries).some(i=>i.text==='Report from Day 5: House Vareth has taken Sarnuk.'));
});

test('road-service confirmation is persisted, cannot repeat after reload, and settles on one tick', async () => {
  const store=useGameStore;
  store.getState().initializeGame(123);
  const initial=store.getState();
  const road=initial.world.roads.find(r=>r.from==='rust_town'&&r.to==='metal_hill');
  store.setState({player:{...initial.player,cityId:road.from,inv:{ammo:5,fuel:5,food:5,water:6,scrap:4}}});
  assert.equal(store.getState().fundRoadService('patrol',road.from,road.to),false);
  store.getState().beginCampaign();
  assert.equal(store.getState().fundRoadService('patrol',road.from,road.to),true);
  assert.equal(store.getState().player.inv.ammo,3);
  const paid=JSON.parse(memory.get(SAVE_KEY)).state;
  assert.equal(paid.world.roadOrders[0].status,'pending');
  await store.persist.rehydrate();
  assert.equal(store.getState().fundRoadService('patrol',road.to,road.from),false);
  assert.equal(store.getState().player.inv.ammo,3);
  assert.equal(store.getState().doTick(),true);
  assert.equal(store.getState().player.roadOrderReceipts.length,1);
  assert.equal(store.getState().world.tick,initial.world.tick+1);
  await store.persist.rehydrate();
  assert.equal(store.getState().player.roadOrderReceipts.length,1);
});

test('hostile cities and all their incident roads reject selection, marking, erasure and paid services at the store boundary',()=>{
  const store=useGameStore;
  startGame(123);
  const initial=store.getState();
  const local='rust_town',friend='metal_hill',foe='iron_wells';
  store.setState({player:{...initial.player,cityId:local,reputation:{north:0,south:0},inv:{ammo:8,fuel:8,food:8,water:8,scrap:8}},mapNotes:[]});
  const lockedRoad=[local,foe].sort().join(':');
  const freeRoad=[local,friend].sort().join(':');
  store.getState().placeNote('bandits',lockedRoad);
  store.setState({player:{...store.getState().player,reputation:{north:0,south:-30}}});
  store.getState().setSelectedCity(foe);
  assert.equal(store.getState().selectedCityId,null);
  store.getState().placeNote('rangers',lockedRoad);
  store.getState().removeNote('bandits',lockedRoad);
  assert.equal(store.getState().mapNotes.length,1);
  assert.equal(store.getState().fundRoadService('blockade',local,foe),false);
  assert.equal(store.getState().startTravel(foe),false);
  store.getState().placeNote('rangers',freeRoad);
  store.getState().setSelectedCity(friend);
  assert.equal(store.getState().mapNotes.length,2);
  assert.equal(store.getState().selectedCityId,friend);
});
