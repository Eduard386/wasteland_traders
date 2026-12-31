import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy } from '../src/lib/markets.ts';
import { REGIONS, REGION_IDS, roadInRegion, regionRoads, travelDays, createDustStorm, normalizeRegionNotes, REGION_EFFECT_IDS, createRegionEvent, needleflyBlocked, glasswindWear, radioInterference, regionalDemand, cityInRegion,regionalDispatch, regionalDispatchKey } from '../src/lib/regions.ts';
import { GANGS, gangForRoad, gangName } from '../src/lib/gangs.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { inRadioRange, localReports } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { radioVoiceParts } from '../src/lib/radioVoice.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { isRoadClosed } from '../src/lib/worldEvents.ts';
import { resolveTrip, quoteGuards } from '../src/lib/travel.ts';
import { ROAD_SERVICE_KINDS, roadServiceQuote } from '../src/lib/roadServices.ts';
const graph=createWorldGraph();
const make=()=>ensureEconomy({seed:448,tick:12,...graph,roads:graph.roads.map(r=>({...r,risk:0})),cityStates:{},events:[]});
test('five regions cross multiple printed roads and can be marked without changing the world',()=>{
  const world=make();
  for(const region of REGION_IDS) {
    const roads=regionRoads(world,region);assert.ok(roads.length>=2,region);
    for(const road of roads)assert.equal(roadInRegion(world,{from:road.to,to:road.from},region),true);
  }
  const notes=normalizeRegionNotes([{region:'flint',effect:'dust-storm'},{region:'flint',effect:'dust-storm'},{region:'x',effect:'dust-storm'}]);
  assert.deepEqual(notes,[{region:'flint',effect:'dust-storm'}]);
  assert.deepEqual(world.events,[]);
});
test('regional storm doubles duration but not fuel distance, including both road directions, and expires',()=>{
  const world=make();const storm=createDustStorm(world);assert.deepEqual(storm,createDustStorm(world));
  const road=regionRoads(world,storm.region)[0],active={...world,events:[storm]};
  assert.equal(travelDays(active,road),2*road.length);
  assert.equal(travelDays({...active,events:[storm,{...storm,id:'other'}]},road),2*road.length);
  assert.equal(travelDays({...active,tick:storm.endsAt},road),road.length);
  const player={cityId:road.from,inv:{water:40,food:10,fuel:road.length}};
  const trip=resolveTrip(active,player,road.to);assert.ok(trip);
  assert.equal(trip.duration,road.length*2);assert.equal(trip.world.tick,world.tick+road.length*2);
  assert.equal(trip.player.inv.water,40-Math.floor(road.length*2/3));
  assert.equal(trip.player.inv.fuel,undefined);
  assert.equal(trip.player.cityId,road.to);
  assert.ok(roadServiceQuote(world,player,road,'blockade').reason);
  assert.deepEqual(ROAD_SERVICE_KINDS,['patrol','raid']);
});
test('all five regions broadcast only observed start and end, with complete recorded sentences',()=>{
  for(const region of REGION_IDS){
    let world=make();
    const e={kind:'region',effect:'dust-storm',id:'storm:'+region,region,startsAt:world.tick,endsAt:world.tick+3};
    const road=regionRoads(world,region)[0];
    world=publishRadio({...world,events:[e]});
    const start=world.radioReports.find(r=>r.id===e.id+':started');
    assert.ok(start);assert.ok(inRadioRange(world,road.from,start));
    assert.equal(world.radioReports.some(r=>r.id===e.id+':ended'),false);
    assert.equal(radioVoiceParts(reportDescription(world,start).detail).length,1);
    const next=publishRadio({...world,tick:e.endsAt});
    const end=next.radioReports.find(r=>r.id===e.id+':ended');
    assert.ok(end);assert.equal(radioVoiceParts(reportDescription(next,end).detail).length,1);
  }
  assert.equal(Object.keys(REGIONS).length,5);
});
test('all named bands have stable road territories and complete radio coverage',()=>{
  const world=make();assert.equal(Object.keys(GANGS).length,5);
  assert.equal(new Set(graph.roads.map(gangForRoad)).size,5);
  for(const road of graph.roads){
    const gang=gangForRoad(road);assert.equal(gang,gangForRoad({from:road.to,to:road.from}));
    for(const change of ['started','ended']){
      const r={kind:'bandits',id:'gang',day:world.tick,availableAt:world.tick,change,from:road.from,to:road.to,gangId:gang};
      const text=reportDescription(world,r).detail;assert.ok(text.includes(gangName(road,gang)));
      assert.equal(radioVoiceParts(text).length,2);
    }
    const report={kind:'freight_loss',id:'loss',day:world.tick,availableAt:world.tick,from:road.from,to:road.to,good:'food',gangId:gang};
    assert.equal(radioVoiceParts(reportDescription(world,report).detail).length,3);
  }
});

test('NPC freight departing an affected road uses the same doubled leg duration',()=>{
  const world=make(),storm=createDustStorm(world),road=regionRoads(world,storm.region)[0];
  const start={...world,roads:[road],caravans:[{id:'storm-convoy',origin:road.from,destination:road.to,cityId:road.from,good:'food',quantity:3,escorted:true}],freightOrders:{day:world.tick,orders:[]}};
  const normal=advanceFreight(start,()=>false).caravans.find(c=>c.id==='storm-convoy');
  const slowed=advanceFreight({...start,events:[storm]},()=>false).caravans.find(c=>c.id==='storm-convoy');
  assert.equal(normal.leg.length,road.length);
  assert.equal(slowed.leg.length,road.length*2);
  assert.equal(slowed.leg.remaining,road.length*2);
});

test('needleflies suspend both directions, block guards and freight, and clear after expiry',()=>{
  const world=make(),e=createRegionEvent(world,'needlefly'),road=regionRoads(world,e.region)[0],active={...world,events:[e]};
  const player={cityId:road.from,inv:{water:20,scrap:3,fuel:road.length}};
  assert.equal(needleflyBlocked(active,road),true);
  assert.equal(needleflyBlocked(active,{from:road.to,to:road.from}),true);
  assert.equal(resolveTrip(active,player,road.to),null);
  assert.equal(quoteGuards(active,player,road.to),null);
  const convoy={id:'swarm-convoy',origin:road.from,destination:road.to,cityId:road.from,good:'food',quantity:3,escorted:true,leg:{to:road.to,remaining:road.length,length:road.length,departedAt:world.tick}};
  const convoyWorld={...active,roads:[road],caravans:[convoy],freightOrders:{day:world.tick,orders:[]}};
  assert.equal(isRoadClosed(convoyWorld,road),true);
  const halted=advanceFreight(convoyWorld,r=>isRoadClosed(convoyWorld,r)).caravans.find(c=>c.id===convoy.id);
  assert.equal(halted.leg.remaining,road.length);
  assert.equal(needleflyBlocked({...active,tick:e.endsAt},road),false);
  assert.ok(resolveTrip({...active,tick:e.endsAt},player,road.to));
});
test('glasswind takes one carried spare part or adds one day when not carrying any',()=>{
  const world=make(),e=createRegionEvent(world,'glasswind'),road=regionRoads(world,e.region)[0],active={...world,events:[e]};
  assert.ok(glasswindWear(active,road));
  const p={cityId:road.from,inv:{water:30,scrap:3,fuel:road.length}};
  const withParts=resolveTrip(active,p,road.to);
  assert.equal(withParts.duration,road.length);
  assert.equal(withParts.player.inv.scrap,2);
  assert.equal(withParts.glasswindPartsSpent,1);
  const without=resolveTrip(active,{...p,inv:{water:30,fuel:road.length}},road.to);
  assert.equal(without.duration,road.length+1);
  assert.equal(without.player.inv.water,30-Math.floor((road.length+1)/3));
});
test('sunstatic prevents remote broadcasts without deleting them; normal reception resumes',()=>{
  const world=make(),e=createRegionEvent(world,'sunstatic');
  const city=world.cities.find(c=>cityInRegion(world,e.region,c.id)).id;
  const road=world.roads.find(r=>r.from===city||r.to===city);
  const report={id:'delayed',day:world.tick,availableAt:world.tick,kind:'bandits',change:'started',from:road.from,to:road.to};
  const active=publishRadio({...world,events:[e],radioReports:[report]});
  assert.ok(radioInterference(active,city));
  assert.ok(localReports(active,city).some(r=>r.kind==='region'&&r.effect==='sunstatic'));
  assert.ok(!localReports(active,city).some(r=>r.id===report.id));
  assert.ok(active.radioReports.some(r=>r.id===report.id));
  const ended=publishRadio({...active,tick:e.endsAt});
  assert.equal(radioInterference(ended,city),false);
  assert.ok(localReports(ended,city).some(r=>r.id===report.id));
});
test('sporefall and glasswind demand applies only to settlements inside the region',()=>{
  const world=make(),e=createRegionEvent(world,'sporefall'),g={...e,id:'glass',effect:'glasswind'},active={...world,events:[e,g]};
  for(const city of world.cities){
    const within=cityInRegion(world,e.region,city.id);
    assert.deepEqual(regionalDemand(active,city.id),{medicine:within?2:0,scrap:within?1:0});
  }
});
test('every regional event has dated start/end news, and multiple personal marks coexist',()=>{
  const w=make();
  for(const effect of REGION_EFFECT_IDS)for(const region of REGION_IDS){
    for(const change of ['started','ended']){
      const dispatch=regionalDispatch(region,effect,change);
      assert.ok(dispatch.includes(REGIONS[region].name));
      const parts=radioVoiceParts(dispatch);
      if(['dust-storm','glasswind','sporefall'].includes(effect))assert.deepEqual(parts,[regionalDispatchKey(region,effect,change)]);
      else assert.deepEqual(parts,[`sector-${region}`,`${effect}-${change==='started'?'start':'end'}`]);
    }
  }
  const marks=REGION_EFFECT_IDS.map(effect=>({region:'flint',effect}));
  assert.deepEqual(normalizeRegionNotes([...marks,marks[0],{region:'flint',effect:'incorrect'}]),marks);
  assert.deepEqual(w.events,[]);
});

test('regional warnings reach towns across the basin and remain replayable on the day heard',async()=>{
  const {receiveJournalRadio}=await import('../src/lib/journal.ts');
  const {notebookItems,notebookPages}=await import('../src/lib/notebook.ts');
  const {notebookTimeline,revealedNotes}=await import('../src/lib/notebookTimeline.ts');
  const {dueReception}=await import('../src/lib/receptionAudio.ts');
  const world=make(),e=createDustStorm(world),far=world.cities.find(c=>!regionRoads(world,e.region).some(r=>r.from===c.id||r.to===c.id));
  assert.ok(far);
  const active=publishRadio({...world,tick:world.tick+1,events:[e]});
  const report=active.radioReports.find(r=>r.id===e.id+':started');
  assert.ok(inRadioRange(active,far.id,report));
  const player=receiveJournalRadio(active,{cityId:far.id,inv:{water:3},journal:[]});
  const page=notebookPages(active,player)[0],items=notebookItems(active,page.entries,far.id);
  const warning=items.find(i=>i.key==='report:'+report.id);
  assert.equal(warning.regional,true);
  assert.equal(warning.kind,'radio');
  assert.ok(radioVoiceParts(warning.text).length);
  assert.match(warning.text,/^Report from Day /);
  assert.ok(warning.text.includes(REGIONS[e.region].name));
  const queue=notebookTimeline(items,1000),first=queue.find(i=>i.key===warning.key);
  assert.equal(first.speechAt,undefined);
  assert.equal(first.endsAt,first.startsAt);
  assert.deepEqual(first.lettersAt,[]);
  const heard=new Set();
  assert.equal(dueReception(queue,first.startsAt,heard).some(i=>i.key===warning.key),true);
  assert.equal(dueReception(queue,first.startsAt+1,heard).some(i=>i.key===warning.key),false);
  assert.equal(revealedNotes(queue,first.endsAt).find(i=>i.key===warning.key).text,warning.text);
  assert.equal(receiveJournalRadio(active,player).journal.filter(i=>i.report?.id===report.id).length,1);
  const ended=publishRadio({...active,tick:e.endsAt});
  const after=receiveJournalRadio(ended,player);
  const end=notebookItems(ended,notebookPages(ended,after)[0].entries,far.id).find(i=>i.key==='report:'+e.id+':ended');
  assert.equal(end.kind,'radio');
  assert.ok(radioVoiceParts(end.text).length);
  assert.match(end.text,/settled/);
});
test('modular regional dispatches get the normal waveform and receipt cue',async()=>{
  const {notebookItems}=await import('../src/lib/notebook.ts');
  const {notebookTimeline}=await import('../src/lib/notebookTimeline.ts');
  const {dueReception}=await import('../src/lib/receptionAudio.ts');
  const w=make(),report={id:'swarm',kind:'region',effect:'needlefly',region:'flint',change:'started',day:w.tick,availableAt:w.tick};
  const [item]=notebookItems(w,[{kind:'radio',day:w.tick,report,detail:''}]);
  assert.equal(item.kind,'radio');assert.match(item.text,/Needleflies/);
  assert.deepEqual(radioVoiceParts(item.text),['sector-flint','needlefly-start']);
  const queue=notebookTimeline([item],0);
  assert.equal(dueReception(queue,10000,new Set()).length,1);
});
test('all five regional options stay inside the viewport at every corner',async()=>{
  const {regionMenuPosition}=await import('../src/lib/regionMenu.ts');
  for(const viewport of [{width:1440,height:900},{width:360,height:640},{width:320,height:260}]){
    const box={width:178,height:Math.min(194,viewport.height-16)};
    for(const [left,top] of [[0,0],[viewport.width-70,0],[0,viewport.height-30],[viewport.width-70,viewport.height-30],[viewport.width/2,viewport.height/2]]){
      const p=regionMenuPosition({left,top,bottom:top+24,width:70},box,viewport);
      assert.ok(p.left>=8&&p.left+box.width<=viewport.width-8);
      assert.ok(p.top>=8&&p.top+box.height<=viewport.height-8);
    }
  }
});
