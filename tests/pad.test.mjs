import test from 'node:test';
import assert from 'node:assert/strict';
import {inbound,unload,dusk} from '../src/lib/pad.ts';
import {GOOD_IDS,unitPrice} from '../src/lib/markets.ts';
import {newGame} from '../src/lib/playerRules.ts';

test('arriving skiff moves actual goods between two warehouses, changes quotes and settles once',()=>{
 let changed=0;
 for(let seed=0;seed<30;seed++){
   const {world,player}=newGame(seed);
   const flight=inbound(world,player);
   const next=unload(world,{...player,flight});
   assert.equal(unload(next.world,next.player),undefined);
   const here=player.cityId;
   const before=world.cityStates[here],after=next.world.cityStates[here];
   if(unitPrice(before,flight.cargo)>unitPrice(after,flight.cargo))changed++;
   assert.ok(after.stock[flight.cargo]>before.stock[flight.cargo]);
   assert.ok(GOOD_IDS.some(g=>after.stock[g]<before.stock[g]));
   for(const g of GOOD_IDS){
     const total=w=>w.cityStates[here].stock[g]+w.cityStates[flight.origin].stock[g];
     assert.equal(total(next.world),total(world));
   }
 }
 assert.ok(changed>=25);
});
test('market clock survives visits and reload, second grounding unlocks flight 17 once',async()=>{
 const storage=new Map();
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const {useGameStore:s}=await import('../src/state/store.ts');
 const g=s.getState;
 g().initializeGame(3);g().beginCampaign();
 assert.equal(g().nextBazaarOffer(),false);
 g().visit();
 const due=g().player.flight.due;
 assert.equal(g().doTick(),false);
 g().visit();g().visit();await s.persist.rehydrate();
 assert.equal(g().player.flight.due,due);
 g().visit();
 s.setState({player:{...g().player,inv:{water:60,fuel:20}}});
 for(let i=0;i<22;i++){
   assert.equal(g().world.tick,i);
   assert.equal(dusk(i),[4,5,20,21].includes(i));
   if(dusk(i))assert.equal(g().startTravel(g().world.roads.find(r=>r.from===g().player.cityId).to),false);
   assert.equal(g().player.signalDay,i<=20?undefined:21);
   assert.ok(g().doTick());
 }
 assert.equal(g().player.signalDay,21);
});
