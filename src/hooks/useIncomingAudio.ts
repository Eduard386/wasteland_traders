import { useEffect, useRef } from 'react';
import type { ScheduledNote } from '../lib/notebookTimeline';
import { NEWS_SPEECH_BANK } from '../lib/newsSpeechBank';
import { SPEECH_GAP } from '../lib/newsSpeech';
import { getAssetPath } from '../utils/assets';

const takes = new Map<string, Promise<ArrayBuffer>>();
function recording(voice: string) {
  let take = takes.get(voice);
  if (!take) {
    take = fetch(getAssetPath(`notebook/news-${voice}.mp3`)).then(r=>{
      if(!r.ok)throw new Error('News speech unavailable');
      return r.arrayBuffer();
    }).catch(error=>{takes.delete(voice);throw error;});
    takes.set(voice,take);
  }
  return take;
}

// Old pages, background tabs and muted reception never replay spoken news.
// The handwritten clock is still authoritative when playback is unavailable.
export function useIncomingAudio(timeline: readonly ScheduledNote[], now: number, active: boolean, radioCue: () => void) {
  const seen = useRef(new Set<string>());
  const context = useRef<AudioContext | null>(null);
  const buffers = useRef(new Map<string,AudioBuffer>());
  const sources = useRef<AudioBufferSourceNode[]>([]);
  const stop = () => {
    for (const source of sources.current) { try { source.stop(); } catch { /* already ended */ } }
    sources.current=[];
  };
  useEffect(() => {
    if (!active || typeof AudioContext==='undefined') { stop(); return; }
    let cancelled=false;
    const decoded = buffers.current;
    const prepare = () => {
      if (cancelled || document.hidden) return;
      if (!context.current) {
        try {
          const ctx = new AudioContext();
          context.current = ctx;
          for(const voice of ['male','female']) void recording(voice).then(data=>ctx.decodeAudioData(data.slice(0))).then(buffer=>{
            if(!cancelled) decoded.set(voice,buffer);
          }).catch(()=>{});
        } catch { return; }
      }
      void context.current.resume().catch(()=>{});
    };
    const visibility=()=>{if(document.hidden) stop();};
    prepare();
    document.addEventListener('click',prepare,true);
    document.addEventListener('keydown',prepare,true);
    document.addEventListener('visibilitychange',visibility);
    return ()=> {
      cancelled=true; stop();
      document.removeEventListener('click',prepare,true);
      document.removeEventListener('keydown',prepare,true);
      document.removeEventListener('visibilitychange',visibility);
      void context.current?.close().catch(()=>{});
      context.current=null; decoded.clear();
    };
  },[active]);

  useEffect(()=>{
    if(!active || document.hidden) return;
    for(const item of timeline) {
      const when = item.kind==='radio' ? item.startsAt : item.speechAt;
      if(when===undefined || !Number.isFinite(when) || when>now || seen.current.has(item.key))continue;
      seen.current.add(item.key);
      // A revisit or a reload should not speak an old item.
      if(now-when>650)continue;
      if(item.kind==='radio') { radioCue(); continue; }
      if(item.kind!=='text'||!item.speech)continue;
      const ctx=context.current, buffer=buffers.current.get(item.speech.voice);
      if(!ctx || ctx.state!=='running'||!buffer)continue;
      stop();
      let at=ctx.currentTime+.025;
      for(const part of item.speech.parts) {
        const [offset,duration]=NEWS_SPEECH_BANK[item.speech.voice][part];
        const source=ctx.createBufferSource(), gain=ctx.createGain();
        source.buffer=buffer; gain.gain.value=.8;
        source.connect(gain).connect(ctx.destination);
        source.start(at,offset,duration);
        sources.current.push(source);
        at+=duration+SPEECH_GAP;
      }
    }
  },[timeline,now,active,radioCue]);
}
