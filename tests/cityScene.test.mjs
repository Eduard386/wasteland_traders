import test from 'node:test';
import assert from 'node:assert/strict';
import { stat, readFile } from 'node:fs/promises';
import { rugUnits, rugOverflow, MAX_VISIBLE_UNITS } from '../src/lib/cityScene.ts';
import { newGame } from '../src/lib/playerRules.ts';

test('rug placement has one physical sprite per unit at normal carrying levels, with stable positions and no zero-stock sprites',()=>{
  const inv={water:3,fuel:4,medicine:2,food:0,ammo:1,scrap:1};
  const units=rugUnits(inv);
  assert.equal(units.length,11);
  assert.equal(new Set(units.map(i=>i.key)).size,units.length);
  for(const good of Object.keys(inv))assert.equal(units.filter(i=>i.good===good).length,inv[good]);
  assert.ok(units.every(i=>i.y>=70&&i.y<100&&i.x>50&&i.x<92));
  const after=rugUnits({...inv,water:2,fuel:5});
  for(const old of units.filter(i=>i.key!=='water:2'))assert.deepEqual(after.find(i=>i.key===old.key),old);
  assert.ok(units.filter(i=>i.good==='water').every(i=>i.x<units.find(i=>i.good==='fuel').x));
});
test('large stocks show compact physical stacks with the exact inventory total',()=>{
  const inv={water:10000,ammo:12};
  assert.equal(rugUnits(inv).length,2*MAX_VISIBLE_UNITS);
  assert.deepEqual(rugOverflow(inv).map(({good,count})=>({good,count})),[{good:'water',count:10000},{good:'ammo',count:12}]);
});
test('the preview seed begins in Vardesh and every generated asset is bundled',async()=>{
  assert.equal(newGame(2).player.cityId,'rust_town');
  for(const name of ['courtyard','book-hand','water','food','fuel','medicine','ammo','scrap']){
    assert.ok((await stat(new URL(`../public/assets/city-scenes/vardesh/${name}.webp`,import.meta.url))).size>1000,name);
  }
});

test('rug changes are opacity-only, and the bound page and hand share the notebook tilt',async()=>{
  const css=await readFile(new URL('../src/components/CityScene.css',import.meta.url),'utf8');
  const scene=await readFile(new URL('../src/components/CityScene.tsx',import.meta.url),'utf8');
  assert.match(css,/@keyframes rug-appear \{ from\{opacity:0\} to\{opacity:1\} \}/);
  assert.match(css,/@keyframes rug-disappear \{ from\{opacity:1\} to\{opacity:0\} \}/);
  assert.doesNotMatch(css+scene,/rug-particles|rug-spark|--particle-color/);
  assert.match(css,/transform:rotate\(-3\.5deg\)/);
  assert.match(css,/atlas-book\.webp/);
  assert.match(css,/width:var\(--hand-width\)/);
  assert.match(css,/scaleX\(-1\)/);
});
