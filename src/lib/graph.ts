import type { City, Road } from './types.ts';

// Portrait atlas: irregular settlements on two sides of a north/south
// frontier. The existing coordinate convention is rotated by portraitPoint.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Benton', x: .235, y: .82 },
  { id: 'metal_hill', name: 'Mill Creek', x: .395, y: .69 },
  { id: 'iron_wells', name: 'Wells', x: .535, y: .78 },
  { id: 'ash_depot', name: 'Hawthorne', x: .715, y: .66 },
  { id: 'dusty_oasis', name: 'Cottonwood', x: .075, y: .71 },
  { id: 'bottle_cap_canyon', name: 'Fairview', x: .360, y: .30 },
  { id: 'salt_flats', name: 'Alkali', x: .575, y: .20 },
  { id: 'cinder_crossing', name: 'Cedar Junction', x: .685, y: .32 },
  { id: 'dunham', name: 'Dunham', x: .105, y: .22 },
  { id: 'marlow', name: 'Marlow', x: .205, y: .27 },
  { id: 'brookfield', name: 'Brookfield', x: .860, y: .77 },
  { id: 'garrison', name: 'Garrison', x: .895, y: .19 },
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
