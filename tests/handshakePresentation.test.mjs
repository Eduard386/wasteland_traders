import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { handshakeVideoRect, handshakeViewportRect, isHandshakeCalibration, HANDSHAKE_MS, GRIP_CARD_RATIO, MAX_GRIP_CARD_RATIO } from '../src/lib/handshakeVideo.ts';

const read=path=>readFile(new URL('../'+path,import.meta.url));
const calibration={width:1080,height:1920,gripWidth:240,gripX:550,gripY:960,safeTop:390,safeBottom:1680};

test('the native video is decorative and normally hidden, with no fake frame animation',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:Handshake}=await vite.ssrLoadModule('/src/components/TradeHandshake.tsx');
    const {handshakeClip}=await vite.ssrLoadModule('/src/lib/handshakeAsset.ts');
    assert.ok(handshakeClip,'the calibrated video must be bundled');
    assert.match(handshakeClip.url,/handshake\.webm/);
    assert.deepEqual(handshakeClip.calibration,JSON.parse(await read('src/assets/barter/handshake.json')));
    const html=renderToStaticMarkup(createElement(Handshake,{clip:{url:'fixture.webm',calibration},active:false,onFinished:()=>{}}));
    assert.match(html,/class="trade-handshake" aria-hidden="true" hidden=""/);
    assert.match(html,/<video[^>]*src="fixture.webm"[^>]*preload="auto"[^>]*muted=""[^>]*playsInline=""/i);
    assert.doesNotMatch(html,/<canvas|<img|<button|<dialog|tabindex|autoplay/i);
  }finally{await vite.close();}
  assert.equal((await read('src/assets/barter/handshake.webm')).subarray(0,4).toString('hex'),'1a45dfa3');
  assert.deepEqual((await readdir(new URL('../public/assets/barter/',import.meta.url))).sort(),['item-select.mp3','trade-deal.mp3']);
});

test('physical sizing follows the unrotated card face and preserves the video aspect ratio',()=>{
  assert.ok(isHandshakeCalibration(calibration));
  assert.equal(isHandshakeCalibration({...calibration,gripWidth:0}),false);
  assert.equal(isHandshakeCalibration({...calibration,gripX:1}),false);
  assert.equal(isHandshakeCalibration({...calibration,safeTop:calibration.gripY}),false);
  assert.equal(isHandshakeCalibration({...calibration,safeBottom:calibration.height+1}),false);
  assert.equal(HANDSHAKE_MS,3000);
  for(const cardWidth of [27,45,63,85,103]){
    const rect=handshakeVideoRect(calibration,cardWidth,1150,480);
    const scale=rect.width/calibration.width;
    assert.ok(Math.abs(rect.width/rect.height-calibration.width/calibration.height)<1e-10);
    assert.ok(Math.abs(scale*calibration.gripWidth-GRIP_CARD_RATIO*cardWidth)<1e-10);
    assert.ok(Math.abs(rect.left+calibration.gripX*scale-1150)<1e-10);
    assert.ok(Math.abs(rect.top+calibration.gripY*scale-480)<1e-10);
  }
});

test('a missing clip cannot delay barter, and the trade sound follows a successful commit once',async()=>{
  const panel=(await read('src/components/BarterPanel.tsx')).toString();
  const handler=panel.slice(panel.indexOf('const handleTrade ='),panel.indexOf('// Проверяем наличие ресурсов'));
  assert.match(handler,/committedDraft\.current \|\| handshakeTimer\.current !== null \|\| !isValidTrade/);
  assert.match(handler,/if \(!executeTrade\(giveItems, takeItems\)\) return;/);
  assert.ok(handler.indexOf('executeTrade(')<handler.indexOf('confirmTrade()'));
  assert.ok(handler.indexOf('committedDraft.current=true')<handler.indexOf('confirmTrade()'));
  const acknowledgement=panel.slice(panel.indexOf('const confirmTrade ='),panel.indexOf('const handleTrade ='));
  assert.match(acknowledgement,/playEffect\('trade-success'\)/);
  assert.match(acknowledgement,/if \(!handshakeClip \|\| window.matchMedia/);
  assert.ok(acknowledgement.indexOf('if (!handshakeClip')<acknowledgement.indexOf('setShaking(true)'));
  assert.match(acknowledgement,/state.bazaarConfirmation>previous\)confirmTrade\(false\)/);
  assert.match(panel,/handshakeClip&&<TradeHandshake/);
  const notebook=(await read('src/components/TradeNotebook.tsx')).toString();
  assert.match(notebook,/dealBazaarOffer\(offer.id\).*sound.playEffect\('item-select'\);sound.playEffect\(merchantDealEffect\(offer.speaker\)\)/);
  const css=(await read('src/components/TradeHandshake.css')).toString();
  assert.match(css,/position: fixed; inset: 0; z-index: 18/);
  assert.match(css,/pointer-events: none/);
  assert.match(css,/object-fit: contain/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match((await read('src/hooks/useGameEffects.tsx')).toString(),/effect === 'trade-success' \|\| effect.startsWith\('merchant-deal-'\)/);
  assert.ok((await read('public/assets/barter/trade-deal.mp3')).length>30_000);
});

test('all cropped sleeve edges stay outside the screen without stretching or giant hands',async()=>{
  const clip=JSON.parse(await read('src/assets/barter/handshake.json'));
  assert.ok(isHandshakeCalibration(clip));
  for(const [cardWidth,height] of [[58,720],[62,768],[73,900],[94,1080],[100,1140],[100,1200]]){
    const rect=handshakeViewportRect(clip,cardWidth,1000,height/2,height);
    assert.ok(rect,`expected animation for ${cardWidth}px cards and ${height}px viewport`);
    const scale=rect.width/clip.width;
    assert.ok(rect.top+clip.safeTop*scale<=1e-8);
    assert.ok(rect.top+clip.safeBottom*scale>=height-1e-8);
    const actualGripY=rect.top+clip.gripY*scale;
    assert.ok(actualGripY>=height*.40 && actualGripY<=height*.60);
    assert.ok(Math.abs(rect.width/rect.height-clip.width/clip.height)<1e-10);
    const ratio=rect.width/clip.width*clip.gripWidth/cardWidth;
    assert.ok(ratio>=GRIP_CARD_RATIO-1e-10&&ratio<=MAX_GRIP_CARD_RATIO+1e-10);
    assert.ok(Math.abs(rect.left+clip.gripX*rect.width/clip.width-1000)<1e-10);
  }
  assert.equal(handshakeViewportRect(clip,35,1000,500,1000),null);
  assert.equal(handshakeViewportRect(clip,0,1000,400,800),null);
});
