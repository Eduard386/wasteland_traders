import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const read = path => readFile(new URL('../' + path, import.meta.url));

test('the handshake is preloaded, decorative, and mounts only on confirmation', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: Handshake, HANDSHAKE_MS } = await vite.ssrLoadModule('/src/components/TradeHandshake.tsx');
    assert.equal(HANDSHAKE_MS, 3000);
    const idle = renderToStaticMarkup(createElement(Handshake, { active: false }));
    assert.match(idle, /rel="preload"[^>]*handshake-full\.webp/);
    assert.doesNotMatch(idle, /class="trade-handshake"/);
    const active = renderToStaticMarkup(createElement(Handshake, { active: true }));
    assert.match(active, /class="trade-handshake" aria-hidden="true"/);
    assert.equal((active.match(/handshake-enter /g) ?? []).length, 2);
    assert.equal((active.match(/handshake-exit /g) ?? []).length, 2);
    assert.equal((active.match(/class="handshake-paired"/g) ?? []).length, 1);
    assert.doesNotMatch(active, /<button|<dialog|tabindex/);
  } finally {
    await vite.close();
  }
});

test('the high-resolution pose sheet and three-second sequence reach the actual screen edges', async () => {
  const strip = await read('public/assets/barter/handshake-full.webp');
  assert.equal(strip.toString('ascii', 0, 4), 'RIFF');
  assert.equal(strip.toString('ascii', 8, 12), 'WEBP');
  assert.equal(strip.toString('ascii', 12, 16), 'VP8X');
  assert.ok(strip[20] & 0x10, 'WebP carries alpha');
  assert.equal(strip.readUIntLE(24, 3) + 1, 384 * 3);
  assert.equal(strip.readUIntLE(27, 3) + 1, 1024);
  assert.ok(strip.length < 600_000, 'short effect stays light enough to preload');
  const css = (await read('src/components/TradeHandshake.css')).toString();
  assert.match(css, /pointer-events: none/);
  assert.match(css, /position: fixed; inset: 0; z-index: 18/);
  assert.match(css, /37\.5dvh/);
  assert.match(css, /background-size: 300% 100%/);
  assert.match(css, /handshake-reach 900ms/);
  assert.match(css, /handshake-poses 1300ms step-end 900ms/);
  assert.match(css, /handshake-pump 1300ms ease-in-out 900ms/);
  assert.match(css, /handshake-withdraw 800ms[^;]+2200ms/);
  assert.match(css, /--hand-offset: -64%/);
  assert.match(css, /--hand-offset: 64%/);
  assert.doesNotMatch(css, /mask-image/);
  const component = (await read('src/components/TradeHandshake.tsx')).toString();
  assert.match(component, /document\.querySelector\('\.game-desk'\)/);
  assert.match(component, /createPortal\(animation, desk\)/);
  assert.ok((await read('public/assets/barter/trade-deal.mp3')).length > 30_000);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('barter is committed before feedback and confirmation audio is independent of clicks', async () => {
  const panel = (await read('src/components/BarterPanel.tsx')).toString();
  const handler = panel.slice(panel.indexOf('const handleTrade ='), panel.indexOf('// Проверяем наличие ресурсов'));
  assert.match(handler, /handshakeTimer\.current !== null \|\| !isValidTrade/);
  assert.match(handler, /if \(!executeTrade\(giveItems, takeItems\)\) return;/);
  assert.ok(handler.indexOf('executeTrade(') < handler.indexOf("playEffect('trade-success')"));
  assert.ok(handler.indexOf("playEffect('trade-success')") < handler.indexOf('setShaking(true)'));
  assert.match(handler, /prefers-reduced-motion: reduce/);
  assert.match(panel, /disabled=\{!isValidTrade \|\| shaking\}/);
  assert.match(panel, /<TradeHandshake active=\{shaking && inMarket\}/);
  assert.match((await read('src/hooks/useGameEffects.tsx')).toString(), /effect === 'trade-success' \? 'trade'/);
});
