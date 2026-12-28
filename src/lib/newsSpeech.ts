import type { RadioReport } from './types.ts';
import { NEWS_SPEECH_BANK, NEWS_VOICES, type NewsVoice } from './newsSpeechBank.ts';

export type NewsSpeech = { voice: NewsVoice; parts: string[] };
// Each indexed clip is a complete sentence, never an isolated word or a
// clause that needs to be stitched into another person's inflection.
export const SPEECH_GAP = .27;

export function newsSpeech(report: RadioReport, castIndex = report.day): NewsSpeech | undefined {
  let parts: string[];
  if (report.kind === 'market') {
    const condition = report.condition === 'scarce' ? 'scarce' : report.condition === 'abundant' ? 'abundant' : report.previous === 'scarce' ? 'recovered' : 'normal';
    parts = [`city-${report.cityId}`, `${condition}-${report.good}`];
  } else if (report.kind === 'caravan') {
    parts = [`from-${report.from}`, `to-${report.to}`, `cargo-${report.good}`];
  } else if (report.kind === 'drought' || report.kind === 'harvest' || report.kind === 'epidemic' || report.kind === 'fire' || report.kind === 'breakdown') {
    parts = [`city-${report.cityId}`];
    parts.push(`${report.kind}-${report.change}${report.kind === 'breakdown' ? `-${report.good}` : ''}`);
    if (report.kind === 'fire' && report.change === 'started') report.goods.forEach(g=>parts.push(`fire-good-${g}`));
    if (report.kind === 'epidemic' && report.change === 'started' && report.sourceCityId) parts.push('convoy-sick');
  } else return undefined;
  // Rotate the cast in receipt order, rather than hashing the low bit of
  // similar report IDs. All the sentences in a report use ONE voice.
  for (let i=0; i<NEWS_VOICES.length; i++) {
    const voice = NEWS_VOICES[((castIndex+i)%NEWS_VOICES.length+NEWS_VOICES.length)%NEWS_VOICES.length];
    if(parts.every(part=>NEWS_SPEECH_BANK[voice][part])) return {voice,parts};
  }
  return undefined;
}

export function newsSpeechDuration(speech: NewsSpeech) {
  return speech.parts.reduce((total,part)=>total+NEWS_SPEECH_BANK[speech.voice][part][1],0)+
    SPEECH_GAP*Math.max(0,speech.parts.length-1);
}
