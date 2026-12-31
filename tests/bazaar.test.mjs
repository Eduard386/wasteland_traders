import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';
import { BAZAAR_SPEECH_BANK } from '../src/lib/bazaarSpeechBank.ts';
import { COMPOUND_SPEECH_BANK } from '../src/lib/bazaarCompoundSpeechBank.ts';
import { notebookItems, notebookPages } from '../src/lib/notebook.ts';
import { notebookTimeline, revealedNotes, isNotebookWriting } from '../src/lib/notebookTimeline.ts';
import { newGame, canTrade, barter } from '../src/lib/playerRules.ts';
import { quoteBasket, GOOD_IDS, withStock } from '../src/lib/markets.ts';
import { proposeBazaarOffer, bazaarCandidates, offerBasket, offerKey, offerText, offerSpeech, offerRecording, merchantName, refreshOffers, liveOffer, MAX_LIVE_OFFERS, MAX_DAILY_OFFERS, MERCHANTS } from '../src/lib/bazaar.ts';

const memory=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key),
}});
const {useGameStore,SAVE_KEY}=await import('../src/state/store.ts');
const state=()=>useGameStore.getState();
const setup=(seed=123)=>{
  state().initializeGame(seed);state().beginCampaign();
  state().setNotebookTrade(true);
};
const announce=()=>{
  assert.equal(state().nextBazaarOffer(),true);
  const offer=state().bazaarOffers.find(o=>o.status==='announcing');
  assert.ok(offer);
  state().revealBazaarOffer(offer.id);
  return state().bazaarOffers.find(o=>o.id===offer.id);
};

test('bazaar bids use the manual market quote across cities, stocks and reserves; both fair and poorer offers',()=>{
  let poorer=0,fair=0;
  for(let seed=0;seed<60;seed++){
    const {world,player}=newGame(seed);
    const offers=[];
    for(let i=0;i<5;i++){
      const o=proposeBazaarOffer(world,player,offers,i);
      assert.ok(o);
      assert.equal(o.status,'announcing');
      const {give,take}=offerBasket(o);
      assert.ok(canTrade(world,player,give,take));
      assert.ok(!offers.some(other=>offerKey(other)===offerKey(o)));
      for(const [g,n] of Object.entries(give))assert.ok(n<=(player.inv[g]??0));
      const city=world.cityStates[player.cityId];
      const given=quoteBasket(city,give,'sell'),taken=quoteBasket(city,take,'buy');
      assert.ok(given>=taken);
      if(given===taken)fair++;else poorer++;
      const next=barter(world,player,give,take);
      assert.ok(next);
      for(const good of GOOD_IDS)assert.equal(
        city.stock[good]+(player.inv[good]??0),
        next.world.cityStates[player.cityId].stock[good]+(next.player.inv[good]??0));
      assert.equal(next.world.tick,world.tick);
      offers.push({...o,status:'active'});
    }
    assert.equal(proposeBazaarOffer(world,player,offers,5),null);
  }
  assert.ok(fair>0&&poorer>0);
});

test('only the open notebook receives one spoken offer at once and at most five live bids; declined history is immutable',()=>{
  setup();
  assert.equal(state().nextBazaarOffer(),true);
  const pending=state().bazaarOffers[0];
  assert.equal(pending.status,'announcing');
  assert.equal(state().dealBazaarOffer(pending.id),false);
  assert.equal(state().nextBazaarOffer(),false);
  state().setNotebookTrade(false);
  state().revealBazaarOffer(pending.id);
  assert.equal(state().bazaarOffers[0].status,'announcing');
  assert.equal(state().nextBazaarOffer(),false);
  state().setNotebookTrade(true);
  state().revealBazaarOffer(pending.id);
  for(let i=1;i<MAX_LIVE_OFFERS;i++)announce();
  assert.equal(state().bazaarOffers.filter(liveOffer).length,5);
  assert.equal(state().nextBazaarOffer(),false);
  const first=state().bazaarOffers[0];
  assert.equal(state().declineBazaarOffer(first.id),true);
  assert.equal(state().dealBazaarOffer(first.id),false);
  assert.equal(state().declineBazaarOffer(first.id),false);
  const next=announce();
  assert.equal(state().bazaarOffers.length,6);
  assert.equal(state().bazaarOffers[0].status,'declined');
  assert.equal(state().bazaarOffers[0].id,first.id);
  assert.equal(state().bazaarOffers.at(-1).id,next.id);
  assert.equal(state().bazaarOffers.filter(liveOffer).length,5);
  for(let i=6;i<MAX_DAILY_OFFERS;i++){
    const active=state().bazaarOffers.find(o=>o.status==='active');
    assert.ok(state().declineBazaarOffer(active.id));
    announce();
  }
  assert.equal(state().bazaarOffers.length,MAX_DAILY_OFFERS);
  for(const o of state().bazaarOffers.filter(liveOffer))assert.ok(state().declineBazaarOffer(o.id));
  assert.equal(state().nextBazaarOffer(),false);
  state().requestBazaarGood('fuel');
  assert.equal(state().nextBazaarOffer(),false);
  assert.equal(state().bazaarSequence,MAX_DAILY_OFFERS);
  assert.equal(state().world.tick,0);
});

test('Deal commits once, transfers real stock via barter, preserves order, and invalidates stale competing offers',()=>{
  setup();
  const first=announce(),second=announce();
  const before=state();
  const expected=barter(before.world,before.player,...Object.values(offerBasket(first)));
  assert.ok(expected);
  assert.equal(state().dealBazaarOffer(first.id),true);
  assert.equal(state().dealBazaarOffer(first.id),false);
  assert.equal(state().dealBazaarOffer(second.id),false); // shared confirmation window
  assert.equal(state().bazaarConfirmation,1);
  assert.deepEqual(state().world,expected.world);
  assert.deepEqual(state().player,expected.player);
  assert.equal(state().bazaarOffers[0].status,'dealt');
  assert.equal(state().bazaarOffers[1].id,second.id);
  assert.equal(state().executeTrade(offerBasket(second).give,offerBasket(second).take),false);
  const active=state().bazaarOffers.find(o=>o.status==='active');
  if(active){
    useGameStore.setState({tradeConfirmedUntil:0,player:{...state().player,inv:{food:1}}});
    assert.equal(state().dealBazaarOffer(active.id),false);
    assert.equal(state().bazaarOffers.find(o=>o.id===active.id).status,'expired');
  }
});

test('manual barter invalidates affected bids; a city/day change clears the market page',()=>{
  setup();
  const o=announce();
  // Sell the entire offered good using the same rule while retaining rations.
  const before=state(), city=before.world.cityStates[before.player.cityId];
  const inventory={...before.player.inv,...o.give};
  const market=withStock(city,{...city.stock,...o.take});
  useGameStore.setState({player:{...before.player,inv:inventory},world:{...before.world,cityStates:{...before.world.cityStates,[before.player.cityId]:market}}});
  const {give,take}=offerBasket(o);
  if(state().proposeTrade(give,take)){
    assert.equal(state().executeTrade(give,take),true);
    assert.equal(state().bazaarOffers[0].status,'expired');
  }
  useGameStore.setState({player:{...state().player,inv:{food:8,water:3}},tradeConfirmedUntil:0});
  assert.equal(state().doTick(),true);
  assert.equal(state().notebookTradeOpen,false);
  assert.equal(state().notesPausedAt,null);
  assert.deepEqual(state().bazaarOffers,[]);
  assert.equal(state().bazaarSequence,0);
  assert.equal(state().bazaarRequested,null);
});

test('opening Notes after Trade immediately displays all recorded news, including after reload',async()=>{
  setup();
  const arrival=state().notebookArrivals[0];
  const paused=state().notesPausedAt;
  assert.ok(paused>=arrival);
  announce();
  useGameStore.setState({notesPausedAt:paused-20_000});
  state().setNotebookTrade(false);
  assert.ok(state().notebookArrivals[0]<=arrival);
  const checkComplete=()=>{
    const {world,player,notebookArrivals}=state();
    const page=notebookPages(world,player)[0], items=notebookItems(world,page.entries,page.cityId);
    const delay=page.day===0&&items.some(item=>item.kind==='delivery'&&item.prewritten&&item.delivery.offer.id===world.opening?.offerId)?4000:0;
    const timeline=notebookTimeline(items,notebookArrivals[page.day]+delay), now=Date.now();
    assert.equal(revealedNotes(timeline,now).length,items.length);
    assert.deepEqual(revealedNotes(timeline,now).map(note=>note.text),items.map(note=>note.text));
    assert.ok(timeline.every(note=>note.endsAt<=now-1900));
    assert.equal(isNotebookWriting(timeline,now),false);
  };
  checkComplete();
  assert.equal(state().notesPausedAt,null);
  assert.equal(state().world.tick,0);
  state().setNotebookTrade(true);
  const before=state().notebookArrivals[0];
  useGameStore.setState({notesPausedAt:Date.now()-10_000});
  const saved=JSON.parse(memory.get(SAVE_KEY)).state;
  assert.equal(saved.bazaarOffers.length,1);
  await useGameStore.persist.rehydrate();
  assert.equal(state().notebookTradeOpen,false);
  assert.equal(state().notesPausedAt,null);
  assert.ok(state().notebookArrivals[0]<=before);
  checkComplete();
  assert.deepEqual(state().bazaarOffers,saved.bazaarOffers);
});

test('unavailable stock, hostility, location and day cannot produce or accept stale offers',()=>{
  const {world,player}=newGame(123);
  const o=proposeBazaarOffer(world,player,[],0);
  assert.ok(o);
  assert.equal(proposeBazaarOffer(world,{...player,inv:{}},[],0),null);
  assert.equal(refreshOffers({...world,tick:world.tick+1},player,[o])[0].status,'expired');
  assert.equal(refreshOffers(world,{...player,cityId:'garrison'},[o])[0].status,'expired');
  const text=offerText(o), speech=offerSpeech(o);
  assert.match(text,/Get x\d+ .+ for x\d+ .+\./);
  for(const n of [...Object.values(o.give),...Object.values(o.take)])assert.ok(speech.includes(String(n)));
  assert.equal(new Set(Array.from({length:4},(_,speaker)=>offerSpeech({...o,speaker}))).size,4);
});

test('Notes selected by default, Trade on the same paper with exact bid terms and irreversible checkboxes',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:FieldDesk}=await vite.ssrLoadModule('/src/components/FieldDesk.tsx');
    const {BazaarEntry}=await vite.ssrLoadModule('/src/components/TradeNotebook.tsx');
    const {useGameStore:client}=await vite.ssrLoadModule('/src/state/store.ts');
    const {world,player}=newGame(123);
    Object.assign(client.getInitialState(),{world,player,introPending:false});
    const html=renderToStaticMarkup(createElement(FieldDesk));
    assert.match(html,/id="notes-tab"[^>]*aria-selected="true"/);
    assert.match(html,/id="trade-tab"[^>]*aria-selected="false"/);
    assert.match(html,/hidden="" id="trade-sheet"/);
    const o={...proposeBazaarOffer(world,player,[],0),status:'active'};
    const props={offer:o,text:offerText(o),locked:false,onDeal:()=>{},onDecline:()=>{}};
    const live=renderToStaticMarkup(createElement(BazaarEntry,props));
    assert.match(live,/bazaar-active/);
    assert.equal((live.match(/type="checkbox"/g)??[]).length,2);
    assert.doesNotMatch(live,/disabled=""/);
    const declined=renderToStaticMarkup(createElement(BazaarEntry,{...props,offer:{...o,status:'declined'}}));
    assert.match(declined,/bazaar-declined/);
    assert.equal((declined.match(/disabled=""/g)??[]).length,2);
    assert.equal((declined.match(/checked=""/g)??[]).length,1);
    assert.match(renderToStaticMarkup(createElement(BazaarEntry,{...props,text:'Get'})),/bazaar-terms">Get</);
    const dealt=renderToStaticMarkup(createElement(BazaarEntry,{...props,offer:{...o,status:'dealt'}}));
    assert.match(dealt,/bazaar-dealt/);
    assert.equal((dealt.match(/checked=""/g)??[]).length,1);
    assert.equal((dealt.match(/disabled=""/g)??[]).length,2);
    const css=await readFile(new URL('../src/components/FieldDesk.css',import.meta.url),'utf8');
    assert.match(css,/\.bazaar-entry\.bazaar-dealt \.bazaar-terms[^}]*text-decoration:line-through/);
    assert.doesNotMatch(html,/notebook-cargo|cargo-slot|aria-label="Your goods"/);
  }finally{await vite.close();}
});

test('buying a scarce good crosses out every competing bid that can no longer supply its promised quantity',()=>{
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  const stock={...city.stock,ammo:0,scrap:0,fuel:0,medicine:0,food:4,water:8};
  useGameStore.setState({
    world:{...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,stock)}},
    player:{...before.player,inv:{ammo:12,scrap:12,water:8}},
  });
  const base={cityId:id,day:before.world.tick,speaker:0,status:'active',revealedAt:0};
  const first={...base,id:'a',give:{ammo:4},take:{food:3}};
  const second={...base,id:'b',give:{scrap:4},take:{food:2}};
  const third={...base,id:'c',give:{scrap:2},take:{food:1}};
  assert.ok([first,second,third].every(o=>canTrade(state().world,state().player,offerBasket(o).give,offerBasket(o).take)));
  useGameStore.setState({bazaarOffers:[first,second,third]});
  assert.equal(state().dealBazaarOffer(first.id),true);
  assert.equal(state().world.cityStates[id].stock.food,1);
  assert.deepEqual(state().bazaarOffers.map(o=>o.status),['dealt','expired','active']);
  assert.equal(state().dealBazaarOffer(second.id),false);
  assert.equal(state().bazaarOffers[1].take.food,2);
  useGameStore.setState({tradeConfirmedUntil:0});
  assert.equal(state().dealBazaarOffer(third.id),true);
  assert.equal(state().world.cityStates[id].stock.food,0);
});

test('a previously spoken rate is firm even after a legal exchange changes the marginal quote',()=>{
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  // Charge Packs at abundant pricing; food at normal pricing. Buying food will
  // take the warehouse through the scarcity threshold while ammo rises.
  useGameStore.setState({
    world:{...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,{...city.stock,ammo:10,food:5})}},
    player:{...before.player,inv:{ammo:12,scrap:5,water:6}},
  });
  const old={id:'firm',cityId:id,day:before.world.tick,give:{ammo:4},take:{food:2},speaker:1,status:'active',revealedAt:0};
  const {give,take}=offerBasket(old);
  assert.ok(canTrade(state().world,state().player,give,take));
  useGameStore.setState({bazaarOffers:[old]});
  assert.equal(state().executeTrade(give,take),true);
  const changed=state();
  assert.equal(changed.world.cityStates[id].stock.food,3);
  assert.equal(canTrade(changed.world,changed.player,give,take),false);
  assert.equal(changed.bazaarOffers[0].status,'active');
  useGameStore.setState({tradeConfirmedUntil:0});
  assert.equal(state().dealBazaarOffer(old.id),true);
  assert.equal(state().player.inv.ammo,4);
  assert.equal(state().player.inv.food,4);
  assert.equal(state().world.cityStates[id].stock.food,1);
  assert.equal(state().world.cityStates[id].stock.ammo,18);
  assert.equal(state().bazaarOffers[0].status,'dealt');
});

test('rare offers use the same merchant’s prerecorded cue, never a synthesized voice; cancelling cannot reveal terms',async()=>{
  const {announceBazaarOffer,merchantDealEffect,offerCueGood}=await import('../src/lib/bazaarVoice.ts');
  const played=[];
  globalThis.window={speechSynthesis:{speak(){throw Error('browser voice must never run');}}};
  globalThis.Audio=class {
    constructor(src){this.src=src;played.push(this);}
    play(){return Promise.resolve();}
    pause(){this.paused=true;}
  };
  try{
    const {world,player}=newGame(123);
    const base={id:'rare',cityId:player.cityId,day:world.tick,give:{water:12,food:2},take:{fuel:9},speaker:0,status:'announcing'};
    assert.equal(offerCueGood(base),'fuel');
    let count=0;
    for(let speaker=0;speaker<6;speaker++){
      const cancel=announceBazaarOffer({...base,speaker},true,()=>{count++;});
      const line=played.at(-1);
      assert.match(line.src,new RegExp('offer-'+speaker+'-fuel[.]mp3[?]speech=commodities-1$'));
      assert.equal(merchantDealEffect(speaker),'merchant-deal-'+speaker);
      assert.equal(count,0);
      cancel();
      assert.ok(line.paused);
    }
    assert.equal(new Set(played.map(u=>u.src)).size,6);
    const cancel=announceBazaarOffer(base,true,()=>{count++;});
    played.at(-1).onended();
    assert.equal(count,0);
    await new Promise(resolve=>setTimeout(resolve,640));
    assert.equal(count,1);
    cancel();
    for(let speaker=0;speaker<6;speaker++){
      for(const good of GOOD_IDS)assert.ok((await readFile(new URL('../public/assets/bazaar/offer-'+speaker+'-'+good+'.mp3',import.meta.url))).length>1000);
      assert.ok((await readFile(new URL('../public/assets/bazaar/deal-'+speaker+'.mp3',import.meta.url))).length>1000);
    }
  }finally{
    delete globalThis.window;
    delete globalThis.Audio;
  }
});

test('an affordable firm ration offer immediately feeds an already hungry trader',async()=>{
  const {gamePhase}=await import('../src/state/store.ts');
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  const stock={...city.stock,ammo:16,food:1,water:0};
  const player={...before.player,inv:{ammo:1},survival:{days:{food:4,water:0},notices:[]}};
  const world={...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,stock)}};
  const quote={id:'lifeline',cityId:id,day:world.tick,give:{ammo:1},take:{food:1},speaker:0,status:'active',revealedAt:0};
  assert.equal(canTrade(world,player,offerBasket(quote).give,offerBasket(quote).take),false);
  assert.equal(gamePhase({...before,world,player,bazaarOffers:[]}), 'planning');
  useGameStore.setState({world,player,bazaarOffers:[quote]});
  assert.equal(gamePhase(state()),'planning');
  assert.equal(state().dealBazaarOffer(quote.id),true);
  assert.deepEqual(state().player.inv,{});
  assert.equal(state().player.survival.days.food,0);
  assert.equal(state().player.survival.notices.at(-1).kind,'consumed');
});


test('recorded merchant bank indexes full exact bids and existing actor files; ship matching recordings without restricting available goods',async()=>{
  const entries=Object.entries(BAZAAR_SPEECH_BANK);
  assert.ok(entries.length>=100);
  const actors=new Set();
  for(const [key,[actor,offset,duration]] of entries){
    const [give,n,take,m]=key.split(':');
    assert.ok(GOOD_IDS.includes(give)&&GOOD_IDS.includes(take)&&give!==take);
    assert.ok(Number(n)>0&&Number(m)>0&&offset>=0&&duration>=1);
    actors.add(actor);
  }
  assert.ok(actors.size>=4);
  for(const actor of actors){
    const file=await readFile(new URL('../public/assets/bazaar/merchant-'+actor+'.mp3',import.meta.url));
    assert.ok(file.length>10000);
  }
  let total=0,recorded=0;
  for(let seed=0;seed<30;seed++){
    const {world,player}=newGame(seed);const offers=[];
    for(let i=0;i<5;i++){
      const o=proposeBazaarOffer(world,player,offers,i);
      assert.ok(o);offers.push({...o,status:'active'});total++;
      if(offerRecording(o))recorded++;
    }
  }
  assert.ok(recorded/total>.15,recorded+'/'+total);
});


test('every stocked and affordable good has legal candidates; request biases the destination without revealing stock or changing price',()=>{
  let normal=0,requested=0,count=0,mixed=0;
  for(let seed=0;seed<60;seed++){
    const {world,player}=newGame(seed);
    const city=world.cityStates[player.cityId];
    const candidates=bazaarCandidates(world,player);
    for(const good of GOOD_IDS){
      if(city.stock[good]===0)continue;
      const available=Object.fromEntries(GOOD_IDS.filter(g=>g!==good&&Math.min(player.inv[g]??0,24-city.stock[g])>0).map(g=>[g,Math.min(player.inv[g],24-city.stock[g])]));
      if(quoteBasket(city,available,'sell')>=quoteBasket(city,{[good]:1},'buy'))assert.ok(candidates.some(c=>c.take[good]>0),good);
    }
    for(const good of GOOD_IDS){
      if(!candidates.some(c=>c.take[good]))continue;
      const a=proposeBazaarOffer(world,player,[],0),b=proposeBazaarOffer(world,player,[],0,good);
      count++;normal+=Number(!!a.take[good]);requested+=Number(!!b.take[good]);
      mixed+=Number(Object.keys(b.give).length>1||Object.keys(b.take).length>1);
      assert.ok(canTrade(world,player,b.give,b.take));
    }
  }
  assert.ok(requested/count>.60,{requested,count});
  assert.ok(requested>normal*2,{requested,normal,count});
  assert.ok(mixed>0);
});

test('mixed deals are atomic, keep spoken terms, and invalidate only quotes that cannot be fulfilled',()=>{
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  const stock={water:8,food:1,fuel:6,ammo:1,scrap:10,medicine:10};
  const world={...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,stock)}};
  const player={...before.player,inv:{food:6,ammo:6,water:3,medicine:3}};
  const first={id:'mixed',cityId:id,day:world.tick,give:{food:2,ammo:1},take:{fuel:3},speaker:0,status:'active',revealedAt:0};
  const other={id:'other',cityId:id,day:world.tick,give:{medicine:2},take:{fuel:4},speaker:1,status:'active'};
  assert.equal(offerText(first),'Get x3 Fuel Cells for x2 Rations and x1 Charge Packs.');
  assert.ok(canTrade(world,player,first.give,first.take));
  useGameStore.setState({world,player,bazaarOffers:[first,other]});
  assert.equal(state().dealBazaarOffer(first.id),true);
  assert.deepEqual(state().player.inv,{food:4,ammo:5,water:3,medicine:3,fuel:3});
  assert.equal(state().bazaarOffers[1].status,'expired');
  for(const g of GOOD_IDS)assert.equal((player.inv[g]??0)+stock[g],(state().player.inv[g]??0)+state().world.cityStates[id].stock[g]);
});

test('30 daily offers across six merchants, stable and finite after repeated decline and reload',async()=>{
  assert.equal(MAX_DAILY_OFFERS,30);
  assert.equal(MAX_LIVE_OFFERS,5);
  setup(22);
  const before=state();
  state().requestBazaarGood('medicine');
  assert.equal(state().bazaarRequested,'medicine');
  for(let i=0;i<MAX_DAILY_OFFERS;i++){
    const o=announce();
    assert.ok(state().declineBazaarOffer(o.id));
  }
  const history=state().bazaarOffers;
  assert.equal(new Set(history.map(offerKey)).size,history.length);
  for(let i=0;i<MERCHANTS.length;i++)assert.equal(history.filter(o=>o.speaker===i).length,MERCHANTS[i].limit);
  assert.equal(new Set(MERCHANTS.map((_,i)=>merchantName(before.player.cityId,i))).size,6);
  assert.equal(state().nextBazaarOffer(),false);
  await useGameStore.persist.rehydrate();state().setNotebookTrade(true);
  assert.equal(state().bazaarRequested,'medicine');
  assert.equal(state().nextBazaarOffer(),false);
  assert.deepEqual(state().bazaarOffers,history);
  assert.equal(state().world.tick,before.world.tick);
});

test('a good may be affordable only via fragmented cargo: coverage fallback does not exclude it',()=>{
  const {world,player}=newGame(123);
  const city=world.cityStates[player.cityId];
  const stock={water:15,food:15,fuel:1,ammo:15,scrap:15,medicine:15};
  const w={...world,cityStates:{...world.cityStates,[player.cityId]:withStock(city,stock)}};
  const p={...player,inv:{water:1,food:1,ammo:1,scrap:1}};
  assert.ok(bazaarCandidates(w,p).some(c=>c.take.fuel&&canTrade(w,p,c.give,c.take)));
  assert.ok(bazaarCandidates(w,p).every(c=>!c.give.fuel));
});


test('every affordable target appears over a normal full market day, and no sold-out good is offered',()=>{
  for(let seed=0;seed<20;seed++){
    const {world,player}=newGame(seed),city=world.cityStates[player.cityId];
    const empty=GOOD_IDS[seed%GOOD_IDS.length];
    const w={...world,cityStates:{...world.cityStates,[player.cityId]:withStock(city,{...city.stock,[empty]:0})}};
    const feasible=GOOD_IDS.filter(g=>bazaarCandidates(w,player).some(c=>c.take[g]));
    const seen=[];
    for(let i=0;i<MAX_DAILY_OFFERS;i++){
      const o=proposeBazaarOffer(w,player,seen,i);if(!o)break;
      assert.ok(!o.take[empty]);seen.push({...o,status:'declined'});
    }
    for(const good of feasible)assert.ok(seen.some(o=>o.take[good]),good+' seed '+seed);
  }
});

test('recorded mixed bids bind the exact two baskets to the same merchant; the six inquiry cues use current commodity recordings',async()=>{
  assert.ok(Object.keys(COMPOUND_SPEECH_BANK).length>=36);
  for(const [key,[speaker,start,duration]] of Object.entries(COMPOUND_SPEECH_BANK)){
    assert.equal(Number(key.split('|')[0]),speaker);
    assert.ok(key.includes('>')&&start>=0&&duration>1);
  }
  for(const good of GOOD_IDS){
    const data=await readFile(new URL('../public/assets/bazaar/offer-3-'+good+'.mp3',import.meta.url));
    assert.ok(data.length>1000);
  }
  const {announcePlayerRequest}=await import('../src/lib/bazaarVoice.ts');
  const players=[];let finished=0;
  globalThis.Audio=class {
    constructor(src){this.src=src;players.push(this);}
    play(){return Promise.resolve();}
    pause(){this.paused=true;}
  };
  try{
    const cancel=announcePlayerRequest('fuel',true,()=>finished++);
    assert.match(players[0].src,/offer-3-fuel\.mp3\?speech=commodities-1$/);
    cancel();assert.ok(players[0].paused);assert.equal(finished,0);
    announcePlayerRequest('medicine',true,()=>finished++);
    assert.match(players[1].src,/offer-3-medicine\.mp3\?speech=commodities-1$/);
    players[1].onended();
    assert.equal(finished,1);
  }finally{delete globalThis.Audio;}
});

test('an exhausted market does not end the game before the survival deadline',async()=>{
  const {gamePhase}=await import('../src/state/store.ts');
  setup();
  const before=state();
  const player={...before.player,inv:{ammo:8},contracts:[]};
  assert.equal(gamePhase({...before,player,bazaarSequence:MAX_DAILY_OFFERS,bazaarOffers:[]}), 'planning');
  const ration={id:'saved',cityId:player.cityId,day:before.world.tick,give:{ammo:1},take:{food:1},speaker:0,status:'active'};
  assert.equal(gamePhase({...before,player,bazaarSequence:MAX_DAILY_OFFERS,bazaarOffers:[ration]}), 'planning');
});

test('Rewards and Trade are mutually exclusive; browsing rewards preserves the campaign, offers and all cargo',()=>{
  setup();
  const offer=announce(), before=state(),paused=state().notesPausedAt;
  state().setNotebookRewards(true);
  assert.equal(state().notebookRewardsOpen,true);
  assert.equal(state().notebookTradeOpen,false);
  assert.equal(state().notesPausedAt,paused);
  assert.equal(state().nextBazaarOffer(),false);
  assert.equal(state().dealBazaarOffer(offer.id),false);
  assert.deepEqual(state().player.inv,before.player.inv);
  assert.deepEqual(state().bazaarOffers,before.bazaarOffers);
  state().setNotebookTrade(true);
  assert.equal(state().notebookRewardsOpen,false);
  assert.equal(state().notebookTradeOpen,true);
  state().setNotebookRewards(true);
  state().setNotebookRewards(false);
  assert.equal(state().notesPausedAt,null);
  assert.equal(state().notebookRewardsOpen,false);
  assert.equal(state().notebookTradeOpen,false);
  assert.equal(state().world.tick,before.world.tick);
});
