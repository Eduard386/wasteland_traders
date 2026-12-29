import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { handshakeVideoRect, isHandshakeCalibration, HANDSHAKE_MS } from '../src/lib/handshakeVideo.ts';

const read=path=>readFile(new URL('../'+path,import.meta.url));
const calibration={width:1080,height:1920,gripWidth:240,gripX:550,gripY:960};

test('the native video is decorative and normally hidden, with no fake frame animation',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:Handshake}=await vite.ssrLoadModule('/src/components/TradeHandshake.tsx');
    const {handshakeClip}=await vite.ssrLoadModule('/src/lib/handshakeAsset.ts');
    assert.equal(handshakeClip,null,'there is no approved clip yet');
    const html=renderToStaticMarkup(createElement(Handshake,{clip:{url:'fixture.webm',calibration},active:false,onFinished:()=>{}}));
    assert.match(html,/class="trade-handshake" aria-hidden="true" hidden=""/);
    assert.match(html,/<video[^>]*src="fixture.webm"[^>]*preload="auto"[^>]*muted=""[^>]*playsInline=""/i);
    assert.doesNotMatch(html,/<canvas|<img|<button|<dialog|tabindex|autoplay/i);
  }finally{await vite.close();}
  assert.deepEqual((await readdir(new URL('../public/assets/barter/',import.meta.url))).sort(),['item-select.mp3','trade-deal.mp3']);
});

test('physical sizing follows the unrotated card face and preserves the video aspect ratio',()=>{
  assert.ok(isHandshakeCalibration(calibration));
  assert.equal(isHandshakeCalibration({...calibration,gripWidth:0}),false);
  assert.equal(isHandshakeCalibration({...calibration,gripX:1}),false);
  assert.equal(HANDSHAKE_MS,3000);
  for(const cardWidth of [27,45,63,85,103]){
    const rect=handshakeVideoRect(calibration,cardWidth,1150,480);
    const scale=rect.width/calibration.width;
    assert.ok(Math.abs(rect.width/rect.height-calibration.width/calibration.height)<1e-10);
    assert.ok(Math.abs(scale*calibration.gripWidth-2*cardWidth)<1e-10);
    assert.ok(Math.abs(rect.left+calibration.gripX*scale-1150)<1e-10);
    assert.ok(Math.abs(rect.top+calibration.gripY*scale-480)<1e-10);
  }
});

test('a missing clip cannot delay barter, and the trade sound follows a successful commit once',async()=>{
  const panel=(await read('src/components/BarterPanel.tsx')).toString();
  const handler=panel.slice(panel.indexOf('const handleTrade ='),panel.indexOf('// Проверяем наличие ресурсов'));
  assert.match(handler,/committedDraft\.current \|\| handshakeTimer\.current !== null \|\| !isValidTrade/);
  assert.match(handler,/if \(!executeTrade\(giveItems, takeItems\)\) return;/);
  assert.ok(handler.indexOf('executeTrade(')<handler.indexOf("playEffect('trade-success')"));
  assert.ok(handler.indexOf('committedDraft.current=true')<handler.indexOf("playEffect('trade-success')"));
  assert.match(handler,/if \(!handshakeClip \|\| window.matchMedia/);
  assert.ok(handler.indexOf('if (!handshakeClip')<handler.indexOf('setShaking(true)'));
  assert.match(panel,/handshakeClip&&<TradeHandshake/);
  const css=(await read('src/components/TradeHandshake.css')).toString();
  assert.match(css,/position: fixed; inset: 0; z-index: 18/);
  assert.match(css,/pointer-events: none/);
  assert.match(css,/object-fit: contain/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match((await read('src/hooks/useGameEffects.tsx')).toString(),/effect === 'trade-success' \? 'trade'/);
  assert.ok((await read('public/assets/barter/trade-deal.mp3')).length>30_000);
});
