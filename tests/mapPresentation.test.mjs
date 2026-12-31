import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';

test('the map highlights the current city without exposing specialties, journal news or caravan reports', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: MapScreen } = await vite.ssrLoadModule('/src/components/MapScreen.tsx');
    const { useGameStore } = await vite.ssrLoadModule('/src/state/store.ts');
    const { createWorldGraph } = await vite.ssrLoadModule('/src/lib/graph.ts');
    const graph = createWorldGraph();
    const from = 'rust_town', to = 'metal_hill';
    const reports = [
      { id: 'market', kind: 'market', cityId: to, good: 'medicine', condition: 'scarce' },
      { id: 'freight', kind: 'caravan', from, to, good: 'fuel' },
      { id: 'drought', kind: 'drought', cityId: to, change: 'started' },
      { id: 'threat', kind: 'bandits', from, to, change: 'started' },
    ].map(report => ({ ...report, day: 4, availableAt: 4 }));
    const world = { ...graph, tick: 4, seed: 1, cityStates: {} };
    // SSR reads Zustand's initial snapshot; configure that snapshot locally for
    // the render, without running persistence or client-only effects.
    const snapshot = useGameStore.getInitialState();
    Object.assign(snapshot, { world, player: { cityId: from, inv: { food: 3, fuel:3 }, reports }, selectedCityId: to });
    snapshot.player.homeCityId=from;
    const html = renderToStaticMarkup(createElement(MapScreen));
    assert.equal((html.match(/class="map-home-label"/g)??[]).length,1);
    assert.match(html,new RegExp('data-city-id="'+from+'" data-home="true"'));
    snapshot.player.cityId=to;
    const away=renderToStaticMarkup(createElement(MapScreen));
    assert.match(away,new RegExp('data-city-id="'+from+'" data-home="true"'));
    assert.equal((away.match(/class="map-home-label"/g)??[]).length,1);
    snapshot.player.cityId=from;
    assert.doesNotMatch(html, /map-note-tray|palette-token|note-figure|map_figures/);
    assert.doesNotMatch(html, /note-instructions|Choose a road for|Drag or select|>Remove<|>Cancel</);
    assert.match(html, /class="road-hit"[^>]*role="button" aria-label="Mark road/);
    assert.equal((html.match(/aria-haspopup="dialog"/g)??[]).length,graph.roads.length);
    assert.equal((html.match(/class="map-city-label"/g) ?? []).length, graph.cities.length);
    assert.doesNotMatch(html,/map-marker|map-road-outline|class="map-road /);
    assert.match(html,/class="atlas-sheet"/);
    assert.equal((html.match(/class="road-highlight(?: selected)?"/g) ?? []).length, graph.roads.length);
    assert.equal((html.match(/class="road-highlight selected"/g) ?? []).length, 0);
    assert.equal((html.match(/class="map-target drawing"/g) ?? []).length,1);
    assert.equal((html.match(/class="map-route-ink drawing"/g) ?? []).length,1);
    assert.ok((html.match(/--dash-delay:/g) ?? []).length > 2);
    const draft=renderToStaticMarkup(createElement(MapScreen,{pendingTrade:true}));
    assert.doesNotMatch(draft,/Finish or clear your barter before departure|class="map-warning"/);
    assert.match(draft,/class="btn travel-btn" disabled/);
    assert.match(draft,/class="btn guard-btn" disabled/);
    assert.doesNotMatch(html, /town-drawing|map-initials|settlements\.webp/);
    assert.doesNotMatch(html, /data-note-road=|Return to City|map-header|Caravan reports|caravan-ledger|map-freight|Rations:|market-rumor|route-rumor|map-event|road-raid-marker|Reported en route|Today|Drought/);
    for (const city of graph.cities) {
      const label = city.name + (city.id === from ? ', home, current city' : city.neighbors.includes(from) ? ', direct road' : '');
      const cityButton = html.split(`aria-label="${label}"`)[1]?.split('</button>')[0];
      assert.ok(cityButton, city.name);
      assert.doesNotMatch(cityButton, /<img|Typically produces|map-good/);
      assert.equal(/I(?:&#x27;|')m here/.test(cityButton),city.id===from);
      assert.equal(cityButton.includes('aria-current="location"'),city.id===from);
      assert.equal(cityButton.includes('class="map-here-arrow"'),city.id===from);
    }
    assert.equal((html.match(/I(?:&#x27;|')m here/g)??[]).length,1);
    assert.match(html,/class="map-city current /);
    assert.match(html,/class="map-city neighbor selected"/);
    assert.doesNotMatch(html,/Typically produces|map-good/);
    assert.doesNotMatch(html, /Rations or Water per day|map-route-info|Select a settlement to inspect its route|faction-legend|You are here/);
    assert.doesNotMatch(html, /<strong>Drelan<\/strong>/);
    assert.doesNotMatch(html, /estimated ambush risk|Estimated risk/i);
    assert.match(html, /Travel \(1 day\)/);
    assert.doesNotMatch(html, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: { food: 1, medicine: 38 } };
    const loaded = renderToStaticMarkup(createElement(MapScreen));
    assert.doesNotMatch(loaded, /Rations or Water per day/);
    assert.match(loaded, /need 1/);
    assert.match(loaded, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: {} };
    const noSupplies = renderToStaticMarkup(createElement(MapScreen));
    assert.match(noSupplies, /Not enough Fuel Cells/);
    assert.match(noSupplies, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, reports: [...reports, { id: 'closure', kind: 'washout', from, to, day: 4, availableAt: 4, change: 'started' }] };
    const blocked = renderToStaticMarkup(createElement(MapScreen));
    assert.doesNotMatch(blocked, /road-closed-marker|data-note-road=/);
    assert.doesNotMatch(blocked, /Check passage|Closure reported/);
    assert.match(blocked, /Travel \(1 day\)/);
    assert.match(blocked, /class="btn guard-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: { food: 3, fuel:3 } };
    const supplied = renderToStaticMarkup(createElement(MapScreen));
    assert.doesNotMatch(supplied, /class="btn (guard|travel)-btn" disabled/);
    snapshot.mapNotes = [{ roadId: [from, to].sort().join(':'), kind: 'rangers', markedAt: 1 }];
    const marked = renderToStaticMarkup(createElement(MapScreen));
    assert.match(marked, /data-note-kind="rangers"/);
    assert.equal((marked.match(/class="pencil-note"/g) ?? []).length, 1);
    assert.match(marked,/class="pencil-head"/);
    assert.match(marked,/class="pencil-label"[^>]*>Patrol<\/text>/);
    assert.doesNotMatch(marked,/note-figure|map_figures/);
    assert.doesNotMatch(marked, /note-instructions|>Remove<|>Cancel</);
    assert.match(marked, /marked Day 2/);
    assert.match(marked, /opacity:0.76/);
    assert.doesNotMatch(marked, /Check passage|Closure reported/); // No automatic disclosure.
    assert.doesNotMatch(marked, /data-note-kind="washout"/);
    snapshot.trip={from,to,duration:1,departedAt:4,departureWorld:world,departureInventory:{food:3},departureReports:reports};
    const transit=renderToStaticMarkup(createElement(MapScreen));
    assert.match(transit,/class="journey-marker"/);
    assert.match(transit,/class="map-route-ink"/); // restored trip is already traced
    assert.match(transit,/aria-label="Vardesh, home, departure city"/);
    assert.doesNotMatch(transit,/I(?:&#x27;|')m here|aria-current="location"/);
    assert.doesNotMatch(transit,/Vardesh → Drelan|Rations or Water per day/);
    assert.match(transit,/Travelling…/);
    assert.match(transit,/class="btn travel-btn" disabled/);
    assert.doesNotMatch(transit,/travel-screen/);
    snapshot.trip=null;
    snapshot.player={...snapshot.player,cityId:to};
    snapshot.selectedCityId=null;
    const arrived=renderToStaticMarkup(createElement(MapScreen));
    assert.match(arrived,/aria-label="Drelan, current city" aria-current="location"/);
    assert.equal((arrived.match(/I(?:&#x27;|')m here/g)??[]).length,1);
    assert.doesNotMatch(arrived,/Select a settlement to inspect its route|map-route-info|map-warning/);

  } finally {
    await vite.close();
  }
});

test('the encounter overlay lists stolen goods, or reports a successful escort', async () => {
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try {
    const {default:RoadEncounterDialog}=await vite.ssrLoadModule('/src/components/RoadEncounterDialog.tsx');
    const robbed=renderToStaticMarkup(createElement(RoadEncounterDialog,{guarded:false,stolenItems:{ammo:2,food:1},onDismiss:()=>{}}));
    assert.match(robbed,/<dialog/);
    assert.match(robbed,/You were robbed!/);
    assert.match(robbed,/aria-label="Close encounter"/);
    assert.match(robbed,/Charge Packs<\/span><strong>×2/);
    assert.match(robbed,/Rations<\/span><strong>×1/);
    assert.match(robbed,/goods\/cards\/ammo\.webp/);
    assert.match(robbed,/goods\/cards\/food\.webp/);
    assert.doesNotMatch(robbed,/goods\/[^/]+\.png/);
    const guarded=renderToStaticMarkup(createElement(RoadEncounterDialog,{guarded:true,stolenItems:{},onDismiss:()=>{}}));
    assert.match(guarded,/Attack repelled!/);
    assert.match(guarded,/Nothing was stolen/);
    assert.doesNotMatch(guarded,/encounter-losses/);
  } finally { await vite.close(); }
});

test('bankruptcy uses the same dialog above the complete game desk and only allows restarting', async () => {
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try {
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {world,player}=newGame(0);
    const snapshot=useGameStore.getInitialState();
    Object.assign(snapshot,{world,player:{...player,inv:{},survival:{days:{water:5,food:0},notices:[],cause:'thirst'}}});
    const html=renderToStaticMarkup(createElement(App));
    assert.match(html,/class="game-desk city-scene"[^>]*inert=""/);
    assert.match(html,/aria-label="World map"/);
    assert.match(html,/aria-label="Travel journal"/);
    assert.match(html,/class="city-camera"/);
    assert.match(html,/aria-label="Your goods"/);
    assert.match(html,/<dialog class="game-dialog bankruptcy-dialog"/);
    assert.match(html,/You died of thirst./);
    assert.match(html,/>New Game<\/button>/);
    assert.doesNotMatch(html,/bankruptcy-screen|Close encounter/);
    // A fatal loss must still finish its road encounter before showing game over.
    snapshot.trip={from:player.cityId,to:world.cities.find(c=>c.id===player.cityId).neighbors[0],duration:1,departedAt:0,departureWorld:world,departureInventory:{food:1},encounter:{guarded:false,returned:false,phase:'paused',stolenItems:{food:1}}};
    const transit=renderToStaticMarkup(createElement(App));
    assert.match(transit,/You were robbed!/);
    assert.doesNotMatch(transit,/You died of thirst./);
  } finally {await vite.close();}
});

test('the barter pane has no duplicate city heading and escort offers reveal no numeric risk', async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {world,player}=newGame(123);
    const snapshot=useGameStore.getInitialState();
    Object.assign(snapshot,{world,player:{...player,inv:{food:6,ammo:10,scrap:8,fuel:5}},selectedCityId:'metal_hill',escortOpen:false});
    const html=renderToStaticMarkup(createElement(App));
    assert.match(html,/journal-day-heading">Day 1\. <strong>Vardesh<\/strong>\./);
    assert.equal((html.match(/Cliffside spaceport and worn droid workshops/g)??[]).length,1);
    assert.doesNotMatch(html,/class="city-name"|class="city-landmark"|estimated ambush risk|Produces:|Needs:/i);
    assert.match(html,/Wait one day/);
    assert.match(html,/aria-label="Game sound" aria-pressed="true"/);
    assert.doesNotMatch(html,/class="city-content"/);
    assert.doesNotMatch(html,/aria-label="Manual barter"/);
    assert.match(html,/aria-label="Your goods"/);
    assert.doesNotMatch(html,/class="handshake-scale-reference"|notebook-cargo/);
    assert.match(html,/class="city-camera"/);
    assert.match(html,/bound-notebook\.webp/);
    assert.equal((html.match(/class="rug-inquiry"/g)??[]).length,31);
    assert.equal((html.match(/class="rug-inquiry"[^>]+tabindex="0"/g)??[]).length,6);
    assert.match(html,/ghost:water/);
    assert.doesNotMatch(html,/city-background|Typically produces/);
    assert.doesNotMatch(html,/Market Goods|Your Goods/);
    // The old manual barter UI remains absent; the confirmation audio is preloaded.
    assert.doesNotMatch(html,/aria-label="Barter"/);
    assert.doesNotMatch(html,/>Barter<\/button>/);
    assert.match(html,/<audio src="[^"]*barter\/trade-deal\.mp3\?v=2" preload="auto"/);
    assert.match(html,/<audio src="[^"]*barter\/item-select\.mp3" preload="auto"/);
    snapshot.escortOpen=true;
    const escort=renderToStaticMarkup(createElement(App));
    assert.match(escort,/Escort payment/);
    assert.match(escort,/class="escort-payment"/);
    assert.match(escort,/goods\/cards\/[^"]+\.webp/);
    assert.doesNotMatch(escort,/goods\/[^/]+\.png/);
    assert.match(escort,/Agree &amp; travel/);
    assert.doesNotMatch(escort,/estimated risk|ambush risk|\d+%\s*→/i);
  }finally{await vite.close();}
});

test('the self-hosted handwriting face and license are shipped', async()=>{
  const font=await readFile(new URL('../public/assets/fonts/caveat-latin-regular.woff',import.meta.url));
  assert.ok(font.length>1000);
  assert.equal(font.subarray(0,4).toString(),'wOFF');
  const license=await readFile(new URL('../public/assets/fonts/Caveat-OFL.txt',import.meta.url),'utf8');
  assert.match(license,/SIL OPEN FONT LICENSE/);
  const globalCss=await readFile(new URL('../src/index.css',import.meta.url),'utf8');
  const journalCss=await readFile(new URL('../src/components/FieldDesk.css',import.meta.url),'utf8');
  const mapCss=await readFile(new URL('../src/components/MapScreen.css',import.meta.url),'utf8');
  assert.match(globalCss,/font-family: 'Caveat';/);
  assert.match(journalCss,/\.journal-sheet \{[\s\S]*?font: calc\(var\(--line\) \* \.89\)\/var\(--line\) 'Caveat'/);
  assert.match(journalCss,/\.journal-day \.journal-day-heading \{[\s\S]*?font: 600 calc\(var\(--line\) \* 1\.07\)\/var\(--line\) 'Caveat'/);
  assert.match(mapCss,/\.pencil-label \{[^}]*font-family: 'Caveat'/);
  assert.match(mapCss,/\.map-city-label \{[^}]*font: 600[^}]*Arial/);
  assert.doesNotMatch(mapCss,/text-decoration:\s*underline/);
  assert.match(mapCss,/\.atlas-frame \{[^}]*overflow: clip/);
  const barterCss=await readFile(new URL('../src/components/BarterPanel.css',import.meta.url),'utf8');
  assert.match(barterCss,/\.city-screen \{[^}]*overflow: clip/);
  assert.match(barterCss,/100cqh/);
  assert.match(journalCss,/\.field-entries \{[^}]*overflow-y: auto/);

  assert.match(mapCss,/\.map-here \{[^}]*font: 900[^}]*'Caveat'/);
  assert.match(mapCss,/\.map-here-arrow \{[^}]*stroke-width: 2\.8/);
  assert.doesNotMatch(mapCss,/map-marker|map-road-outline/);
  assert.match(mapCss,/\.road-highlight \{[^}]*opacity: 0/);
  assert.match(mapCss,/atlas-desktop\.webp/);
  assert.match(mapCss,/atlas-phone\.webp/);
  assert.match(mapCss,/\.map-city\[data-relation="hostile"\] \.map-city-label \{ color: #942c24/);
  assert.doesNotMatch(journalCss,/Alegreya/);
});


test('new map notes write one letter at a time, then draw the arrow; restored notes are already complete', async () => {
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try {
    const {default:PencilNotes}=await vite.ssrLoadModule('/src/components/PencilNotes.tsx');
    const {MAP_WRITE_MS,MAP_LABEL_MS,MAP_SHAFT_MS,mapLetterDelay,NOTE_LABELS}=await vite.ssrLoadModule('/src/lib/pencilMapNotes.ts');
    assert.equal(NOTE_LABELS.bandits,'Danger!');
    const css = await (await import('node:fs/promises')).readFile(new URL('../src/components/MapScreen.css', import.meta.url), 'utf8');
    assert.match(css, /\.pencil-note\[data-note-kind="bandits"\] \.pencil-label \{ fill: #a22b24; font-weight: 600; font-synthesis: weight; \}/);
    assert.match(css,/\.pencil-note\[data-note-kind="bandits"\] :is\(\.pencil-line, \.pencil-head\) \{ stroke: #a22b24;/);
    assert.equal(MAP_WRITE_MS,1550);
    assert.ok(MAP_LABEL_MS+MAP_SHAFT_MS<MAP_WRITE_MS);
    const note={roadId:'a:b',kind:'bandits',markedAt:0};
    const pencil={note,label:NOTE_LABELS.bandits,bounds:{x:10,y:20,w:70,h:25},fontSize:21,textWidth:60,shaft:'M 5 10 Q 7 8 15 20',head:'M 10 10 L 15 20 L 20 10'};
    const props={notes:[pencil],erasing:[],width:400,height:500,day:0,roadLabels:new Map([['a:b','A — B']])};
    const animated=renderToStaticMarkup(createElement(PencilNotes,{...props,writing:new Set(['a:b:bandits'])}));
    assert.match(animated,/class="pencil-note is-writing"/);
    const letters=[...animated.matchAll(/class="pencil-letter"[^>]*>(.*?)<\/tspan>/g)].map(match=>match[1]).join('');
    assert.equal(letters,'Danger!');
    assert.equal(mapLetterDelay(0,7),0);
    assert.ok(mapLetterDelay(6,7)>mapLetterDelay(5,7));
    assert.ok(mapLetterDelay(6,7)<MAP_LABEL_MS);
    assert.match(animated,/class="pencil-line"[^>]*pathLength="1"/);
    const complete=renderToStaticMarkup(createElement(PencilNotes,props));
    assert.match(complete,/>Danger!<\/text>/);
    assert.doesNotMatch(complete,/is-writing|pencil-letter/);
    const erased=renderToStaticMarkup(createElement(PencilNotes,{...props,notes:[],erasing:[pencil],writing:new Set(['a:b:bandits'])}));
    assert.match(erased,/is-erasing/);
    assert.doesNotMatch(erased,/is-writing|pencil-letter/);
  }finally{await vite.close();}
});

test('campaign atlas distinguishes territorial ownership and hostility and preserves the vertical tabletop',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {world,player}=newGame(123);
    const snapshot=useGameStore.getInitialState();
    const cityId='iron_wells',offer={id:'test-order',cityId,faction:'south',good:'food',quantity:3,rewardGood:'water',rewardQuantity:5,offeredAt:0,expiresAt:4,strategic:false};
    const secondOffer={...offer,id:'test-order-2',cityId:'rust_town',faction:'north',good:'fuel',rewardGood:'scrap'};
    world.war.offers=[offer,secondOffer];
    world.cityStates.rust_town.stock.scrap=20;
    world.cityStates[cityId].stock.water=20;
    const {receiveNotebook}=await vite.ssrLoadModule('/src/lib/notebookReception.ts');
    const {acceptContract}=await vite.ssrLoadModule('/src/lib/contracts.ts');
    Object.assign(snapshot,{world,player:receiveNotebook(world,{...player,journal:[],cityId:'metal_hill',inv:{food:8,fuel:5},reputation:{north:30,south:0}}),selectedCityId:cityId});
    const neutral=renderToStaticMarkup(createElement(App));
    assert.equal((neutral.match(/class="map-city-label"/g)??[]).length,12);
    assert.doesNotMatch(neutral,/map-marker|map-road-outline/);
    assert.match(neutral,/data-faction="north" data-relation="trusted"/);
    assert.match(neutral,/data-faction="south" data-relation="neutral"/);
    assert.doesNotMatch(neutral,/aria-label="Faction territories and relations"|faction-legend|map-route-info|Select a settlement to inspect its route/);
    assert.doesNotMatch(neutral,/Delivery \(<strong>Sarnuk · The Union<\/strong>\)/);
    assert.equal((neutral.match(/class="contract-accept"/g)??[]).length,1);
    assert.equal((neutral.match(/<input type="checkbox"\/>/g)??[]).length,1);
    assert.doesNotMatch(neutral,/Other requests|more-contracts|Accepted deliveries|Delivery requests/);
    assert.doesNotMatch(neutral,/Rations ×3 needed. Payment: Water ×5/);
    assert.match(neutral,/Fuel Cells ×3 needed. Payment: Components ×5/);
    snapshot.player={...snapshot.player,reputation:{north:30,south:-30}};
    const hostile=renderToStaticMarkup(createElement(App));
    assert.match(hostile,/data-faction="south" data-relation="hostile"/);
    assert.doesNotMatch(hostile,/Hostile faction — entry denied|class="map-target drawing"|class="map-route-ink drawing"/);
    const hostileButton=hostile.match(/<button[^>]*data-city-id="iron_wells"[^>]*>/)?.[0];
    assert.ok(hostileButton?.includes('disabled=""'));
    assert.doesNotMatch(hostile,/data-road-id="iron_wells:metal_hill"/);
    assert.match(hostile,/data-road-id="metal_hill:rust_town"/);
    assert.match(hostile,/class="btn travel-btn" disabled/);
    assert.equal((hostile.match(/class="contract-accept"/g)??[]).length,1);
    assert.doesNotMatch(hostile,/Rations ×3 needed. Payment: Water ×5|data-delivery-id="test-order"/);
    snapshot.player={...snapshot.player,reputation:{north:30,south:0}};
    const acceptedState=acceptContract(world,receiveNotebook(world,{...snapshot.player,cityId:"salt_flats"}),offer.id);
    assert.ok(acceptedState);
    const crossingWorld={...acceptedState.world,tick:1};
    Object.assign(snapshot,{world:crossingWorld,player:receiveNotebook(crossingWorld,{...acceptedState.player,cityId:"metal_hill"})});
    const accepted=renderToStaticMarkup(createElement(App));
    assert.doesNotMatch(accepted,/Accepted deliveries|Delivery requests/);
    assert.doesNotMatch(accepted,/Due Day|offer expires|Accepted delivery|>Deliver<|Abandon/);
    assert.equal((accepted.match(/class="contract-accept"/g)??[]).length,2);
    assert.deepEqual([...accepted.matchAll(/data-delivery-id="([^"]+)"/g)].map(m=>m[1]).sort(),["test-order","test-order-2"]);
    assert.match(accepted,/<label class="contract-accept"><span>Accept delivery<\/span><input[^>]*type="checkbox"[^>]*disabled=""[^>]*checked=""/);
    snapshot.player={...snapshot.player,reputation:{north:30,south:-30},contracts:[]};
    // Conquest changes only the town's live ink, not the baked road plate.
    snapshot.world={...world,war:{...world.war,owners:{...world.war.owners,[cityId]:'north'}}};
    const captured=renderToStaticMarkup(createElement(App));
    assert.match(captured,/data-faction="north" data-relation="trusted"[^>]*aria-label="Sarnuk, direct road, House Vareth, trusted"/);
    assert.doesNotMatch(captured,/map-marker|map-road-outline|road-highlight frontier/);
    snapshot.world={...world,war:{...world.war,winner:'north',owners:Object.fromEntries(world.cities.map(c=>[c.id,'north']))}};
    const won=renderToStaticMarkup(createElement(App));
    assert.match(won,/House Vareth prevails/);
    assert.match(won,/finished as a trusted ally/);
    assert.match(won,/>New Game<\/button>/);
  }finally{await vite.close();}
});

test('a fresh campaign opens a central briefing with truthful rules and freezes the game desk', async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const snapshot=useGameStore.getInitialState();
    Object.assign(snapshot,{...newGame(123),introPending:true,notebookArrivals:{}});
    const briefing=renderToStaticMarkup(createElement(App));
    assert.match(briefing,/class="game-desk city-scene"[^>]*inert=""/);
    assert.match(briefing,/<dialog class="game-dialog briefing-dialog"/);
    assert.match(briefing,/House Vareth/);
    assert.match(briefing,/The Union/);
    assert.match(briefing,/controls all twelve towns/);
    assert.match(briefing,/die of thirst or hunger/);
    assert.match(briefing,/stranded behind hostile gates/);
    assert.match(briefing,/Begin journey/);
    assert.doesNotMatch(briefing,/class="radio-track"/);
    snapshot.introPending=false;
    const started=renderToStaticMarkup(createElement(App));
    assert.doesNotMatch(started,/briefing-dialog|class="game-desk city-scene"[^>]*inert=""/);
  }finally{await vite.close();}
});

test('actual conquest and recapture immediately recolour the corresponding town from live jurisdiction',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:MapScreen}=await vite.ssrLoadModule('/src/components/MapScreen.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {advanceWorld}=await vite.ssrLoadModule('/src/lib/worldEvents.ts');
    const {factionOf,canEnter,FACTION_NAMES}=await vite.ssrLoadModule('/src/lib/war.ts');
    let {world,player}=newGame(3);
    const snapshot=useGameStore.getInitialState();
    const cityButton=(id)=>renderToStaticMarkup(createElement(MapScreen)).match(new RegExp(`<button[^>]*data-city-id="${id}"[^>]*>`))?.[0];
    let count=0;
    const ownership=new Map();
    for(let day=1;day<=10;day++){
      Object.assign(snapshot,{world,player,trip:null});
      const before=world;
      world=advanceWorld(world);
      for(const capture of world.war.captures.slice(before.war.captures.length)){
        const {cityId,from,to}=capture;
        assert.match(cityButton(cityId),new RegExp(`data-faction="${from}"`));
        assert.equal(factionOf(before,cityId),from);
        snapshot.world=world;
        assert.match(cityButton(cityId),new RegExp(`data-faction="${to}" data-relation="neutral"`));
        assert.match(cityButton(cityId),new RegExp(FACTION_NAMES[to]));
        assert.equal(factionOf(world,cityId),to);
        snapshot.player={...player,reputation:{[from]:30,[to]:-30}};
        assert.match(cityButton(cityId),new RegExp(`data-faction="${to}" data-relation="hostile"`));
        assert.equal(canEnter(world,snapshot.player,cityId),false);
        snapshot.player=player;
        const report=world.radioReports.find(r=>r.kind==='capture'&&r.day===capture.day&&r.cityId===cityId);
        assert.equal(report.faction,to);
        ownership.set(cityId,(ownership.get(cityId)??0)+1);
        count++;
      }
    }
    assert.ok(count>=3);
    assert.ok([...ownership.values()].some(n=>n>=2),'must exercise a recapture, not only first conquests');
    const css=await readFile(new URL('../src/components/MapScreen.css',import.meta.url),'utf8');
    for(const [faction,color] of [['north','#163d85'],['south','#245b21']])
      assert.ok(css.includes(`.map-city[data-faction="${faction}"] .map-city-label { color: ${color}; }`));
  } finally {await vite.close();}
});

test('Rewards collects every held keepsake on the notebook, never duplicates map overlays, and excludes revoked awards',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:RewardsNotebook}=await vite.ssrLoadModule('/src/components/RewardsNotebook.tsx');
    const {default:App}=await vite.ssrLoadModule('/src/App.tsx');
    const {useGameStore}=await vite.ssrLoadModule('/src/state/store.ts');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {world,player}=newGame(123);
    const kinds=[['faction','north','north'],['faction','south','south'],['clinic','north','clinic'],['workshop','north','workshop'],['relief','south','relief'],['fire','south','fire']];
    const awards=kinds.map(([kind,faction,id])=>({id,kind,faction,cityId:player.cityId,issuedAt:1,reason:'Verified contribution'}));
    const withAwards={...player,legacy:{...player.legacy,keepsakes:awards}};
    const rewards=renderToStaticMarkup(createElement(RewardsNotebook,{world,player:withAwards,open:true}));
    for(const [,,id] of kinds){
      assert.ok(rewards.includes('data-reward-kind="'+id+'"'));
      const asset=await readFile(new URL('../public/assets/keepsakes/'+id+'.webp',import.meta.url));
      assert.ok(asset.byteLength>40_000);
      assert.equal(asset.subarray(8,12).toString(),'WEBP');
    }
    assert.match(rewards,/Workshop Certificate/);
    assert.match(rewards,/Fire Crew Patch/);
    assert.match(rewards,/Clinic Thank-you Letter/);
    assert.match(rewards,/class="rewards-cluster"/);
    assert.equal((rewards.match(/data-reward-id=/g)??[]).length,6);
    const revoked=renderToStaticMarkup(createElement(RewardsNotebook,{world,open:true,player:{...withAwards,legacy:{...withAwards.legacy,keepsakes:awards.map(a=>a.id==='north'?{...a,lostAt:2}:a)}}}));
    assert.doesNotMatch(revoked,/data-reward-kind="north"/);
    const blank=renderToStaticMarkup(createElement(RewardsNotebook,{world,open:true,player}));
    assert.match(blank,/No rewards yet/);
    Object.assign(useGameStore.getInitialState(),{world,player:withAwards,notebookRewardsOpen:true,notebookTradeOpen:false,introPending:false});
    const html=renderToStaticMarkup(createElement(App));
    assert.match(html,/id="rewards-tab"[^>]*aria-selected="true"/);
    assert.match(html,/id="notes-tab"[^>]*aria-selected="false"/);
    assert.match(html,/id="trade-tab"[^>]*aria-selected="false"/);
    assert.match(html,/class="journal-layout rewards-layout" role="tabpanel" id="rewards-sheet"/);
    assert.equal((html.match(/data-reward-id=/g)??[]).length,6);
    assert.doesNotMatch(html,/desk-keepsakes/);
  }finally{await vite.close();}
});
