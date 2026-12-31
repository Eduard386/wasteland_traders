import test from 'node:test';
import assert from 'node:assert/strict';
import { stat, readFile } from 'node:fs/promises';
import { rugUnits, rugGhosts, rugTargets, cityScenePath, CITY_SCENE_IDS, rugChange, cargoSpritePath, rugArt, BAYS, RUG_PLACEMENT, rugPerspective } from '../src/lib/cityScene.ts';
import { newGame } from '../src/lib/playerRules.ts';

test('rug placement has one physical sprite per unit at normal carrying levels, with stable positions and no zero-stock sprites',()=>{
  const inv={water:3,fuel:4,medicine:2,food:0,ammo:1,scrap:1};
  const units=rugUnits(inv);
  assert.equal(units.length,11);
  assert.equal(new Set(units.map(i=>i.key)).size,units.length);
  for(const good of Object.keys(inv))assert.equal(units.filter(i=>i.good===good).length,inv[good]);
  assert.ok(units.every(i=>i.y>=65&&i.y<100&&i.x>50&&i.x<95));
  const after=rugUnits({...inv,water:2,fuel:5});
  for(const old of units.filter(i=>i.key!=='water:2'))assert.deepEqual(after.find(i=>i.key===old.key),old);
  assert.ok(units.filter(i=>i.good==='water').every(i=>i.x<units.find(i=>i.good==='fuel').x));
  assert.ok(new Set(units.map(i=>i.angle)).size>2);
});
test('large stocks render every fixed-size unit without quantity badges',()=>{
  const inv={water:1000,ammo:24};
  const units=rugUnits(inv);
  assert.equal(units.length,1024);
  assert.equal(units.filter(i=>i.good==='water').length,1000);
  assert.ok(units.every(i=>i.groundX>=50&&i.groundX<=97&&i.groundY>=RUG_PLACEMENT.top&&i.groundY<100));
  assert.deepEqual(units.find(i=>i.key==='water:0'),rugUnits({water:1})[0]);
  assert.ok(units.filter(i=>i.good==='water').every(i=>i.size===BAYS.water.size));
});
test('normal goods form dense, touching groups at a larger common physical size; side views are optically calibrated',()=>{
  const units=rugUnits({water:4,food:3,fuel:4,medicine:2,ammo:6,scrap:5});
  const water=units.filter(i=>i.good==='water');
  assert.ok(water.every(i=>i.size>=7),'four flasks keep their normal physical size');
  const pair=water.filter(i=>i.key==='water:0'||i.key==='water:1');
  assert.ok(Math.abs(pair[0].x-pair[1].x)<pair[0].size*.65,'neighboring flasks touch rather than being scattered');
  for(const good of ['food','ammo']){
    const group=units.filter(i=>i.good===good);
    assert.equal(new Set(group.map(i=>i.size)).size,1);
    const frontal=group.find(i=>i.variant===1);
    for(const side of group.filter(i=>i.variant!==1))assert.ok(side.width/rugPerspective(side.groundY)>frontal.width/rugPerspective(frontal.groundY)*1.15);
  }
  assert.ok(units.every(i=>i.groundY>=BAYS[i.good].y-BAYS[i.good].depth-.2&&i.groundY<=BAYS[i.good].y+.2));
  for(const unit of units){const box=rugArt(unit);assert.ok(box.left>=0&&box.top>=0&&box.left+box.width<=100&&box.top+box.height<=100);}
});
test('all changes use stable unit identities including a zero-stock ghost and arrival losses',()=>{
  const before={water:4,food:3,fuel:2,medicine:1,ammo:3,scrap:2};
  const after={water:1,food:0,fuel:1,medicine:3,ammo:3,scrap:2};
  const all=inv=>[...rugUnits(inv),...rugGhosts(inv)];
  const delta=rugChange(all(before),all(after));
  assert.deepEqual([...delta.added].sort(),['ghost:food','medicine:1','medicine:2']);
  assert.deepEqual(delta.removed.map(x=>x.key).sort(),['food:0','food:1','food:2','fuel:1','water:1','water:2','water:3']);
  assert.equal(rugChange(all(after),all(after)).added.size,0);
});
test('the preview seed begins in Vardesh and every generated asset is bundled',async()=>{
  assert.equal(newGame(2).player.cityId,'rust_town');
  for(const name of ['courtyard-v3','bound-notebook','rug-crosswise']){
    assert.ok((await stat(new URL(`../public/assets/city-scenes/vardesh/${name}.webp`,import.meta.url))).size>1000,name);
  }
});

test('each commodity has three stable photographic viewpoints',async()=>{
  for(const good of ['water','food','fuel','medicine','ammo','scrap']){
    const units=rugUnits({[good]:5});
    assert.equal(new Set(units.map(cargoSpritePath)).size,3);
    for(const unit of units)assert.ok((await stat(new URL('../public/assets/'+cargoSpritePath(unit),import.meta.url))).size>1000);
    for(const unit of rugUnits({[good]:3}))assert.equal(cargoSpritePath(unit),cargoSpritePath(units.find(i=>i.key===unit.key)));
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
  assert.match(css,/\.city-book-grip[\s\S]*clip-path:polygon/);
  assert.match(scene,/bound-notebook/);
  assert.match(css,/mix-blend-mode:multiply/);
  assert.match(css,/shared-rug.*object-fit:fill/);
  assert.match(scene,/RUG_PLACEMENT\.width/);
  assert.match(css,/ghost img[^}]*opacity:[.]74/);
  assert.doesNotMatch(css,/rug-inquiry[[][^}]*::after/);
  assert.match(scene,/rugArt[(]unit[)]/);
  assert.doesNotMatch(scene,/prior\.day|prior\.cityId|rug-quantity|rugOverflow/);
  assert.match(scene,/rugChange\(previous.current,units\)/);
});

test('every campaign city has an individual camera plate and uses the same rug',async()=>{
  const {world}=newGame(2);
  assert.equal(CITY_SCENE_IDS.length,12);
  const paths=CITY_SCENE_IDS.map(cityScenePath);
  assert.equal(new Set(paths).size,12);
  for(const path of paths)assert.ok((await stat(new URL('../public/assets/'+path,import.meta.url))).size>10000,path);
  const ids=Array.isArray(world.cities)?world.cities.map(city=>city.id):Object.keys(world.cities);
  assert.deepEqual([...ids].sort(),[...CITY_SCENE_IDS].sort());
});

test('missing cargo is exactly one gray selectable ghost; every good has an independent target',()=>{
  const inv={water:2,ammo:0,food:5};
  const ghosts=rugGhosts(inv),targets=rugTargets(inv);
  assert.deepEqual(ghosts.map(g=>g.good),['fuel','medicine','ammo','scrap']);
  assert.ok(ghosts.every(g=>g.ghost&&g.key.startsWith('ghost:')));
  assert.equal(rugUnits(inv).length,7);
  assert.equal(targets.length,6);
  assert.ok(targets.every(t=>t.left>=0&&t.top>=0&&t.left+t.width<=100&&t.top+t.height<=100));
  for(const target of targets)assert.equal(target.count,inv[target.good]??0);
});

test('the city, rug and cargo share one camera sway and the held notebook moves independently, respecting reduced motion',async()=>{
  const css=await readFile(new URL('../src/components/CityScene.css',import.meta.url),'utf8');
  const scene=await readFile(new URL('../src/components/CityScene.tsx',import.meta.url),'utf8');
  assert.match(css,/city-camera-plate[^}]*animation:standing-sway 11\.7s/);
  assert.match(css,/atlas-objects[^}]*animation:book-sway 7\.9s/);
  assert.match(css,/prefers-reduced-motion:reduce[\s\S]*?city-camera-plate,\.city-scene \.atlas-objects \{animation:none/);
  assert.ok(scene.indexOf('className="city-camera-plate"')<scene.indexOf('className="rug-inventory"'));
  assert.match(css,/scale\(1\.026\)/);
});

test('flat cargo forms visible layers of at most three packs, mixed with loose units; standing cargo stays on the ground',()=>{
  for(const good of ['medicine','ammo','scrap']){
    const units=rugUnits({[good]:6});
    const groups=Map.groupBy(units,item=>`${item.groundX}:${item.groundY}`);
    const sizes=[...groups.values()].map(group=>group.length).sort();
    assert.deepEqual(sizes,[1,2,3]);
    for(const group of groups.values()){
      assert.equal(group[0].layer,0);
      for(let i=1;i<group.length;i++){
        assert.equal(group[i].layer,i);
        assert.ok(group[i].y<group[i-1].y,'upper pack is lifted');
        assert.ok(Math.abs(group[i].x-group[i-1].x)>0,'edges of underlying pack remain exposed');
        assert.ok(Math.abs(group[i].x-group[i-1].x)<group[i].size*.2,'layers share the same footprint');
        assert.equal(group[i].size,group[i-1].size);
      }
    }
    assert.equal(rugUnits({[good]:2}).filter(unit=>unit.layer===1).length,1);
    assert.ok(units.every(item=>item.groundY>=BAYS[good].y-BAYS[good].depth&&item.groundY<=BAYS[good].y));
    assert.ok(rugGhosts({}).find(item=>item.good===good).layer===0);
  }
  for(const good of ['water','food','fuel'])assert.ok(rugUnits({[good]:6}).every(unit=>unit.layer===0));
});

test('large flat cargo inventories keep every distinct unit and never grow stacks beyond three layers',()=>{
  for(const good of ['medicine','ammo','scrap']){
    const units=rugUnits({[good]:127});
    assert.equal(units.length,127);
    assert.equal(new Set(units.map(unit=>unit.key)).size,127);
    assert.ok(units.every(unit=>unit.layer<=2&&unit.groundY>=BAYS[good].y-BAYS[good].depth&&unit.groundY<100));
  }
});

test('the enlarged notebook lets cargo outside its physical edge remain clickable',async()=>{
  const css=await readFile(new URL('../src/components/CityScene.css',import.meta.url),'utf8');
  assert.match(css,/clamp\(48%,calc\(100% - 95dvh\),52%\)/);
  assert.match(css,/\.city-scene \.planning-desk \{[^}]*pointer-events:none/);
  assert.match(css,/\.city-scene \.atlas-objects,\.city-scene \.map-footer,\.city-scene \.map-corner-controls \{ pointer-events:auto/);
});

test('the transverse rug occupies only the near foreground and fixed cargo sits within it',()=>{
  const r=RUG_PLACEMENT;
  assert.ok(r.top>=75&&r.height<=24&&r.width/r.height>=2);
  assert.ok(r.width*r.height<50*34*.7,'at least 30 percent less screen area');
  for(const good of Object.keys(BAYS)){
    const one=rugUnits({[good]:1})[0];
    assert.equal(one.size,BAYS[good].size);
    assert.ok(one.groundY>=r.top&&one.groundY<=r.top+r.height);
  }
  for(const count of [1,3,6,12,50,100]){
    for(const good of Object.keys(BAYS)){
      const items=rugUnits({[good]:count});
      assert.equal(items.length,count);
      for(const item of items) {
        const t=(item.groundY-r.top)/r.height;
        // A conservative 85% far-edge width, widening toward the viewer.
        const inset=(1-t)*r.width*.075;
        assert.ok(item.groundX>=r.left+inset&&item.groundX<=r.left+r.width-inset,good);
        assert.ok(item.groundY>r.top&&item.groundY<r.top+r.height,good);
      }
    }
  }
});

test('camera perspective makes near units larger without shrinking the upper layers of a stack',()=>{
  assert.ok(rugPerspective(97)>rugPerspective(82)*1.07);
  const water=rugUnits({water:8});
  const normalized=i=>i.width/(i.size*rugArt(i).scale);
  const far=water[0],near=water.at(-1);
  assert.ok(far.groundY<near.groundY);
  assert.ok(normalized(far)<normalized(near));
  for(const good of ['medicine','ammo','scrap']){
    const group=rugUnits({[good]:3}).filter(i=>i.groundY===rugUnits({[good]:3})[0].groundY&&i.groundX===rugUnits({[good]:3})[0].groundX);
    for(const unit of group)assert.ok(Math.abs(normalized(unit)-normalized(group[0]))<1e-9);
  }
});

test('all surviving items keep exact size, view, and position across inventory increases and losses',()=>{
  const small=Object.fromEntries(Object.keys(BAYS).map(good=>[good,7]));
  const large=Object.fromEntries(Object.keys(BAYS).map(good=>[good,73]));
  const largerByKey=new Map(rugUnits(large).map(unit=>[unit.key,unit]));
  for(const unit of rugUnits(small))assert.deepEqual(largerByKey.get(unit.key),unit);
  const empty=rugGhosts({});
  for(const ghost of empty){
    const real=rugUnits({[ghost.good]:1})[0];
    assert.equal(ghost.width,real.width);
    assert.equal(ghost.x,real.x);
    assert.equal(ghost.y,real.y);
  }
});

test('visible silhouette dimensions preserve realistic relative proportions at equal ground depth',()=>{
  const extent=(unit)=>{
    const art=rugArt(unit);
    return unit.width/rugPerspective(unit.groundY)*Math.max(art.width,art.height)/100;
  };
  const ranges=Object.fromEntries(Object.keys(BAYS).map(good=>{
    const lengths=rugUnits({[good]:3}).map(extent);
    return [good,{min:Math.min(...lengths),max:Math.max(...lengths)}];
  }));
  assert.ok(ranges.ammo.max<ranges.water.min*.75,'charge packs are smaller than a water flask');
  assert.ok(ranges.medicine.max<ranges.water.min*.8,'medpacks are smaller than a water flask');
  assert.ok(ranges.food.min>ranges.scrap.max*.85&&ranges.food.max<ranges.scrap.min*1.15,'roasted beetles are comparable to repair kits');
});
