import type { City, Road } from './types.ts';

export type Point = Pick<City, 'x' | 'y'>;
export type RoadDrawing = { road: Road; id: string; points: Point[]; label: string };
// The sheet reserves its left side for the notebook. Coordinates below
// refer only to the uncovered graph area; topology remains unchanged.
export const portraitPoint = (city: Point): Point => ({ x: 1 - city.y, y: city.x });

// Surveyed-looking curves: the fixed control points are sampled once, then
// exactly the same polyline is printed, hit-tested and travelled on screen.
// The survey controls are authored per connection: gentle, unequal bends,
// avoiding other towns rather than adding a repeating sine-wave pattern.
const surveyed: Record<string, [number,number][]> = {
  'rust_town:iron_wells': [[.13,.29],[.09,.35],[.12,.43],[.19,.49]],
  'iron_wells:ash_depot': [[.23,.59],[.28,.63],[.29,.68]],
  'ash_depot:cinder_crossing': [[.42,.725],[.51,.709],[.58,.728],[.64,.705]],
  'cinder_crossing:salt_flats': [[.72,.64],[.76,.625],[.77,.59]],
  'salt_flats:bottle_cap_canyon': [[.79,.52],[.765,.47],[.78,.422],[.735,.393]],
  'bottle_cap_canyon:dusty_oasis': [[.66,.29],[.61,.215],[.50,.153],[.40,.122]],
  'dusty_oasis:rust_town': [[.23,.11],[.22,.16],[.17,.196]],
  'rust_town:metal_hill': [[.215,.277],[.21,.314],[.275,.35]],
  'metal_hill:bottle_cap_canyon': [[.40,.42],[.48,.408],[.54,.38],[.62,.386]],
  'metal_hill:iron_wells': [[.29,.445],[.31,.481],[.25,.51]],
  'metal_hill:salt_flats': [[.39,.457],[.50,.487],[.57,.532],[.69,.546]],
  'rust_town:bottle_cap_canyon': [[.29,.251],[.38,.278],[.50,.31],[.59,.329]],
  'iron_wells:cinder_crossing': [[.34,.558],[.41,.593],[.51,.611],[.59,.659]],
  'dusty_oasis:dunham': [[.38,.062],[.52,.085],[.65,.069],[.74,.088]],
  'dunham:marlow': [[.79,.14],[.74,.165],[.75,.187]],
  'marlow:bottle_cap_canyon': [[.765,.249],[.73,.286],[.75,.326]],
  'rust_town:marlow': [[.28,.216],[.39,.228],[.50,.203],[.63,.219]],
  'ash_depot:brookfield': [[.31,.77],[.26,.786],[.275,.827]],
  'brookfield:garrison': [[.35,.88],[.44,.92],[.58,.916],[.69,.879]],
  'garrison:cinder_crossing': [[.77,.85],[.75,.79],[.70,.742]],
  'salt_flats:garrison': [[.88,.63],[.90,.70],[.91,.763],[.87,.827]],
};
export function roadPoints(from: Point, to: Point, road: Road): Point[] {
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
  if(!length)return [from,to];
  const direct=surveyed[`${road.from}:${road.to}`],reverse=surveyed[`${road.to}:${road.from}`];
  const controls=direct??(reverse?[...reverse].reverse():[
    [from.x+dx*.34-dy*.07,from.y+dy*.34+dx*.07],
    [from.x+dx*.68+dy*.04,from.y+dy*.68-dx*.04],
  ]);
  const knots=[from,...controls.map(([x,y])=>({x,y})),to];
  const points: Point[] = [from];
  for (let i=0;i<knots.length-1;i++) {
    const p0=knots[Math.max(0,i-1)],p1=knots[i],p2=knots[i+1],p3=knots[Math.min(knots.length-1,i+2)];
    for(let step=1;step<=6;step++){
      const t=step/6,t2=t*t,t3=t2*t;
      const sample=(axis:keyof Point)=>.5*((2*p1[axis])+(-p0[axis]+p2[axis])*t+(2*p0[axis]-5*p1[axis]+4*p2[axis]-p3[axis])*t2+(-p0[axis]+3*p1[axis]-3*p2[axis]+p3[axis])*t3);
      points.push({x:sample('x'),y:sample('y')});
    }
  }
  points[points.length-1]=to;
  return points;
}
export const roadPath = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'} ${(p.x*1000).toFixed(3)} ${(p.y*1000).toFixed(3)}`).join(' ');

// Interpolate along the printed line in displayed pixels. Notes fan around
// the arc-length midpoint instead of relying on a fixed vertex count.
export function pointAlongRoad(points: readonly Point[], fraction: number): Point {
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
  let remaining=lengths.reduce((sum,len)=>sum+len,0)*Math.max(0,Math.min(1,fraction));
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i]){
      const t=lengths[i]?remaining/lengths[i]:0;
      return {x:points[i].x+(points[i+1].x-points[i].x)*t,y:points[i].y+(points[i+1].y-points[i].y)*t};
    }
    remaining-=lengths[i];
  }
  return points.at(-1)??{x:0,y:0};
}

// Distances are in displayed pixels, so touch and mouse targets have the
// same forgiving radius irrespective of the canvas aspect ratio.
export function segmentDistance(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x-a.x, dy = b.y-a.y;
  const t = Math.max(0, Math.min(1, ((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-a.x-t*dx, y-a.y-t*dy);
}
