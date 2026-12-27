import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { SETTLEMENTS, ambienceScene } from '../src/lib/ambience.ts';
import { ECONOMIES } from '../src/lib/markets.ts';
const w = (events = [], tick = 2) => ({tick,events});
const event = (kind, cityId, rest = {}) => ({id:kind,kind,cityId,startsAt:1,endsAt:null,...rest});

test('every economic settlement has a recognizable place and a sound profile', () => {
  assert.deepEqual(Object.keys(SETTLEMENTS).sort(), Object.keys(ECONOMIES).sort());
  for (const s of Object.values(SETTLEMENTS)) {
    assert.ok(s.landmark.length > 0);
    assert.ok(existsSync(new URL(`../public/assets/ambience/${s.track}.mp3`, import.meta.url)));
  }
  assert.ok(existsSync(new URL('../public/assets/ambience/fire.mp3', import.meta.url)));
});

test('a local drought dries the oasis sound, and the sound returns when it ends', () => {
  const world = w([event('drought','dusty_oasis',{endsAt:4})]);
  assert.equal(ambienceScene(world,'dusty_oasis','city').track,'wind');
  assert.equal(ambienceScene({...world,tick:4},'dusty_oasis','city').track,'oasis');
  assert.equal(ambienceScene(world,'iron_wells','city').track,'oasis');
});

test('local breakdown reduces industrial noise, and severe illness quiets the town', () => {
  const normal = ambienceScene(w(),'rust_town','city');
  assert.ok(ambienceScene(w([event('breakdown','rust_town')]),'rust_town','city').volume < normal.volume);
  assert.equal(ambienceScene(w([event('epidemic','rust_town',{severity:4})]),'rust_town','city').track,'wind');
  assert.deepEqual(ambienceScene(w([event('epidemic','metal_hill',{severity:4})]),'rust_town','city'),normal);
});

test('fire is audible only in the affected settlement while active, with no secret cues on other screens', () => {
  const world = w([event('fire','ash_depot')]);
  assert.equal(ambienceScene(world,'ash_depot','city').fire,true);
  assert.equal(ambienceScene(world,'rust_town','city').fire,false);
  assert.equal(ambienceScene(w([event('fire','ash_depot',{endsAt:2})]),'ash_depot','city').fire,false);
  for (const screen of ['map','guards','travel','robbed']) {
    assert.deepEqual(ambienceScene(world,'ash_depot',screen),ambienceScene(w(),'ash_depot',screen));
  }
});

test('all eight settlements have individual WebP city scenes and map icons', () => {
  for (const id of Object.keys(ECONOMIES)) {
    assert.ok(existsSync(new URL(`../public/assets/cities/${id}.webp`, import.meta.url)));
    assert.ok(existsSync(new URL(`../public/assets/city_icons/icon_${id}.webp`, import.meta.url)));
  }
});

test('successful barter includes a mixed confirmation voice and keeps the original click assets', () => {
  for (const file of ['trade-success','item-select','trade-deal']) {
    const asset = new URL(`../public/assets/barter/${file}.mp3`, import.meta.url);
    assert.ok(existsSync(asset));
    assert.ok(statSync(asset).size > 1000);
  }
});
test('both road encounters have separate sound scenes', () => {
  for (const file of ['ambush-robbed','ambush-guarded']) {
    assert.ok(existsSync(new URL(`../public/assets/encounters/${file}.mp3`, import.meta.url)));
  }
});
