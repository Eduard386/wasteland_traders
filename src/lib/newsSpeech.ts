import type { RadioReport } from './types.ts';
import { NEWS_SPEECH_BANK, NEWS_VOICES, type NewsVoice } from './newsSpeechBank.ts';

import { NEWS_REPLY_BANK } from './newsReplyBank.ts';

export type NewsSpeech = { voice: NewsVoice; parts: string[]; reply?: {voice: NewsVoice; part: string} };
// Each indexed clip is a complete sentence, never an isolated word or a
// clause that needs to be stitched into another person's inflection.
export const SPEECH_GAP = .18;
export const REPLY_GAP = .38;

type ReplyMood = 'neutral' | 'bad' | 'good';
function replyMood(report: RadioReport): ReplyMood {
  if(report.kind==='market') {
    if(report.condition==='scarce') return 'bad';
    if(report.condition==='abundant' || report.previous==='scarce') return 'good';
  } else if(report.kind==='harvest') {
    return report.change==='started'?'good':'neutral';
  } else if(report.kind==='drought'||report.kind==='epidemic'||report.kind==='fire'||report.kind==='breakdown') {
    return report.change==='started'?'bad':'good';
  }
  return 'neutral';
}

function response(report:RadioReport, voice:NewsVoice, castIndex:number) {
  // A stable independent draw keeps rendered schedules consistent without
  // consuming the world RNG. The listener is always a different character.
  let hash=2166136261;
  for(const ch of `${String(report.id)}|${castIndex}`)hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  const candidates=NEWS_VOICES.filter(v=>v!==voice && Object.keys(NEWS_REPLY_BANK[v]).some(p=>p.startsWith(`${replyMood(report)}-`)));
  if(!candidates.length)return undefined;
  const listener=candidates[(hash>>>0)%candidates.length];
  const options=Object.keys(NEWS_REPLY_BANK[listener]).filter(p=>p.startsWith(`${replyMood(report)}-`));
  return {voice:listener,part:options[((hash>>>8)>>>0)%options.length]};
}

export function newsSpeech(report: RadioReport, castIndex = report.day): NewsSpeech | undefined {
  if('good' in report&&['water','food','ammo'].includes(report.good)||report.kind==='fire'&&report.goods.some(g=>['water','food','ammo'].includes(g)))return undefined;
  let parts: string[];
  if (report.kind === 'market') {
    const condition = report.condition === 'scarce' ? 'scarce' : report.condition === 'abundant' ? 'abundant' : report.previous === 'scarce' ? 'recovered' : 'normal';
    parts = [`city-${report.cityId}`, `${condition}-${report.good}`];
  } else if (report.kind === 'caravan') {
    // Three complete statements from the same actor: origin, destination,
    // cargo. Never insert an isolated place-name or change speaker mid-sentence.
    parts = [`origin-${report.from}`, `destination-${report.to}`, `cargo-${report.good}`];
  } else if (report.kind === 'drought' || report.kind === 'harvest' || report.kind === 'epidemic' || report.kind === 'fire' || report.kind === 'breakdown') {
    parts = [`city-${report.cityId}`];
    parts.push(`${report.kind}-${report.change}${report.kind === 'breakdown' ? `-${report.good}` : ''}`);
    if (report.kind === 'fire' && report.change === 'started') report.goods.forEach(g=>parts.push(`fire-good-${g}`));
    if (report.kind === 'epidemic' && report.change === 'started' && report.sourceCityId) parts.push('convoy-sick');
  } else return undefined;
  // Rotate the cast in receipt order, rather than hashing the low bit of
  // similar report IDs. All the sentences in a report use ONE voice.
  const eligible=NEWS_VOICES.filter(voice=>parts.every(part=>NEWS_SPEECH_BANK[voice][part]));
  for(let i=0;i<eligible.length;i++){
    const voice=eligible[((castIndex+i)%eligible.length+eligible.length)%eligible.length];
    // Caravan sightings finish after the cargo sentence: no conversational filler.
    if(report.kind==='caravan')return {voice,parts};
    const reply=response(report,voice,castIndex);
    if(reply)return {voice,parts,reply};
  }
  return undefined;
}

export function newsSpeechDuration(speech: NewsSpeech) {
  const lead=speech.parts.reduce((total,part)=>total+NEWS_SPEECH_BANK[speech.voice][part][1],0)+SPEECH_GAP*Math.max(0,speech.parts.length-1);
  return speech.reply?lead+REPLY_GAP+NEWS_REPLY_BANK[speech.reply.voice][speech.reply.part][1]:lead;
}
