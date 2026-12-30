import {tideDispatchNotice} from '../src/lib/pilotWorld.ts';
import {expandedSettlement} from '../src/lib/settlementSetting.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/lib/playerRules.ts';
import { receiveNotebook } from '../src/lib/notebookReception.ts';
import { addJournal } from '../src/lib/journal.ts';
import { notebookItems, notebookPages } from '../src/lib/notebook.ts';
import { notebookTimeline, revealedNotes, isNotebookWriting, NEWS_INTERVAL_MS, LETTER_MS, PAYMENT_RECEIVED, scheduleNotebookNote } from '../src/lib/notebookTimeline.ts';
import { acceptContract, deliverContract } from '../src/lib/contracts.ts';

const cityId='metal_hill', destination='rust_town';
const offer={id:'delivery-1',cityId:destination,faction:'north',good:'fuel',quantity:3,rewardGood:'scrap',rewardQuantity:4,offeredAt:0,expiresAt:5,strategic:false};
const other={...offer,id:'delivery-2',cityId:'iron_wells',faction:'south',good:'food',rewardGood:'water'};
function scenario(seed=123){
  const {world,player}=newGame(seed);
  const ready={...world,events:[],war:{...world.war,offers:[offer,other]},radioReports:[
    {id:'danger',kind:'bandits',from:cityId,to:destination,change:'started',day:0,availableAt:0},
    {id:'patrol',kind:'patrol',from:cityId,to:'iron_wells',change:'started',day:0,availableAt:0},
    {id:'supply',kind:'market',cityId:destination,good:'water',condition:'scarce',day:0,availableAt:0},
  ],cityStates:{...world.cityStates,
    [destination]:{...world.cityStates[destination],stock:{...world.cityStates[destination].stock,scrap:20,fuel:3}},
    iron_wells:{...world.cityStates.iron_wells,stock:{...world.cityStates.iron_wells.stock,water:20}},
  }};
  return {world:ready,player:{...player,cityId,inv:{food:5,water:4,fuel:5},reports:[],contracts:[],journal:[
    {day:0,cityId,kind:'wait',title:'',detail:'Rested for a day.'},
  ]}};
}
const itemsFor=(world,player,pageIndex=0)=>{
  const page=notebookPages(world,player)[pageIndex];
  return notebookItems(world,page.entries,page.cityId);
};
const signature=items=>items.map(({key,kind,text})=>({key,kind,text}));

test('receipt shuffles all three channels together, once, with deterministic saved order',()=>{
  const patterns=new Set();
  let mixed=false;
  for(let seed=1;seed<=30;seed++){
    const {world,player}=scenario(seed);
    const received=receiveNotebook(world,player);
    const items=itemsFor(world,received);
    assert.equal(items.filter(i=>i.kind==='delivery').length,1);
    assert.equal(items.filter(i=>i.kind==='radio').length,2);
    assert.equal(items.filter(i=>i.kind==='text').length,3);
    assert.equal(items.filter(i=>i.kind==='text'&&[expandedSettlement(cityId).observation,tideDispatchNotice(world,cityId)?.detail].includes(i.text)).length,1);
    const kinds=items.map(i=>i.kind);
    patterns.add(kinds.join(','));
    mixed ||= kinds.some((kind,i)=>kind==='delivery'&&i>0&&i<kinds.length-1&&kinds[i-1]!=='delivery'&&kinds[i+1]!=='delivery');
    assert.deepEqual(receiveNotebook(world,player),received);
    assert.deepEqual(itemsFor(world,JSON.parse(JSON.stringify(received))),items);
    assert.deepEqual(receiveNotebook(world,received),received);
    assert.equal(new Set(received.journal.map(e=>e.notebookOrder)).size,received.journal.length);
    const later=addJournal(received,{day:0,kind:'contract',title:'',detail:'New outcome.'});
    assert.deepEqual(signature(itemsFor(world,later).slice(0,items.length)),signature(items));
    assert.equal(itemsFor(world,later).at(-1).text,'New outcome.');
  }
  assert.ok(patterns.size>10);
  assert.ok(mixed);
});

test('a delivery writes in the same timed queue, including its heading and label',()=>{
  const {world,player}=scenario();
  const items=itemsFor(world,receiveNotebook(world,player));
  const queue=notebookTimeline(items,1000);
  assert.equal(queue[0].speechAt ?? queue[0].startsAt,1000+NEWS_INTERVAL_MS);
  for(let i=1;i<queue.length;i++)assert.ok(queue[i].startsAt>=Math.max(queue[i-1].startsAt+NEWS_INTERVAL_MS,queue[i-1].endsAt));
  const index=queue.findIndex(i=>i.kind==='delivery');
  const request=queue[index];
  assert.equal(revealedNotes(queue,request.startsAt-1).length,index);
  const writing=revealedNotes(queue,request.startsAt).at(-1);
  assert.equal(writing.kind,'delivery');
  assert.equal(writing.text,'D');
  assert.deepEqual(writing.delivery,request.delivery);
  assert.equal(isNotebookWriting(queue,request.startsAt),true);
  assert.match(request.text,/^Delivery \([^)]+\)\n/);
  assert.match(request.text,/Accept delivery$/);
  assert.equal(revealedNotes(queue,request.endsAt).find(i=>i.key===request.key).text,request.text);
});

test('acceptance annotates the exact recorded request, never reorders, rewrites or duplicates it',()=>{
  const {world,player}=scenario();
  const received=receiveNotebook(world,player);
  const before=itemsFor(world,received);
  const accepted=acceptContract(world,received,offer.id);
  assert.ok(accepted);
  const after=itemsFor(accepted.world,accepted.player);
  assert.deepEqual(signature(after),signature(before));
  assert.equal(after.find(i=>i.key==='delivery:'+offer.id).delivery.acceptedAt,0);
  assert.equal(after.find(i=>i.key==='delivery:'+other.id),undefined);
  assert.equal(accepted.player.journal.length,received.journal.length);
  assert.equal(accepted.world.cityStates[destination].stock.scrap,world.cityStates[destination].stock.scrap-offer.rewardQuantity);
  assert.equal(acceptContract(accepted.world,accepted.player,offer.id),null);
  assert.deepEqual(notebookTimeline(after,0).map(({startsAt,endsAt})=>[startsAt,endsAt]),notebookTimeline(before,0).map(({startsAt,endsAt})=>[startsAt,endsAt]));
  const copy=JSON.parse(JSON.stringify(accepted.player));
  assert.deepEqual(itemsFor(accepted.world,copy),after);
  // A new day repeats only the currently actionable requests, retaining
  // checked state and original terms; the earlier page stays where it was.
  const nextWorld={...accepted.world,tick:1};
  const arrival=receiveNotebook(nextWorld,{...copy,cityId:destination});
  const dayOne=itemsFor(nextWorld,arrival);
  assert.equal(dayOne.find(i=>i.key==='delivery:'+offer.id).delivery.acceptedAt,0);
  assert.deepEqual(signature(itemsFor(nextWorld,arrival,1)),signature(before));
  const delivered=deliverContract(nextWorld,arrival,offer.id);
  assert.ok(delivered);
  for(const index of [0,1]){
    const request=itemsFor(delivered.world,delivered.player,index).find(i=>i.key==='delivery:'+offer.id);
    assert.equal(request.delivery.acceptedAt,0);
    assert.equal(request.delivery.resolution.kind,'delivered');
    assert.equal(request.text,before.find(i=>i.key===request.key).text);
  }
});

test('all carried active deliveries are visible immediately and never consume reception time',()=>{
  const {world,player}=scenario();
  const received=receiveNotebook(world,player);
  const first=acceptContract(world,received,offer.id);
  const second=acceptContract(first.world,{...first.player,cityId:'salt_flats'},other.id);
  assert.ok(second);
  const nextWorld={...second.world,tick:2};
  const arrived=receiveNotebook(nextWorld,{...second.player,cityId:destination});
  const items=itemsFor(nextWorld,arrived);
  const carried=items.filter(item=>item.kind==='delivery'&&item.prewritten);
  assert.equal(carried.length,2);
  assert.deepEqual(items.slice(0,2),carried);
  const withNews=addJournal(arrived,{day:2,kind:'contract',title:'',detail:'New report.'});
  const before=itemsFor(nextWorld,withNews);
  const queue=notebookTimeline(before,12345);
  assert.deepEqual(revealedNotes(queue,12345),carried);
  assert.equal(isNotebookWriting(queue,12345),false);
  assert.equal(queue[2].startsAt,12345+NEWS_INTERVAL_MS);
  assert.deepEqual(revealedNotes(queue,12345+NEWS_INTERVAL_MS-1),carried);
  const delivered=deliverContract(nextWorld,withNews,offer.id);
  assert.ok(delivered);
  const after=itemsFor(delivered.world,delivered.player);
  // The checked record changes status, not position; no success announcement.
  assert.deepEqual(signature(after),signature(before));
  assert.equal(after.find(item=>item.key==='delivery:'+offer.id).delivery.resolution.kind,'delivered');
  assert.equal(delivered.player.journal.some(entry=>entry.kind==='contract'&&entry.detail.startsWith('Delivered ')),false);
  assert.equal(revealedNotes(notebookTimeline(after,12345),12345).find(item=>item.key==='delivery:'+offer.id).delivery.resolution.kind,'delivered');
});

test('a missing or stale accepted snapshot is repaired from active contracts, and a closure in transit stays visible immediately',()=>{
  const {world,player}=scenario();
  const initial=receiveNotebook(world,player);
  const accepted=acceptContract(world,initial,offer.id);
  assert.ok(accepted);
  const current={...accepted.world,tick:2};
  const base={...accepted.player,cityId:destination};
  // The active-contract state is the authority even if a daily notebook copy
  // was missing or still looked unchecked.
  const missing={...base,journal:base.journal.filter(e=>e.delivery?.offer.id!==offer.id)};
  let items=itemsFor(current,missing);
  assert.equal(items[0].delivery.acceptedAt,0);
  assert.equal(revealedNotes(notebookTimeline(items,123),123)[0].key,'delivery:'+offer.id);
  const stale={...base,journal:[...base.journal,{day:2,cityId:destination,kind:'delivery',title:'',detail:'',delivery:{offer}}]};
  const repaired=receiveNotebook(current,stale);
  assert.equal(repaired.journal.filter(e=>e.day===2&&e.delivery?.offer.id===offer.id).length,1);
  items=itemsFor(current,repaired);
  assert.equal(items[0].delivery.acceptedAt,0);
  const failed={...base,contracts:[],journal:base.journal.map(e=>e.delivery?.offer.id===offer.id?{...e,delivery:{...e.delivery,resolution:{kind:'voided',day:2}}}:e)};
  const page=itemsFor(current,receiveNotebook(current,failed));
  assert.equal(revealedNotes(notebookTimeline(page,123),123)[0].delivery.resolution.kind,'voided');
});

test('payment annotation begins immediately, shares the pencil cadence, and finishes independently of news',()=>{
  const startsAt=12000;
  const receipt=scheduleNotebookNote({key:'payment',kind:'text',text:PAYMENT_RECEIVED},startsAt);
  assert.equal(receipt.startsAt,startsAt);
  assert.equal(revealedNotes([receipt],startsAt-1).length,0);
  assert.equal(revealedNotes([receipt],startsAt)[0].text,'P');
  assert.equal(isNotebookWriting([receipt],startsAt),true);
  assert.equal(revealedNotes([receipt],startsAt+2*LETTER_MS)[0].text,'Pay');
  assert.ok(receipt.endsAt<startsAt+NEWS_INTERVAL_MS);
  assert.equal(revealedNotes([receipt],receipt.endsAt)[0].text,'Payment received.');
  assert.equal(isNotebookWriting([receipt],receipt.endsAt),false);
  const periodAt=receipt.lettersAt.at(-1);
  assert.equal(isNotebookWriting([receipt],periodAt),true);
  assert.equal(isNotebookWriting([receipt],periodAt+LETTER_MS),false);
});

test('current faction alone advertises new work; a previous accepted delivery travels across the border',()=>{
  const {world,player}=scenario();
  const received=receiveNotebook(world,player);
  assert.deepEqual(itemsFor(world,received).filter(i=>i.kind==='delivery').map(i=>i.delivery.offer.id),[offer.id]);
  assert.equal(acceptContract(world,received,other.id),null);
  const accepted=acceptContract(world,received,offer.id);
  assert.ok(accepted);
  const moved=receiveNotebook({...accepted.world,tick:1},{...accepted.player,cityId:'salt_flats'});
  const items=itemsFor({...accepted.world,tick:1},moved).filter(i=>i.kind==='delivery');
  assert.ok(items.some(i=>i.delivery.offer.id===offer.id&&i.delivery.acceptedAt===0&&i.carried));
  assert.ok(items.some(i=>i.delivery.offer.id===other.id&&i.delivery.acceptedAt===undefined));
  assert.ok(acceptContract({...accepted.world,tick:1},moved,other.id));
});
