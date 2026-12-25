import type { City, Road } from './types.ts';

// Coordinates are normalized to the map viewport. Roads are the single source
// of truth for adjacency and are deliberately undirected.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Rust Town', x: 0.13, y: 0.27 },
  { id: 'metal_hill', name: 'Metal Hill', x: 0.37, y: 0.23 },
  { id: 'iron_wells', name: 'Iron Wells', x: 0.63, y: 0.28 },
  { id: 'ash_depot', name: 'Ash Depot', x: 0.87, y: 0.23 },
  { id: 'dusty_oasis', name: 'Dusty Oasis', x: 0.13, y: 0.73 },
  { id: 'bottle_cap_canyon', name: 'Bottle Cap Canyon', x: 0.37, y: 0.69 },
  { id: 'salt_flats', name: 'Salt Flats', x: 0.63, y: 0.76 },
  { id: 'cinder_crossing', name: 'Cinder Crossing', x: 0.87, y: 0.71 },
];

const routes: Road[] = [
  { from: 'rust_town', to: 'metal_hill', length: 1, risk: 0.22 },
  { from: 'metal_hill', to: 'iron_wells', length: 1, risk: 0.30 },
  { from: 'iron_wells', to: 'ash_depot', length: 2, risk: 0.24 },
  { from: 'dusty_oasis', to: 'bottle_cap_canyon', length: 1, risk: 0.35 },
  { from: 'bottle_cap_canyon', to: 'salt_flats', length: 2, risk: 0.30 },
  { from: 'salt_flats', to: 'cinder_crossing', length: 1, risk: 0.28 },
  { from: 'rust_town', to: 'dusty_oasis', length: 1, risk: 0.30 },
  { from: 'metal_hill', to: 'bottle_cap_canyon', length: 1, risk: 0.24 },
  { from: 'iron_wells', to: 'salt_flats', length: 1, risk: 0.38 },
  { from: 'ash_depot', to: 'cinder_crossing', length: 1, risk: 0.34 },
  { from: 'rust_town', to: 'bottle_cap_canyon', length: 2, risk: 0.18 },
  { from: 'metal_hill', to: 'salt_flats', length: 3, risk: 0.20 },
  { from: 'iron_wells', to: 'cinder_crossing', length: 2, risk: 0.22 },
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
  return roads.find(r =>
    (r.from === from && r.to === to) || (r.from === to && r.to === from)
  );
}
