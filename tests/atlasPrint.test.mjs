import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ATLAS_FIELDS, atlasFieldStyle, atlasPrintGeometry } from '../src/lib/atlasLayout.ts';

const dir=new URL('../public/assets/desk/',import.meta.url);
const digest=value=>createHash('sha256').update(value).digest('hex');

test('both weathered atlas plates contain the current road geometry, with no permanent town dots',async()=>{
  const graph=createWorldGraph();
  const geometry=atlasPrintGeometry(graph);
  const manifest=JSON.parse(await readFile(new URL('atlas-manifest.json',dir),'utf8'));
  assert.equal(manifest.geometry,digest(JSON.stringify(geometry)),'Re-bake the atlas after altering the printed road geometry.');
  assert.equal(geometry.roads.length,21);
  assert.equal(geometry.towns.length,12);
  for(const variant of Object.keys(ATLAS_FIELDS)){
    const filename=`atlas-${variant}.webp`;
    const image=await readFile(new URL(filename,dir));
    assert.equal(image.subarray(0,4).toString(),'RIFF');
    assert.equal(image.subarray(8,12).toString(),'WEBP');
    assert.equal(digest(image),manifest.assets[filename]);
  }
  assert.notEqual(manifest.assets['atlas-desktop.webp'],manifest.assets['atlas-phone.webp']);
});
test('interactive field uses the same exact paper fractions even when the atlas needs to scroll',()=>{
  for(const h of [590,680,1452]){
    const style=atlasFieldStyle(h);
    for(const [edition,frame] of Object.entries(ATLAS_FIELDS)){
      for(const [k,v] of Object.entries(frame))assert.equal(parseFloat(style[`--atlas-${edition}-${k}`])/100,v);
      assert.ok(parseFloat(style[`--atlas-${edition}-min-height`])*frame.height>=h);
    }
  }
});
