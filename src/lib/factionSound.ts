import { HOSPITALITY_BANK } from './hospitalityBank.ts';
import { FACTION_RENEWAL_BANK } from './factionRenewalBank.ts';
import { presentResidents } from './residents.ts';
// Presentation-only context. Never use remote inventories, hidden caravan
// positions or fabricated current atrocities to choose a line.
import { localCrisis } from './factionEconomy.ts';
import type { FactionId, Player, World } from './types.ts';

export type LocalStanding='hostile'|'suspect'|'neutral'|'friendly'|'trusted';
export type Dialogue = { id:string; clips:readonly string[]; priority:boolean; volume:number };
export interface FactionSoundContext {
  faction:FactionId; standing:LocalStanding; cityId:string; day:number;
  events:readonly Dialogue[];
  strained:boolean;
}
export function localStanding(score:number):LocalStanding {
  return score<=-30?'hostile':score<=-10?'suspect':score>=30?'trusted':score>=10?'friendly':'neutral';
}
const pair=(id:string,clips:readonly string[],priority=false,volume=.61):Dialogue=>({id,clips,priority,volume});
const newConversation=(id:string,first:string,second:string):Dialogue[]=>
  FACTION_RENEWAL_BANK[first]&&FACTION_RENEWAL_BANK[second]?[pair(id,[first,second])]:[];
export function factionSoundContext(world:World,player:Player):FactionSoundContext|undefined {
  const faction=world.war?.owners[player.cityId];if(!faction)return;
  const cityId=player.cityId,day=world.tick,standing=localStanding(player.reputation?.[faction]??0);
  const events:Dialogue[]=[];
  const strained=localCrisis(world,cityId);
  const town=player.legacy?.towns[cityId];
  // Sacred hospitality is a duty of The Union, not effusive friendliness
  // or a promise of free goods. Repeat on arrival, not every day spent waiting.
  if(faction==='south'&&standing!=='hostile'){
    const clips=Object.keys(HOSPITALITY_BANK).sort();
    const visit=town?.visits??day;
    let index=visit;
    for(const char of cityId)index+=char.charCodeAt(0);
    if(clips.length)events.push(pair(`hospitality:${cityId}:${visit}`,[clips[index%clips.length]],true,.79));
  }
  if(town){
    const present=presentResidents(world,cityId);
    const residents=present.filter(p=>!p.id.startsWith('home-'));
    const local:Dialogue[]=[];
    // Keep only terse thanks after actual aid, not enthusiastic greetings.
    const gratitude=(world.civicAid??[]).filter(a=>a.cityId===cityId&&a.status==='earned').at(-1);
    const grateful=residents.find(r=>['owen','silas','hank','june','rafael','ed','frank'].includes(r.id));
    if(gratitude&&grateful)local.push(pair(`resident-thanks:${gratitude.id}`,[`resident-${grateful.id}-thanks`],true,.69));
    events.unshift(...local);
  }
  return {faction,standing,cityId,day,events,strained};
}
export const CIVIL_DIALOGUES:Readonly<Record<FactionId,readonly Dialogue[]>>={
  north:[
    ...newConversation('vareth-credit','vareth-contract-a','vareth-contract-b'),
    ...newConversation('vareth-oath','vareth-custom-a','vareth-custom-b'),
    pair('north-family',['n-family-a','s-family-b']),
  ],
  south:[
    ...newConversation('union-inheritance','union-water-a','union-water-b'),
    ...newConversation('union-technology','union-oath-a','union-oath-b'),
    pair('south-workshop',['culture-south-workshop']),
    pair('south-council',['s-council-a','s-council-b']),
    pair('south-family',['s-family-a','s-family-b']),
  ],
};
// A contextual hospitality or aid line, otherwise rotate civilian conversations.
export function chooseFactionDialogue(ctx:FactionSoundContext,heard:ReadonlySet<string>,recent:readonly string[],random:()=>number):Dialogue|undefined {
  const event=ctx.events.find(e=>!heard.has(e.id));if(event)return event;
  const options=[...CIVIL_DIALOGUES.north,...CIVIL_DIALOGUES.south].filter(d=>!recent.includes(d.id));
  return options[Math.floor(random()*options.length)];
}
