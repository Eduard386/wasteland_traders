// Original setting pilot. City IDs, road lengths, goods and faction ownership
// remain the existing simulation's single source of truth.
import { createRNG } from './random.ts';
import { GOODS, type GoodId, type World } from './types.ts';
import { sameFaction } from './war.ts';

export const WORLD_NAME='The Serev Basin';
export const PILOT_SETTLEMENTS={
  rust_town:{
    landmark:'Cliffside spaceport and worn droid workshops; fuel keeps the loading machinery running',
    good:'scrap' as GoodId,
    sound:'port' as const,
    circuit:'port' as const,
    intro:'Weathered ceramic prayer tags are fixed to the old loading rails. The mechanics will not remove them, even when a rail is replaced. The port keeps its droids working with salvaged fittings.',
    warning:'The rails are humming. The Hollow Tide is expected tomorrow. Component output will slow and no new bulk component convoys will load for two days.',
    active:'The Hollow Tide has stalled the heavy hoists. Workshops are working by hand; new bulk component shipments are suspended. Loaded convoys can still travel.',
    recovery:'The hoists can load freight again. Component reserves and dispatch orders will take time to recover.',
  },
  iron_wells:{
    landmark:'Water station and communal cisterns around the ancient monolith; guards need charge packs',
    good:'water' as GoodId,
    sound:'monolith' as const,
    circuit:'well' as const,
    intro:'Old ceramic condensers feed the communal cisterns. A stone stands beside the oldest collector; some keepers say the water comes from it. They forbid cutting it. No one agrees why.',
    warning:'The stone is humming low. Keepers expect the Hollow Tide tomorrow. Water production and bulk tanker loading will suffer for two days.',
    active:'The monolith still yields water, but the bulk pumps have stalled. New water convoys cannot load; drinking cisterns and trade remain open.',
    recovery:'The collectors and tanker pumps are working again. The drinking cisterns need time to refill.',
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
// Bulk loading cannot use the affected pump/hoist during the active pulse.
// This applies only before a new NPC cargo is committed, never to loaded
// caravans or the player's small barter lots.
export function tideLoadingSuspended(world:Pick<World,'seed'|'tick'>,cityId:string,good:GoodId):boolean{
  return pilotSettlement(cityId)?.good===good&&tideState(world).phase==='active';
}
export function pilotNote(world:Pick<World,'seed'|'tick'>,cityId:string):{key:string;detail:string}|undefined{
  const settlement=pilotSettlement(cityId);if(!settlement)return;
  const {cycle,phase}=tideState(world);
  return phase==='ordinary'?{key:`pilot-intro:${cityId}`,detail:settlement.intro}:
    {key:`pilot-tide:${cityId}:${cycle}:${phase}`,detail:settlement[phase]};
}

// A connected town can receive a dated dispatch notice from the affected
// installation, not secret cargo or stock information. No wartime cross-border
// business notices, no map-wide omniscience, no exact prices.
export function tideDispatchNotice(world:World,cityId:string):{key:string;detail:string}|undefined{
  const {phase,cycle}=tideState(world);
  if(phase!=='warning'&&phase!=='active')return;
  const source=pilotCityIds.find(id=>id!==cityId&&sameFaction(world,id,cityId)&&world.roads.some(r=>
    (r.from===id&&r.to===cityId)||(r.to===id&&r.from===cityId)));
  if(!source)return;
  const name=world.cities.find(c=>c.id===source)?.name;
  if(!name)return;
  const good=GOODS[PILOT_SETTLEMENTS[source].good];
  return {key:`pilot-dispatch:${source}:${cycle}:${phase}`,detail:phase==='warning'?
    `Dispatch notice from ${name}: the Hollow Tide is expected tomorrow. New bulk ${good} shipments will wait for two days.`:
    `Dispatch notice from ${name}: new bulk ${good} loads are suspended during the Hollow Tide. Previously loaded convoys can still arrive.`};
}
