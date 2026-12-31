import { addJournal } from './journal.ts';
import { relation, FACTION_NAMES } from './war.ts';
import type { World, Player, FactionId } from './types.ts';
const clamp=(n:number)=>Math.max(-100,Math.min(100,n));
export function changeReputation(world:World,player:Player,faction:FactionId,delta:number):Player {
  const before=relation(player,faction);
  let next:Player={...player,reputation:{north:0,south:0,...player.reputation,[faction]:clamp((player.reputation?.[faction]??0)+delta)}};
  const after=relation(next,faction);
  if(before!==after)next=addJournal(next,{day:world.tick,kind:'contract',title:'',detail:after==='hostile'&&world.war?.influence?`${FACTION_NAMES[faction]} no longer trusts you.`:after==='hostile'?`${FACTION_NAMES[faction]} now considers you an enemy. Its towns are closed to you.`:after==='trusted'?`${FACTION_NAMES[faction]} now trusts you as an ally.`:`${FACTION_NAMES[faction]} has returned to neutral relations with you.`});
  return next;
}
