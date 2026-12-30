// Fixed geographic regions in the same portrait projection as the printed
// atlas. Their pencil outline is also the physical radius used by simulation.
import { portraitPoint, roadPoints } from './mapGeometry.ts';
import { createRNG } from './random.ts';
import type { Road, World, RegionEvent, Player, RadioReport, Inventory } from './types.ts';

export const REGIONS = {
  flint: {name:'Flint Escarpment',x:.25,y:.44,radius:.18},
  salt: {name:'Saltwind Flats',x:.79,y:.47,radius:.18},
  serev: {name:'Serev Narrows',x:.49,y:.36,radius:.19},
  cinder: {name:'Cinder Reach',x:.60,y:.76,radius:.20},
  pale: {name:'The Pale Steppe',x:.52,y:.12,radius:.19},
} as const;
export type RegionId = keyof typeof REGIONS;
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
export type RegionEffect = 'dust-storm'|'needlefly'|'sunstatic'|'glasswind'|'sporefall';
export type RegionNote = {region:RegionId;effect:RegionEffect};
export const REGION_EFFECT_LABELS:Record<RegionEffect,string>={'dust-storm':'Dust storm',needlefly:'Needlefly swarm',sunstatic:'Sunstatic',glasswind:'Glasswind',sporefall:'Sporefall'};
export const REGION_EFFECT_IDS=Object.keys(REGION_EFFECT_LABELS) as RegionEffect[];
export function regionalDispatch(region:RegionId,effect:RegionEffect,change:'started'|'ended'){
  const n=REGIONS[region].name, start=change==='started';
  switch(effect){
    case 'dust-storm': return start?`Dust storm over ${n}. Expect twice the usual travel time.`:`The dust has settled over ${n}. Travel times are normal again.`;
    case 'needlefly': return start?`Needleflies have swarmed ${n}. All ground travel is suspended.`:`Needleflies have dispersed from ${n}. Ground travel is safe again.`;
    case 'sunstatic': return start?`Sunstatic over ${n}. Radio reports may arrive late.`:`Sunstatic has cleared over ${n}. Radio reception is returning.`;
    case 'glasswind': return start?`Glasswind across ${n}. Carry spare parts for the crossing.`:`Glasswind has died down over ${n}.`;
    case 'sporefall': return start?`Sporefall over ${n}. Settlements urgently need medicine.`:`Sporefall has ended over ${n}.`;
  }
}
export const regionalDispatchKey=(region:RegionId,effect:RegionEffect,change:'started'|'ended')=>`${effect==='dust-storm'?'dust':effect}-${region}-${change==='started'?'start':'end'}`;
export const regionTouchesCity=(world:Pick<World,'roads'|'cities'>,id:RegionId,city:string)=>regionRoads(world,id).some(r=>r.from===city||r.to===city);
export function cityInRegion(world:Pick<World,'cities'>,id:RegionId,city:string){
  const location=world.cities.find(c=>c.id===city);if(!location)return false;
  const p=portraitPoint(location),area=REGIONS[id];return Math.hypot(p.x-area.x,p.y-area.y)<=area.radius;
}
export function activeCityRegionEffects(world:World,city:string){
  return (world.events??[]).filter((e):e is RegionEvent=>e.kind==='region'&&e.startsAt<=world.tick&&world.tick<e.endsAt&&cityInRegion(world,e.region,city));
}

// Graph geometry is immutable within a campaign. Cache per graph-array
// identity (not on tick or seed), including custom simulation fixtures.
const geometryCache=new WeakMap<Road[],{cities:World['cities'];membership:Map<string,Set<RegionId>>}>();
const edgeKey=(r:Pick<Road,'from'|'to'>)=>[r.from,r.to].sort().join(':');
function memberships(world:Pick<World,'cities'|'roads'>){
  const cached=geometryCache.get(world.roads);
  if(cached?.cities===world.cities)return cached.membership;
  const membership=new Map<string,Set<RegionId>>();
  for(const road of world.roads){
    const from=world.cities.find(c=>c.id===road.from),to=world.cities.find(c=>c.id===road.to);
    if(!from||!to)continue;
    const points=roadPoints(portraitPoint(from),portraitPoint(to),road);
    membership.set(edgeKey(road),new Set(REGION_IDS.filter(id=>{
      const region=REGIONS[id];return points.some(p=>Math.hypot(p.x-region.x,p.y-region.y)<=region.radius);
    })));
  }
  geometryCache.set(world.roads,{cities:world.cities,membership});
  return membership;
}
export function roadInRegion(world:Pick<World,'cities'|'roads'>,edge:Pick<Road,'from'|'to'>,id:RegionId) {
  return memberships(world).get(edgeKey(edge))?.has(id)??false;
}
export const regionRoads=(world:Pick<World,'roads'|'cities'>,id:RegionId)=>world.roads.filter(r=>roadInRegion(world,r,id));
export function activeRegionEffects(world:World,road:Pick<Road,'from'|'to'>):RegionEvent[] {
  return (world.events??[]).filter((e):e is RegionEvent=>e.kind==='region'&&e.startsAt<=world.tick&&e.endsAt>world.tick&&roadInRegion(world,road,e.region));
}
// Multiple overlapping dust storms have the same effect, not 4x or 8x.
export const needleflyBlocked=(world:World,road:Pick<Road,'from'|'to'>)=>activeRegionEffects(world,road).some(e=>e.effect==='needlefly');
export const glasswindWear=(world:World,road:Pick<Road,'from'|'to'>)=>activeRegionEffects(world,road).some(e=>e.effect==='glasswind');
export const travelDays=(world:World,road:Road,inv?:Inventory)=>{
  const effects=activeRegionEffects(world,road);
  return road.length*(effects.some(e=>e.effect==='dust-storm')?2:1)+(effects.some(e=>e.effect==='glasswind')&&!(inv?.scrap??0)?1:0);
};
export const radioInterference=(world:World,city:string)=>activeCityRegionEffects(world,city).some(e=>e.effect==='sunstatic');
// Extra genuine daily consumption from the stock of connected settlements.
export function regionalDemand(world:World,city:string){
  const active=activeCityRegionEffects(world,city);
  return {medicine:active.some(e=>e.effect==='sporefall')?2:0,scrap:active.some(e=>e.effect==='glasswind')?1:0};
}
export function createRegionEvent(world:World,effect:RegionEffect):RegionEvent|undefined {
  const candidates=REGION_IDS.filter(id=>regionRoads(world,id).length>=2&&!(world.events??[]).some(e=>e.kind==='region'&&e.region===id&&e.endsAt>world.tick));
  if(!candidates.length)return;
  const rng=createRNG(world.seed,world.tick,`regional:${effect}`);
  const region=rng.choice(candidates);
  return {id:`region:${effect}:${region}:${world.tick}`,kind:'region',region,effect,startsAt:world.tick,endsAt:world.tick+(effect==='needlefly'?rng.int(1,3):rng.int(2,5))};
}
export const createDustStorm=(world:World)=>createRegionEvent(world,'dust-storm');
export function regionReports(player:Player,id:RegionId,effect:RegionEffect='dust-storm'){
  return (player.reports??[]).filter((r):r is Extract<RadioReport,{kind:'region'}>=>r.kind==='region'&&r.region===id&&r.effect===effect).sort((a,b)=>b.day-a.day||Number(b.change==='started')-Number(a.change==='started'));
}
export function normalizeRegionNotes(value:unknown):RegionNote[]{
  if(!Array.isArray(value))return [];
  return [...new Map(value.filter(n=>n&&REGION_IDS.includes(n.region)&&Object.hasOwn(REGION_EFFECT_LABELS,n.effect)).map(n=>[`${n.region}:${n.effect}`,{region:n.region,effect:n.effect}])).values()];
}
