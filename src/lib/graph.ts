import type { City, Road } from './types.ts';

// Coordinates are normalized to the map viewport. Roads are the single source
// of truth for adjacency and are deliberately undirected.
// The rim has a long northern bypass and a southern supply corridor.
// Two interior junctions connect the rim rather than forming a uniform grid.
const settlements: Omit<City, 'neighbors'>[] = [
  { id: 'rust_town', name: 'Benton', x: 0.12, y: 0.30 },
  { id: 'metal_hill', name: 'Mill Creek', x: 0.39, y: 0.45 },
  { id: 'iron_wells', name: 'Wells', x: 0.59, y: 0.19 },
  { id: 'ash_depot', name: 'Hawthorne', x: 0.86, y: 0.31 },
  { id: 'dusty_oasis', name: 'Cottonwood', x: 0.16, y: 0.71 },
  { id: 'bottle_cap_canyon', name: 'Fairview', x: 0.39, y: 0.80 },
  { id: 'salt_flats', name: 'Alkali', x: 0.66, y: 0.74 },
  { id: 'cinder_crossing', name: 'Cedar Junction', x: 0.86, y: 0.65 },
];

// The opaque IDs are permanent: names may change without invalidating a
// market, journal entry, road note or saved journey.
const legacyNames: Record<string, string> = {
  rust_town: 'Rust Town', metal_hill: 'Metal Hill', iron_wells: 'Iron Wells',
  ash_depot: 'Ash Depot', dusty_oasis: 'Dusty Oasis',
  bottle_cap_canyon: 'Bottle Cap Canyon', salt_flats: 'Salt Flats',
  cinder_crossing: 'Cinder Crossing',
};

export function renameLegacyPlaceNames(text: string): string {
  return settlements.reduce((result, city) => result.replaceAll(legacyNames[city.id], city.name), text);
}

// A saved departure snapshot is historical game state, not a new world.
// Refresh only its display names; do not advance or regenerate anything.
export function refreshCityNames(cities: City[]): City[] {
  const names = new Map(settlements.map(city => [city.id, city.name]));
  const next = cities.map(city => {
    const name = names.get(city.id);
    return name && name !== city.name ? { ...city, name } : city;
  });
  return next.some((city, i) => city !== cities[i]) ? next : cities;
}

const routes: Road[] = [
  // Outer alternatives.
  { from: 'rust_town', to: 'iron_wells', length: 3, risk: 0.12 },
  { from: 'iron_wells', to: 'ash_depot', length: 2, risk: 0.15 },
  { from: 'ash_depot', to: 'cinder_crossing', length: 1, risk: 0.21 },
  { from: 'cinder_crossing', to: 'salt_flats', length: 1, risk: 0.17 },
  { from: 'salt_flats', to: 'bottle_cap_canyon', length: 2, risk: 0.19 },
  { from: 'bottle_cap_canyon', to: 'dusty_oasis', length: 1, risk: 0.21 },
  { from: 'dusty_oasis', to: 'rust_town', length: 1, risk: 0.19 },
  // Interior junctions and shortcuts.
  { from: 'rust_town', to: 'metal_hill', length: 1, risk: 0.14 },
  { from: 'metal_hill', to: 'bottle_cap_canyon', length: 1, risk: 0.15 },
  { from: 'metal_hill', to: 'iron_wells', length: 1, risk: 0.19 },
  { from: 'metal_hill', to: 'salt_flats', length: 3, risk: 0.13 },
  { from: 'rust_town', to: 'bottle_cap_canyon', length: 2, risk: 0.12 },
  { from: 'iron_wells', to: 'cinder_crossing', length: 2, risk: 0.14 },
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
