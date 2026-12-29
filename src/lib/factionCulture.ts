import type { FactionId, World } from './types.ts';

// Political identity is not ethnicity. Both sides contain settlers and
// natives, and a captured town keeps its people and old customs.
export const FACTION_CULTURES:Readonly<Record<FactionId,{observation:string;claim:string;cost:string}>>={
  north:{
    observation:'Directorate dispatch offices register wells and freight under colonial concessions. Frontier fuel and ammunition take precedence over civilian freight.',
    claim:'The settlements established by offworld colonists need secure water concessions, common standards and protected freight routes.',
    cost:'Colonial permits and compulsory requisitions transfer control of inherited wells and land away from local families.',
  },
  south:{
    observation:'Clan Accord councils keep water shares and relief lists by family and settlement. A keeper answers to the local council, not a colonial dispatcher.',
    claim:'The clans have crossed this basin for generations. Those living beside the wells should decide who draws from them.',
    cost:'Clan obligations and disputes over water shares can leave a neighboring settlement without help.',
  },
};
export function localFactionCulture(world:Pick<World,'war'>,cityId:string){
  const owner=world.war?.owners[cityId];
  return owner?FACTION_CULTURES[owner]:undefined;
}
