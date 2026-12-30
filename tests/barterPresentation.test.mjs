import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile, readdir } from 'node:fs/promises';
import { cardAppearance } from '../src/lib/cardAppearance.ts';

test('photographic goods show exact quantities and bounded stacks without price cues', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: GoodItem } = await vite.ssrLoadModule('/src/components/GoodItem.tsx');
    for (const [count, layers] of [[1, 0], [2, 1], [3, 2], [6, 5], [17, 5], [120, 5]]) {
      const html = renderToStaticMarkup(createElement(GoodItem, { goodId: 'food', count, onClick: () => {} }));
      assert.match(html, new RegExp(`title="Rations: ${count} available"`));
      assert.match(html, new RegExp(`class="good-count">${count}</span>`));
      assert.match(html, /goods\/cards\/food\.webp/);
      assert.equal((html.match(/class="good-card-layer"/g) ?? []).length, layers);
      assert.equal((html.match(/class="good-card-face"/g) ?? []).length, 1);
      assert.equal((html.match(/--card-angle:-?\d+(?:\.\d+)?deg/g) ?? []).length, layers + 1);
      assert.doesNotMatch(html, /good-card-title|good-name|>Rations</);
      assert.doesNotMatch(html, /cheap|\bexp\b|price-indicator|good-quote|Buy ·|Sell ·|Value ·|<button[^>]*disabled/i);
    }
    const disabled = renderToStaticMarkup(createElement(GoodItem, {
      goodId: 'food', count: 0, isMarket: true, isLimitReached: true, statusLabel: 'Sold out',
    }));
    assert.match(disabled, /title="Rations: 0 available · Sold out"/);
    assert.match(disabled, /class="good-count">0<\/span>/);
    assert.match(disabled, /limit-reached/);
    assert.match(disabled, /<button[^>]*disabled=""/);
    assert.doesNotMatch(disabled, /good-card-layer/);
    for (const goodId of ['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine']) {
      const html = renderToStaticMarkup(createElement(GoodItem, { goodId, count: 2, onClick: () => {} }));
      if (goodId === 'scrap') assert.match(html, /title="Components: 2 available"/);
      assert.match(html, new RegExp(`goods/cards/${goodId === 'scrap' ? 'spare-parts' : goodId}\\.webp`));
    }
  } finally {
    await vite.close();
  }
});

test('the tabletop groups the market, exchange and inventory and hides rejection copy', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: BarterPanel } = await vite.ssrLoadModule('/src/components/BarterPanel.tsx');
    const { useGameStore } = await vite.ssrLoadModule('/src/state/store.ts');
    const { newGame } = await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const { world, player } = newGame(1);
    const cityId = player.cityId;
    const from = world.cities.find(c => c.id === cityId).neighbors[0];
    world.events = [
      {id:'outbreak',kind:'epidemic',cityId,startsAt:0,endsAt:null,severity:4,treatedToday:0},
      {id:'fire',kind:'fire',cityId,startsAt:0,endsAt:null,goods:['food'],remainingWater:3,destroyed:{food:2}},
      {id:'failure',kind:'breakdown',cityId,startsAt:0,endsAt:null,good:'fuel',remainingParts:4},
      {id:'drought',kind:'drought',cityId,startsAt:0,endsAt:3},
      {id:'harvest',kind:'harvest',cityId,startsAt:0,endsAt:3},
    ];
    player.reports = [{id:'inbound',kind:'caravan',day:0,availableAt:0,from,to:cityId,good:'medicine'}];
    world.deliveries = [{cityId,good:'water',count:2}];
    Object.assign(useGameStore.getInitialState(), { world, player });
    const html = renderToStaticMarkup(createElement(BarterPanel));
    const top = html.indexOf('class="city-market-area"');
    const middle = html.indexOf('class="city-exchange-area"');
    const bottom = html.indexOf('class="inventory-section"');
    assert.ok(top >= 0 && top < middle && middle < bottom);
    const market = html.slice(top, middle);
    assert.match(market, />Market Goods<\/h3>/);
    assert.equal((market.match(/class="good-item market[^"]*"/g) ?? []).length, 6);
    assert.doesNotMatch(market, /\bcheap\b|\bexp\b|price-indicator|world-news|market-freight|Clinic overwhelmed|Workshop silent|Warehouse burning|Drought|Good harvest window|Reported inbound|Warehouse received|Arrival unconfirmed/);
    const exchange = html.slice(middle, bottom);
    assert.match(exchange, /role="group" aria-label="Goods to take"/);
    assert.match(exchange, /role="group" aria-label="Goods to give"/);
    assert.equal((exchange.match(/class="trade-zone"/g) ?? []).length, 2);
    assert.doesNotMatch(exchange, />TAKE<|>GIVE<|trade-zone-title/);
    assert.match(exchange, /aria-label="Barter" disabled=""/);
    assert.match(exchange, />Deal<\/button>/);
    assert.doesNotMatch(html,/handshake|<video/);
    assert.match(html.slice(bottom), />Your Goods<\/h3>/);
    assert.doesNotMatch(html, /trade-feedback|The trader won.t accept this offer/);
  } finally {
    await vite.close();
  }
});

test('exactly six distinct unlabeled card images exist and individual tilts remain stable and varied', async () => {
  const images = [];
  const signs = new Set();
  for (const goodId of ['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine']) {
    const file = goodId === 'scrap' ? 'spare-parts' : goodId;
    const bytes = await readFile(new URL(`../public/assets/goods/cards/${file}.webp`, import.meta.url));
    assert.ok(bytes.length > 1000);
    assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    images.push(bytes.toString('base64'));
    for (const pile of ['market:Vardesh','market:Velnor','inventory']) {
      const appearances = Array.from({length: 9}, (_, unit) => cardAppearance(goodId, pile, unit));
      assert.ok(new Set(appearances.map(card=>card.angle)).size > 1);
      appearances.forEach((card, unit) => {
        assert.deepEqual(cardAppearance(goodId,pile,unit),card);
        assert.ok(Math.abs(card.angle) >= 1.2 && Math.abs(card.angle) <= 4);
        signs.add(Math.sign(card.angle));
      });
    }
  }
  assert.equal(new Set(images).size,6);
  assert.deepEqual((await readdir(new URL('../public/assets/goods/cards/', import.meta.url))).sort(), ['ammo.webp','food.webp','fuel.webp','medicine.webp','spare-parts.webp','water.webp']);
  assert.deepEqual([...signs].sort(),[-1,1]);
});

test('the last selected card keeps its artwork and tilt when it moves to the offer', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: GoodItem } = await vite.ssrLoadModule('/src/components/GoodItem.tsx');
    const render = props => renderToStaticMarkup(createElement(GoodItem,{goodId:'scrap',pile:'market:Vardesh',onClick:()=>{},...props}));
    const appearance = html => html.match(/class="good-card-face" style="--card-angle:([^"]+)"><img class="good-card-art" src="([^"]+)"/)?.slice(1);
    const before = render({count:7});
    const one = render({count:1,cardOffset:6,reverse:true});
    assert.ok(appearance(before));
    assert.deepEqual(appearance(before),appearance(one));
    const remaining = render({count:6});
    const two = render({count:2,cardOffset:5,reverse:true});
    assert.deepEqual(appearance(remaining),appearance(two));
    assert.notDeepEqual(appearance(before),appearance(two));
  } finally {
    await vite.close();
  }
});
