import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createWorldGraph } from '../src/lib/graph.ts';
import { cartographicLayers, roadClass, watercourses } from '../scripts/atlas-geography.mjs';
import { ATLAS_FIELDS, atlasFieldStyle, atlasPrintGeometry } from '../src/lib/atlasLayout.ts';

const dir=new URL('../public/assets/desk/',import.meta.url);
const digest=value=>createHash('sha256').update(value).digest('hex');

test('both weathered atlas plates contain surveyed road curves and distinct built-up settlement footprints',async()=>{
  const graph=createWorldGraph();
  const geometry=atlasPrintGeometry(graph);
  const manifest=JSON.parse(await readFile(new URL('atlas-manifest.json',dir),'utf8'));
  assert.equal(manifest.survey,digest(await readFile(new URL('../scripts/atlas-geography.mjs',import.meta.url))));
  assert.equal(manifest.substrate,digest(await readFile(new URL('road-atlas.webp',dir))));
  assert.equal(manifest.geometry,digest(JSON.stringify(geometry)),'Re-bake the atlas after altering the printed road geometry.');
  assert.equal(geometry.roads.length,21);
  assert.equal(geometry.towns.length,12);
  for(const town of geometry.towns){
    assert.ok(town.outline.length>=14);
    assert.ok(town.outline.every(p=>Math.abs(p.x-town.center.x)<=town.width/2+1e-9&&Math.abs(p.y-town.center.y)<=town.height/2+1e-9));
    assert.ok(Math.abs(town.label.x-town.center.x)>town.width/2 || Math.abs(town.label.y-town.center.y)>town.height/2);
  }
  for(const road of geometry.roads){
    assert.ok(road.points.length>=20);
    assert.deepEqual(road.points[0],geometry.towns.find(t=>t.id===road.from).center);
    assert.deepEqual(road.points.at(-1),geometry.towns.find(t=>t.id===road.to).center);
    const a=road.points[0],b=road.points.at(-1),dx=b.x-a.x,dy=b.y-a.y;
    assert.ok(road.points.some(p=>Math.abs(dx*(p.y-a.y)-dy*(p.x-a.x))/Math.hypot(dx,dy)>.006));
  }
  for(const variant of Object.keys(ATLAS_FIELDS)){
    const filename=`atlas-${variant}.webp`;
    const image=await readFile(new URL(filename,dir));
    assert.equal(image.subarray(0,4).toString(),'RIFF');
    assert.equal(image.subarray(8,12).toString(),'WEBP');
    assert.equal(digest(image),manifest.assets[filename]);
  }
  assert.notEqual(manifest.assets['atlas-desktop.webp'],manifest.assets['atlas-phone.webp']);
  const boundPage=await readFile(new URL('atlas-book.webp',dir));
  assert.equal(boundPage.subarray(8,12).toString(),'WEBP');
  assert.equal(digest(boundPage),manifest.assets['atlas-book.webp']);
  assert.notEqual(manifest.assets['atlas-book.webp'],manifest.assets['atlas-phone.webp']);
});
test('interactive field uses the same exact paper fractions on a fixed-size atlas',()=>{
  const style=atlasFieldStyle();
  for(const [edition,frame] of Object.entries(ATLAS_FIELDS)){
    for(const [k,v] of Object.entries(frame))assert.equal(parseFloat(style[`--atlas-${edition}-${k}`])/100,v);
    assert.equal(style[`--atlas-${edition}-min-height`],undefined);
  }
});

test('fictional regional survey prints coherent natural and historic infrastructure with three traversable road classes',()=>{
  const graph=createWorldGraph(), geometry=atlasPrintGeometry(graph);
  assert.deepEqual(new Set(geometry.roads.map(roadClass)),new Set(['primary','secondary','unsealed']));
  assert.ok(Math.max(...geometry.towns.map(t=>t.width*t.height)) / Math.min(...geometry.towns.map(t=>t.width*t.height)) > 4);
  assert.ok(watercourses.some(r=>r.name==='Serev Wash'&&r.coords.length>20));
  for(const frame of Object.values(ATLAS_FIELDS)){
    const svg=cartographicLayers(geometry,frame,1600);
    for(const text of ['SEREV BASIN','Serev Wash','Ashkar Pan','8 km','FREIGHT ROUTE SURVEY','stroke-dasharray'])
      assert.ok(svg.includes(text),text);
    // Rendered historic features cannot expand the actual route graph.
    assert.equal(geometry.roads.length,21);
    assert.equal(geometry.towns.length,12);
  }
});
