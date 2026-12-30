// The clock controls presentation only, never day progression or world RNG.
import type { NotebookItem } from './notebook.ts';
import { newsSpeechDuration } from './newsSpeech.ts';
import { RADIO_WAR_BANK } from './radioWarBank.ts';

export const NEWS_INTERVAL_MS = 10_000;
export const LETTER_MS = 36;
export const REGIONAL_CUE_SECONDS=2.35;
export const PAYMENT_RECEIVED = 'Payment received.';
const pauseAfter = (char: string) => /[.!?]/.test(char) ? 280 : /[,;:—]/.test(char) ? 150 : 0;

export type ScheduledNote = NotebookItem & {
  startsAt: number;
  endsAt: number;
  lettersAt: number[];
  speechAt?: number;
  speechEndsAt?:number;
}

// Use one handwriting clock for ordinary notes and immediate annotations.
export function scheduleNotebookNote(item: NotebookItem, startsAt: number): ScheduledNote {
  const lettersAt: number[] = [];
  let cursor = startsAt;
  if (item.kind !== 'radio') {
    for (const char of item.text) {
      lettersAt.push(cursor);
      cursor += LETTER_MS + pauseAfter(char);
    }
  }
  return { ...item, startsAt, endsAt: cursor, lettersAt };
}

export function notebookTimeline(items: readonly NotebookItem[], receivedAt: number): ScheduledNote[] {
  let startsAt = receivedAt + NEWS_INTERVAL_MS;
  return items.map(item => {
    // Previously accepted contracts do not consume time or pencil strokes.
    if(item.prewritten)return {...item,startsAt:-Infinity,endsAt:-Infinity,lettersAt:[]};
    if(item.kind==='text'&&item.regional){
      const duration=item.regional.recording?RADIO_WAR_BANK[item.regional.recording]?.[1]??0:0;
      const speechEndsAt=startsAt+Math.round((duration?duration+REGIONAL_CUE_SECONDS:0)*1000);
      const scheduled={...scheduleNotebookNote(item,startsAt),speechAt:startsAt,speechEndsAt};
      startsAt=Math.max(startsAt+NEWS_INTERVAL_MS,scheduled.endsAt,speechEndsAt+1000);
      return scheduled;
    }
    const speech = item.kind==='text' ? item.speech : undefined;
    const writingAt = speech ? startsAt + Math.round(newsSpeechDuration(speech)*1000) + 2000 : startsAt;
    const scheduled = {...scheduleNotebookNote(item, writingAt), ...(speech ? {speechAt:startsAt,speechEndsAt:writingAt-2000} : {})};
    startsAt = Math.max(writingAt + NEWS_INTERVAL_MS, scheduled.endsAt);
    return scheduled;
  });
}

export function revealedNotes(timeline: readonly ScheduledNote[], now: number): NotebookItem[] {
  const visible: NotebookItem[] = [];
  for (const note of timeline) {
    if (now < note.startsAt) break;
    const count = note.kind !== 'radio' && now < note.endsAt
      ? note.lettersAt.filter(time => time <= now).length
      : Array.from(note.text).length;
    const text=Array.from(note.text).slice(0,count).join('');
    visible.push(note.kind==='delivery'?{key:note.key,kind:note.kind,text,delivery:note.delivery,...(note.prewritten?{prewritten:true as const}:{}),...(note.carried?{carried:true as const}:{})}:{key:note.key,kind:note.kind,text,...(note.regional?{regional:note.regional}:{})});
  }
  return visible;
}

// Graphite is audible only during actual letter strokes, not punctuation
// pauses, empty intervals, radio messages or already completed pages.
export function isNotebookWriting(timeline: readonly ScheduledNote[], now: number): boolean {
  return timeline.some(note => note.kind !== 'radio' && now >= note.startsAt && now < note.endsAt &&
    note.lettersAt.some(time => now >= time && now < time + LETTER_MS));
}

// Keep one timestamp per retained day, including today's empty page. Earlier
// pages keep their original wall-clock schedule across navigation and reload.
export function markNotebookArrival(previous: Record<number, number>, day: number, retainedDays: readonly number[], now: number): Record<number, number> {
  const retained = new Set([...retainedDays, day]);
  const result = Object.fromEntries(Object.entries(previous).filter(([key]) => retained.has(Number(key))));
  result[day] = now;
  return result;
}
