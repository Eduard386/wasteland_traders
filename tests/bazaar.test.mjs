import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';
import { BAZAAR_SPEECH_BANK } from '../src/lib/bazaarSpeechBank.ts';
import { newGame, canTrade, barter } from '../src/lib/playerRules.ts';
import { quoteBasket, GOOD_IDS, withStock } from '../src/lib/markets.ts';
import { proposeBazaarOffer, offerBasket, offerKey, offerText, offerSpeech, refreshOffers, liveOffer, MAX_LIVE_OFFERS } from '../src/lib/bazaar.ts';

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
      assert.ok(o.giveCount<=(player.inv[o.giveGood]??0));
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
  for(let i=0;i<25;i++){
    const active=state().bazaarOffers.find(o=>o.status==='active');
    assert.ok(state().declineBazaarOffer(active.id));
    announce();
  }
  assert.equal(state().bazaarOffers.length,31);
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
  const inventory={...before.player.inv,[o.giveGood]:o.giveCount};
  const market=withStock(city,{...city.stock,[o.takeGood]:o.takeCount});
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
});

test('news clock freezes while Trade is open; persisted page returns to Notes on reload',async()=>{
  setup();
  const arrival=state().notebookArrivals[0];
  const paused=state().notesPausedAt;
  assert.ok(paused>=arrival);
  announce();
  useGameStore.setState({notesPausedAt:paused-20_000});
  state().setNotebookTrade(false);
  assert.ok(state().notebookArrivals[0]>=arrival+20_000);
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
  assert.ok(state().notebookArrivals[0]>=before+10_000);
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
  assert.ok(speech.includes(String(o.giveCount))&&speech.includes(String(o.takeCount)));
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
    assert.equal((html.match(/class="cargo-slot(?: empty)?"/g)??[]).length,6);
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
  const base={cityId:id,day:before.world.tick,takeGood:'food',speaker:0,status:'active',revealedAt:0};
  const first={...base,id:'a',giveGood:'ammo',giveCount:4,takeCount:3};
  const second={...base,id:'b',giveGood:'scrap',giveCount:4,takeCount:2};
  const third={...base,id:'c',giveGood:'scrap',giveCount:2,takeCount:1};
  assert.ok([first,second,third].every(o=>canTrade(state().world,state().player,offerBasket(o).give,offerBasket(o).take)));
  useGameStore.setState({bazaarOffers:[first,second,third]});
  assert.equal(state().dealBazaarOffer(first.id),true);
  assert.equal(state().world.cityStates[id].stock.food,1);
  assert.deepEqual(state().bazaarOffers.map(o=>o.status),['dealt','expired','active']);
  assert.equal(state().dealBazaarOffer(second.id),false);
  assert.equal(state().bazaarOffers[1].takeCount,2);
  useGameStore.setState({tradeConfirmedUntil:0});
  assert.equal(state().dealBazaarOffer(third.id),true);
  assert.equal(state().world.cityStates[id].stock.food,0);
});

test('a previously spoken rate is firm even after a legal exchange changes the marginal quote',()=>{
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  // Ammo at abundant pricing; food at normal pricing. Buying food will
  // take the warehouse through the scarcity threshold while ammo rises.
  useGameStore.setState({
    world:{...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,{...city.stock,ammo:10,food:5})}},
    player:{...before.player,inv:{ammo:12,scrap:5,water:6}},
  });
  const old={id:'firm',cityId:id,day:before.world.tick,giveGood:'ammo',giveCount:4,takeGood:'food',takeCount:2,speaker:1,status:'active',revealedAt:0};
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

test('live speech uses distinct complete English utterances and records the offer only after speech; cancelling does not reveal it',async()=>{
  const {announceBazaarOffer}=await import('../src/lib/bazaarVoice.ts');
  const voiced=[];
  const voices=['Mae','Len','Nora','Elias'].map(name=>({name,lang:'en-US',voiceURI:name,localService:true}));
  globalThis.window={speechSynthesis:{
    getVoices:()=>voices,speak:u=>voiced.push(u),cancel:()=>{},
  }};
  globalThis.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
  try{
    const {world,player}=newGame(123);
    const base=proposeBazaarOffer(world,player,[],0);
    let count=0;
    for(let speaker=0;speaker<4;speaker++){
      const cancel=announceBazaarOffer({...base,speaker},true,()=>{count++;});
      const line=voiced.at(-1);
      assert.equal(line.text,offerSpeech({...base,speaker}));
      assert.equal(line.voice,voices[speaker]);
      assert.equal(count,0);
      cancel();
    }
    assert.equal(new Set(voiced.map(u=>u.voice.name)).size,4);
    const cancel=announceBazaarOffer(base,true,()=>{count++;});
    voiced.at(-1).onend();
    assert.equal(count,0);
    await new Promise(resolve=>setTimeout(resolve,640));
    assert.equal(count,1);
    cancel();
  }finally{
    delete globalThis.window;
    delete globalThis.SpeechSynthesisUtterance;
  }
});

test('an affordable firm offer of rations remains usable when the current market rate would cause bankruptcy',async()=>{
  const {gamePhase}=await import('../src/state/store.ts');
  setup();
  const before=state(),id=before.player.cityId,city=before.world.cityStates[id];
  const stock={...city.stock,ammo:16,food:1,water:0};
  const player={...before.player,inv:{ammo:1}};
  const world={...before.world,cityStates:{...before.world.cityStates,[id]:withStock(city,stock)}};
  const quote={id:'lifeline',cityId:id,day:world.tick,giveGood:'ammo',giveCount:1,takeGood:'food',takeCount:1,speaker:0,status:'active',revealedAt:0};
  assert.equal(canTrade(world,player,offerBasket(quote).give,offerBasket(quote).take),false);
  assert.equal(gamePhase({...before,world,player,bazaarOffers:[]}), 'bankrupt');
  useGameStore.setState({world,player,bazaarOffers:[quote]});
  assert.equal(gamePhase(state()),'planning');
  assert.equal(state().dealBazaarOffer(quote.id),true);
  assert.deepEqual(state().player.inv,{food:1});
});


test('recorded merchant bank indexes full exact bids and existing actor files; most opening bids use recordings',async()=>{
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
      if(BAZAAR_SPEECH_BANK[offerKey(o)])recorded++;
    }
  }
  assert.ok(recorded/total>.8,recorded+'/'+total);
});
