// Road reports reuse recorded phrases. Capture reports play an entire
// faction-and-town sentence in one recording; the date is a separate header.
import { FACTION_NAMES, FACTION_RADIO_CALLSIGNS, FACTIONS } from './war.ts';
import { RADIO_WAR_BANK } from './radioWarBank.ts';
import { createWorldGraph } from './graph.ts';

const graph = createWorldGraph();
const names = new Map(graph.cities.map(city => [city.id, city.name]));
const roadPhrases = graph.roads.flatMap(({from,to}) => [
  `between ${names.get(from)} and ${names.get(to)}`,
  `between ${names.get(to)} and ${names.get(from)}`,
]).sort((a,b) => b.length - a.length);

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
  // An intercepted military bulletin uses its formation's established
  // call sign. Prefer a complete recording of the political name if one
  // exists; otherwise use the complete, corresponding radio call sign.
  for (const faction of FACTIONS) {
    const namesForFaction=[FACTION_NAMES[faction],FACTION_RADIO_CALLSIGNS[faction]];
    const captured=namesForFaction.map(name=>`The ${name} has taken `).find(prefix=>body.startsWith(prefix));
    if(!captured)continue;
    const city=body.slice(captured.length).replace(/\.$/,'');
    if (![...names.values()].includes(city)) return [];
    const official=`The ${FACTION_NAMES[faction]} has taken ${city}.`;
    const callsign=`The ${FACTION_RADIO_CALLSIGNS[faction]} has taken ${city}.`;
    const phrase=RADIO_WAR_BANK[official]?official:callsign;
    if(!RADIO_WAR_BANK[phrase])return [];
    return [...(date?['Report from Day',...radioDayWords(date)]:[]),phrase];
  }
  const split = body.indexOf(' between ');
  if (split < 0) return [];
  const prefix = body.slice(0, split);
  const tail = body.slice(split + 1);
  const road = roadPhrases.find(phrase => tail === phrase || tail.startsWith(`${phrase}.`) || tail.startsWith(`${phrase} `));
  if (!road) return [];
  const suffix = tail.slice(road.length).replace(/^\.\s*/, '').trim();
  return [...(date ? ['Report from Day', ...radioDayWords(date)] : []), prefix, road, ...(suffix ? [suffix] : [])];
}
