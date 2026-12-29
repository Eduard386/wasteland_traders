import type { FactionId, World } from './types.ts';

// The cultures disagree about custody of ancient infrastructure. The names
// and faction IDs remain compatible with the present radio/map/audio assets.
// These notes describe the policies the economic simulation already uses.
export const FACTION_CULTURES:Readonly<Record<FactionId,{observation:string;claim:string;cost:string}>>={
  north:{
    observation:'Union dispatch ledgers put frontier fuel and ammunition before civilian freight. Workshop fittings have to meet the common standard.',
    claim:'Shared infrastructure needs common standards and coordinated supplies.',
    cost:'Central priorities and compulsory requisitions can leave individual towns short.',
  },
  south:{
    observation:'Alliance councils keep the provision and relief lists locally. A keeper answers to the council, not to a distant dispatcher.',
    claim:'People living beside the old installations should control them.',
    cost:'Local autonomy can make inter-town coordination and repairs more difficult.',
  },
};
export function localFactionCulture(world:Pick<World,'war'>,cityId:string){
  const owner=world.war?.owners[cityId];
  return owner?FACTION_CULTURES[owner]:undefined;
}
