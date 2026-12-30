import type { FactionId, World } from './types.ts';

// One people, shared inheritance. Political allegiance is not ancestry.
// Customs and material culture persist when the town changes hands.
export const FACTION_CULTURES:Readonly<Record<FactionId,{observation:string;claim:string;cost:string}>>={
  north:{
    observation:'House Vareth relies on outside credit and technical support. Dispatch offices prioritize frontier fuel cells and charge packs; families still keep the old water and burial customs.',
    claim:'Common standards, reliable freight and outside agreements will keep the basin independent of shortages.',
    cost:'External obligations, compulsory requisitions and centralized authority diminish the power of local councils.',
  },
  south:{
    observation:'The Union keeps the old water shares and agreements witnessed by elders. Local workshops maintain droids and collectors; honor and obligation come before outside contracts.',
    claim:'The clans have crossed this basin for generations. Our obligations to the living and the dead cannot be signed away.',
    cost:'Disputes between councils and inherited obligations can delay vital supplies for neighboring communities.',
  },
};
export function localFactionCulture(world:Pick<World,'war'>,cityId:string){
  const owner=world.war?.owners[cityId];
  return owner?FACTION_CULTURES[owner]:undefined;
}
