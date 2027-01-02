import {feed,freezeFeed,isReceipt} from '../src/lib/feed.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCircuitGraph,CITY_PAIRS,forwardRoad} from '../src/lib/graph.ts';
import {newGame,journey,rest,settleFirmBarter} from '../src/lib/playerRules.ts';
import {influenceOf,shiftInfluence} from '../src/lib/factions.ts';
import {availableContracts,acceptContract,deliverContract} from '../src/lib/contracts.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {advanceFreight} from '../src/lib/freight.ts';
import {publishRadio} from '../src/lib/broadcasts.ts';
import {receiveJournalRadio} from '../src/lib/journal.ts';
import {notebookItems,notebookPages} from '../src/lib/notebook.ts';
import {proposeBazaarOffer,offerKey,liveOffer} from '../src/lib/bazaar.ts';
import {advanceNeeds,satisfyNeeds} from '../src/lib/survival.ts';
import {arrivalGift} from '../src/lib/gifts.ts';
import {GOOD_IDS,WAREHOUSE_CAPACITY} from '../src/lib/markets.ts';
const game=seed=>newGame(seed);
test('five pairs form a closed directed ring: two choices, no backtracking, 20 roads',()=>{
  const {cities,roads}=createCircuitGraph();
  assert.equal(cities.length,10); assert.equal(roads.length,20);
  for(let i=0;i<CITY_PAIRS.length;i++)for(const from of CITY_PAIRS[i]){
    assert.deepEqual(cities.find(c=>c.id===from).neighbors,[...CITY_PAIRS[(i+1)%5]]);
    for(const to of CITY_PAIRS[(i+1)%5]){assert.ok(forwardRoad(from,to,roads)); assert.equal(forwardRoad(to,from,roads),undefined);}
  }
  const {world,player}=game(123);
  const prior=world.roads.find(r=>r.to===player.cityId);
  assert.equal(journey(world,player,prior.from),null);
});
test('initial influence 40–60, conserves 100%, no battle or exile over 66 days',()=>{
  for(let seed=0;seed<5;seed++){
    let {world,player}=game(seed);
    for(const city of world.cities){const share=influenceOf(world,city.id);assert.ok(share.north>=40&&share.north<=60);assert.equal(share.north+share.south,100);}
    const initial={...world.war.influence};
    for(let day=0;day<66;day++)world=advanceWorld(world);
    assert.deepEqual(world.war.influence,initial);assert.equal(world.war.captures,undefined);assert.equal(world.war.winner,undefined);assert.equal(world.war.nextBattleAt,undefined);
    assert.deepEqual(availableContracts(world,{...player,reputation:{north:-100,south:-100}}),availableContracts(world,player));
    for(const state of Object.values(world.cityStates))for(const good of GOOD_IDS)assert.ok(state.stock[good]>=0&&state.stock[good]<=WAREHOUSE_CAPACITY);
  }
});
test('faction contracts both visible, delivery alters only local influence; civic neutral',()=>{
  let {world,player}=game(8);
  const city=player.cityId;
  const offers=['north','south','civic'].map((issuer,i)=>({id:'test'+i,cityId:city,faction:issuer==='south'?'south':'north',good:'medicine',quantity:2,rewardGood:'fuel',rewardQuantity:2,offeredAt:0,expiresAt:4,strategic:false,...(issuer==='civic'?{civic:'Clinic'}:{})}));
  world={...world,war:{...world.war,offers},cityStates:{...world.cityStates,[city]:{...world.cityStates[city],stock:{...world.cityStates[city].stock,fuel:12,medicine:0}}}};
  player={...player,inv:{medicine:6},reputation:{north:30,south:0}};
  assert.equal(availableContracts(world,player).length,3);
  for(const offer of offers){
    const before=influenceOf(world,city),rep={...player.reputation};
    const accepted=acceptContract(world,player,offer.id);assert.ok(accepted);
    const delivered=deliverContract(accepted.world,accepted.player,offer.id);assert.ok(delivered);
    ({world,player}=delivered);
    assert.equal(influenceOf(world,city).north,before.north+(offer.civic?0:offer.faction==='north'?2:-2));
    if(offer.civic)assert.deepEqual(player.reputation,rep);else assert.equal(player.reputation[offer.faction],rep[offer.faction]+12);
  }
  assert.deepEqual(availableContracts(shiftInfluence(world,city,'south',80),player),availableContracts(world,player));
});
test('supplies consumed automatically; textiles never eaten; overdue receipt consumes exactly one',()=>{
  let player={cityId:'a',inv:{water:1,food:7}};
  for(let d=1;d<=4;d++)player=advanceNeeds(player,d);
  assert.equal(player.inv.water,undefined);assert.equal(player.inv.food,7);
  for(let d=5;d<=8;d++)player=advanceNeeds(player,d);
  assert.equal(player.survival.notices.at(-1).kind,'missing');
  player=satisfyNeeds({...player,inv:{...player.inv,water:2}},8);
  assert.equal(player.inv.water,1);assert.equal(player.survival.days.water,0);
  player=satisfyNeeds(player,8);assert.equal(player.inv.water,1);
});
test('no daily offer cap, five live, valid physical quantities, no immediate duplicate',()=>{
  const {world,player}=game(1);
  let offers=[];
  for(let sequence=0;sequence<60;sequence++){
    const next=proposeBazaarOffer(world,player,offers,sequence);
    assert.ok(next,`offer ${sequence}`);
    assert.ok(!offers.slice(-15).some(o=>offerKey(o)===offerKey(next)));
    assert.ok(settleFirmBarter(world,player,next.give,next.take));
    offers.push({...next,status:'declined'});
  }
  const live=[];
  for(let i=0;i<5;i++){const o=proposeBazaarOffer(world,player,live,i);assert.ok(o);live.push({...o,status:'active'});}
  assert.equal(live.filter(liveOffer).length,5);assert.equal(proposeBazaarOffer(world,player,live,6),null);
});
test('real freight receipt increases reserve, full robbery delivers nothing and is noted',()=>{
  const {world,player}=game(22);
  const from=player.cityId,to=world.roads.find(r=>r.from===from).to;
  const base={...world,events:[],tick:2,roads:[{from,to,length:1,risk:0}],caravans:[{id:'magic',origin:from,destination:to,cityId:from,good:'medicine',quantity:5,leg:{to,length:1,remaining:1,departedAt:1},escorted:false}],freightOrders:{day:1,orders:[]},cityStates:{...world.cityStates,[to]:{...world.cityStates[to],stock:{...world.cityStates[to].stock,medicine:0}}}};
  const safe=advanceFreight(base,()=>false);assert.equal(safe.cityStates[to].stock.medicine,5);assert.equal(safe.deliveries[0].quantity,5);
  let lost;for(let seed=0;seed<100&&!lost;seed++){const result=advanceFreight({...base,seed,roads:[{...base.roads[0],risk:1}]},()=>false);if(result.freightLosses.some(l=>l.caravanId==='magic'))lost=result;}
  assert.ok(lost);assert.equal(lost.cityStates[to].stock.medicine,0);assert.equal(lost.freightLosses.find(l=>l.caravanId==='magic').quantity,5);
  const news=receiveJournalRadio(publishRadio(lost),{...player,cityId:to,journal:[],reports:[]});
  assert.ok(news.journal.some(e=>e.report?.kind==='freight_loss'));
  const page=notebookPages(lost,news)[0];assert.ok(notebookItems(lost,page.entries,to).some(item=>item.text.includes('robbed a convoy')&&item.kind==='text'));
});
test('gifts consume city stock, never repeat during cooldown',()=>{
  let gifted;
  for(let seed=0;seed<100&&!gifted;seed++){const {world,player}=game(seed);const p={...player,inv:{}};const output=arrivalGift(world,p);if(Object.keys(output.player.inv).length)gifted={world,p,output};}
  assert.ok(gifted);const {world,p,output}=gifted;
  const good=Object.keys(output.player.inv)[0];
  assert.equal(output.world.cityStates[p.cityId].stock[good],world.cityStates[p.cityId].stock[good]-1);
  assert.deepEqual(arrivalGift(output.world,output.player),output);
  const page=notebookPages(output.world,output.player)[0];
  const items=notebookItems(output.world,page.entries,page.cityId);
  const saved=freezeFeed(output.world,output.player,100,15000);
  for(const market of [false,true]){
    const notes=feed(output.world,{...output.player,market,feed:market?saved:undefined},100,items);
    const gifts=notes.filter(n=>n.text.includes('as a gift.'));
    assert.equal(gifts.length,1);
    if(!market)assert.ok(isReceipt(gifts[0]));
    assert.equal(gifts[0].startsAt,market?-Infinity:10100);
  }
});
test('store no longer requires Trade tab; persistence keeps route annotations',async()=>{
  const data=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}});
  const {useGameStore}=await import('../src/state/store.ts');
  const get=()=>useGameStore.getState();
  get().initializeGame(3);get().beginCampaign();
  get().visit();
  assert.ok(get().nextBazaarOffer());const offer=get().bazaarOffers[0];get().revealBazaarOffer(offer.id);assert.equal(get().bazaarOffers[0].status,'active');
  const target=get().world.roads.find(r=>r.from===get().player.cityId).to;
  get().toggleRouteAnnotation(target,'Shortage: Supplies');
  assert.ok(get().player.routeAnnotations[`${get().player.cityId}:${target}`].includes('Shortage: Supplies'));
  get().toggleRouteAnnotation(target,'Shortage: Supplies');assert.equal(get().player.routeAnnotations[`${get().player.cityId}:${target}`].length,0);
  const other=get().world.roads.filter(r=>r.from===get().player.cityId)[1].to;
  const notes=['Patrol','Bandits','Dust storm','Shortage: Supplies','Surplus: Ammo','Caravan: Fuel Cells','Surplus: Medpacks'];
  for(const note of notes)get().toggleRouteAnnotation(target,note);
  assert.deepEqual(get().player.routeAnnotations[`${get().player.cityId}:${target}`],notes.slice(0,6));
  get().toggleRouteAnnotation(other,notes[6]);
  assert.deepEqual(get().player.routeAnnotations[`${get().player.cityId}:${other}`],[notes[6]]);
  get().toggleRouteAnnotation(target,notes[0]);get().toggleRouteAnnotation(target,notes[6]);
  assert.deepEqual(get().player.routeAnnotations[`${get().player.cityId}:${target}`],notes.slice(1));
});
test('a known caravan loss is delivered to Notes after choosing the other branch',()=>{
  const {world,player}=game(41);
  const from=player.cityId,[out,other]=world.roads.filter(r=>r.from===from);
  const sighting={id:`sighting:freight:0:${from}:0:${from}:${out.to}`,day:0,availableAt:0,kind:'caravan',from,to:out.to,good:'medicine'};
  const report={id:`loss:freight:0:${from}:1:${from}:${out.to}`,day:1,availableAt:1,kind:'freight_loss',from,to:out.to,good:'medicine'};
  const next=receiveJournalRadio({...world,tick:1,events:[],radioReports:[report]}, {...player,cityId:other.to,journal:[{day:0,kind:'radio',title:'',detail:'',cityId:from,report:sighting}],reports:[sighting]});
  assert.ok(next.journal.some(e=>e.report?.id===report.id));
});
test('the actual app renders two road tabs, a selected road and current-city influence, floating barter',async()=>{
  const {createServer}=await import('vite');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {createElement}=await import('react');
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const get=()=>useGameStore.getState();
    get().initializeGame(2);get().beginCampaign();
    get().visit();
    assert.ok(get().nextBazaarOffer());get().revealBazaarOffer(get().bazaarOffers[0].id);
    Object.assign(useGameStore.getInitialState(),get());
    const html=renderToStaticMarkup(createElement(App));
    assert.equal((html.match(/class="route-card"/g)??[]).length,1);
    assert.equal((html.match(/id="road-tab-\d"/g)??[]).length,2);
    assert.match(html,/Road to /);
    assert.match(html,/House Vareth \d+%/);
    assert.match(html,/The Union \d+%/);
    assert.doesNotMatch(html,/Wait 1 day/);
    assert.match(html,/>Notes<\/button>/);
    assert.doesNotMatch(html,/>Travel alone<\/button>/);
    assert.match(html,/class="market-offer"/);
    assert.match(html,/Decline/);
    assert.doesNotMatch(html,/class="world-map"|>Trade<\/button>/);
    get().visit();
    const target=get().world.roads.find(r=>r.from===get().player.cityId).to;
    for(const note of ['Patrol','Bandits','Dust storm','Shortage: Supplies','Surplus: Ammo','Caravan: Fuel Cells','Surplus: Medpacks'])get().toggleRouteAnnotation(target,note);
    Object.assign(useGameStore.getInitialState(),get());
    const full=renderToStaticMarkup(createElement(App));
    assert.equal((full.match(/class="route-note"/g)??[]).length,6);
    assert.doesNotMatch(full,/Add note…/);
    assert.match(full,/>Hire guards<\/button>/);
    assert.match(full,/>Travel alone<\/button>/);
    assert.match(full,/>Wait 1 day<\/button>/);
    // Render a real settled contract on this same page, not a mock CSS label.
    const city=get().player.cityId;
    const {world,player}=get();
    const offer={id:'completed-fixture',cityId:city,faction:'north',good:'medicine',quantity:4,rewardGood:'fuel',rewardQuantity:6,offeredAt:world.tick,expiresAt:world.tick+4,strategic:false};
    const prepared={...world,war:{...world.war,offers:[offer]},cityStates:{...world.cityStates,[city]:{...world.cityStates[city],stock:{...world.cityStates[city].stock,medicine:0,fuel:12}}}};
    const accepted=acceptContract(prepared,{...player,inv:{...player.inv,medicine:4}},offer.id);
    assert.ok(accepted);
    const delivered=deliverContract(accepted.world,accepted.player,offer.id);
    assert.ok(delivered);
    useGameStore.setState({...delivered,notebookArrivals:{[world.tick]:0}});
    Object.assign(useGameStore.getInitialState(),get());
    const {default:Book}=await vite.ssrLoadModule("/src/components/TravelNotebook.tsx");const finished=renderToStaticMarkup(createElement(Book,{world:delivered.world,player:delivered.player,journal:false,arrivals:{[world.tick]:0}}));
    assert.doesNotMatch(renderToStaticMarkup(createElement(Book,{world:delivered.world,player:delivered.player,journal:true,arrivals:{[world.tick]:0}})),/journal-delivery/);
    assert.match(finished,/journal-delivery--completed/);
    assert.doesNotMatch(finished,/Payment received/);
  }finally{await vite.close();}
});

test('new circuit contracts request meaningful cargo, with real escrow and warehouse capacity',async()=>{
  const {refreshContracts,MIN_CIRCUIT_DELIVERY,MAX_CIRCUIT_DELIVERY}=await import('../src/lib/contracts.ts');
  let total=0,sum=0,large=0;
  for(let seed=0;seed<100;seed++){
    const {world}=game(seed);
    for(const offer of world.war.offers){
      const stock=world.cityStates[offer.cityId].stock;
      assert.ok(offer.quantity>=MIN_CIRCUIT_DELIVERY&&offer.quantity<=MAX_CIRCUIT_DELIVERY);
      assert.ok(stock[offer.good]+offer.quantity<=24);
      assert.ok(stock[offer.rewardGood]-4>=offer.rewardQuantity);
      assert.ok(offer.rewardQuantity>=Math.ceil(offer.quantity*1.5));
      total++;sum+=offer.quantity;if(offer.quantity>=5)large++;
    }
    const old={...world.war.offers[0],id:'circuit:legacy-small',quantity:1,rewardQuantity:2};
    const revised=refreshContracts({...world,war:{...world.war,offers:[old]}});
    assert.ok(!revised.war.offers.some(o=>o.quantity<MIN_CIRCUIT_DELIVERY));
  }
  assert.ok(total>2000&&sum/total>3.5&&large>100);
});

test('all city notebook headings use current trade terminology and the route page has no scrolling',async()=>{
  const {SETTLEMENTS}=await import('../src/lib/ambience.ts');
  const {readFileSync}=await import('node:fs');
  assert.equal(Object.keys(SETTLEMENTS).length,12);
  for(const {landmark} of Object.values(SETTLEMENTS)){
    assert.doesNotMatch(landmark,/\b(?:imported water|drinking water is hauled|cartridge works|imported food|spare parts|medicine is imported|fuel runs)\b/i);
  }
  const styles=readFileSync(new URL('../src/components/Routes.css',import.meta.url),'utf8');
  assert.match(styles,/\.routes-page\{[^}]*overflow:hidden/);
  assert.match(styles,/\.route-cards\{[^}]*overflow:hidden/);
  assert.match(styles,/\.route-actions\{[^}]*flex:none/);
});

test('only the current city and two immediate branches offer new deliveries',()=>{
  const {world,player}=game(59);
  const targets=new Set([player.cityId,...world.roads.filter(r=>r.from===player.cityId).map(r=>r.to)]);
  const offers=world.cities.map((city,i)=>({id:'range-'+i,cityId:city.id,faction:'north',good:'medicine',quantity:1,rewardGood:'fuel',rewardQuantity:1,offeredAt:0,expiresAt:100,strategic:false}));
  const scenario={...world,war:{...world.war,offers},cityStates:Object.fromEntries(Object.entries(world.cityStates).map(([id,s])=>[id,{...s,stock:{...s.stock,fuel:12}}]))};
  const available=availableContracts(scenario,player);
  assert.deepEqual(new Set(available.map(o=>o.cityId)),targets);
  const distant=offers.find(o=>!targets.has(o.cityId));
  const withOld={...player,journal:[{day:world.tick,kind:'delivery',title:'',detail:'',delivery:{offer:distant}}]};
  assert.ok(!notebookPages(scenario,withOld)[0].entries.some(e=>e.delivery?.offer.id===distant.id));
  const accepted={...withOld,contracts:[{...distant,acceptedAt:world.tick,dueAt:world.tick+6}]};
  assert.ok(notebookPages(scenario,accepted)[0].entries.some(e=>e.delivery?.offer.id===distant.id&&e.delivery.acceptedAt===world.tick));
});

test('reports are scoped to outgoing roads, next cities, dust, and useful incoming freight ETA',async()=>{
  const {localReports}=await import('../src/lib/intelligence.ts');
  const {travelDays,REGION_IDS,roadInRegion}=await import('../src/lib/regions.ts');
  const {world,player}=game(86);
  const outgoing=world.roads.filter(r=>r.from===player.cityId),road=outgoing[0],prior=world.roads.find(r=>r.to===player.cityId);
  const remote=world.cities.find(c=>c.id!==player.cityId&&!outgoing.some(r=>r.to===c.id));
  const tick=5,base={...world,tick,events:[]};
  const record=(id,extra)=>({id,day:tick,availableAt:tick,...extra});
  const region=REGION_IDS.find(r=>outgoing.some(e=>roadInRegion(base,e,r)));
  const stormRoad=outgoing.find(e=>roadInRegion(base,e,region));
  const wrongRegion=REGION_IDS.find(r=>!outgoing.some(e=>roadInRegion(base,e,r)));
  const source=world.roads.find(r=>r.to===road.to&&r.from!==player.cityId)?.from;
  const eta=tick+travelDays(base,road);
  const reports=[
    record('market-next',{kind:'market',cityId:road.to,good:'fuel',condition:'scarce'}),
    record('market-remote',{kind:'market',cityId:remote.id,good:'medicine',condition:'abundant'}),
    record('incoming-patrol',{kind:'patrol',from:prior.from,to:prior.to,change:'started',routine:true}),
    record('outgoing-patrol',{kind:'patrol',from:road.from,to:road.to,change:'started',routine:true}),
    record('sighting:safe:5:'+source+':'+road.to,{kind:'caravan',from:source,to:road.to,good:'medicine',expectedArrival:eta}),
    record('sighting:late:5:'+source+':'+road.to,{kind:'caravan',from:source,to:road.to,good:'fuel',expectedArrival:eta+1}),
    record('sighting:wrong:5:'+prior.from+':'+prior.to,{kind:'caravan',from:prior.from,to:prior.to,good:'ammo',expectedArrival:eta}),
    record('right-dust',{kind:'region',region,effect:'dust-storm',change:'started',route:{from:stormRoad.from,to:stormRoad.to}}),
    record('obsolete-effect',{kind:'region',region,effect:'needlefly',change:'started',route:{from:stormRoad.from,to:stormRoad.to}}),
    ...(wrongRegion?[record('remote-dust',{kind:'region',region:wrongRegion,effect:'dust-storm',change:'started',route:{from:prior.from,to:prior.to}})]:[])
  ];
  const fixture={...base,radioReports:reports};
  const allowed=localReports(fixture,player.cityId).map(r=>r.id);
  assert.deepEqual(allowed,['market-next','outgoing-patrol',reports[4].id,'right-dust']);
  const received=receiveJournalRadio(fixture,{...player,journal:[],reports:[]});
  assert.ok(received.journal.some(n=>n.report?.id==='right-dust'));
  const old={...received,journal:[...received.journal,{day:tick,kind:'radio',title:'',detail:'',report:reports[1]}]};
  const visible=notebookPages(fixture,old)[0].entries;
  assert.ok(!visible.some(e=>e.report?.id==='market-remote'));
  assert.ok(!visible.some(e=>e.report?.id==='incoming-patrol'));
});

test('caravan ETA published from actual remaining travel days, known robbery suppresses misleading sighting',async()=>{
  const {localReports}=await import('../src/lib/intelligence.ts');
  let {world,player}=game(97);
  const road=world.roads.find(r=>r.from===player.cityId);
  const other=world.roads.find(r=>r.to===road.to&&r.from!==player.cityId);
  world={...world,tick:10,events:[],radioReports:[],caravans:[{id:'eta',origin:other.from,destination:road.to,cityId:other.from,good:'medicine',quantity:5,leg:{to:road.to,length:1,remaining:1,departedAt:10}}]};
  for(let seed=0;seed<100;seed++){const result=publishRadio({...world,seed});if(result.radioReports.some(r=>r.kind==='caravan')){world=result;break;}}
  const sighting=world.radioReports.find(r=>r.kind==='caravan');assert.ok(sighting);assert.equal(sighting.expectedArrival,11);
  assert.ok(localReports(world,player.cityId).some(r=>r.id===sighting.id));
  const loss={id:`loss:eta:10:${other.from}:${road.to}`,kind:'freight_loss',day:10,availableAt:10,from:other.from,to:road.to,good:'medicine'};
  assert.ok(!localReports({...world,radioReports:[...world.radioReports,loss]},player.cityId).some(r=>r.id===sighting.id));
});

test('six commodities have a complete new voice cue for each merchant, the player and every market/freight condition',async()=>{
  const {NEWS_CLIPS}=await import('../src/lib/newsSpeechBank.ts');
  const {TRADE_VOICE_BANK}=await import('../src/lib/tradeVoiceBank.ts');
  const {newsSpeech,newsSpeechDuration}=await import('../src/lib/newsSpeech.ts');
  const {existsSync}=await import('node:fs');
  for(const good of GOOD_IDS){
    for(const actor of [...Array.from({length:6},(_,i)=>`merchant-${i}`),'player']){
      const clip=TRADE_VOICE_BANK[actor][good];assert.ok(clip);assert.ok(clip[2]>0);assert.ok(existsSync(new URL('../public/assets/'+clip[0],import.meta.url)));
    }
    for(const key of ['scarce','abundant','normal','recovered','cargo','loss','fire-good','breakdown-started','breakdown-ended']){
      const clip=NEWS_CLIPS[`${key}-${good}`];assert.ok(clip);assert.ok(existsSync(new URL('../public/assets/'+clip[0],import.meta.url)));
    }
    const speech=newsSpeech({kind:'market',day:1,cityId:'rust_town',good,condition:'scarce'});
    assert.ok(speech);assert.ok(newsSpeechDuration(speech)>1);
  }
});
test('every directed route has recorded patrol, bandit and route-specific dust start/end',async()=>{
  const {radioVoiceParts,radioClip}=await import('../src/lib/radioVoice.ts');
  const {reportDescription}=await import('../src/lib/newsText.ts');
  const {REGION_IDS}=await import('../src/lib/regions.ts');
  const {GANGS}=await import('../src/lib/gangs.ts');
  const {existsSync}=await import('node:fs');
  const {world}=game(101);
  for(const r of world.roads)for(const kind of ['patrol','bandits'])for(const change of ['started','ended'])for(const gangId of Object.keys(GANGS)){
    const report={kind,change,from:r.from,to:r.to,day:0,routine:true,gangId};
    const parts=radioVoiceParts(reportDescription(world,report).detail);
    assert.equal(parts.length,2);
    assert.equal(parts[0],`radio-destination-${r.to}`);
    for(const part of parts)assert.ok(existsSync(new URL('../public/assets/'+radioClip(part)[0],import.meta.url)));
  }
  for(const road of world.roads)for(const change of ['started','ended']){
    const report={kind:'region',region:REGION_IDS[0],effect:'dust-storm',change,day:0,route:{from:road.from,to:road.to}};
    const text=reportDescription(world,report).detail;
    const destination=world.cities.find(c=>c.id===road.to).name;
    assert.ok(text.startsWith(`Road to ${destination}.`));
    const parts=radioVoiceParts(text);
    assert.deepEqual(parts,[`radio-destination-${road.to}`,`radio-dust-${change==='started'?'start':'end'}`]);
    for(const part of parts)assert.ok(existsSync(new URL('../public/assets/'+radioClip(part)[0],import.meta.url)));
  }
  assert.ok(existsSync(new URL('../public/assets/notebook/v4-radio-receiver.mp3',import.meta.url)));
});

test('market rumors can contradict on one day, but stock has only one truth and yesterday is discarded',async()=>{
  const {publishMarketRumors,marketCondition,knownMarketRumors}=await import('../src/lib/marketRumors.ts');
  const {world,player}=game(61);
  const road=world.roads.find(r=>r.from===player.cityId);
  const tick=8;
  const state=world.cityStates[road.to];
  const base={...world,tick,radioReports:[],cityStates:{...world.cityStates,[road.to]:{...state,stock:{...state.stock,fuel:0,medicine:24}}}};
  let fixture,claim;
  for(let seed=0;seed<100&&!fixture;seed++){
    const result=publishMarketRumors({...base,seed});
    const rumors=result.radioReports.filter(r=>r.kind==='market'&&r.cityId===road.to);
    for(const r of rumors){
      const group=rumors.filter(other=>other.good===r.good);
      assert.ok(group.some(other=>other.condition===marketCondition(base.cityStates[road.to],r.good)));
      if(group.length===2){fixture=result;claim=r;break;}
    }
    if(fixture)assert.deepEqual(publishMarketRumors(fixture),fixture);
  }
  assert.ok(fixture&&claim);
  const trader=receiveJournalRadio(fixture,{...player,journal:[],reports:[]});
  const matching=knownMarketRumors(fixture,trader,road.to).filter(r=>r.good===claim.good);
  assert.deepEqual(new Set(matching.map(r=>r.condition)),new Set(['scarce','abundant']));
  assert.equal(trader.journal.filter(n=>n.report?.kind==='market'&&n.report.good===claim.good&&n.report.cityId===road.to).length,2);
  const {newsSpeech}=await import('../src/lib/newsSpeech.ts');
  assert.deepEqual(new Set(matching.map(r=>r.rumorVoice)),new Set([0,1]));
  assert.ok(matching.every(r=>!!newsSpeech(r)));
  assert.ok(matching.some(r=>newsSpeech(r).parts[0].startsWith('rumor2-')));
  const next=receiveJournalRadio({...fixture,tick:tick+1,radioReports:[]},trader);
  assert.equal(next.reports.filter(r=>r.kind==='market').length,0);
  assert.equal(next.journal.filter(n=>n.report?.kind==='market').length,0);
  assert.ok(!notebookPages({...fixture,tick:tick+1},next).some(p=>p.entries.some(n=>n.report?.kind==='market')));
});

test('active patrol reports are current and consistent with the real departure risk; withdrawal replaces the old report',async()=>{
  const {roadRisk}=await import('../src/lib/roadThreat.ts');
  const {estimatedRoadRisk}=await import('../src/lib/intelligence.ts');
  const {world,player}=game(64);
  const road=world.roads.find(r=>r.from===player.cityId);
  const patrol={id:'live-patrol',kind:'patrol',from:road.from,to:road.to,startsAt:2,endsAt:5,routine:true};
  let active;
  for(let seed=0;seed<100&&!active;seed++){
    const candidate=publishRadio({...world,seed,tick:4,events:[patrol],radioReports:[]});
    if(candidate.radioReports.filter(r=>r.kind==='patrol').length===1)active=candidate;
  }
  assert.ok(active);
  let traveler=receiveJournalRadio(active,{...player,journal:[],reports:[]});
  assert.ok(traveler.journal.some(n=>n.report?.kind==='patrol'&&n.report.day===4&&n.report.change==='started'));
  assert.equal(estimatedRoadRisk(traveler,road),roadRisk(active,road));
  let ended;
  for(let seed=0;seed<100&&!ended;seed++){
    const candidate=publishRadio({...active,seed,tick:5});
    if(candidate.radioReports.filter(r=>r.kind==='patrol').length===1)ended=candidate;
  }
  assert.ok(ended);
  traveler=receiveJournalRadio(ended,traveler);
  assert.ok(traveler.journal.some(n=>n.report?.kind==='patrol'&&n.report.change==='ended'));
  assert.ok(!traveler.journal.some(n=>n.report?.kind==='patrol'&&n.report.change==='started'));
  assert.equal(estimatedRoadRisk(traveler,road),roadRisk(ended,road));
  let disputed;
  for(let seed=0;seed<100&&!disputed;seed++){
    const candidate=publishRadio({...world,seed,tick:4,events:[patrol],radioReports:[]});
    if(candidate.radioReports.filter(r=>r.kind==='patrol').length===2)disputed=candidate;
  }
  assert.ok(disputed);
  const dueling=receiveJournalRadio(disputed,{...player,journal:[],reports:[]});
  assert.deepEqual(new Set(dueling.journal.filter(n=>n.report?.kind==='patrol').map(n=>n.report.change)),new Set(['started','ended']));
  assert.equal(estimatedRoadRisk(dueling,road),road.risk);
  assert.ok(roadRisk(disputed,road)<road.risk);
});

test('caravan unloads, swaps for real return cargo, and leaves cheap surplus for the player',async()=>{
  const {quoteItem}=await import('../src/lib/markets.ts');
  const {reportDescription}=await import('../src/lib/newsText.ts');
  const {world,player}=game(12);
  const to='rust_town',from=world.cities.find(c=>c.id!==to).id;
  const stock={...world.cityStates[to].stock,medicine:0,scrap:24,water:24,fuel:24};
  const state={...world.cityStates[to],stock};
  const caravan={id:'barter-test',origin:from,destination:to,cityId:from,good:'medicine',quantity:5,leg:{to,length:1,remaining:1,departedAt:1},escorted:false};
  const base={...world,tick:2,events:[],roads:[{from,to,length:1,risk:0}],caravans:[caravan],freightOrders:{day:1,orders:[]},cityStates:{...world.cityStates,[to]:state}};
  const sighting={id:'sighting:barter-test:1:'+from+':'+to,kind:'caravan',from,to,good:'medicine',day:1,availableAt:1,expectedArrival:2};
  assert.equal(reportDescription(base,sighting).detail,'A caravan carrying Medpacks is bound for '+world.cities.find(c=>c.id===to).name+'.');
  const next=advanceFreight(base,()=>false);
  assert.equal(next.cityStates[to].stock.medicine,5);
  assert.ok(quoteItem(next.cityStates[to],'medicine',1,'buy')<quoteItem(state,'medicine',1,'buy'));
  const back=next.caravans.find(c=>c.returning);
  assert.ok(back);
  assert.equal(back.good,'scrap');
  assert.equal(back.destination,from);
  assert.ok(back.quantity>=1&&back.quantity<=3);
  assert.equal(next.cityStates[to].stock.scrap,stock.scrap-back.quantity);
  assert.equal(quoteItem(next.cityStates[to],'scrap',3,'buy'),3);
  const journeyBase={...base,tick:1,radioReports:[sighting],caravans:[caravan]};
  const traveler={...player,cityId:from,inv:{...player.inv,fuel:6,water:4},journal:[],reports:[sighting]};
  const arrived=journey(journeyBase,traveler,to);
  assert.ok(arrived&&arrived.player.cityId===to);
  assert.ok(arrived.world.deliveries.some(d=>d.caravanId==='barter-test'&&d.cityId===to));
});

test('retired introductory relief quest and audio are absent; regular later deliveries remain',async()=>{
  const {removeIntroDelivery}=await import('../src/lib/contracts.ts');
  const {existsSync}=await import('node:fs');
  for(let seed=0;seed<30;seed++){
    const {world,player}=game(seed);
    assert.equal(world.opening,undefined);
    assert.ok(!world.war.offers.some(o=>o.cityId===player.cityId&&o.civic==='Relief office'&&o.offeredAt===0));
    assert.ok(!player.journal.some(n=>n.delivery?.offer.id.startsWith('opening:')));
  }
  const {world,player}=game(3);
  const old={id:'circuit:0:'+player.cityId+':civic',cityId:player.cityId,faction:'north',good:'fuel',quantity:2,rewardGood:'scrap',rewardQuantity:2,offeredAt:0,expiresAt:4,strategic:false,civic:'Relief office'};
  const state=world.cityStates[player.cityId];
  const legacy={...player,contracts:[{...old,acceptedAt:0,dueAt:6}],journal:[...player.journal,{day:0,kind:'delivery',title:'',detail:'',delivery:{offer:old,acceptedAt:0}}]};
  const clean=removeIntroDelivery(world,legacy);
  assert.equal(clean.player.contracts.length,0);
  assert.ok(!clean.player.journal.some(n=>n.delivery?.offer.id===old.id));
  assert.equal(clean.world.cityStates[player.cityId].stock.scrap,Math.min(WAREHOUSE_CAPACITY,state.stock.scrap+2));
  assert.equal(existsSync(new URL('../public/assets/contracts/home-relief-delivered-v2.mp3',import.meta.url)),false);
});

test('storm radio names only immediate affected roads, and overlapping storms never give a lone false clearance',async()=>{
  const {localReports}=await import('../src/lib/intelligence.ts');
  const {REGION_IDS,REGIONS,roadInRegion,activeRegionEffects}=await import('../src/lib/regions.ts');
  const {reportDescription}=await import('../src/lib/newsText.ts');
  const {world,player}=game(25);
  const from='salt_flats',tick=5;
  const outgoing=world.roads.filter(r=>r.from===from);
  const road=outgoing.find(r=>REGION_IDS.filter(id=>roadInRegion(world,r,id)).length>=2);
  assert.ok(road);
  const [a,b]=REGION_IDS.filter(id=>roadInRegion(world,road,id));
  const region=(id,endsAt)=>({id:'test-'+id,kind:'region',effect:'dust-storm',region:id,startsAt:2,endsAt});
  // One region cleared, the second is still affecting this road.
  const base={...world,tick,radioReports:[],events:[region(a,5),region(b,7)]};
  for(let seed=0;seed<20;seed++){
    const published=publishRadio({...base,seed});
    const reports=localReports(published,from).filter(r=>r.kind==='region');
    assert.ok(reports.length>0);
    const target=reports.filter(r=>r.route.to===road.to);
    assert.ok(target.some(r=>r.change==='started'));
    assert.ok(target.length<=2);
    for(const r of reports){
      assert.equal(r.route.from,from);
      assert.ok(outgoing.some(x=>x.to===r.route.to));
      const t=reportDescription(published,r).detail;
      assert.ok(t.includes('Road to '+world.cities.find(c=>c.id===r.route.to).name));
      assert.ok(Object.values(REGIONS).every(area=>!t.includes(area.name)));
      const group=reports.filter(x=>x.route.to===r.route.to);
      const truth=activeRegionEffects(published,r.route).length?'started':'ended';
      assert.ok(group.some(x=>x.change===truth));
      if(group.length===1)assert.equal(r.change,truth);
    }
    const received=receiveJournalRadio(published,{...player,cityId:from,reports:[],journal:[]});
    const radio=notebookItems(published,notebookPages(published,received)[0].entries,from).filter(i=>i.regional);
    assert.equal(radio.length,reports.length);
    assert.ok(radio.every(i=>i.kind==='radio'));
  }
});

test('Ashkar advertises one real delivery per reachable city and keeps accepted orders',async()=>{
  const {postedContracts}=await import('../src/lib/contracts.ts');
  const {receiveNotebook}=await import('../src/lib/notebookReception.ts');
  const {world,player}=game(17);
  const from='salt_flats',tick=3;
  const destinations=[...world.roads.filter(r=>r.from===from).map(r=>r.to),from];
  const offers=destinations.flatMap(cityId=>['north','south','civic'].map(issuer=>({id:`board:${cityId}:${issuer}`,cityId,faction:issuer==='south'?'south':'north',good:'medicine',quantity:2,rewardGood:'fuel',rewardQuantity:2,offeredAt:tick,expiresAt:7,strategic:false,...(issuer==='civic'?{civic:'Clinic'}:{})})));
  const states=Object.fromEntries(Object.entries(world.cityStates).map(([id,s])=>[id,{...s,stock:{...s.stock,fuel:12}}]));
  const base={...world,tick,cityStates:states,radioReports:[],war:{...world.war,offers}};
  const local=offers.filter(o=>o.cityId===from);
  const entries=local.map(offer=>({day:tick,cityId:from,kind:'delivery',title:'',detail:'',delivery:{offer}}));
  const trader={...player,cityId:from,reports:[],contracts:[],journal:entries};
  const posted=postedContracts(base,trader);
  assert.deepEqual(new Set(posted.map(o=>o.cityId)),new Set(destinations));
  assert.equal(posted.length,3);
  assert.deepEqual(new Set(posted.map(o=>o.civic?'civic':o.faction)),new Set(['north','south','civic']));
  const received=receiveNotebook(base,trader);
  const shown=notebookPages(base,received)[0].entries.filter(n=>n.delivery&&!n.delivery.resolution);
  assert.deepEqual(new Set(shown.map(n=>n.delivery.offer.cityId)),new Set(destinations));
  assert.equal(shown.length,3);
  const previouslyAccepted={...local[0],acceptedAt:tick-1,dueAt:tick+5};
  const carried=receiveNotebook(base,{...trader,contracts:[previouslyAccepted]});
  assert.ok(carried.journal.some(n=>n.delivery?.offer.id===previouslyAccepted.id&&n.delivery.acceptedAt===tick-1));
  assert.ok(notebookPages(base,carried)[0].entries.some(n=>n.delivery?.offer.id===previouslyAccepted.id));
});

test('barter offers vary quantities and allow a single bounded merchant premium per city day',async()=>{
  const {quoteBasket}=await import('../src/lib/markets.ts');
  const sum=basket=>Object.values(basket).reduce((a,b)=>a+b,0);
  let total=0,more=0,equal=0,less=0,premiums=0;
  for(let seed=0;seed<16;seed++){
    const {world,player}=game(seed);
    const city=world.cityStates[player.cityId];
    let offers=[],specials=0;
    for(let i=0;i<30;i++){
      const o=proposeBazaarOffer(world,player,offers,i);
      if(!o)break;
      const paid=quoteBasket(city,o.give,'sell'),received=quoteBasket(city,o.take,'buy');
      if(received>paid){
        assert.ok(received*100>=108*paid&&received*100<=120*paid);
        assert.ok(++specials<=1&&i<20);
        assert.deepEqual(proposeBazaarOffer(world,player,offers,i),o);
        premiums++;
      }
      assert.ok(settleFirmBarter(world,player,o.give,o.take));
      const delta=sum(o.take)-sum(o.give);total++;
      if(delta>0)more++;else if(delta===0)equal++;else less++;
      offers.push({...o,status:'declined'});
    }
  }
  assert.equal(total,480);
  assert.ok(premiums>0&&premiums<=16);
  assert.ok(more/total>.30&&equal/total>.20&&less/total<.40,{more,equal,less});
});

test('travel fades a persistent screen layer, with reduced-motion support',async()=>{
  const {readFileSync}=await import('node:fs');
  const css=readFileSync(new URL('../src/App.css',import.meta.url),'utf8');
  const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.match(css,/\.journey-fade\s*\{[^}]*opacity:0[^}]*transition:opacity \.85s ease-in-out/s);
  assert.match(css,/\.journey-fade--dark\s*\{ opacity:1; \}/);
  assert.match(css,/prefers-reduced-motion:reduce[^}]*journey-fade/);
  assert.match(app,/trip\?' journey-fade--dark':''/);
  assert.match(app,/const image=new Image\(\)/);
});

test('old port and factory saves migrate once with cargo and signed jobs intact',async()=>{
  const {migrateCircuit}=await import('../src/lib/saveCleanup.ts');
  const {world,player}=newGame(33);
  const old={...world,cities:[...world.cities,{id:'dunham'},{id:'marlow'}]};
  const moved=migrateCircuit(old,{...player,cityId:'dunham',contracts:[{id:'signed',cityId:'marlow',dueAt:1}]});
  assert.equal(moved.player.cityId,'rust_town');
  assert.deepEqual(moved.player.inv,player.inv);
  assert.equal(moved.player.contracts[0].cityId,'metal_hill');
  assert.equal(moved.player.contracts[0].id,'signed');
  assert.equal(moved.world.cities.length,10);
  assert.deepEqual(migrateCircuit(moved.world,moved.player),moved);
  assert.equal(advanceWorld(moved.world).roads.length,20);
});

test('both route pages belong to one visit, including saves made during flight',async()=>{
 const {useGameStore:store}=await import('../src/state/store.ts');
 const get=store.getState;
 get().initializeGame(15);get().beginCampaign();
 const origin=get().player.cityId;
 const [a,b]=get().world.roads.filter(r=>r.from===origin);
 const next=get().world.roads.find(r=>r.from===a.to);
 const stale=`${a.to}:${next.to}`;
 store.setState({player:{...get().player,tank:6,mods:{tank:true},inv:{ammo:10,water:10,food:10,fuel:10},routeAnnotations:{[stale]:['Patrol']}}});
 for(const note of ['Patrol','Bandits','Dust storm','Caravan: Ammo'])get().toggleRouteAnnotation(a.to,note);
 get().toggleRouteAnnotation(b.to,'Surplus: Ammo');
 get().visit();get().visit();get().doTick();
 await store.persist.rehydrate();
 assert.equal(get().player.routeAnnotations[stale],undefined);
 assert.equal(get().player.routeAnnotations[`${origin}:${a.to}`].length,4);
 assert.equal(get().player.routeAnnotations[`${origin}:${b.to}`].length,1);
 assert.equal(get().startTravel(origin),false);
 assert.equal(Object.keys(get().player.routeAnnotations).length,2);
 store.setState({player:{...get().player,routeAnnotations:{...get().player.routeAnnotations,[stale]:['Bandits']}}});
 get().setEscortOpen(true);assert.ok(get().startTravel(a.to,true));
 assert.deepEqual(get().player.routeAnnotations,{});
 await store.persist.rehydrate();
 assert.equal(get().player.cityId,a.to);
 assert.deepEqual(get().player.routeAnnotations,{});
});
