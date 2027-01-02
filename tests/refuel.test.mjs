import assert from 'node:assert/strict';
import test from 'node:test';
import {newGame} from '../src/lib/playerRules.ts';
import {fit,refuel,capacity} from '../src/lib/workshop.ts';
import {resolveTrip} from '../src/lib/travel.ts';
import {feed} from '../src/lib/feed.ts';
test('tank is separate from inventory, no overflow, no partial fill on full command',()=>{
 const {world,player}=newGame(3);
 for(const city of world.cities)assert.ok(world.roads.some(r=>r.from===city.id&&r.length<=2));
 const p={...player,tank:0,inv:{fuel:1,food:3,scrap:5}};
 assert.equal(refuel(p,2),null);
 assert.equal(refuel(p,'full'),null);
 assert.equal(refuel({...p,inv:{}},1),null);
 assert.equal(refuel({...p,market:true},1),null);
 const one=refuel(p,1);
 assert.equal(one.inv.fuel,0);assert.equal(one.tank,1);
 const big=fit({...one,inv:{...one.inv,fuel:7}},'tank');
 assert.equal(capacity(big),6);
 const full=refuel(refuel(big,3),'full');
 assert.equal(full.tank,6);assert.equal(full.inv.fuel,2);
 assert.equal(refuel(full,1),null);
 const road=world.roads.find(r=>r.from===p.cityId);
 assert.equal(resolveTrip(world,{...p,inv:{fuel:10}},road.to),null);
});
test('received traffic keeps its order across locations, unloading appends once',()=>{
 const {world,player}=newGame(3);
 const entries=[{kind:'radio',key:'pad/1',text:'pad/1'},{kind:'text',key:'a',text:'News'}];
 const p={...player,market:true,feed:{day:0,entries},visits:{0:100},flight:{day:0,cargo:'fuel',origin:'x',receipt:'Unloaded',due:200}};
 const notes=feed(world,p,0,[]);
 assert.deepEqual(notes.map(n=>n.key),['pad/1','a','unloaded']);
 assert.equal(notes[2].startsAt,10000);
 const pad=feed(world,{...p,market:false,feed:{day:0,entries:notes}},0,[]);
 assert.deepEqual(pad.slice(0,3).map(n=>n.key),['pad/1','a','unloaded']);
 assert.equal(pad.filter(n=>n.key==='unloaded').length,1);
});

test('new deliveries arrive individually on either channel and retain live state on a switch',()=>{
 const {world,player}=newGame(3);
 const items=['a','b','c'].map(key=>({kind:'delivery',key,text:'Delivery',prewritten:true,delivery:{offer:{id:key}}}));
 for(const market of [true,false]){
  const p={...player,market};
  const queue=feed(world,p,1000,items);
  assert.deepEqual(queue.map(n=>n.startsAt),queue.map((_,i)=>1000+10000*(i+1)));
  assert.deepEqual(queue.filter(n=>n.kind==='delivery').map(n=>n.key),['a','b','c']);
  const saved={day:world.tick,startedAt:1000,lastAt:21000,entries:[{kind:'delivery',key:'a',text:'Delivery'}]};
  const changed=items.map(i=>i.key==='a'?{...i,delivery:{...i.delivery,acceptedAt:0}}:i);
  const next=feed(world,{...p,market:!market,feed:saved},9000,changed).filter(n=>n.kind==='delivery');
  assert.deepEqual(next.map(n=>n.key),['a','b','c']);
  assert.equal(next[0].delivery.acceptedAt,0);
  assert.ok(next[1].startsAt>=31000);
 }
});

import {postedContracts,acceptContract} from '../src/lib/contracts.ts';
import {journey} from '../src/lib/playerRules.ts';
import {receiveNotebook} from '../src/lib/notebookReception.ts';
import {notebookItems,notebookPages} from '../src/lib/notebook.ts';
import {revealedNotes} from '../src/lib/notebookTimeline.ts';

test('accepted cargo is fully readable before the first arrival transmission, even after switching desks',()=>{
 const {world,player}=newGame(3);
 const offer=postedContracts(world,player).find(c=>c.cityId!==player.cityId);
 const accepted=acceptContract(world,{...player,tank:6,mods:{tank:true},inv:{water:20,food:10,medicine:10,fuel:10,scrap:10,ammo:10}},offer.id);
 const trip=journey(accepted.world,accepted.player,offer.cityId,true);
 const w=trip.world,p=receiveNotebook(w,trip.player);
 const items=notebookItems(w,notebookPages(w,p)[0].entries,p.cityId);
 const queue=feed(w,p,100,items);
 assert.equal(queue[0].delivery.offer.id,offer.id);
 assert.equal(queue[0].prewritten,true);
 assert.deepEqual(queue[0].lettersAt,[]);
 assert.equal(revealedNotes(queue,10099).length,1);
 assert.equal(revealedNotes(queue,100)[0].text,queue[0].text);
 assert.equal(queue[1].startsAt,10100);
 const saved={day:w.tick,startedAt:100,lastAt:10100,entries:[queue[1],queue[0]]};
 const market=feed(w,{...p,market:true,feed:saved},100,items);
 assert.equal(market[0].key,queue[0].key);
 assert.equal(market.filter(n=>n.key===queue[0].key).length,1);
});
