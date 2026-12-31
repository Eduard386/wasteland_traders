import type { City, Road } from './types.ts';

export type Point = Pick<City, 'x' | 'y'>;
// Historical survey coordinates remain physical simulation data for storms and gangs.
export const portraitPoint = (city: Point): Point => ({ x: 1 - city.y, y: city.x });

// Fixed road survey curves preserve existing regional memberships.
// The survey controls are authored per connection: gentle, unequal bends,
// avoiding other towns rather than adding a repeating sine-wave pattern.
const surveyed: Record<string, [number,number][]> = {
  // Regional highways run along the piedmont or across the Cedar valley.
  'rust_town:iron_wells': [[.126,.29],[.125,.345],[.158,.391],[.151,.439],[.191,.497]],
  'iron_wells:ash_depot': [[.223,.589],[.264,.615],[.274,.663],[.316,.693]],
  'ash_depot:cinder_crossing': [[.389,.736],[.441,.74],[.494,.727],[.549,.726],[.604,.708]],
  'cinder_crossing:salt_flats': [[.656,.669],[.714,.647],[.753,.607],[.805,.588]],
  'salt_flats:bottle_cap_canyon': [[.817,.518],[.782,.48],[.796,.424],[.759,.397]],
  'bottle_cap_canyon:dusty_oasis': [[.64,.335],[.605,.29],[.552,.253],[.529,.209],[.467,.151],[.395,.109]],
  'dusty_oasis:rust_town': [[.252,.107],[.224,.145],[.207,.19],[.169,.222]],
  'rust_town:metal_hill': [[.207,.272],[.231,.312],[.277,.334],[.32,.38]],
  'metal_hill:bottle_cap_canyon': [[.409,.418],[.464,.414],[.502,.392],[.558,.394],[.628,.374]],
  'metal_hill:iron_wells': [[.305,.449],[.268,.469],[.257,.509]],
  'metal_hill:salt_flats': [[.428,.45],[.477,.483],[.538,.496],[.605,.529],[.698,.538],[.76,.545]],
  'rust_town:bottle_cap_canyon': [[.211,.248],[.31,.266],[.379,.274],[.441,.307],[.501,.313],[.582,.33],[.658,.345]],
  'iron_wells:cinder_crossing': [[.259,.561],[.317,.573],[.356,.61],[.429,.64],[.486,.651],[.555,.684]],
  'dusty_oasis:dunham': [[.398,.071],[.47,.078],[.54,.086],[.604,.085],[.671,.107],[.746,.119]],
  'dunham:marlow': [[.782,.146],[.727,.165],[.701,.188]],
  'marlow:bottle_cap_canyon': [[.666,.241],[.683,.277],[.691,.316]],
  'rust_town:marlow': [[.21,.231],[.306,.209],[.37,.215],[.454,.234],[.513,.232],[.59,.209]],
  'ash_depot:brookfield': [[.286,.761],[.248,.775],[.229,.816],[.19,.839]],
  'brookfield:garrison': [[.26,.881],[.341,.916],[.444,.922],[.527,.915],[.61,.927],[.697,.908]],
  'garrison:cinder_crossing': [[.745,.857],[.704,.823],[.704,.779],[.662,.742]],
  'salt_flats:garrison': [[.862,.611],[.887,.658],[.876,.716],[.9,.764],[.862,.814],[.813,.863]],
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
