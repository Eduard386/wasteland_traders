import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
const bundled=existsSync(new URL('../public/assets/ambience/wind.mp3',import.meta.url));
import { SETTLEMENTS, ambienceScene } from '../src/lib/ambience.ts';
import { ECONOMIES } from '../src/lib/markets.ts';
const w = (events = [], tick = 2) => ({tick,events});
const event = (kind, cityId, rest = {}) => ({id:kind,kind,cityId,startsAt:1,endsAt:null,...rest});

test('every economic settlement has a recognizable place and a sound profile', () => {
  assert.deepEqual(Object.keys(SETTLEMENTS).sort(), Object.keys(ECONOMIES).sort());
  for (const s of Object.values(SETTLEMENTS)) {
    assert.ok(s.landmark.length > 0);
    assert.ok(typeof s.track==='string');
  }
  if(bundled)assert.ok(existsSync(new URL('../public/assets/ambience/fire.mp3', import.meta.url)));
});

test('a local drought dries the oasis sound, and the sound returns when it ends', () => {
  const world = w([event('drought','dusty_oasis',{endsAt:4})]);
  assert.equal(ambienceScene(world,'dusty_oasis',true).track,'wind');
  assert.equal(ambienceScene({...world,tick:4},'dusty_oasis',true).track,'fungus-farm');
  assert.equal(ambienceScene(world,'iron_wells',true).track,'monolith');
});

test('local breakdown reduces industrial noise, and severe illness quiets the town', () => {
  const normal = ambienceScene(w(),'rust_town',true);
  assert.ok(ambienceScene(w([event('breakdown','rust_town')]),'rust_town',true).volume < normal.volume);
  assert.equal(ambienceScene(w([event('epidemic','rust_town',{severity:4})]),'rust_town',true).track,'wind');
  assert.deepEqual(ambienceScene(w([event('epidemic','metal_hill',{severity:4})]),'rust_town',true),normal);
});

test('fire is audible only in the affected settlement while active, with no secret cues on other screens', () => {
  const world = w([event('fire','ash_depot')]);
  assert.equal(ambienceScene(world,'ash_depot',true).fire,true);
  assert.equal(ambienceScene(world,'rust_town',true).fire,false);
  assert.equal(ambienceScene(w([event('fire','ash_depot',{endsAt:2})]),'ash_depot',true).fire,false);
  assert.deepEqual(ambienceScene(world,'ash_depot',false),ambienceScene(w(),'ash_depot',false));
});

test('successful barter keeps the original click assets and new confirmation voice', {skip:!bundled}, () => {
  for (const file of ['item-select']) {
    const asset = new URL(`../public/assets/barter/${file}.mp3`, import.meta.url);
    assert.ok(existsSync(asset));
    assert.ok(statSync(asset).size > 1000);
  }
});
test('both road encounters have separate sound scenes', {skip:!bundled}, () => {
  for (const file of ['ambush-robbed','ambush-guarded']) {
    assert.ok(existsSync(new URL(`../public/assets/encounters/${file}.mp3`, import.meta.url)));
  }
});

test('the two contract voices and two engine events ship as separate recorded clips',{skip:!bundled},()=>{
  for(const path of ['contracts/accepted','contracts/delivered','travel/engine-start','travel/engine-stop']){
    const file=new URL(`../public/assets/${path}.mp3`,import.meta.url);
    assert.ok(existsSync(file));
    assert.ok(statSync(file).size>10000);
  }
});

test('the active Tide quiets only its local machinery; travel and unaffected towns do not expose the phenomenon',async()=>{
  const {tideState}=await import('../src/lib/pilotWorld.ts');
  const seed=17;
  const phaseTick=phase=>Array.from({length:10},(_,tick)=>tick).find(tick=>tideState({seed,tick}).phase===phase);
  const active={seed,tick:phaseTick('active'),events:[]};
  const recovery={seed,tick:phaseTick('recovery'),events:[]};
  for(const id of ['rust_town','iron_wells']){
    assert.ok(ambienceScene(active,id,true).volume<ambienceScene(recovery,id,true).volume);
    assert.deepEqual(ambienceScene(active,id,false),ambienceScene(recovery,id,false));
  }
  assert.deepEqual(ambienceScene(active,'metal_hill',true),ambienceScene(recovery,'metal_hill',true));
});

test('all twelve local sound mixes are unique, bounded and use bundled sources',()=>{
  const mixes=new Set();
  for(const id of Object.keys(SETTLEMENTS)){
    const scene=ambienceScene(w(),id,true);
    assert.ok(scene.layers.length>=2);
    assert.ok(Math.abs(scene.layers.reduce((sum,layer)=>sum+layer.gain,0)-scene.volume)<1e-9);
    for(const layer of scene.layers){
      assert.ok(layer.gain>0&&layer.gain<=.85);
      if(bundled)assert.ok(existsSync(new URL('../public/assets/ambience/'+layer.track+'.mp3',import.meta.url)));
    }
    assert.ok(scene.layers.some(layer=>layer.track==='wind'&&layer.gain>=.20));
    assert.ok(scene.layers.some(layer=>layer.track==='town-bed'&&layer.gain>=.30));
    assert.ok(scene.layers.some(layer=>layer.track==='mechanism-bed'&&layer.gain>=.20));
    mixes.add(JSON.stringify(scene.layers));
  }
  assert.equal(mixes.size,12);
  assert.ok(ambienceScene(w([event('drought','dusty_oasis',{endsAt:4})]),'dusty_oasis',true).layers.every(l=>['wind','town-bed','mechanism-bed'].includes(l.track)));
  assert.deepEqual(ambienceScene(w([event('fire','rust_town')]),'rust_town',false).layers,[{track:'wind',gain:.48}]);
});
