import { portraitPoint, roadPoints } from './mapGeometry.ts';
import type { City, Road } from './types.ts';

// Both baked atlas plates and their interactive field use these exact fractions
// of the paper. The phone plate reserves no space for the separate notebook.
export const ATLAS_FIELDS = {
  desktop: { left: .465, top: .06, width: .5, height: .88 },
  phone: { left: .055, top: .06, width: .89, height: .88 },
} as const;

// Leave the paper itself visible at the road junction; the live town name
// occupies that gap. No printed or interactive dot identifies a settlement.
export function cityLabelGap(city: Pick<City, 'name' | 'x' | 'y'>) {
  const p = portraitPoint(city);
  const width = .03 + city.name.length * .021;
  const height = .038;
  return { x: p.x-width/2, y: p.y-height/2, width, height };
}
export function atlasFieldStyle(minFieldHeight: number): Record<string, string> {
  return Object.fromEntries(Object.entries(ATLAS_FIELDS).flatMap(([key, frame]) => [
    ...Object.entries(frame).map(([property, value]) => [`--atlas-${key}-${property}`, `${value*100}%`]),
    [`--atlas-${key}-min-height`, `${Math.ceil(minFieldHeight/frame.height)}px`],
  ]));
}
// A manifest of the actual geometry baked into the images. The asset test
// detects any change in graph, road bends, gaps or page fractions.
export function atlasPrintGeometry(graph: { cities: City[]; roads: Road[] }) {
  return {
    fields: ATLAS_FIELDS,
    roads: graph.roads.map(road => ({
      from: road.from, to: road.to,
      points: roadPoints(
        portraitPoint(graph.cities.find(c => c.id === road.from)!),
        portraitPoint(graph.cities.find(c => c.id === road.to)!),
        road,
      ),
    })),
    towns: graph.cities.map(city => ({ id: city.id, name: city.name, gap: cityLabelGap(city) })),
  };
}
