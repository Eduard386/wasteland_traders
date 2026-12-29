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
export function factionSoundContext(world:World,player:Player):FactionSoundContext|undefined {
  const faction=world.war?.owners[player.cityId];if(!faction)return;
  const p=prefix(faction),cityId=player.cityId,day=world.tick,standing=localStanding(player.reputation?.[faction]??0);
  const capture=world.war?.captures.filter(c=>c.cityId===cityId&&c.day<=day).at(-1);
  const occupation=capture&&day-capture.day<=6?{from:capture.from,to:capture.to,day:capture.day}:undefined;
  const events:Dialogue[]=[];
  if(occupation){
    const isRecapture=world.war?.captures.some(c=>c.cityId===cityId&&c.day<occupation.day&&c.from===occupation.to);
    // A Directorate occupation is an administrative order, not a liberation.
    // On the Clan side, a return of control is distinguished from a first capture.
    const announcement=occupation.to==='north'?'n-occupation-order':isRecapture?'s-liberate':'s-capture-victory';
    events.push(pair(`occupation:${cityId}:${occupation.day}`,[announcement,`${prefix(occupation.from)}-occupation`],true));
  }
  // Report-based news is bounded to the actual report archive, and never
  // indicates secret live enemy action. Accounts of misconduct stay hearsay.
  const reports=player.reports??[];
  const recentCapture=[...reports].reverse().find(r=>r.kind==='capture'&&r.cityId!==cityId&&r.day<=day&&day-r.day<=2);
  if(recentCapture?.kind==='capture')events.push(pair(recentCapture.id,[p+(recentCapture.faction===faction?'-capture-victory':'-capture-defeat')],true));
  const loss=[...reports].reverse().find(r=>r.kind==='freight_loss'&&r.day<=day&&day-r.day<=2&&(r.from===cityId||r.to===cityId));
  if(loss)events.push(pair(loss.id,[`${p}-loss`,`${p}-loss-b`],true));
  if(faction==='north'&&(world.factionExpenses?.some(e=>e.cityId===cityId&&e.day===day&&e.reason==='requisition')||
    world.war?.lastBattle?.day===day&&world.war.lastBattle.spent.some(e=>e.cityId===cityId))){
    events.push(pair(`requisition:${cityId}:${day}`,['n-requisition','n-requisition-b'],true));
  }
  if(faction==='south'&&world.deliveries?.some(d=>d.cityId===cityId&&d.quantity>0))events.push(pair(`relief:${cityId}:${day}`,['s-relief','s-relief-b'],true));
  const strained=localCrisis(world,cityId)||!!world.factionExpenses?.some(e=>e.cityId===cityId&&e.day===day&&e.reason==='emergency');
  if(strained)events.push(pair(`crisis:${cityId}:${day}`,[`${p}-crisis`],true));
  const town=player.legacy?.towns[cityId];
  if(town){
    const present=presentResidents(world,cityId);
    const residents=present.filter(p=>!p.id.startsWith('home-'));
    if(cityId===player.homeCityId&&world.opening){
      if(day===0&&!player.legacy?.homeReliefDelivered)events.unshift(pair(`home-opening:${cityId}`,['home-mae-intro','home-len-intro'],true,.92));
      else if(capture&&present.some(p=>p.id==='home-len')&&!present.some(p=>p.id==='home-mae')){
        events.unshift(pair(`home-occupied:${capture.day}`,['home-len-worry'],true,.76));
        if(town.visits>1)events.unshift(pair(`home-return:${town.visits}`,['home-len-return'],true,.76));
      }
      else if(town.visits>1)events.unshift(pair(`home-return:${town.visits}`,['home-mae-return','home-len-return'],true,.76));
    }
    const gratitude=(world.civicAid??[]).filter(a=>a.cityId===cityId&&a.status==='earned').at(-1);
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
    if(gratitude&&residents.length)local.push(pair(`resident-thanks:${gratitude.id}`,[`resident-${residents[0].id}-thanks`],true,.72));
    for(const person of residents){
      const type=town.visits===1?'intro':'return';
      // The same stranger is not welcomed as a friend on every return.
      // Personal warmth remains possible after allegiance or tangible aid.
      if(type==='return'&&standing!=='friendly'&&standing!=='trusted'&&!gratitude&&!occupation)continue;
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
  return {faction,standing,cityId,day,occupation,events,strained};
}
export const CIVIL_DIALOGUES:Readonly<Record<FactionId,readonly Dialogue[]>>={
  north:[
    pair('north-order',['n-order-a','n-order-b']),
    pair('north-command',['n-command-a','n-command-b']),
    pair('north-standard',['culture-north-standard-a','culture-north-standard-b']),
    pair('north-ledger',['culture-north-ledger-a','culture-north-ledger-b']),
    pair('north-passage',['n-passage-a','n-passage-b']),
    pair('north-family',['n-family-a','s-family-b']),
    pair('north-gate',['n-gate'],false,.48),
    pair('north-checkpoint',['n-checkpoint'],false,.42),
  ],
  south:[
    pair('south-free',['s-free-a','s-free-b']),
    pair('south-cistern',['culture-south-cistern-a','s-free-b']),
    pair('south-workshop',['culture-south-workshop']),
    pair('south-medic',['s-medic-a','s-medic-b']),
    pair('south-council',['s-council-a','s-council-b']),
    pair('south-family',['s-family-a','s-family-b']),
    pair('south-market',['s-market'],false,.48),
  ],
};
export function standingDialogue(ctx:FactionSoundContext,random:()=>number=()=>0):Dialogue {
  const p=prefix(ctx.faction);
  const key=ctx.standing==='friendly'?p+(random()<.5?'-friendly':'-friend'):ctx.standing==='trusted'?`${p}-trusted`:ctx.standing==='suspect'?`${p}-suspect`:ctx.standing==='hostile'?`${p}-hostile`:`${p}-neutral`;
  return pair(`greeting:${ctx.cityId}:${ctx.day}:${ctx.faction}:${ctx.standing}`,[key],true,.72);
}
// One contextual clip per event/visit; ordinary overheard disagreements rotate
// and do not masquerade as journal entries or influence the simulated economy.
export function chooseFactionDialogue(ctx:FactionSoundContext,heard:ReadonlySet<string>,recent:readonly string[],random:()=>number):Dialogue|undefined {
  const greeting=standingDialogue(ctx,random);
  if(ctx.standing==='hostile'&&!heard.has(greeting.id))return greeting;
  const occupation=ctx.events.find(e=>e.id.startsWith('occupation:')&&!heard.has(e.id));if(occupation)return occupation;
  const home=ctx.events.find(e=>e.id.startsWith('home-')&&!heard.has(e.id));if(home)return home;
  const resident=ctx.events.find(e=>e.id.startsWith('resident-thanks:')&&!heard.has(e.id));if(resident)return resident;
  if(ctx.standing!=='neutral'&&!heard.has(greeting.id))return greeting;
  const event=ctx.events.find(e=>!heard.has(e.id));if(event)return event;
  if(!heard.has(greeting.id)&&random()<.28)return greeting;
  const options=CIVIL_DIALOGUES[ctx.faction].filter(d=>!recent.includes(d.id));
  const list=options.length?options:CIVIL_DIALOGUES[ctx.faction].filter(d=>d.id!==recent.at(-1));
  return list[Math.min(list.length-1,Math.floor(random()*list.length))];
}
