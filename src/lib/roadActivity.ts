import type { Road, World } from './types.ts';
import type { SeededRNG } from './random.ts';

// Hidden, decaying memory of real travel. No live map indicator is derived
// from it. Both directions share the same corridor.
export const activityKey = (road: Pick<Road,'from'|'to'>) => [road.from,road.to].sort().join(':');
export const roadActivity = (world: World, road: Pick<Road,'from'|'to'>) =>
  world.roadActivity?.[activityKey(road)] ?? { trips: 0, cargoValue: 0 };
export function recordTraffic(world: World, road: Road, cargoValue: number): World {
  const prior=roadActivity(world,road);
  return {...world, roadActivity:{...world.roadActivity,[activityKey(road)]:{
    trips: prior.trips+1, cargoValue: prior.cargoValue+Math.max(0,cargoValue)
  }}};
}
export function decayTraffic(world: World): World {
  if (!world.roadActivity) return world;
  return {...world,roadActivity:Object.fromEntries(Object.entries(world.roadActivity).flatMap(([key,v])=>{
    const trips=v.trips*.75,cargoValue=v.cargoValue*.75;
    return trips<.01&&cargoValue<.01?[]:[[key,{trips,cargoValue}]];
  }))};
}
export function raidPressure(world: World, road: Road): number {
  const a=roadActivity(world,road);
  // A rich, busy corridor is attractive. Saturation prevents runaway odds.
  return Math.min(12, a.trips + Math.sqrt(a.cargoValue)/2);
}
export function raidSpawnChance(world: World, eligible: Road[]): number {
  return eligible.length ? Math.min(world.war?.influence ? .55 : .34,(world.war?.influence ? .32 : .075)+.022*Math.max(...eligible.map(r=>raidPressure(world,r)))) : 0;
}
// Concentrated, sustained traffic makes a corridor much more attractive
// than a quiet one; idle activity still decays every day. No player targeting.
export const raidRouteWeight = (world: World, road: Road) => .25 + Math.pow(raidPressure(world, road), 1.6);
export function weightedChoice<T>(rng: SeededRNG, candidates: readonly T[], weight: (item:T)=>number): T | undefined {
  if(!candidates.length)return undefined;
  const weights=candidates.map(item=>Math.max(0,weight(item)));
  let draw=rng.next()*weights.reduce((a,b)=>a+b,0);
  for(let i=0;i<candidates.length;i++){draw-=weights[i];if(draw<0)return candidates[i];}
  return candidates[candidates.length-1];
}
