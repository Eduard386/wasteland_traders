import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldGraph,getRoad} from '../src/lib/graph.ts';
import {newGame,canTrade,rest} from '../src/lib/playerRules.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {advanceWar,initialWar,ownsCount,FACTIONS,FACTION_NAMES,FACTION_RADIO_CALLSIGNS,relation,canEnter,isExiled,sameFaction,readiness} from '../src/lib/war.ts';
import {acceptContract,deliverContract,settleContracts,refreshContracts,availableContracts,canDeliver,deliveryReach,postedContracts} from '../src/lib/contracts.ts';
import {GOOD_IDS, ECONOMIES} from '../src/lib/markets.ts';
import {advanceFreight} from '../src/lib/freight.ts';
import {resolveTrip} from '../src/lib/travel.ts';
import {publishRadio} from '../src/lib/broadcasts.ts';
import {receiveJournalRadio} from '../src/lib/journal.ts';
import {notebookPages,notebookItems} from '../src/lib/notebook.ts';
import {radioVoiceParts} from '../src/lib/radioVoice.ts';
import {RADIO_VOICE_BANK} from '../src/lib/radioVoiceBank.ts';
import {RADIO_WAR_BANK} from '../src/lib/radioWarBank.ts';
import {portraitPoint} from '../src/lib/mapGeometry.ts';

const base=(seed=1,tick=4)=>{
  const graph=createWorldGraph();
  const w={...graph,seed,tick,events:[],caravans:[],cityStates:Object.fromEntries(graph.cities.map(c=>[c.id,{cityId:c.id,updatedAtTick:tick,stock:Object.fromEntries(GOOD_IDS.map(g=>[g,10]))}]))};
  return {...w,war:{...initialWar(w),nextAttack:'north',nextBattleAt:tick}};
};
const trader=(cityId='rust_town',inv={water:8,food:8,ammo:8,scrap:8,fuel:8,medicine:8})=>({cityId,inv,contracts:[],reputation:{north:0,south:0},journal:[]});
const offer=(w,cityId='metal_hill',overrides={})=>({id:'test:'+cityId,cityId,faction:w.war.owners[cityId],good:'fuel',quantity:4,rewardGood:'scrap',rewardQuantity:5,offeredAt:w.tick,expiresAt:w.tick+3,strategic:false,...overrides});
const withOffers=(w,offers)=>({...w,war:{...w.war,offers}});
const totals=(w,p)=>Object.fromEntries(GOOD_IDS.map(g=>[g,Object.values(w.cityStates).reduce((sum,s)=>sum+s.stock[g],0)+(p.inv[g]??0)+(p.contracts??[]).reduce((sum,c)=>sum+(c.rewardGood===g?c.rewardQuantity:0),0)]));
const stock=(w,id,values)=>({...w,cityStates:{...w.cityStates,[id]:{...w.cityStates[id],stock:{...w.cityStates[id].stock,...values}}}});

test('two connected six-city sides have all goods, no neutral city, and a portrait atlas',()=>{
  const {world,player}=newGame(123);
  assert.equal(world.cities.length,12);
  for(const f of FACTIONS){
    assert.equal(ownsCount(world,f),6);
    assert.equal(relation(player,f),'neutral');
    const own=world.cities.filter(c=>world.war.owners[c.id]===f);
    assert.deepEqual(new Set(own.flatMap(c=>ECONOMIES[c.id].produces)),new Set(GOOD_IDS));
    const seen=new Set([own[0].id]);
    for(let i=0;i<6;i++)for(const road of world.roads)if(world.war.owners[road.from]===f&&world.war.owners[road.to]===f&&(seen.has(road.from)||seen.has(road.to))){seen.add(road.from);seen.add(road.to);}
    assert.equal(seen.size,6);
    const ys=own.map(c=>portraitPoint(c).y);
    assert.ok(f==='north'?Math.max(...ys)<.5:Math.min(...ys)>.5);
  }
  // An irregular portrait atlas: unique town positions, both sides stacked
  // north/south, with enough width variation to avoid a rigid two-row grid.
  const points=world.cities.map(portraitPoint);
  assert.equal(new Set(points.map(p=>p.x.toFixed(2))).size,12);
  for(const side of [points.filter(p=>p.x<.5),points.filter(p=>p.x>.5)]){
    assert.equal(side.length,6);
    assert.ok(Math.max(...side.map(p=>p.x))-Math.min(...side.map(p=>p.x))>=.12);
  }
  assert.equal(world.cities.filter(c=>!world.war.owners[c.id]).length,0);
  assert.ok(world.roads.some(r=>!sameFaction(world,r.from,r.to)));
  assert.ok(world.caravans.every(c=>sameFaction(world,c.origin,c.destination)&&(!c.leg||sameFaction(world,c.cityId,c.leg.to))));
});

test('war alternates initiatives, consumes actual goods, can capture and recapture adjacent towns without replacing their warehouses',()=>{
  let captured;
  for(let seed=0;seed<40;seed++){
    let w=base(seed);
    for(const id of Object.keys(w.cityStates))w=stock(w,id,Object.fromEntries(GOOD_IDS.map(g=>[g,w.war.owners[id]==='north'?20:2])));
    const next=advanceWar(w,()=>false);
    assert.equal(next.war.nextAttack,'south');
    assert.equal(next.war.nextBattleAt,w.tick+2);
    assert.deepEqual(next,advanceWar(JSON.parse(JSON.stringify(w)),()=>false));
    assert.ok(next.war.lastBattle);
    const {source,target,spent}=next.war.lastBattle;
    assert.ok(getRoad(source,target,w.roads));
    for(const id of Object.keys(w.cityStates))for(const g of GOOD_IDS)
      assert.equal(w.cityStates[id].stock[g]-next.cityStates[id].stock[g],spent.filter(s=>s.cityId===id).reduce((n,s)=>n+(s.goods[g]??0),0));
    if(next.war.captures.length){captured=next;assert.equal(next.war.owners[target],'north');assert.equal(ownsCount(next,'north'),7);break;}
  }
  assert.ok(captured);
  const last=captured.war.captures.at(-1),old=captured.war.owners[last.cityId];
  // A recently captured city cannot be immediately flipped on the next attempt.
  const quick=advanceWar({...captured,tick:captured.tick+2},()=>false);
  assert.equal(quick.war.owners[last.cityId],old);
  // After the cooldown the opponent can retake it; boost actual southern stores.
  let recaptured;
  for(let seed=0;seed<80;seed++){
    let w={...captured,seed,tick:captured.tick+6,war:{...captured.war,nextAttack:'south',nextBattleAt:captured.tick+6}};
    for(const id of Object.keys(w.cityStates))w=stock(w,id,Object.fromEntries(GOOD_IDS.map(g=>[g,w.war.owners[id]==='south'?22:1])));
    const next=advanceWar(w,r=>!([r.from,r.to].includes(last.cityId)));
    if(next.war.owners[last.cityId]==='south'){recaptured=next;break;}
  }
  assert.ok(recaptured);
});
test('a closed frontier cannot be attacked and empty supply rings cannot fight; physical deliveries improve readiness',()=>{
  const w=base();
  const closed=advanceWar(w,()=>true);
  assert.equal(closed.war.lastBattle,undefined);
  let empty=w;
  for(const id of Object.keys(w.cityStates))if(w.war.owners[id]==='north')empty=stock(empty,id,{ammo:0});
  assert.equal(advanceWar(empty,()=>false).war.lastBattle,undefined);
  const c=offer(empty,'metal_hill',{good:'ammo',strategic:true});
  const accepted=acceptContract(withOffers(empty,[c]),trader(),c.id);
  const delivered=deliverContract(accepted.world,{...accepted.player,cityId:c.cityId},c.id);
  assert.ok(delivered);
  assert.ok(readiness(delivered.world,c.cityId)>readiness(empty,c.cityId));
  assert.ok(advanceWar(delivered.world,()=>false).war.lastBattle);
});
test('freight never routes through enemy territory and a newly hostile in-flight edge turns back without teleporting cargo',()=>{
  let w=base();
  w=stock(w,'rust_town',{scrap:5});
  w={...w,caravans:[{id:'border-convoy',origin:'rust_town',destination:'iron_wells',good:'scrap',quantity:3,cityId:'rust_town',leg:{to:'iron_wells',length:3,remaining:1}}]};
  const next=advanceFreight(w,()=>false);
  assert.equal(next.cityStates.rust_town.stock.scrap,8);
  assert.equal(next.cityStates.iron_wells.stock.scrap,10);
  assert.ok(next.caravans.every(c=>sameFaction(next,c.cityId,c.destination)&&(!c.leg||sameFaction(next,c.cityId,c.leg.to))));
});
test('posted contracts are funded by stock and accepted rewards are physical escrow; successful delivery is atomic',()=>{
  let w=stock(base(),'metal_hill',{fuel:1,scrap:20});
  w=withOffers(w,[offer(w)]);
  const p=trader(),before=totals(w,p);
  assert.equal(availableContracts(w,p).length,1);
  assert.ok(acceptContract(w,trader('garrison'),w.war.offers[0].id)); // a four-day, multi-leg route
  assert.equal(acceptContract(w,{...trader('garrison'),reputation:{north:-40,south:0}},w.war.offers[0].id),null);
  const a=acceptContract(w,p,w.war.offers[0].id);
  assert.ok(a);
  assert.deepEqual(totals(a.world,a.player),before);
  assert.equal(a.world.cityStates.metal_hill.stock.scrap,15);
  assert.equal(a.player.contracts[0].dueAt,w.tick+6);
  assert.equal(acceptContract(a.world,a.player,w.war.offers[0].id),null);
  assert.equal(deliverContract(a.world,a.player,w.war.offers[0].id),null);
  const arrived={...a.player,cityId:'metal_hill'};
  assert.ok(canDeliver(a.world,arrived,arrived.contracts[0]));
  const b=deliverContract(a.world,arrived,w.war.offers[0].id);
  assert.equal(b.world.cityStates.metal_hill.stock.fuel,5);
  assert.equal(b.player.inv.fuel,p.inv.fuel-4);
  assert.equal(b.player.inv.scrap,p.inv.scrap+5);
  assert.equal(b.player.reputation.north,12);
  assert.equal(b.player.reputation.south,-8);
  assert.deepEqual(totals(b.world,b.player),before);
  assert.equal(deliverContract(b.world,b.player,w.war.offers[0].id),null);
});
test('success, failure, capture and frontline contracts change independent reputations with no cash or phantom rewards',()=>{
  const w=base(),c=offer(w,'metal_hill',{good:'ammo',strategic:true});
  let p={...trader(),reputation:{north:20,south:45}};
  const a=acceptContract(withOffers(w,[c]),p,c.id);
  const b=deliverContract(a.world,{...a.player,cityId:c.cityId},c.id);
  assert.equal(relation(b.player,'north'),'trusted');
  assert.equal(relation(b.player,'south'),'trusted');
  assert.equal(b.player.reputation.south,33);
  assert.ok(b.player.journal.some(e=>/trusts you as an ally/.test(e.detail)));
  assert.ok(b.player.legacy.keepsakes.some(a=>a.kind==='faction'&&a.faction==='north'));
  const n=offer(w,'metal_hill'),s=offer(w,'iron_wells',{rewardGood:'water'});
  const two=acceptContract(withOffers(w,[n,s]),{...trader(),reputation:{north:-15,south:-15}},n.id);
  const both=acceptContract(two.world,two.player,s.id);
  assert.equal(both.player.contracts.length,2);
  assert.equal(acceptContract(both.world,both.player,'other'),null);
  assert.equal(settleContracts({...both.world,tick:both.player.contracts[0].dueAt},both.player).player.contracts.length,2);
  const expired=settleContracts({...both.world,tick:both.player.contracts[0].dueAt+1},both.player);
  assert.equal(relation(expired.player,'north'),'hostile');
  assert.equal(relation(expired.player,'south'),'hostile');
  assert.equal(expired.player.failedContracts,2);
  assert.equal(expired.player.contracts.length,0);
  assert.ok(isExiled(expired.world,expired.player));
  assert.equal(canTrade(expired.world,expired.player,{fuel:1},{food:1}),false);
  assert.equal(resolveTrip(expired.world,expired.player,'metal_hill'),null);
  const capturedWorld={...a.world,tick:w.tick+1,war:{...a.world.war,owners:{...a.world.war.owners,[c.cityId]:'south'},captures:[{day:w.tick+1,cityId:c.cityId,from:'north',to:'south'}]}};
  const voided=settleContracts(capturedWorld,a.player);
  assert.deepEqual(voided.player.reputation,a.player.reputation);
  assert.equal(voided.player.contracts.length,0);
  assert.equal(voided.player.failedContracts,0);
  assert.equal(voided.world.cityStates[c.cityId].stock[c.rewardGood],w.cityStates[c.cityId].stock[c.rewardGood]);
  assert.match(voided.player.journal.at(-1).detail,/voided/);
});
test('hostile access is enforced at the rule boundary, with departure allowed to a neutral town',()=>{
  const w=base(),p={...trader(),reputation:{north:-35,south:0}};
  assert.equal(canEnter(w,p,'metal_hill'),false);
  assert.equal(canEnter(w,p,'iron_wells'),true);
  assert.equal(resolveTrip(w,p,'metal_hill'),null);
  assert.ok(resolveTrip({...w,war:{...w.war,nextBattleAt:99},roads:w.roads.map(r=>({...r,risk:0}))},p,'iron_wells'));
  assert.equal(isExiled(w,p),false);
});
test('capture news is global and dated; all capture and road phrases have bundled recordings',()=>{
  const w=base();
  const capture={day:w.tick,cityId:'garrison',from:'south',to:'north'};
  const next=publishRadio({...w,war:{...w.war,captures:[capture],owners:{...w.war.owners,garrison:'north'}}});
  const p=receiveJournalRadio(next,trader('dusty_oasis'));
  const entry=p.journal.find(e=>e.report?.kind==='capture');
  assert.ok(entry);
  assert.equal(entry.detail,'Report from Day 5: The Directorate has taken Garrison.');
  assert.equal(notebookItems(next,[entry])[0].kind,'radio');
  const bank={...RADIO_VOICE_BANK,...RADIO_WAR_BANK};
  for(const city of w.cities)for(const f of FACTIONS){
    const sentence=`The ${FACTION_NAMES[f]} has taken ${city.name}.`;
    const callsign=`The ${FACTION_RADIO_CALLSIGNS[f]} has taken ${city.name}.`;
    const recorded=bank[sentence]?sentence:callsign;
    assert.deepEqual(radioVoiceParts(sentence),[recorded]);
    assert.deepEqual(radioVoiceParts(`Report from Day 5: ${sentence}`),['Report from Day','five',recorded]);
    assert.ok(bank[recorded]?.[1]>0);
  }
  const late=receiveJournalRadio({...next,tick:next.tick+2},trader('dusty_oasis'));
  assert.ok(notebookPages({...next,tick:next.tick+2},late).find(p=>p.day===capture.day).entries.some(e=>e.report?.kind==='capture'));
});
test('winning ownership locks campaign time and player actions',()=>{
  const w=base(),won={...w,war:{...w.war,winner:'north',owners:Object.fromEntries(w.cities.map(c=>[c.id,'north']))}};
  assert.equal(advanceWorld(won),won);
  assert.equal(rest(won,trader()),null);
  assert.equal(resolveTrip(won,trader(),'iron_wells'),null);
  assert.deepEqual(refreshContracts(won),won);
});

test('multi-leg delivery reach uses road lengths and refuses hostile transit',()=>{
  const w=base();
  assert.equal(deliveryReach(w,trader('garrison')).get('metal_hill'),4);
  assert.equal(deliveryReach(w,trader('rust_town')).get('garrison'),undefined);
  const denied={...trader('garrison'),reputation:{north:-40,south:0}};
  assert.equal(deliveryReach(w,denied).get('metal_hill'),undefined);
});

test('reception advertises at most three offers and reserves space for a multi-leg destination',()=>{
  let w=base();
  const p=trader('rust_town'), direct=w.cities.find(c=>c.id===p.cityId).neighbors;
  w=withOffers(w,w.cities.filter(c=>c.id!==p.cityId).map(c=>offer(w,c.id)));
  const posted=postedContracts(w,p);
  assert.equal(posted.length,3);
  assert.ok(posted.some(o=>!direct.includes(o.cityId)));
  assert.ok(posted.every(o=>deliveryReach(w,p).has(o.cityId)));
});


test('posted payments are varied and conservatively funded; four ordinary deliveries close rival gates before conquest',()=>{
  const ratios=new Set();
  for(let seed=0;seed<100;seed++){
    let w=base(seed);
    for(const city of w.cities) {
      const economy=ECONOMIES[city.id];
      w=stock(w,city.id,Object.fromEntries(GOOD_IDS.map(g=>[g,economy.produces.includes(g)?20:0])));
    }
    for(const o of refreshContracts(w).war.offers){
      assert.ok(o.rewardQuantity>=2&&o.rewardQuantity<=o.quantity+2);
      assert.ok(w.cityStates[o.cityId].stock[o.rewardGood]-o.rewardQuantity>=6);
      ratios.add(Math.sign(o.rewardQuantity-o.quantity));
    }
  }
  assert.deepEqual([...ratios].sort(),[-1,0,1]);
  let w=stock(base(),'metal_hill',{fuel:0,scrap:24}),p=trader('rust_town',{fuel:24,food:8});
  for(let i=0;i<4;i++){
    const c=offer(w,'metal_hill',{id:'repeat:'+i,rewardQuantity:3});
    const accepted=acceptContract(withOffers(w,[c]),{...p,cityId:'rust_town'},c.id);
    const result=deliverContract(accepted.world,{...accepted.player,cityId:c.cityId},c.id);
    w=result.world;p=result.player;
  }
  assert.equal(relation(p,'south'),'hostile');
  assert.equal(ownsCount(w,'south'),6);
  assert.equal(relation(p,'north'),'trusted');
  assert.ok(!canEnter(w,p,'iron_wells'));
});

test('an accepted delivery to a newly hostile faction is cancelled immediately with escrow returned, and hidden from all notebook pages',async()=>{
  const {notebookPages}=await import('../src/lib/notebook.ts');
  const w=base();
  const north=offer(w,'metal_hill'),south=offer(w,'iron_wells',{rewardGood:'water'});
  const a=acceptContract(withOffers(w,[north,south]),{...trader(),reputation:{north:0,south:-24}},south.id);
  const b=acceptContract(a.world,a.player,north.id);
  assert.equal(b.player.contracts.length,2);
  assert.equal(b.world.cityStates.iron_wells.stock.water,w.cityStates.iron_wells.stock.water-south.rewardQuantity);
  const done=deliverContract(b.world,{...b.player,cityId:north.cityId},north.id);
  assert.ok(done);
  assert.equal(relation(done.player,'south'),'hostile');
  assert.equal(done.player.reputation.south,-32);
  assert.equal(done.player.contracts.length,0);
  assert.equal(done.world.cityStates.iron_wells.stock.water,w.cityStates.iron_wells.stock.water);
  assert.equal(done.player.failedContracts??0,0);
  assert.ok(done.player.journal.some(e=>e.delivery?.offer.id===south.id&&e.delivery.resolution.kind==='voided'));
  assert.ok(notebookPages(done.world,done.player).every(page=>page.entries.every(e=>e.delivery?.offer.id!==south.id)));
  assert.ok(notebookPages(done.world,done.player).some(page=>page.entries.some(e=>e.delivery?.offer.id===north.id)));
  const again=settleContracts({...done.world,tick:done.world.tick+7},done.player);
  assert.deepEqual(again.player.reputation,done.player.reputation);
  assert.equal(again.world.cityStates.iron_wells.stock.water,w.cityStates.iron_wells.stock.water);
});

test('the Directorate opens the colonial offensive while the Clan Accord can counterattack',()=>{
  const world=base();
  assert.equal(initialWar(world).nextAttack,'north');
  assert.equal(ownsCount(world,'north'),6);
  assert.equal(ownsCount(world,'south'),6);
  assert.deepEqual(FACTION_NAMES,{north:'Directorate',south:'Clan Accord'});
});
