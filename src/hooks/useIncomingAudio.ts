import { speechAsset } from '../lib/speechAssets';
import { useCallback, useEffect, useRef } from 'react';
import { REGIONAL_CUE_SECONDS, type ScheduledNote } from '../lib/notebookTimeline';
import { NEWS_SPEECH_BANK, type NewsVoice } from '../lib/newsSpeechBank';
import { NEWS_REPLY_BANK } from '../lib/newsReplyBank';
import { RADIO_WAR_BANK } from '../lib/radioWarBank';
import { SPEECH_GAP, REPLY_GAP } from '../lib/newsSpeech';
import { dueReception } from '../lib/receptionAudio';
import { getAssetPath } from '../utils/assets';

let replyRequest: Promise<ArrayBuffer> | undefined;
function replies() {
  return replyRequest ??= fetch(speechAsset(getAssetPath('notebook/news-replies-v4.mp3'))).then(r=>{
    if(!r.ok)throw Error('News reply bank unavailable');
    return r.arrayBuffer();
  }).catch(error=>{replyRequest=undefined;throw error;});
}

let regionalRequest: Promise<ArrayBuffer> | undefined;
function regionalRecording() {
  return regionalRequest ??= fetch(speechAsset(getAssetPath('notebook/radio-war-v4.mp3'))).then(r=>{
    if(!r.ok)throw Error('Regional radio bank unavailable');
    return r.arrayBuffer();
  }).catch(error=>{regionalRequest=undefined;throw error;});
}
const takes = new Map<NewsVoice, Promise<ArrayBuffer>>();
function recording(voice: NewsVoice) {
  let take = takes.get(voice);
  if (!take) {
    take = fetch(speechAsset(getAssetPath(`notebook/news-v4-${voice}.mp3`))).then(r=>{
      if(!r.ok)throw new Error('News speech unavailable');
      return r.arrayBuffer();
    }).catch(error=>{takes.delete(voice);throw error;});
    takes.set(voice,take);
  }
  return take;
}

export function useIncomingAudio(timeline: readonly ScheduledNote[], now: number, enabled: boolean,
  speechActive: boolean, cueActive: boolean, radioCue: () => void) {
  const seen = useRef(new Set<string>());
  const context = useRef<AudioContext | null>(null);
  const buffers = useRef(new Map<NewsVoice,AudioBuffer>());
  const replyBuffer = useRef<AudioBuffer|null>(null);
  const regionalBuffer = useRef<AudioBuffer|null>(null);
  const sources = useRef(new Set<AudioBufferSourceNode>());
  const latest = useRef({timeline,now});
  latest.current = {timeline,now};
  const preload = useRef<() => void>(()=>{});
  const stop = useCallback(() => {
    for (const source of sources.current) { try { source.stop(); } catch { /* already ended */ } }
    sources.current.clear();
  },[]);
  useEffect(() => {
    if (!enabled || typeof AudioContext==='undefined') { stop(); return; }
    let cancelled=false, replyPending=false, regionalPending=false;
    const decoded = buffers.current;
    const pending = new Set<NewsVoice>();
    const loadUpcoming = () => {
      if(cancelled || document.hidden || !context.current) return;
      const ctx = context.current;
      if(!regionalBuffer.current&&!regionalPending&&latest.current.timeline.some(n=>n.kind==='text'&&n.regional?.recording&&n.speechAt!==undefined&&Number.isFinite(n.speechAt))) {
        regionalPending=true;
        void regionalRecording().then(data=>ctx.decodeAudioData(data.slice(0))).then(buffer=>{
          if(!cancelled)regionalBuffer.current=buffer;
        }).catch(()=>{}).finally(()=>{regionalPending=false;});
      }
      if(!replyBuffer.current&&!replyPending) {
        replyPending=true;
        void replies().then(data=>ctx.decodeAudioData(data.slice(0))).then(buffer=>{
          if(!cancelled)replyBuffer.current=buffer;
        }).catch(()=>{}).finally(()=>{replyPending=false;});
      }
      // Banks are much larger now. Decode only voices on the approaching
      // reception schedule and release decoded banks that are no longer due.
      const clock=latest.current;
      const wanted = new Set(clock.timeline.flatMap(item =>
        item.speechAt!==undefined && item.speechAt >= clock.now-1500 &&
        item.speechAt <= clock.now+25_000 && item.kind==='text' && item.speech
          ? [item.speech.voice] : []));
      for(const voice of decoded.keys()) if(!wanted.has(voice)) decoded.delete(voice);
      for(const voice of wanted) {
          if(decoded.has(voice)||pending.has(voice)) continue;
          pending.add(voice);
          void recording(voice).then(data=>ctx.decodeAudioData(data.slice(0))).then(buffer=>{
            if(!cancelled) decoded.set(voice,buffer);
          }).catch(()=>{}).finally(()=>pending.delete(voice));
      }
    };
    preload.current=loadUpcoming;
    const prepare = () => {
      if (cancelled || document.hidden) return;
      try {
        if (!context.current) {
          // Speech banks are mono 24 kHz. Avoid doubling decoded RAM on a
          // 48 kHz output device; decoding works in the browser's default
          // context as a fallback where an explicit rate is unsupported.
          try { context.current = new AudioContext({sampleRate:24000}); }
          catch { context.current = new AudioContext(); }
        }
        loadUpcoming();
        void context.current.resume().catch(()=>{});
      } catch { /* Notebook timing never depends on audio availability. */ }
    };
    const visibility=()=>{if(document.hidden) stop(); else prepare();};
    prepare();
    document.addEventListener('click',prepare,true);
    document.addEventListener('keydown',prepare,true);
    document.addEventListener('visibilitychange',visibility);
    return ()=> {
      cancelled=true; preload.current=()=>{}; stop();
      document.removeEventListener('click',prepare,true);
      document.removeEventListener('keydown',prepare,true);
      document.removeEventListener('visibilitychange',visibility);
      void context.current?.close().catch(()=>{});
      context.current=null; decoded.clear(); replyBuffer.current=null; regionalBuffer.current=null;
    };
  },[enabled,stop]);
  useEffect(()=>{if(!speechActive)stop();},[speechActive,stop]);
  useEffect(()=>{if(enabled)preload.current();},[timeline,now,enabled]);

  useEffect(()=>{
    // Mark past/inaudible events too, so they cannot play later upon unmute,
    // closing a radio recording or returning to today's page.
    for(const item of dueReception(timeline,now,seen.current)) {
      if(!enabled || document.hidden)continue;
      if(item.kind==='radio') { if(cueActive)radioCue(); continue; }
      if(item.kind==='text'&&item.regional) {
        if(cueActive)radioCue();
        const ctx=context.current, buffer=regionalBuffer.current, key=item.regional.recording;
        const range=key&&RADIO_WAR_BANK[key];
        if(speechActive&&range&&ctx?.state==='running'&&buffer) {
          const source=ctx.createBufferSource(), gain=ctx.createGain(), high=ctx.createBiquadFilter(), low=ctx.createBiquadFilter();
          source.buffer=buffer;gain.gain.value=.94;high.type='highpass';high.frequency.value=250;low.type='lowpass';low.frequency.value=3650;
          source.connect(high).connect(low).connect(gain).connect(ctx.destination);
          sources.current.add(source);
          source.onended=()=>{sources.current.delete(source);source.disconnect();high.disconnect();low.disconnect();gain.disconnect();};
          source.start(ctx.currentTime+(cueActive?REGIONAL_CUE_SECONDS:.05),range[0],range[1]);
        }
        continue;
      }
      if(!speechActive||item.kind!=='text'||!item.speech)continue;
      const ctx=context.current, buffer=buffers.current.get(item.speech.voice);
      if(!ctx || ctx.state!=='running'||!buffer)continue;
      let at=ctx.currentTime+.025;
      const playSlice=(recording:AudioBuffer, [offset,duration]:readonly [number,number])=>{
        const source=ctx.createBufferSource(), gain=ctx.createGain();
        source.buffer=recording; gain.gain.value=.87;
        source.connect(gain).connect(ctx.destination);
        sources.current.add(source);
        source.onended=()=>{sources.current.delete(source);source.disconnect();gain.disconnect();};
        source.start(at,offset,duration);
        at+=duration+SPEECH_GAP;
      };
      for(const part of item.speech.parts)playSlice(buffer,NEWS_SPEECH_BANK[item.speech.voice][part]);
      // One natural conversational pause; no replay or catch-up later if
      // the reply download is unavailable on this visit.
      if(item.speech.reply&&replyBuffer.current){
        at+=REPLY_GAP-SPEECH_GAP;
        playSlice(replyBuffer.current,NEWS_REPLY_BANK[item.speech.reply.voice][item.speech.reply.part]);
      }
    }
  },[timeline,now,enabled,speechActive,cueActive,radioCue,stop]);
}
