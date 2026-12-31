import {test} from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {newGame,rest,journey,barter} from '../src/lib/playerRules.ts';
import {availableContracts,acceptContract,deliverContract,settleContracts} from '../src/lib/contracts.ts';
import {GOOD_IDS,quoteItem,WAREHOUSE_CAPACITY} from '../src/lib/markets.ts';
import {openingMarketEstimate} from '../src/lib/opening.ts';
import {activeEpidemic} from '../src/lib/epidemic.ts';
import {getRoad} from '../src/lib/graph.ts';
import {isRoadClosed} from '../src/lib/worldEvents.ts';
import {notebookItems,notebookPages} from '../src/lib/notebook.ts';
import {rememberArrival,rememberHomeNews,campaignLegacy,heldKeepsakes,restoreHomeLetter,receiveRecognition} from '../src/lib/legacy.ts';
import {presentResidents} from '../src/lib/residents.ts';
import {chooseFactionDialogue,factionSoundContext} from '../src/lib/factionSound.ts';
import {HOME_AUDIO_BANK} from '../src/lib/homeAudioBank.ts';

test('the first choice is legible and material in every hometown; medicine improves actual treatment without faction score',()=>{
  for(let seed=0;seed<128;seed++){
    const {world,player}=newGame(seed),home=player.homeCityId,o=world.opening;
    assert.equal(home,player.cityId);
    assert.equal(player.inv.medicine,5);
    const otherCargo=Object.keys(player.inv).filter(g=>!['medicine','food','water','fuel'].includes(g));
    assert.equal(otherCargo.length,1);
    assert.ok(player.inv[otherCargo[0]]>=3&&player.inv[otherCargo[0]]<=4);
    assert.equal(o.clinic,home);
    assert.notEqual(o.market,home);
    assert.equal(world.war.owners[o.market],world.war.owners[home]);
    const route=getRoad(home,o.market,world.roads);
    assert.ok(route&&!isRoadClosed(world,route));
    const market=openingMarketEstimate(world),local=world.cityStates[home];
    // Compare against the best possible local basket, not just the intentionally
    // modest clinic payment. Same marginal quote; every good is a real unit.
    const costs=GOOD_IDS.filter(g=>g!=='medicine').flatMap(g=>Array.from({length:local.stock[g]},(_,q)=>quoteItem(local,g,q+1,'buy')-quoteItem(local,g,q,'buy'))).sort((a,b)=>a-b);
    let budget=quoteItem(local,'medicine',o.quantity,'sell'),units=0;
    for(const cost of costs){if(cost>budget)break;budget-=cost;units++;}
    assert.ok(market.quantity>units+route.length);
    const offer=availableContracts(world,player).find(c=>c.id===o.offerId);
    assert.ok(offer);
    const before=notebookItems(world,notebookPages(world,player)[0].entries,home).map(i=>i.key);
    const accepted=acceptContract(world,player,offer.id);
    assert.deepEqual(notebookItems(accepted.world,notebookPages(accepted.world,accepted.player)[0].entries,home).map(i=>i.key),before);
    const done=deliverContract(accepted.world,accepted.player,offer.id);
    assert.equal(done.player.inv.medicine,1);
    assert.equal(heldKeepsakes(accepted.player).length,0);
    const medals=heldKeepsakes(done.player);
    assert.equal(medals.length,1);
    assert.equal(medals[0].kind,'clinic');
    assert.equal(medals[0].cityId,home);
    assert.equal(medals[0].issuedAt,world.tick);
    assert.equal(medals[0].faction,offer.faction);
    const oldSave={...done.player,legacy:{...done.player.legacy,keepsakes:[]}};
    const repaired=restoreHomeLetter(done.world,oldSave);
    assert.deepEqual(heldKeepsakes(repaired),medals);
    assert.equal(restoreHomeLetter(done.world,repaired),repaired);
    assert.equal(restoreHomeLetter(accepted.world,accepted.player),accepted.player);
    assert.equal(done.world.cityStates[home].stock.medicine,4);
    assert.deepEqual(done.player.reputation,player.reputation);
    assert.equal(done.player.legacy.delivered.north+done.player.legacy.delivered.south,0);
    assert.equal(deliverContract(done.world,done.player,offer.id),null);
    const helped=rest(done.world,done.player),ignored=rest(world,player);
    assert.ok((activeEpidemic(helped.world,home)?.severity??0)<(activeEpidemic(ignored.world,home)?.severity??0));
    assert.ok(helped.world.civicAid.some(a=>a.cityId===home&&a.status==='earned'));
    assert.equal(heldKeepsakes(receiveRecognition(helped.world,helped.player)).filter(a=>a.kind==='clinic'&&a.cityId===home).length,1);
    assert.deepEqual(ignored.player.reputation,player.reputation);
    assert.equal(ignored.player.inv.medicine,player.inv.medicine);
    const expired=settleContracts({...accepted.world,tick:7},accepted.player);
    assert.deepEqual(expired.player.reputation,player.reputation);
    assert.equal(expired.player.contracts.length,0);
  }
});
test('home stays fixed and acquaintances react only to actual visits and known changes of jurisdiction',()=>{
  const {world,player}=newGame(123),home=player.homeCityId,owner=world.war.owners[home],other=owner==='north'?'south':'north';
  const greeting=chooseFactionDialogue(factionSoundContext(world,player),new Set(),[],()=>0);
  assert.deepEqual(greeting.clips,['home-mae-intro','home-len-intro']);
  assert.ok(player.legacy.towns[home].knownResidents.includes('home-mae'));
  const trip=journey(world,player,world.opening.market);
  assert.equal(trip.player.homeCityId,home);
  const occupied={...world,tick:1,war:{...world.war,owners:{...world.war.owners,[home]:other},captures:[{cityId:home,day:1,from:owner,to:other}]}};
  const elsewhere={...player,cityId:world.opening.market};
  assert.equal(rememberHomeNews(occupied,elsewhere),elsewhere);
  const reported={...elsewhere,reports:[...elsewhere.reports,{id:'home-capture',kind:'capture',cityId:home,faction:other,day:1,availableAt:1}]};
  const heard=rememberHomeNews(occupied,reported);
  assert.equal(heard.legacy.homeCaptureReports.length,1);
  assert.equal(rememberHomeNews(occupied,heard),heard);
  assert.ok(heard.journal.some(e=>e.detail.includes('whether Mae and Len are safe')));
  const returned=rememberArrival(occupied,{...heard,cityId:home});
  assert.ok(returned.legacy.towns[home].absentResidents.includes('home-mae'));
  assert.ok(presentResidents(occupied,home).some(p=>p.id==='home-len'));
  assert.ok(factionSoundContext(occupied,returned).events.some(e=>e.clips.includes('home-len-worry')));
  const retaken={...occupied,tick:2,war:{...occupied.war,owners:{...occupied.war.owners,[home]:owner},captures:[...occupied.war.captures,{cityId:home,day:2,from:other,to:owner}]}};
  const back=rememberArrival(retaken,returned);
  assert.equal(back.legacy.towns[home].absentResidents.length,0);
  assert.ok(back.journal.some(e=>e.detail.includes('Mae has returned')));
  assert.ok(campaignLegacy(retaken,back).some(line=>line.includes('Your home,')&&line.includes('2 times')));
  assert.equal(back.homeCityId,home);
});
test('new home voices come from two complete-utterance reels and an immediate receipt sound',()=>{
  assert.equal(Object.keys(HOME_AUDIO_BANK).length,8);
  for(const [file,start,length] of Object.values(HOME_AUDIO_BANK)){
    assert.equal(file,'home-contacts');assert.ok(start>=0&&length>2&&start+length<43);
  }
  assert.ok(statSync(new URL('../public/assets/ambience/home-contacts.mp3',import.meta.url)).size>100_000);
  assert.ok(statSync(new URL('../public/assets/contracts/home-relief-delivered.mp3',import.meta.url)).size>10_000);
});

test('selling four hometown medicine packs and buying one back leaves only two, never enough for another five-pack delivery',()=>{
  const towns=new Set();
  for(let seed=0;seed<128;seed++){
    const {world,player}=newGame(seed);
    towns.add(player.cityId);
    const local=world.cityStates[player.cityId];
    const good=GOOD_IDS.find(g=>g!=='medicine'&&local.stock[g]>=1&&quoteItem(local,'medicine',4,'sell')>=quoteItem(local,g,1,'buy'));
    assert.ok(good);
    const trade=barter(world,player,{medicine:4},{[good]:1});
    assert.ok(trade);
    assert.equal(trade.player.inv.medicine,1);
    const market=trade.world.cityStates[player.cityId];
    const tender=GOOD_IDS.find(g=>g!=='medicine'&&(trade.player.inv[g]??0)>0&&quoteItem(market,g,trade.player.inv[g],'sell')>=quoteItem(market,'medicine',1,'buy')&&market.stock[g]+trade.player.inv[g]<=WAREHOUSE_CAPACITY);
    assert.ok(tender);
    const buyback=barter(trade.world,trade.player,{[tender]:trade.player.inv[tender]},{medicine:1});
    assert.ok(buyback);
    assert.equal(buyback.player.inv.medicine,2);
  }
  assert.equal(towns.size,12);
});
