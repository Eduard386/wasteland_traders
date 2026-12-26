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
