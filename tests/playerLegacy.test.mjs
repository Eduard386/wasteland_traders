import assert from 'node:assert/strict';
import {test} from 'node:test';
import {statSync} from 'node:fs';
import {newGame,barter} from '../src/lib/playerRules.ts';
import {availableContracts,acceptContract,deliverContract} from '../src/lib/contracts.ts';
import {accountCivicStock,recordPlayerSupply} from '../src/lib/civicAid.ts';
import {advanceEpidemics} from '../src/lib/epidemic.ts';
import {advanceIndustry} from '../src/lib/industry.ts';
import {advanceFires} from '../src/lib/fire.ts';
import {dailyStockUpdate,dailyDemand,withStock} from '../src/lib/markets.ts';
import {campaignLegacy,heldKeepsakes,medalRevocation,receiveRecognition,rememberArrival,recordDeliveryMemory} from '../src/lib/legacy.ts';
import {presentResidents,RESIDENTS} from '../src/lib/residents.ts';
import {RESIDENT_AUDIO_BANK} from '../src/lib/residentAudioBank.ts';
import {factionSoundContext} from '../src/lib/factionSound.ts';
import {notebookItems,notebookPages} from '../src/lib/notebook.ts';
import {notebookTimeline,revealedNotes} from '../src/lib/notebookTimeline.ts';
import {deskView} from '../src/lib/tripPresentation.ts';
const stock=(w,id,g,n)=>({...w,cityStates:{...w.cityStates,[id]:withStock(w.cityStates[id],{...w.cityStates[id].stock,[g]:n})}});
const give=(w,id,g,n)=>recordPlayerSupply(w,stock(w,id,g,w.cityStates[id].stock[g]+n),id,{[g]:n},{});
const ready=(kind,event,g,n=0)=>{
  const {world,player}=newGame(123,false),id=player.cityId;
  const w=stock({...world,events:[{id:kind,kind,cityId:id,startsAt:0,endsAt:null,...event}],tick:1},id,g,n);
  return {world:w,player,id};
};
test('seeded opening is a real shortage and a funded, immediately readable optional contract',()=>{
  const starts=new Set();
  for(let seed=0;seed<128;seed++){
    const {world,player}=newGame(seed);
    starts.add(player.cityId);
    const o=world.opening;
    assert.ok(o,`seed ${seed}`);
    assert.ok(player.inv.medicine>=o.quantity);
    assert.ok(world.events.some(e=>e.cityId===o.clinic&&e.kind==='epidemic'&&e.endsAt===null));
    assert.ok(world.cityStates[o.market].stock.medicine<=2);
    assert.ok(availableContracts(world,player).some(c=>c.id===o.offerId));
    assert.equal(player.contracts.length,0);
    const notes=revealedNotes(notebookTimeline(notebookItems(world,notebookPages(world,player)[0].entries,player.cityId),0),0);
    assert.ok(notes.some(n=>n.kind==='text'&&n.text.includes('Help the clinic')));
    assert.ok(notes.some(n=>n.kind==='delivery'&&n.delivery.offer.id===o.offerId));
  }
  assert.equal(starts.size,12);
});
test('clinic token requires medicine actually used in successful treatment; cannot duplicate or buy credit back',()=>{
  const {world,player,id}=ready('epidemic',{severity:1,treatedToday:0},'medicine');
  const sent=give(world,id,'medicine',2);
  assert.equal(heldKeepsakes(receiveRecognition(sent,player)).length,0);
  const treated=accountCivicStock(sent,advanceEpidemics(sent),'clinic');
  assert.equal(treated.civicAid[0].status,'earned');
  assert.equal(treated.civicAid[0].used,2);
  const recognized=receiveRecognition(treated,player);
  assert.equal(heldKeepsakes(recognized)[0].kind,'clinic');
  assert.equal(heldKeepsakes(receiveRecognition(treated,recognized)).length,1);
  assert.match(campaignLegacy(treated,recognized)[0],/directly helped/);
  const boughtBack=recordPlayerSupply(sent,stock(sent,id,'medicine',0),id,{},{medicine:2});
  assert.notEqual(accountCivicStock(boughtBack,advanceEpidemics(boughtBack),'clinic').civicAid[0].status,'earned');
  const redundant=give(stock(world,id,'medicine',6),id,'medicine',2);
  assert.equal(accountCivicStock(redundant,advanceEpidemics(redundant),'clinic').civicAid[0].status,'expired');
});
test('an effective treatment day earns gratitude without falsely claiming the outbreak ended',()=>{
  const {world,player,id}=ready('epidemic',{severity:3,treatedToday:0},'medicine');
  const sent=give(world,id,'medicine',4);
  const treated=accountCivicStock(sent,advanceEpidemics(sent),'clinic');
  assert.equal(treated.events[0].severity,2);
  assert.equal(treated.events[0].endsAt,null);
  assert.equal(treated.civicAid[0].status,'earned');
  assert.match(heldKeepsakes(receiveRecognition(treated,player))[0].reason,/effective treatment/);
});
test('repair and fire recognition waits for actual completion',()=>{
  const {world,player,id}=ready('breakdown',{good:'fuel',partsRequired:2,remainingParts:2,workDaysRemaining:1},'scrap');
  const supplied=give(stock(world,id,'scrap',2*dailyDemand(id,'scrap')),id,'scrap',2);
  const installed=accountCivicStock(supplied,advanceIndustry(supplied),'workshop');
  // Parts above the protected local reserve were installed.
  assert.equal(installed.events[0].remainingParts,0);
  assert.equal(installed.civicAid[0].status,'pending');
  const readyNext={...installed,tick:2};
  const repaired=accountCivicStock(readyNext,advanceIndustry(readyNext),'workshop');
  assert.equal(repaired.civicAid[0].status,'earned');
  assert.equal(heldKeepsakes(receiveRecognition(repaired,player))[0].kind,'workshop');
  const fire=ready('fire',{goods:['food'],waterRequired:2,remainingWater:2,destroyed:{}},'water');
  const water=give(fire.world,fire.id,'water',2);
  const extinguished=accountCivicStock(water,advanceFires(water),'fire');
  assert.equal(extinguished.civicAid[0].status,'earned');
});
test('a real relief reserve is sustained through at least one day',()=>{
  const {world,player,id}=ready('epidemic',{severity:1,treatedToday:0},'food');
  const supplied=give(world,id,'food',2*dailyDemand(id,'food')+3);
  const next={...supplied,tick:2,cityStates:{...supplied.cityStates,[id]:dailyStockUpdate(supplied.cityStates[id],2,false)}};
  const relieved=accountCivicStock(supplied,next,'relief');
  assert.equal(relieved.civicAid[0].status,'earned');
  assert.equal(heldKeepsakes(receiveRecognition(relieved,player))[0].kind,'relief');
});
test('only the issuer can take their medal after substantial new aid to their opponent; tokens of civilian gratitude stay',()=>{
  const {world,player}=newGame(123,false);
  const north=world.cities.find(c=>world.war.owners[c.id]==='north').id, south=world.cities.find(c=>world.war.owners[c.id]==='south').id;
  const awardPlayer=receiveRecognition(world,{...player,cityId:north,reputation:{north:30,south:0}});
  assert.equal(heldKeepsakes(awardPlayer).length,1);
  const medal=heldKeepsakes(awardPlayer)[0];
  const civic={...medal,id:'clinic-test',kind:'clinic'};
  const lostTrust={...awardPlayer,reputation:{north:5,south:-20},legacy:{...awardPlayer.legacy,keepsakes:[medal,civic]}};
  assert.equal(medalRevocation(world,lostTrust,north),undefined);
  const aided=recordDeliveryMemory(lostTrust,'south',8);
  assert.equal(medalRevocation(world,aided,south),undefined);
  assert.equal(medalRevocation(world,aided,north).id,medal.id);
  const inEnemy=rememberArrival({...world,tick:1},{...aided,cityId:south});
  assert.equal(heldKeepsakes(inEnemy).length,2);
  const own=rememberArrival({...world,tick:2},{...inEnemy,cityId:north});
  assert.deepEqual(heldKeepsakes(own).map(a=>a.id),[civic.id]);
  const trusted=receiveRecognition(world,{...own,reputation:{north:35,south:0}});
  assert.equal(heldKeepsakes(trusted).length,1);
});
test('actual barter and delivery tag physical supplies once and battle consumption credits only used fuel/ammunition',()=>{
  let {world,player}=newGame(12);
  const offer=availableContracts(world,player).find(c=>c.id===world.opening.offerId);
  const accepted=acceptContract(world,player,offer.id);
  const delivered=deliverContract(accepted.world,{...accepted.player,cityId:offer.cityId},offer.id);
  assert.equal(delivered.world.civicAid.find(a=>a.cityId===offer.cityId).tagged,offer.quantity);
  assert.equal(delivered.player.legacy.delivered[offer.faction],offer.quantity);
  const id=player.cityId;
  world=stock(world,id,'ammo',0);
  player={...player,inv:{...player.inv,ammo:8}};
  const exchange=barter(world,player,{ammo:4},{food:1});
  assert.ok(exchange);
  assert.equal(exchange.world.warSupplyTags[id].ammo,4);
  const after=stock(exchange.world,id,'ammo',1);
  const battle=accountCivicStock(exchange.world,{...after,war:{...after.war,lastBattle:{day:after.tick,spent:[{cityId:id,goods:{ammo:3}}]}}},'battle');
  assert.equal(battle.warSupport[world.war.owners[id]].units,3);
  assert.equal(battle.warSupport[world.war.owners[id]].battles,1);
});
test('residents remember visits and one leaves when occupied, returns on recapture; all clips exist',()=>{
  const {world,player}=newGame(123,false);
  const city=player.cityId,owner=world.war.owners[city];
  const other=owner==='north'?'south':'north';
  const occupied={...world,tick:1,war:{...world.war,owners:{...world.war.owners,[city]:other},captures:[{cityId:city,day:1,from:owner,to:other}]}};
  const returned=rememberArrival(occupied,player);
  assert.equal(presentResidents(occupied,city).length,1);
  assert.equal(returned.legacy.towns[city].absentResidents.length,1);
  assert.ok(returned.journal.some(e=>e.detail.includes('left')));
  const retaken={...world,tick:2,war:{...world.war,captures:[...occupied.war.captures,{cityId:city,day:2,from:other,to:owner}]}};
  const back=rememberArrival(retaken,returned);
  assert.equal(back.legacy.towns[city].absentResidents.length,0);
  assert.ok(back.journal.some(e=>e.detail.includes('has returned')));
  const ctx=factionSoundContext(retaken,back);
  assert.ok(ctx.events.some(e=>e.id.startsWith('resident-visit')));
  assert.equal(RESIDENTS.length,24);
  assert.equal(Object.keys(RESIDENT_AUDIO_BANK).length,96);
  for(const [file,offset,duration] of Object.values(RESIDENT_AUDIO_BANK)){
    assert.ok(offset>=0&&duration>1);
    assert.ok(statSync(new URL('../public/assets/ambience/'+file+'.mp3',import.meta.url)).size>10000);
  }
});
test('departure desk hides awards earned during travel until arrival commits',()=>{
  const {world,player}=newGame(123,false);
  const faction=world.war.owners[player.cityId];
  const next=receiveRecognition(world,{...player,reputation:{[faction]:30}});
  const trip={from:player.cityId,departureWorld:world,departureInventory:player.inv,departureReports:player.reports,departureReputation:player.reputation,departureContracts:player.contracts,departureLegacy:player.legacy};
  assert.equal(heldKeepsakes(deskView(world,next,trip).player).length,0);
  assert.equal(heldKeepsakes(deskView(world,next,null).player).length,1);
});
