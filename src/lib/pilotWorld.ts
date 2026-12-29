// Original setting pilot. City IDs, road lengths, goods and faction ownership
// remain the existing simulation's single source of truth.
import { createRNG } from './random.ts';
import type { GoodId, World } from './types.ts';

export const WORLD_NAME='The Serev Basin';
export const PILOT_SETTLEMENTS={
  rust_town:{
    landmark:'Sandstone spaceport, droid workshops and spare-parts bazaar; imported fuel keeps the loading rails moving',
    good:'scrap' as GoodId,
    sound:'port' as const,
    circuit:'port' as const,
    intro:'A prayer tag on every loading rail. Droids and mechanics work side by side under the port awnings.',
    warning:'The rails are humming. Locals expect the Hollow Tide tomorrow; spare-parts output will slow for two days.',
    active:'The Hollow Tide is interfering with the port hoists. Spare-parts workshops are working by hand.',
    recovery:'The port rails are running again. Spare-parts reserves will take time to recover.',
  },
  iron_wells:{
    landmark:'Ancient water-bearing monolith, copper condensers, mushroom shade and communal baths; guards need ammunition',
    good:'water' as GoodId,
    sound:'monolith' as const,
    circuit:'well' as const,
    intro:'Copper pipes run from the ancient stone into drinking cisterns and bathhouses. The keepers cannot explain why it yields water.',
    warning:'The stone is humming low. Keepers expect the Hollow Tide tomorrow; water production will slow for two days.',
    active:'The Hollow Tide is here. The ancient stone still yields water, but the collectors are producing less.',
    recovery:'The collectors are running normally again. The drinking cisterns need time to refill.',
  },
} as const;
export type PilotCityId=keyof typeof PILOT_SETTLEMENTS;
export const pilotCityIds=Object.keys(PILOT_SETTLEMENTS) as PilotCityId[];
export function pilotSettlement(cityId:string){
  return Object.hasOwn(PILOT_SETTLEMENTS,cityId)?PILOT_SETTLEMENTS[cityId as PilotCityId]:undefined;
}

export type TidePhase='ordinary'|'warning'|'active'|'recovery';
export const TIDE_PERIOD=10;
export function tideState(world:Pick<World,'seed'|'tick'>):{phase:TidePhase;cycle:number;position:number}{
  const offset=createRNG(world.seed,0,'hollow-tide-offset').int(0,TIDE_PERIOD-1);
  const t=world.tick+offset,position=t%TIDE_PERIOD;
  return {cycle:Math.floor(t/TIDE_PERIOD),position,phase:position===0?'warning':position<=2?'active':position===3?'recovery':'ordinary'};
}
// This affects actual production, not prices or imaginary stock. Baseline
// specializations remain intact. Weather, breakdowns and illness can stack.
export function tideProductionLoss(world:Pick<World,'seed'|'tick'>,cityId:string):{good:GoodId;units:number}|undefined{
  const settlement=pilotSettlement(cityId);
  return settlement&&tideState(world).phase==='active'?{good:settlement.good,units:2}:undefined;
}
export function pilotNote(world:Pick<World,'seed'|'tick'>,cityId:string):{key:string;detail:string}|undefined{
  const settlement=pilotSettlement(cityId);if(!settlement)return;
  const {cycle,phase}=tideState(world);
  return phase==='ordinary'?{key:`pilot-intro:${cityId}`,detail:settlement.intro}:
    {key:`pilot-tide:${cityId}:${cycle}:${phase}`,detail:settlement[phase]};
}
