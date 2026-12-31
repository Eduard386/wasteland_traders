import test from 'node:test';
import assert from 'node:assert/strict';
import {createCircuitGraph,CITY_PAIRS,forwardRoad} from '../src/lib/graph.ts';
import {newGame,journey,rest,settleFirmBarter} from '../src/lib/playerRules.ts';
import {influenceOf,canEnter,shiftInfluence} from '../src/lib/war.ts';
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
const game=seed=>newGame(seed,true,false,true);
test('six pairs form a closed directed ring: two choices, no backtracking, 24 roads',()=>{
  const {cities,roads}=createCircuitGraph();
  assert.equal(cities.length,12); assert.equal(roads.length,24);
  for(let i=0;i<CITY_PAIRS.length;i++)for(const from of CITY_PAIRS[i]){
    assert.deepEqual(cities.find(c=>c.id===from).neighbors,[...CITY_PAIRS[(i+1)%6]]);
    for(const to of CITY_PAIRS[(i+1)%6]){assert.ok(forwardRoad(from,to,roads)); assert.equal(forwardRoad(to,from,roads),undefined);}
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
    assert.deepEqual(world.war.influence,initial);assert.equal(world.war.captures.length,0);assert.equal(world.war.winner,undefined);
    assert.ok(canEnter(world,{...player,reputation:{north:-100,south:-100}},player.cityId));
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
  assert.ok(canEnter(shiftInfluence(world,city,'south',80),player,city));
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
});
test('store no longer requires Trade tab; persistence keeps route annotations',async()=>{
  const data=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}});
  const {useGameStore}=await import('../src/state/store.ts');
  const get=()=>useGameStore.getState();
  get().initializeGame(3);get().beginCampaign();
  assert.ok(get().nextBazaarOffer());const offer=get().bazaarOffers[0];get().revealBazaarOffer(offer.id);assert.equal(get().bazaarOffers[0].status,'active');
  const target=get().world.roads.find(r=>r.from===get().player.cityId).to;
  get().toggleRouteAnnotation(target,'Shortage: Supplies');
  assert.ok(get().player.routeAnnotations[`${get().player.cityId}:${target}`].includes('Shortage: Supplies'));
  get().toggleRouteAnnotation(target,'Shortage: Supplies');assert.equal(get().player.routeAnnotations[`${get().player.cityId}:${target}`].length,0);
});
test('a known caravan loss is delivered to Notes after choosing the other branch',()=>{
  const {world,player}=game(41);
  const from=player.cityId,[out,other]=world.roads.filter(r=>r.from===from);
  const sighting={id:`sighting:freight:0:${from}:0:${from}:${out.to}`,day:0,availableAt:0,kind:'caravan',from,to:out.to,good:'medicine'};
  const report={id:`loss:freight:0:${from}:1:${from}:${out.to}`,day:1,availableAt:1,kind:'freight_loss',from,to:out.to,good:'medicine'};
  const next=receiveJournalRadio({...world,tick:1,events:[],radioReports:[report]}, {...player,cityId:other.to,journal:[{day:0,kind:'radio',title:'',detail:'',cityId:from,report:sighting}],reports:[sighting]});
  assert.ok(next.journal.some(e=>e.report?.id===report.id));
});
test('the actual app renders two route cards, both influences and floating barter, no old atlas or Trade tab',async()=>{
  const {createServer}=await import('vite');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {createElement}=await import('react');
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const get=()=>useGameStore.getState();
    get().initializeGame(2);get().beginCampaign();
    assert.ok(get().nextBazaarOffer());get().revealBazaarOffer(get().bazaarOffers[0].id);
    Object.assign(useGameStore.getInitialState(),get());
    const html=renderToStaticMarkup(createElement(App));
    assert.equal((html.match(/class="route-card"/g)??[]).length,2);
    assert.match(html,/House Vareth \d+%/);
    assert.match(html,/The Union \d+%/);
    assert.match(html,/Wait 1 day/);
    assert.match(html,/class="market-offer"/);
    assert.match(html,/Decline/);
    assert.doesNotMatch(html,/class="world-map"|>Trade<\/button>/);
  }finally{await vite.close();}
});
