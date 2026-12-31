import { createRNG } from './random.ts';
import type { FactionId, Player, World, FactionState } from './types.ts';

export const FACTIONS: readonly FactionId[] = ['north', 'south'];
export const FACTION_NAMES: Record<FactionId, string> = { north: 'House Vareth', south: 'The Union' };
export const captureSentence = (faction: FactionId, city: string) => `${FACTION_NAMES[faction]} has taken ${city}.`;
export const isCircuit = (world: Pick<World,'war'>) => !!world.war?.influence;
export function initialInfluence(world:Pick<World,'cities'|'seed'>):FactionState {
  const influence=Object.fromEntries(world.cities.map(c=>[c.id,createRNG(world.seed,0,`influence:${c.id}`).int(40,61)]));
  return {offers:[],influence,owners:Object.fromEntries(world.cities.map(c=>[c.id,influence[c.id]>=50?'north':'south']))};
}
export const influenceOf=(world:Pick<World,'war'>,city:string)=>{
  const north=world.war?.influence?.[city]??50;
  return {north,south:100-north};
};
export function shiftInfluence(world:World,city:string,faction:FactionId,amount:number):World {
  if(!world.war?.influence)return world;
  const north=Math.max(0,Math.min(100,influenceOf(world,city).north+(faction==='north'?amount:-amount)));
  return {...world,war:{...world.war,influence:{...world.war.influence,[city]:north},owners:{...world.war.owners,[city]:north>=50?'north':'south'}}};
}
export const relation = (player: Player, faction: FactionId): 'trusted'|'neutral'|'hostile' => {
  const value = player.reputation?.[faction] ?? 0;
  return value >= 30 ? 'trusted' : value <= -30 ? 'hostile' : 'neutral';
};
