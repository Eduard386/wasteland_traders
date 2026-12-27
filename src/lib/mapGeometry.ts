import type { City, Road } from './types.ts';

export type Point = Pick<City, 'x' | 'y'>;
export type RoadDrawing = { road: Road; id: string; points: Point[]; label: string };
// The sheet reserves its left side for the notebook. Coordinates below
// refer only to the uncovered graph area; topology remains unchanged.
export const portraitPoint = (city: Point): Point => ({ x: 1 - city.y, y: city.x });
export function roadPoints(from: Point, to: Point, road: Road): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const bypass = Math.abs(dx)<.12 && Math.abs(dy)>.25;
  const bend = bypass ? Math.sign(dy)*((from.x+to.x)/2<.5?.15:-.15) : (road.length > 1 ? .025 : .012) * (road.from.localeCompare(road.to) < 0 ? 1 : -1);
  const at = (t: number, offset = 0) => ({ x: from.x + dx*t - dy/length*offset, y: from.y + dy*t + dx/length*offset });
  return [from, at(.27, bend*.7), at(.5, bend), at(.75, bend*.45), to];
}
export const roadPath = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'} ${p.x*1000} ${p.y*1000}`).join(' ');

// Distances are in displayed pixels, so touch and mouse targets have the
// same forgiving radius irrespective of the canvas aspect ratio.
export function segmentDistance(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x-a.x, dy = b.y-a.y;
  const t = Math.max(0, Math.min(1, ((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-a.x-t*dx, y-a.y-t*dy);
}

