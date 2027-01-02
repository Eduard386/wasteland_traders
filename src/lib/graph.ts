import type { City, Road } from './types.ts';

// Survey positions are still used by environmental events, not a map UI.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Vardesh', x: .255, y: .85 },
  { id: 'metal_hill', name: 'Drelan', x: .405, y: .64 },
  { id: 'iron_wells', name: 'Sarnuk', x: .540, y: .80 },
  { id: 'ash_depot', name: 'Kethram', x: .730, y: .67 },
  { id: 'dusty_oasis', name: 'Nerath', x: .078, y: .69 },
  { id: 'bottle_cap_canyon', name: 'Velnor', x: .352, y: .28 },
  { id: 'salt_flats', name: 'Ashkar', x: .560, y: .18 },
  { id: 'cinder_crossing', name: 'Tarnesh', x: .700, y: .37 },
  { id: 'dunham', name: 'Rulven', x: .110, y: .20 },
  { id: 'marlow', name: 'Darsun', x: .200, y: .33 },
  { id: 'brookfield', name: 'Eshvann', x: .870, y: .82 },
  { id: 'garrison', name: 'Dorvek', x: .900, y: .23 },
];

const routes: Road[] = [
  { from: 'rust_town', to: 'iron_wells', length: 3, risk: 0.12 },
  { from: 'iron_wells', to: 'ash_depot', length: 2, risk: 0.15 },
  { from: 'ash_depot', to: 'cinder_crossing', length: 1, risk: 0.21 },
  { from: 'cinder_crossing', to: 'salt_flats', length: 1, risk: 0.17 },
  { from: 'salt_flats', to: 'bottle_cap_canyon', length: 2, risk: 0.19 },
  { from: 'bottle_cap_canyon', to: 'dusty_oasis', length: 1, risk: 0.21 },
  { from: 'dusty_oasis', to: 'rust_town', length: 1, risk: 0.19 },
  { from: 'rust_town', to: 'metal_hill', length: 1, risk: 0.14 },
  { from: 'metal_hill', to: 'bottle_cap_canyon', length: 1, risk: 0.15 },
  { from: 'metal_hill', to: 'iron_wells', length: 1, risk: 0.19 },
  { from: 'metal_hill', to: 'salt_flats', length: 3, risk: 0.13 },
  { from: 'rust_town', to: 'bottle_cap_canyon', length: 2, risk: 0.12 },
  { from: 'iron_wells', to: 'cinder_crossing', length: 2, risk: 0.14 },
  { from: 'dusty_oasis', to: 'dunham', length: 1, risk: 0.15 },
  { from: 'dunham', to: 'marlow', length: 1, risk: 0.16 },
  { from: 'marlow', to: 'bottle_cap_canyon', length: 1, risk: 0.17 },
  { from: 'rust_town', to: 'marlow', length: 2, risk: 0.12 },
  { from: 'ash_depot', to: 'brookfield', length: 1, risk: 0.18 },
  { from: 'brookfield', to: 'garrison', length: 1, risk: 0.15 },
  { from: 'garrison', to: 'cinder_crossing', length: 1, risk: 0.18 },
  { from: 'salt_flats', to: 'garrison', length: 3, risk: 0.13 },
];

export function createWorldGraph(): { cities: City[]; roads: Road[] } {
  const roads = routes.map(road => ({ ...road }));
  const cities = settlements.map(city => ({
    ...city,
    neighbors: roads.flatMap(road =>
      road.from === city.id ? [road.to] : road.to === city.id ? [road.from] : []
    ),
  }));
  return { cities, roads };
}
export function getNeighbors(cityId: string, cities: City[]): City[] {
  const city = cities.find(c => c.id === cityId);
  return city ? cities.filter(c => city.neighbors.includes(c.id)) : [];
}
export function getRoad(from: string, to: string, roads: Road[]): Road | undefined {
  return roads.find(r => (r.from === from && r.to === to) || (r.from === to && r.to === from));
}

export const CITY_PAIRS = [
  ['rust_town','dusty_oasis'], ['bottle_cap_canyon','metal_hill'],
  ['salt_flats','iron_wells'], ['cinder_crossing','ash_depot'], ['garrison','brookfield'],
] as const;
export function createCircuitGraph(): {cities:City[];roads:Road[]} {
  const roads:Road[]=CITY_PAIRS.flatMap((pair,i)=>pair.flatMap((from,j)=>CITY_PAIRS[(i+1)%CITY_PAIRS.length].map((to,k)=>{
    const existing=getRoad(from,to,routes);
    const index=i===0?0:i+1; // Preserve established prices and risks on unchanged legs.
    return {from,to,length:existing?.length??([1,1,2,3] as const)[(index+j*2+k)%4],risk:existing?.risk??(.12+.02*((index+j+k)%5))};
  })));
  return {roads,cities:settlements.filter(city=>roads.some(r=>r.from===city.id)).map(city=>({...city,neighbors:roads.filter(r=>r.from===city.id).map(r=>r.to)}))};
}
export const forwardRoad=(from:string,to:string,roads:Road[])=>roads.find(r=>r.from===from&&r.to===to);

// Both directions share a distance and exposure, but route notes are directional.
export function createFreeGraph(){
  const {cities}=createCircuitGraph();
  const roads:Road[]=cities.flatMap(from=>cities.filter(to=>to.id!==from.id).map(to=>{
    const distance=Math.hypot(from.x-to.x,from.y-to.y);
    const length=Math.min(5,Math.max(1,Math.round(distance*5))) as Road['length'];
    return {from:from.id,to:to.id,length,risk:1-Math.pow(.90,length)};
  }).sort((a,b)=>a.length-b.length));
  return {roads,cities:cities.map(c=>({...c,neighbors:roads.filter(r=>r.from===c.id).map(r=>r.to)}))};
}
