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
 act('tune');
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
