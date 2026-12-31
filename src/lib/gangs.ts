// Five independent bands of the Serev Basin. Their names and territories
// belong to the setting, not either of the two warring factions.
import { createCircuitGraph } from './graph.ts';
import { portraitPoint, roadPoints } from './mapGeometry.ts';
import type { Road } from './types.ts';

export const GANGS = {
  flint: { name: 'The Flint Teeth', x: .22, y: .45 },
  salt: { name: 'The Salt Crows', x: .80, y: .46 },
  glass: { name: 'The Glass Knives', x: .55, y: .25 },
  cairns: { name: 'The Black Cairns', x: .71, y: .82 },
  fangs: { name: 'The Dry Fangs', x: .34, y: .12 },
} as const;
export type GangId = keyof typeof GANGS;
const graph = createCircuitGraph();
const ids = Object.keys(GANGS) as GangId[];

// Geography, not the player's actions or random UI rendering, determines
// which independent band operates on an ordinary stretch of road.
export function gangForRoad(road: Pick<Road,'from'|'to'>): GangId {
  const from=graph.cities.find(c=>c.id===road.from),to=graph.cities.find(c=>c.id===road.to);
  const edge=graph.roads.find(r=>r.from===road.from&&r.to===road.to||r.from===road.to&&r.to===road.from);
  if(!from||!to||!edge)return ids[0];
  const points=roadPoints(portraitPoint(from),portraitPoint(to),edge);
  const mid=points[Math.floor(points.length/2)];
  return ids.reduce((best,id)=>Math.hypot(mid.x-GANGS[id].x,mid.y-GANGS[id].y)<Math.hypot(mid.x-GANGS[best].x,mid.y-GANGS[best].y)?id:best);
}
export const gangName = (road: Pick<Road,'from'|'to'>, id?: GangId) => GANGS[id??gangForRoad(road)].name;
