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
      { id: 'threat', kind: 'raiders', from, to, change: 'started' },
    ].map(report => ({ ...report, day: 4, availableAt: 4 }));
    const world = { ...graph, tick: 4, seed: 1, cityStates: {} };
    // SSR reads Zustand's initial snapshot; configure that snapshot locally for
    // the render, without running persistence or client-only effects.
    const snapshot = useGameStore.getInitialState();
    Object.assign(snapshot, { world, player: { cityId: from, inv: { food: 3 }, reports }, selectedCityId: to });
    const html = renderToStaticMarkup(createElement(MapScreen));
    assert.match(html, /class="map-note-tray"/);
    assert.equal((html.match(/class="palette-token /g) ?? []).length, 4);
    assert.equal((html.match(/class="note-figure"/g) ?? []).length, 4);
    for (const kind of ['raiders','rangers','washout','caravan']) {
      assert.ok(html.includes(`map_figures/${kind}.webp`));
    }
    assert.doesNotMatch(html, /note-instructions|Choose a road for|Drag or select|>Remove<|>Cancel</);
    assert.match(html, /class="road-hit"[^>]*role="button" aria-label="Place note on/);
    assert.equal((html.match(/class="map-marker"/g) ?? []).length, graph.cities.length);
    assert.equal((html.match(/class="map-road-outline"/g) ?? []).length, graph.roads.length);
    assert.doesNotMatch(html, /town-drawing|map-initials|settlements\.webp/);
    assert.doesNotMatch(html, /data-note-road=|Return to City|map-header|Caravan reports|caravan-ledger|map-freight|Rations:|market-rumor|route-rumor|map-event|road-raid-marker|Reported en route|Today|Drought/);
    for (const city of graph.cities) {
      const label = city.name + (city.id === from ? ', current city' : city.neighbors.includes(from) ? ', direct road' : '');
      const cityButton = html.split(`aria-label="${label}"`)[1]?.split('</button>')[0];
      assert.ok(cityButton, city.name);
      assert.doesNotMatch(cityButton, /<img|Typically produces|map-good/);
      assert.equal(cityButton.includes('You are here'),city.id===from);
      assert.equal(cityButton.includes('aria-current="location"'),city.id===from);
    }
    assert.equal((html.match(/You are here/g)??[]).length,1);
    assert.match(html,/class="map-city current /);
    assert.match(html,/class="map-city neighbor selected"/);
    assert.doesNotMatch(html,/Typically produces|map-good/);
    assert.match(html, /1 Food or Water per day/);
    assert.doesNotMatch(html, /estimated ambush risk|Estimated risk/i);
    assert.match(html, /Travel \(1 day\)/);
    assert.doesNotMatch(html, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: { food: 1, medicine: 38 } };
    const loaded = renderToStaticMarkup(createElement(MapScreen));
    assert.match(loaded, /2 Food or Water per day/);
    assert.match(loaded, /need 2/);
    assert.match(loaded, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: {} };
    const noSupplies = renderToStaticMarkup(createElement(MapScreen));
    assert.match(noSupplies, /Not enough Food or Water/);
    assert.match(noSupplies, /class="btn travel-btn" disabled/);
    snapshot.player = { ...snapshot.player, reports: [...reports, { id: 'closure', kind: 'washout', from, to, day: 4, availableAt: 4, change: 'started' }] };
    const blocked = renderToStaticMarkup(createElement(MapScreen));
    assert.doesNotMatch(blocked, /road-closed-marker|data-note-road=/);
    assert.doesNotMatch(blocked, /Check passage|Closure reported/);
    assert.match(blocked, /Travel \(1 day\)/);
    assert.match(blocked, /class="btn guard-btn" disabled/);
    snapshot.player = { ...snapshot.player, inv: { food: 3 } };
    const supplied = renderToStaticMarkup(createElement(MapScreen));
    assert.doesNotMatch(supplied, /class="btn (guard|travel)-btn" disabled/);
    snapshot.mapNotes = [{ roadId: [from, to].sort().join(':'), kind: 'rangers', markedAt: 1 }];
    const marked = renderToStaticMarkup(createElement(MapScreen));
    assert.match(marked, /data-note-kind="rangers"/);
    assert.equal((marked.match(/class="note-figure"/g) ?? []).length, 5);
    assert.doesNotMatch(marked, /note-instructions|>Remove<|>Cancel</);
    assert.match(marked, /marked Day 2/);
    assert.match(marked, /opacity:0.61/);
    assert.doesNotMatch(marked, /Check passage|Closure reported/); // No automatic disclosure.
    assert.doesNotMatch(marked, /data-note-kind="washout"/);
    snapshot.currentScreen='travel';
    snapshot.trip={from,to,duration:1,departedAt:4,departureWorld:world,departureInventory:{food:3},departureReports:reports};
    const transit=renderToStaticMarkup(createElement(MapScreen));
    assert.match(transit,/class="journey-marker"/);
    assert.match(transit,/aria-label="Benton, departure city"/);
    assert.doesNotMatch(transit,/You are here|aria-current="location"/);
    assert.match(transit,/Benton → Mill Creek/);
    assert.match(transit,/class="btn travel-btn" disabled/);
    assert.doesNotMatch(transit,/travel-screen/);
    snapshot.currentScreen='city';
    snapshot.trip=null;
    snapshot.player={...snapshot.player,cityId:to};
    snapshot.selectedCityId=null;
    const arrived=renderToStaticMarkup(createElement(MapScreen));
    assert.match(arrived,/aria-label="Mill Creek, current city" aria-current="location"/);
    assert.equal((arrived.match(/You are here/g)??[]).length,1);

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
    assert.match(robbed,/Ammo<\/span><strong>×2/);
    assert.match(robbed,/Food<\/span><strong>×1/);
    assert.match(robbed,/goods\/cards\/ammo-[123]\.webp/);
    assert.match(robbed,/goods\/cards\/food-[123]\.webp/);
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
    Object.assign(snapshot,{world,player:{...player,inv:{}}});
    const html=renderToStaticMarkup(createElement(App));
    assert.match(html,/class="game-desk" inert=""/);
    assert.match(html,/aria-label="World map"/);
    assert.match(html,/aria-label="Travel journal"/);
    assert.match(html,/aria-label="City barter"/);
    assert.match(html,/<dialog class="game-dialog bankruptcy-dialog"/);
    assert.match(html,/You are bankrupt!/);
    assert.match(html,/>New Game<\/button>/);
    assert.doesNotMatch(html,/bankruptcy-screen|Close encounter/);
    // A fatal loss must still finish its road encounter before showing game over.
    snapshot.currentScreen='travel';
    snapshot.trip={from:player.cityId,to:world.cities.find(c=>c.id===player.cityId).neighbors[0],duration:1,departedAt:0,departureWorld:world,departureInventory:{food:1},encounter:{guarded:false,returned:false,phase:'paused',stolenItems:{food:1}}};
    const transit=renderToStaticMarkup(createElement(App));
    assert.match(transit,/You were robbed!/);
    assert.doesNotMatch(transit,/You are bankrupt!/);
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
    Object.assign(snapshot,{world,player:{...player,inv:{food:6,ammo:10,scrap:8}},selectedCityId:'metal_hill',currentScreen:'city'});
    const html=renderToStaticMarkup(createElement(App));
    assert.match(html,/journal-day-heading">Day 1\. <strong>Benton<\/strong>\./);
    assert.equal((html.match(/Scrapyards among the rusted ruins/g)??[]).length,1);
    assert.doesNotMatch(html,/class="city-name"|class="city-landmark"|estimated ambush risk|Produces:|Needs:/i);
    assert.match(html,/Wait \(1 water or 1 food\)/);
    assert.match(html,/aria-pressed="true" aria-label="Game sound"[^>]*>Sound on<\/button>/);
    assert.match(html,/class="city-content"/);
    assert.doesNotMatch(html,/city-background|background-image:|Typically produces/);
    assert.match(html,/Market Goods/);
    assert.match(html,/Your Goods/);
    // The visible label is a handshake; the accessible name and native
    // disabled-state remain intact, and the composite audio is preloaded.
    assert.match(html,/<button class="btn trade-btn" type="button" aria-label="Barter" disabled=""><svg class="handshake-icon"/);
    assert.doesNotMatch(html,/>Barter<\/button>/);
    assert.match(html,/<audio src="[^"]*barter\/trade-deal\.mp3" preload="auto"/);
    assert.match(html,/<audio src="[^"]*barter\/item-select\.mp3" preload="auto"/);
    snapshot.currentScreen='guards';
    const escort=renderToStaticMarkup(createElement(App));
    assert.match(escort,/Escort payment/);
    assert.match(escort,/class="escort-payment"/);
    assert.match(escort,/goods\/cards\/[^"]+\.webp/);
    assert.doesNotMatch(escort,/goods\/[^/]+\.png/);
    assert.match(escort,/Agree &amp; travel/);
    assert.doesNotMatch(escort,/estimated risk|ambush risk|\d+%\s*→/i);
  }finally{await vite.close();}
});

test('each personal note has its own transparent WebP miniature', async () => {
  const figures = [];
  for (const kind of ['raiders','rangers','washout','caravan']) {
    const bytes = await readFile(new URL(`../public/assets/map_figures/${kind}.webp`, import.meta.url));
    assert.ok(bytes.length > 1000);
    assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    // WebP extended header flags include alpha; transparent edges are required.
    assert.equal(bytes.subarray(12,16).toString(),'VP8X');
    assert.ok(bytes[20] & 0x10);
    figures.push(bytes.toString('base64'));
  }
  assert.equal(new Set(figures).size,4);
});
