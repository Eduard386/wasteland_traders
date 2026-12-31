// Fixed geographic regions in the same portrait projection as the printed
// atlas. Their pencil outline is also the physical radius used by simulation.
import { portraitPoint, roadPoints } from './mapGeometry.ts';
import { createRNG } from './random.ts';
import type { Road, World, RegionEvent } from './types.ts';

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
export const REGION_EFFECT_LABELS:Record<RegionEffect,string>={'dust-storm':'Dust storm',needlefly:'Needlefly swarm',sunstatic:'Sunstatic',glasswind:'Glasswind',sporefall:'Sporefall'};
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
// Circuit radio names the actual destination rather than an invisible map area.
export const dustRoadDispatch=(destination:string,change:'started'|'ended')=>`Road to ${destination}. ${change==='started'?'Dust storm underway. Expect twice the usual travel time.':'The dust storm has cleared. Travel times are back to normal.'}`;
export const regionalDispatchKey=(region:RegionId,effect:RegionEffect,change:'started'|'ended')=>`${effect==='dust-storm'?'dust':effect}-${region}-${change==='started'?'start':'end'}`;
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
  return (world.events??[]).filter((e):e is RegionEvent=>e.kind==='region'&&e.effect==='dust-storm'&&e.startsAt<=world.tick&&e.endsAt>world.tick&&roadInRegion(world,road,e.region));
}
// Only dust storms are simulated. Old effect identifiers remain readable for
// version-25 archives, but never change movement, markets, or radio reception.
export const travelDays=(world:World,road:Road)=>road.length*(activeRegionEffects(world,road).length?2:1);
export function createDustStorm(world:World):RegionEvent|undefined{
  const candidates=REGION_IDS.filter(id=>regionRoads(world,id).length>=2&&!(world.events??[]).some(e=>e.kind==='region'&&e.effect==='dust-storm'&&e.region===id&&e.endsAt>world.tick));
  if(!candidates.length)return;
  const rng=createRNG(world.seed,world.tick,'regional:dust-storm');
  const region=rng.choice(candidates);
  return {id:`region:dust-storm:${region}:${world.tick}`,kind:'region',region,effect:'dust-storm',startsAt:world.tick,endsAt:world.tick+rng.int(2,5)};
}
