import type { GoodId, World } from './types.ts';

export interface FactionPolicy {
  reserveDays: number;
  escortRiskScale: number;
  routeRiskScale: number;
  contractMultipliers: readonly number[];
}
const independent: FactionPolicy = {reserveDays:8,escortRiskScale:1,routeRiskScale:1,contractMultipliers:[.55,.70,.85,1,1,1.20]};
export function factionPolicy(world: Pick<World,'war'>, cityId: string): FactionPolicy {
  void world; void cityId;
  return independent;
}
export function localCrisis(world: World, cityId:string) {
  return (world.events??[]).some(e=>'cityId' in e&&e.cityId===cityId&&e.startsAt<=world.tick&&(e.endsAt===null||e.endsAt>world.tick)&&
    ['epidemic','fire','drought','breakdown'].includes(e.kind));
}
// Independent economy; freight responds to actual local crises.
export function factionFreightPriority(world: World, destination:string, good:GoodId) {
  void good;
  return world.war?.influence&&localCrisis(world,destination)?1.2:1;
}
