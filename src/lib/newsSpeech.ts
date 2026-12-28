import type { RadioReport } from './types.ts';
import { NEWS_SPEECH_BANK } from './newsSpeechBank.ts';

export type NewsSpeech = { voice: 'male' | 'female'; parts: string[] };
const city = (id: string) => `city-${id}`;
const good = (id: string) => `good-${id}`;
export const SPEECH_GAP = .12;

// Never narrate guessed world state: use the original observation received by
// the player. Road intelligence remains a separately playable radio recording.
export function newsSpeech(report: RadioReport): NewsSpeech | undefined {
  let parts: string[];
  if (report.kind === 'market') {
    const condition = report.condition === 'scarce' ? 'scarce' : report.condition === 'abundant' ? 'abundant' : report.previous === 'scarce' ? 'recovered' : 'normal';
    parts = ['heard', city(report.cityId), good(report.good), condition];
  } else if (report.kind === 'caravan') {
    parts = ['caravan', good(report.good), 'from', city(report.from), 'to', city(report.to)];
  } else if (report.kind === 'drought' || report.kind === 'harvest' || report.kind === 'epidemic' || report.kind === 'fire' || report.kind === 'breakdown') {
    parts = ['heard', city(report.cityId)];
    if (report.kind === 'breakdown') parts.push(good(report.good));
    if (report.kind === 'fire' && report.change === 'started') report.goods.forEach((g,i)=>{if(i)parts.push('and');parts.push(good(g));});
    parts.push(`${report.kind}-${report.change}`);
    if (report.kind === 'epidemic' && report.change === 'started' && report.sourceCityId) parts.push('convoy-sick');
  } else return undefined;
  // Stable casting, independent from simulation randomness.
  const hash = [...report.id].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,report.day);
  const voice = hash&1 ? 'male' : 'female';
  return parts.every(part=>NEWS_SPEECH_BANK[voice][part]) ? {voice,parts} : undefined;
}

export function newsSpeechDuration(speech: NewsSpeech) {
  return speech.parts.reduce((total,part)=>total+NEWS_SPEECH_BANK[speech.voice][part][1]+SPEECH_GAP,0);
}
