// Road reports reuse recorded phrases. Capture reports play an entire
// faction-and-town sentence in one recording; the date is a separate header.
import { FACTION_NAMES, FACTIONS } from './war.ts';
import { RADIO_VOICE_BANK } from './radioVoiceBank.ts';
import { RADIO_WAR_BANK } from './radioWarBank.ts';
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
  const split=body.indexOf(' between ');
  if(split<0)return [];
  const prefix=body.slice(0,split),tail=body.slice(split+1);
  const road=roadPhrases.find(({phrase})=>tail===phrase||tail.startsWith(`${phrase}.`)||tail.startsWith(`${phrase} `));
  if(!road)return [];
  const suffix=tail.slice(road.phrase.length).replace(/^\.\s*/,'').trim();
  let status:string|undefined;
  if(prefix==='Travellers spotted an armed gang on the road')status='gang-start';
  else if(prefix==='Road watch reports that the raider gang on the road'&&suffix==='has dispersed.')status='gang-end';
  else if(prefix==='A patrol is securing the road')status='patrol-routine';
  else if(prefix==='A patrol defeated the raider gang and is securing the road')status='patrol-victory';
  else if(prefix==='The patrol has withdrawn from the road')status='patrol-end';
  else if(prefix==='A roadblock has closed the road')status='blockade';
  else if(prefix==='Flood damage has blocked the road')status='washout';
  else if(prefix==='Found flood damage blocking the road')status='inspect-blocked';
  else if(prefix==='The road'&&suffix==='has reopened.')status='open';
  else if(prefix==='Found the road'&&suffix==='open again.')status='inspect-open';
  else {
    const cargo=prefix.match(/^A convoy carrying (Water|Food|Fuel|Ammo|Spare Parts|Medicine) was attacked on the road$/)?.[1];
    if(cargo)status=`loss-${cargo==='Ammo'?'ammunition':cargo.toLowerCase()}`;
  }
  if(!status)return [];
  const parts=[...(date?['Report from Day',...radioDayWords(date)]:[]),road.key,status];
  return parts.every(part=>RADIO_WAR_BANK[part]||RADIO_VOICE_BANK[part])?parts:[];
}
