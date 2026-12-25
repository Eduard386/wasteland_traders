import type { City, Road } from './types.ts';

// Coordinates are normalized to the map viewport. Roads are the single source
// of truth for adjacency and are deliberately undirected.
// The rim has a long northern bypass and a southern supply corridor.
// Two interior junctions connect the rim rather than forming a uniform grid.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Rust Town', x: 0.12, y: 0.30 },
  { id: 'metal_hill', name: 'Metal Hill', x: 0.39, y: 0.45 },
  { id: 'iron_wells', name: 'Iron Wells', x: 0.59, y: 0.19 },
  { id: 'ash_depot', name: 'Ash Depot', x: 0.86, y: 0.31 },
  { id: 'dusty_oasis', name: 'Dusty Oasis', x: 0.16, y: 0.71 },
  { id: 'bottle_cap_canyon', name: 'Bottle Cap Canyon', x: 0.39, y: 0.80 },
  { id: 'salt_flats', name: 'Salt Flats', x: 0.66, y: 0.74 },
  { id: 'cinder_crossing', name: 'Cinder Crossing', x: 0.86, y: 0.65 },
];

const routes: Road[] = [
  // Outer alternatives.
  { from: 'rust_town', to: 'iron_wells', length: 3, risk: 0.18 },
  { from: 'iron_wells', to: 'ash_depot', length: 2, risk: 0.24 },
  { from: 'ash_depot', to: 'cinder_crossing', length: 1, risk: 0.34 },
  { from: 'cinder_crossing', to: 'salt_flats', length: 1, risk: 0.28 },
  { from: 'salt_flats', to: 'bottle_cap_canyon', length: 2, risk: 0.30 },
  { from: 'bottle_cap_canyon', to: 'dusty_oasis', length: 1, risk: 0.35 },
  { from: 'dusty_oasis', to: 'rust_town', length: 1, risk: 0.30 },
  // Interior junctions and shortcuts.
  { from: 'rust_town', to: 'metal_hill', length: 1, risk: 0.22 },
  { from: 'metal_hill', to: 'bottle_cap_canyon', length: 1, risk: 0.24 },
  { from: 'metal_hill', to: 'iron_wells', length: 1, risk: 0.30 },
  { from: 'metal_hill', to: 'salt_flats', length: 3, risk: 0.20 },
  { from: 'rust_town', to: 'bottle_cap_canyon', length: 2, risk: 0.18 },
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
