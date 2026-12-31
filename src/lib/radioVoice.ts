// Road reports reuse recorded phrases. Capture reports play an entire
// faction-and-town sentence in one recording; the date is a separate header.
import { GANGS, type GangId } from './gangs.ts';
import { REGION_IDS, REGION_EFFECT_IDS, regionalDispatch, regionalDispatchKey } from './regions.ts';
import { FACTION_NAMES, FACTIONS } from './war.ts';
import { RADIO_VOICE_BANK } from './radioVoiceBank.ts';
import { RADIO_WAR_BANK } from './radioWarBank.ts';
import { RADIO_REGIONAL_BANK } from './radioRegionalBank.ts';
import { createWorldGraph } from './graph.ts';

const graph = createWorldGraph();
const names = new Map(graph.cities.map(city => [city.id, city.name]));
const roadPhrases=graph.roads.flatMap(({from,to})=>{
  const a=names.get(from),b=names.get(to),key=`Route: ${a} — ${b}.`;
  return [`between ${a} and ${b}`,`between ${b} and ${a}`].map(phrase=>({phrase,key}));
}).sort((a,b)=>b.phrase.length-a.phrase.length);

const SMALL = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const SCALES = ['','thousand','million','billion','trillion','quadrillion'];
export const RADIO_DATE_PHRASES = ['Report from Day', ...SMALL, ...TENS, 'hundred', ...SCALES.slice(1)];

function groupWords(value: number): string[] {
  const words: string[] = [];
  if (value >= 100) {
    words.push(SMALL[Math.floor(value/100)], 'hundred');
    value %= 100;
  }
  if (value >= 20) {
    words.push(TENS[Math.floor(value/10)-2]);
    value %= 10;
  }
  if (value > 0) words.push(SMALL[value]);
  return words;
}

export function radioDayWords(day: string): string[] {
  let value = Number(day);
  if (!Number.isSafeInteger(value) || value < 0) return Array.from(day, digit => SMALL[Number(digit)]);
  if (!value) return ['zero'];
  const words: string[] = [];
  for (let group = 0; value > 0; group++) {
    const part = value % 1000;
    if (part) words.unshift(...groupWords(part), ...(group ? [SCALES[group]] : []));
    value = Math.floor(value/1000);
  }
  return words;
}

export function radioVoiceParts(text: string): string[] {
  const date = text.match(/^Report from Day (\d+): /)?.[1];
  const body = text.replace(/^Report from Day \d+: /, '');
  // Never substitute an obsolete formation name for the current faction.
  // A missing complete sentence is displayed as a written report instead.
  for (const faction of FACTIONS) {
    const prefix=`${FACTION_NAMES[faction]} has taken `;
    if(!body.startsWith(prefix))continue;
    const city=body.slice(prefix.length).replace(/\.$/,'');
    if (![...names.values()].includes(city) || !RADIO_WAR_BANK[body]) return [];
    return [...(date?['Report from Day',...radioDayWords(date)]:[]),body];
  }
  const header=date?['Report from Day',...radioDayWords(date)]:[];
  for(const id of REGION_IDS)for(const effect of REGION_EFFECT_IDS)for(const change of ['started','ended'] as const){
    if(body!==regionalDispatch(id,effect,change))continue;
    const key=regionalDispatchKey(id,effect,change);
    if(RADIO_WAR_BANK[key])return [...header,key];
    // Sector name and status are recorded as standalone complete phrases.
    const parts=[`sector-${id}`,`${effect}-${change==='started'?'start':'end'}`];
    return parts.every(part=>RADIO_REGIONAL_BANK[part])?[...header,...parts]:[];
  }
  const split=body.indexOf(' between ');
  if(split<0)return [];
  const prefix=body.slice(0,split),tail=body.slice(split+1);
  const road=roadPhrases.find(({phrase})=>tail===phrase||tail.startsWith(`${phrase}.`)||tail.startsWith(`${phrase} `));
  if(!road)return [];
  let status:string|undefined,extra:string|undefined;
  for(const id of Object.keys(GANGS) as GangId[]){
    const name=GANGS[id].name;
    if(prefix===`${name} are holding up caravans on the road`)status=`gang-${id}-start`;
    else if(prefix===`${name} have left the road`)status=`gang-${id}-end`;
    else if(prefix.startsWith(`${name} robbed a convoy carrying `)){
      const cargo=prefix.slice(`${name} robbed a convoy carrying `.length).replace(/ on the road$/,'');
      status=`gang-${id}-robbed`;extra=`loss-${({'Charge Packs':'ammunition','Ammo':'ammunition','Fuel Cells':'fuel','Rations':'food','Components':'spare parts','Medpacks':'medicine'} as Record<string,string>)[cargo]??cargo.toLowerCase()}`;
    }
  }
  if(prefix==='A patrol is securing the road')status='patrol-routine';
  else if(prefix==='A patrol drove off the gang and is securing the road')status='patrol-victory';
  else if(prefix==='The patrol has withdrawn from the road')status='patrol-end';
  if(!status)return [];
  const parts=[...header,road.key,status,...(extra?[extra]:[])];
  return parts.every(part=>RADIO_WAR_BANK[part]||RADIO_VOICE_BANK[part])?parts:[];
}
