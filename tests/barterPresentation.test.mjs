import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('goods show quantities and qualitative contours, never numeric quote labels', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: GoodItem } = await vite.ssrLoadModule('/src/components/GoodItem.tsx');
    for (const [price, color] of [[1, 'cheap'], [2, null], [4, 'exp'], [1.5, null]]) {
      const html = renderToStaticMarkup(createElement(GoodItem, { goodId: 'food', count: 17, price }));
      assert.match(html, /title="Food: 17 available"/);
      assert.match(html, /class="good-count">17<\/div>/);
      const classes = html.match(/class="good-item ([^"]*)"/)[1].split(/\s+/);
      assert.equal(classes.includes('cheap'), color === 'cheap');
      assert.equal(classes.includes('exp'), color === 'exp');
      assert.doesNotMatch(html, /good-quote|Buy ·|Sell ·|Value ·|title="[^"]*(?:price|value)/i);
    }
    const disabled = renderToStaticMarkup(createElement(GoodItem, {
      goodId: 'food', count: 0, price: 4, isMarket: true, isLimitReached: true, statusLabel: 'Sold out',
    }));
    assert.match(disabled, /title="Food: 0 available · Sold out"/);
    assert.match(disabled, /class="good-count">0<\/div>/);
    assert.match(disabled, /limit-reached/);
  } finally {
    await vite.close();
  }
});

test('the tabletop groups the market, exchange and inventory and hides rejection copy', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: CityScreen } = await vite.ssrLoadModule('/src/components/CityScreen.tsx');
    const { useGameStore } = await vite.ssrLoadModule('/src/state/store.ts');
    const { newGame } = await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const { world, player } = newGame(1);
    Object.assign(useGameStore.getInitialState(), { world, player });
    const html = renderToStaticMarkup(createElement(CityScreen));
    const top = html.indexOf('class="city-market-area"');
    const middle = html.indexOf('class="city-exchange-area"');
    const bottom = html.indexOf('class="inventory-section"');
    assert.ok(top >= 0 && top < middle && middle < bottom);
    assert.match(html.slice(top, middle), />Market Goods<\/h3>/);
    const exchange = html.slice(middle, bottom);
    assert.match(exchange, />TAKE<\/h3>/);
    assert.match(exchange, />GIVE<\/h3>/);
    assert.match(exchange, /aria-label="Barter" disabled=""/);
    assert.match(exchange, /class="handshake-icon"/);
    assert.match(html.slice(bottom), />Your Goods<\/h3>/);
    assert.doesNotMatch(html, /trade-feedback|The trader won.t accept this offer/);
  } finally {
    await vite.close();
  }
});
