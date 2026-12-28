import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { handshakeLayers, HANDSHAKE_MS } from '../src/lib/handshakeMotion.ts';

const read = path => readFile(new URL('../' + path, import.meta.url));

test('the handshake is preloaded, decorative, and mounts only on confirmation', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: Handshake } = await vite.ssrLoadModule('/src/components/TradeHandshake.tsx');
    assert.equal(HANDSHAKE_MS, 3000);
    const idle = renderToStaticMarkup(createElement(Handshake, { active: false }));
    for (const pose of ['open','contact','clasp']) {
      assert.ok(idle.includes('handshake-'+pose+'.webp'));
    }
    assert.doesNotMatch(idle, /class="trade-handshake"/);
    const active = renderToStaticMarkup(createElement(Handshake, { active: true }));
    assert.match(active, /class="trade-handshake" aria-hidden="true"/);
    assert.match(active, /class="handshake-stage"/);
    assert.doesNotMatch(active, /<button|<dialog|tabindex/);
  } finally {
    await vite.close();
  }
});

test('the full-resolution photographic poses carry alpha and are light enough to preload', async () => {
  let total=0;
  for(const pose of ['open','contact','clasp']){
    const image=await read('public/assets/barter/handshake-'+pose+'.webp');
    assert.equal(image.toString('ascii',0,4),'RIFF');
    assert.equal(image.toString('ascii',8,12),'WEBP');
    assert.equal(image.toString('ascii',12,16),'VP8X');
    assert.ok(image[20]&0x10,'WebP carries alpha');
    assert.equal(image.readUIntLE(24,3)+1,1024);
    assert.equal(image.readUIntLE(27,3)+1,1536);
    total+=image.length;
  }
  assert.ok(total<900_000,'three photos stay light enough to preload');
  const css=(await read('src/components/TradeHandshake.css')).toString();
  assert.match(css,/pointer-events: none/);
  assert.match(css,/position: fixed; inset: 0; z-index: 18/);
  assert.match(css,/76dvh/);
  assert.match(css,/114dvh/);
  const component=(await read('src/components/TradeHandshake.tsx')).toString();
  assert.match(component,/document\.querySelector\('\.game-desk'\)/);
  assert.match(component,/createPortal\(animation, desk\)/);
  assert.match(component,/requestAnimationFrame\(draw\)/);
  assert.match(component,/canvas.getBoundingClientRect/);
  assert.match(component,/image.decode\(\)/);
  assert.ok((await read('public/assets/barter/trade-deal.mp3')).length>30_000);
  assert.match(css,/prefers-reduced-motion: reduce/);
});

test('the three-second choreography has independently curving arms, changing contact, a continuous grip and asymmetric release',()=>{
  assert.equal(HANDSHAKE_MS,3000);
  assert.deepEqual(handshakeLayers(3000),[]);
  const layer=(ms,pose)=>handshakeLayers(ms).find(o=>o.pose===pose);
  const start=handshakeLayers(0);
  assert.ok(start[0].motion[1]<-.60 && start[1].motion[1]>.60);
  for(const pose of ['upper','lower']){
    const [,y0,r0]=layer(180,pose).motion;
    const [x,y,r]=layer(700,pose).motion;
    assert.notEqual(x,layer(180,pose).motion[0]);
    assert.notEqual(y,y0);
    assert.notEqual(r,r0);
    assert.notDeepEqual(layer(700,pose).motion,layer(2540,pose).motion);
  }
  assert.ok(layer(1000,'contact') && layer(1000,'upper'));
  assert.ok(layer(1160,'clasp') && layer(1160,'contact'));
  for(let ms=1250;ms<1975;ms+=25){
    assert.equal(layer(ms,'clasp').opacity,1);
    assert.notDeepEqual(layer(ms,'clasp').motion,layer(ms+25,'clasp').motion);
  }
  assert.ok(layer(2120,'contact')&&layer(2120,'clasp'));
  assert.ok(layer(2260,'contact')&&layer(2260,'lower'));
  assert.ok(layer(2999,'upper').motion[1]<-.60 && layer(2999,'lower').motion[1]>.60);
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
