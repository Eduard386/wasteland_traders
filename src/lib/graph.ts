import type { City, Road } from './types.ts';

// Portrait atlas: two columns of settlements, six staggered rows. The
// existing coordinate convention is rotated by portraitPoint at render time.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Benton', x: .22, y: .77 },
  { id: 'metal_hill', name: 'Mill Creek', x: .38, y: .76 },
  { id: 'iron_wells', name: 'Wells', x: .55, y: .77 },
  { id: 'ash_depot', name: 'Hawthorne', x: .70, y: .76 },
  { id: 'dusty_oasis', name: 'Cottonwood', x: .07, y: .75 },
  { id: 'bottle_cap_canyon', name: 'Fairview', x: .38, y: .24 },
  { id: 'salt_flats', name: 'Alkali', x: .55, y: .24 },
  { id: 'cinder_crossing', name: 'Cedar Junction', x: .70, y: .24 },
  { id: 'dunham', name: 'Dunham', x: .07, y: .23 },
  { id: 'marlow', name: 'Marlow', x: .22, y: .24 },
  { id: 'brookfield', name: 'Brookfield', x: .87, y: .75 },
  { id: 'garrison', name: 'Garrison', x: .87, y: .23 },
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
