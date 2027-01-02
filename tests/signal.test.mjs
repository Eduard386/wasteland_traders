import test from 'node:test';
import assert from 'node:assert/strict';
import {flightSignal,signalAction} from '../src/lib/signal.ts';
test('signal requires local evidence and survives repair, reload and a real crossing',async()=>{
 const storage=new Map();
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const {useGameStore:store}=await import('../src/state/store.ts');
 const get=store.getState;
 get().initializeGame(15);get().beginCampaign();
 get().investigate('ask');assert.ok(!get().player.signal?.logCity);
 store.setState({player:{...get().player,cityId:'dusty_oasis',signalDay:0,tank:6,mods:{tank:true},inv:{water:5,food:3,fuel:10,scrap:3,ammo:8,medicine:4}}});
 const act=get().investigate;
 act('repair');assert.equal(get().world.tick,0);
 act('trace');assert.ok(!get().player.signal?.traced);
 act('ask');await store.persist.rehydrate();assert.equal(get().player.signal.logCity,'dusty_oasis');
 assert.ok(!get().player.signal.heard);act('trace');
 const original=get().player;
 assert.equal(signalAction(original,'ask'),null);
 assert.equal(signalAction({...original,inv:{}},'repair'),null);
 act('repair');await store.persist.rehydrate();act('repair');
 assert.equal(get().world.tick,1);assert.equal(get().player.inv.scrap,1);assert.equal(get().player.inv.food,2);
 assert.ok(!flightSignal(original,{...original,cityId:'salt_flats'}).signal.found);
 const p=get().player;
 assert.ok(!flightSignal(p,p).signal.found);
 assert.ok(flightSignal(p,{...p,cityId:'salt_flats'}).signal.found);
 get().setEscortOpen(true);assert.ok(get().startTravel('bottle_cap_canyon',true));
 await store.persist.rehydrate();
 assert.equal(get().player.signal.found,true);
});

test('a pilot can fly out of Nerath before requesting the original log',async()=>{
 const {useGameStore:store}=await import('../src/state/store.ts');
 const get=store.getState;
 get().initializeGame(15);get().beginCampaign();
 store.setState({player:{...get().player,cityId:'dusty_oasis',signalDay:0,
  signal:{origin:'dusty_oasis'},tank:6,mods:{tank:true},inv:{water:5,ammo:8}}});
 get().setEscortOpen(true);
 assert.ok(get().startTravel('bottle_cap_canyon',true));
 await store.persist.rehydrate();
 assert.equal(get().player.cityId,'bottle_cap_canyon');
 assert.ok(!get().player.signal.logCity);
 assert.equal(signalAction(get().player,'ask').signal.logCity,'dusty_oasis');
});

import {stations,finalStation} from '../src/lib/forgotten.ts';
for(const order of ['012','021','102','120','201','210']){
 test('Forgotten Route '+order+' gates decoder and charges each job once',async()=>{
  const {useGameStore:store}=await import('../src/state/store.ts');
  const get=store.getState;
  get().initializeGame(15);get().beginCampaign();
  const initial={...get().player,cityId:finalStation.id,signalDay:1,signal:{found:true,receiver:'repair'},inv:{scrap:15,fuel:2,food:4,medicine:5}};
  store.setState({player:initial});
  const act=get().investigate;
  for(const n of order+'3'){
   const id=stations[+n].id;
   if(n!=='3')assert.equal(signalAction({...get().player,cityId:finalStation.id},'examine'),null);
   store.setState({player:{...get().player,cityId:id}});
   assert.equal(signalAction({...get().player,market:true},'examine'),null);
   assert.equal(signalAction(get().player,'equip'),null);
   act('examine');
   assert.equal(signalAction({...get().player,inv:{}},'equip'),null);
   act('equip');act('equip');
   await store.persist.rehydrate();
   assert.equal(get().player.signal.route[id],'installed');
  }
  assert.deepEqual(get().player.inv,{scrap:0,fuel:0,food:0,medicine:0});
 });
}

test('observing the monolith does not reveal the quote or permit fitting until a workshop visit',()=>{
 const p={cityId:'iron_wells',signalDay:21,signal:{found:true},inv:{scrap:4,medicine:2}};
 const seen=signalAction(p,'observe');
 assert.equal(seen.signal.route.iron_wells,'observed');
 assert.equal(signalAction(seen,'equip'),null);
 assert.equal(signalAction({...seen,market:true},'examine'),null);
 assert.equal(signalAction({...p,cityId:'rust_town'},'observe'),null);
 const quoted=signalAction(seen,'examine');
 assert.equal(quoted.signal.route.iron_wells,'examined');
 assert.deepEqual(quoted.inv,p.inv);
 assert.equal(signalAction(quoted,'equip').signal.route.iron_wells,'installed');
});

test('legacy receiver settings do not block the old channel or reset later discoveries',()=>{
 for(const tuned of [false,true]){
  const before={cityId:'salt_flats',signal:{receiver:'repair',tuned}};
  const arrival=flightSignal(before,{...before,cityId:'ash_depot'});
  assert.equal(arrival.signal.found,true);
  arrival.signal.route={iron_wells:'installed'};
  assert.equal(flightSignal(arrival,{...arrival,cityId:'garrison'}).signal.route.iron_wells,'installed');
 }
});
