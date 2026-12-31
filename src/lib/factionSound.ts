import { HOSPITALITY_BANK } from './hospitalityBank.ts';
import { FACTION_RENEWAL_BANK } from './factionRenewalBank.ts';
import { CULTURE_DIALOGUE_BANK } from './cultureDialogueBank.ts';
import { pilotSettlement, tideState } from './pilotWorld.ts';
import { PILOT_DIALOGUE_BANK } from './pilotDialogueBank.ts';
import { presentResidents } from './residents.ts';
// Presentation-only context. Never use remote inventories, hidden caravan
// positions or fabricated current atrocities to choose a line.
import { localCrisis } from './factionEconomy.ts';
import type { FactionId, Player, World } from './types.ts';

export type LocalStanding='hostile'|'suspect'|'neutral'|'friendly'|'trusted';
export type Dialogue = { id:string; clips:readonly string[]; priority:boolean; volume:number };
export interface FactionSoundContext {
  circuit?:boolean;
  faction:FactionId; standing:LocalStanding; cityId:string; day:number;
  occupation?:{from:FactionId;to:FactionId;day:number};
  events:readonly Dialogue[];
  strained:boolean;
}
const prefix=(id:FactionId)=>id==='north'?'n':'s';
export function localStanding(score:number):LocalStanding {
  return score<=-30?'hostile':score<=-10?'suspect':score>=30?'trusted':score>=10?'friendly':'neutral';
}
const pair=(id:string,clips:readonly string[],priority=false,volume=.61):Dialogue=>({id,clips,priority,volume});
const recorded=(key:string,fallback:string)=>FACTION_RENEWAL_BANK[key]?key:fallback;
const newConversation=(id:string,first:string,second:string):Dialogue[]=>
  FACTION_RENEWAL_BANK[first]&&FACTION_RENEWAL_BANK[second]?[pair(id,[first,second])]:[];
export function factionSoundContext(world:World,player:Player):FactionSoundContext|undefined {
  const faction=world.war?.owners[player.cityId];if(!faction)return;
  const p=prefix(faction),cityId=player.cityId,day=world.tick,standing=localStanding(player.reputation?.[faction]??0);
  const capture=world.war?.captures.filter(c=>c.cityId===cityId&&c.day<=day).at(-1);
  const occupation=capture&&day-capture.day<=6?{from:capture.from,to:capture.to,day:capture.day}:undefined;
  const events:Dialogue[]=[];
  if(occupation){
    // Captures alter authority, not the ancestry of the people in town.
    const announcement=occupation.to==='north'?recorded('vareth-capture','n-capture-victory'):recorded('union-capture','s-capture-victory');
    events.push(pair(`occupation:${cityId}:${occupation.day}`,[announcement,`${prefix(occupation.from)}-occupation`],true));
  }
  // Report-based news is bounded to the actual report archive, and never
  // indicates secret live enemy action. Accounts of misconduct stay hearsay.
  const reports=player.reports??[];
  const recentCapture=[...reports].reverse().find(r=>r.kind==='capture'&&r.cityId!==cityId&&r.day<=day&&day-r.day<=2);
  if(recentCapture?.kind==='capture')events.push(pair(recentCapture.id,[p+(recentCapture.faction===faction?'-capture-victory':'-capture-defeat')],true));
  const loss=[...reports].reverse().find(r=>r.kind==='freight_loss'&&r.day<=day&&day-r.day<=2&&(r.from===cityId||r.to===cityId));
  if(loss)events.push(pair(loss.id,[`${p}-loss`,'n-loss-b'],true));
  if(faction==='north'&&(world.factionExpenses?.some(e=>e.cityId===cityId&&e.day===day&&e.reason==='requisition')||
    world.war?.lastBattle?.day===day&&world.war.lastBattle.spent.some(e=>e.cityId===cityId))){
    events.push(pair(`requisition:${cityId}:${day}`,[recorded('vareth-requisition','n-requisition'),'n-requisition-b'],true));
  }
  if(faction==='south'&&world.deliveries?.some(d=>d.cityId===cityId&&d.quantity>0))events.push(pair(`relief:${cityId}:${day}`,['s-relief','s-relief-b'],true));
  const strained=localCrisis(world,cityId)||!!world.factionExpenses?.some(e=>e.cityId===cityId&&e.day===day&&e.reason==='emergency');
  if(strained)events.push(pair(`crisis:${cityId}:${day}`,[`${p}-crisis`],true));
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
    if(cityId===player.homeCityId&&world.opening){
      if(day===0&&!player.legacy?.homeReliefDelivered)events.unshift(pair(`home-opening:${cityId}`,['home-mae-intro','home-len-intro'],true,.92));
      else if(capture&&present.some(p=>p.id==='home-len')&&!present.some(p=>p.id==='home-mae')){
        events.unshift(pair(`home-occupied:${capture.day}`,['home-len-worry'],true,.76));
      }
    }
    const local:Dialogue[]=[];
    const pilot=pilotSettlement(cityId);
    if(pilot){
      const tide=tideState(world);
      const kind=tide.phase==='ordinary'?'intro':tide.phase;
      const clip=`pilot-${pilot.circuit}-${pilot.circuit==='port'?'a':'b'}-${kind}`;
      if(PILOT_DIALOGUE_BANK[clip])local.push(pair(kind==='intro'?`pilot-visit:${cityId}:${town.visits}`:`pilot-tide:${cityId}:${tide.cycle}:${kind}`,[clip],true,.81));
      if(kind==='intro'&&cityId==='rust_town'&&faction==='north'&&CULTURE_DIALOGUE_BANK['culture-north-rail-a']&&CULTURE_DIALOGUE_BANK['culture-north-rail-b']){
        local.push(pair(`culture-port:${town.visits}`,['culture-north-rail-a','culture-north-rail-b'],true,.68));
      }
      if(kind==='intro'&&cityId==='iron_wells'&&CULTURE_DIALOGUE_BANK['culture-south-oath']){
        local.push(pair(`culture-well:${town.visits}`,['culture-south-oath'],true,.72));
      }
    }
    // Keep only terse thanks after actual aid, not enthusiastic greetings.
    const gratitude=(world.civicAid??[]).filter(a=>a.cityId===cityId&&a.status==='earned').at(-1);
    const grateful=residents.find(r=>['owen','silas','hank','june','rafael','ed','frank'].includes(r.id));
    if(gratitude&&grateful)local.push(pair(`resident-thanks:${gratitude.id}`,[`resident-${grateful.id}-thanks`],true,.69));
    for(const person of residents){
      const type=town.visits===1?'intro':'return';
      if(type==='return'||['ellis','mara','silas','hank','cal','nora','jo','miriam','ed','ben','will','frank','lena','rafael','rose'].includes(person.id))continue;
      local.push(pair(`resident-visit:${cityId}:${town.visits}:${person.id}`,[`resident-${person.id}-${type}`],true,.69));
    }
    // Material concerns follow a real local crisis. Checkpoint comments
    // follow an actual jurisdiction change, not just a failed contract.
    if((strained||occupation&&town.visits>1)&&residents.length){
      const person=occupation&&town.visits>1&&residents.length>1?residents[1]:residents[0];
      local.push(pair(`resident-worry:${cityId}:${day}`,[`resident-${person.id}-worry`],true,.63));
    }
    events.unshift(...local);
  }
  if(world.war?.influence)return {circuit:true,faction,standing,cityId,day,events:events.filter(e=>e.id.startsWith('hospitality:')||e.id.startsWith('resident-thanks:')||e.id.startsWith('home-opening:')),strained};
  return {faction,standing,cityId,day,occupation,events,strained};
}
export const CIVIL_DIALOGUES:Readonly<Record<FactionId,readonly Dialogue[]>>={
  north:[
    ...newConversation('vareth-credit','vareth-contract-a','vareth-contract-b'),
    ...newConversation('vareth-oath','vareth-custom-a','vareth-custom-b'),
    pair('north-command',['n-command-a','n-command-b']),
    pair('north-ledger',['culture-north-ledger-a','culture-north-ledger-b']),
    pair('north-passage',['n-passage-a','n-passage-b']),
    pair('north-family',['n-family-a','s-family-b']),
    pair('north-gate',['n-gate'],false,.48),
    pair('north-checkpoint',['n-checkpoint'],false,.42),
  ],
  south:[
    ...newConversation('union-inheritance','union-water-a','union-water-b'),
    ...newConversation('union-technology','union-oath-a','union-oath-b'),
    pair('south-cistern',['culture-south-cistern-a','s-free-b']),
    pair('south-workshop',['culture-south-workshop']),
    pair('south-council',['s-council-a','s-council-b']),
    pair('south-family',['s-family-a','s-family-b']),
  ],
};
export function standingDialogue(ctx:FactionSoundContext):Dialogue {
  const hospitality=ctx.events.find(event=>event.id.startsWith('hospitality:'));
  if(hospitality&&ctx.faction==='south'&&ctx.standing!=='hostile')return hospitality;
  const p=prefix(ctx.faction);
  const name=ctx.faction==='north'?'vareth':'union';
  const key=ctx.standing==='hostile'?`${p}-hostile`:
    ctx.standing==='trusted'?recorded(`${name}-trusted`,`${p}-neutral`):recorded(`${name}-neutral`,`${p}-neutral`);
  return pair(`greeting:${ctx.cityId}:${ctx.day}:${ctx.faction}:${ctx.standing}`,[key],true,.72);
}
// One contextual clip per event/visit; ordinary overheard disagreements rotate
// and do not masquerade as journal entries or influence the simulated economy.
export function chooseFactionDialogue(ctx:FactionSoundContext,heard:ReadonlySet<string>,recent:readonly string[],random:()=>number):Dialogue|undefined {
  if(ctx.circuit){
    const event=ctx.events.find(e=>!heard.has(e.id));if(event)return event;
    const options=[...CIVIL_DIALOGUES.north,...CIVIL_DIALOGUES.south].filter(d=>['vareth-credit','vareth-oath','north-family','union-inheritance','union-technology','south-workshop','south-council','south-family'].includes(d.id)&&!recent.includes(d.id));
    return options[Math.floor(random()*options.length)];
  }
  const greeting=standingDialogue(ctx);
  if(ctx.standing==='hostile'&&!heard.has(greeting.id))return greeting;
  const occupation=ctx.events.find(e=>e.id.startsWith('occupation:')&&!heard.has(e.id));if(occupation)return occupation;
  const home=ctx.events.find(e=>e.id.startsWith('home-')&&!heard.has(e.id));if(home)return home;
  const hospitality=ctx.events.find(e=>e.id.startsWith('hospitality:')&&!heard.has(e.id));if(hospitality)return hospitality;
  const resident=ctx.events.find(e=>e.id.startsWith('resident-thanks:')&&!heard.has(e.id));if(resident)return resident;
  if(ctx.standing!=='neutral'&&!heard.has(greeting.id))return greeting;
  const event=ctx.events.find(e=>!heard.has(e.id));if(event)return event;
  if(!heard.has(greeting.id)&&random()<.28)return greeting;
  const options=CIVIL_DIALOGUES[ctx.faction].filter(d=>!recent.includes(d.id));
  const list=options.length?options:CIVIL_DIALOGUES[ctx.faction].filter(d=>d.id!==recent.at(-1));
  return list[Math.min(list.length-1,Math.floor(random()*list.length))];
}
