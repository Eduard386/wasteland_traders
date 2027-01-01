import {NEWS_CLIPS} from '../lib/newsSpeechBank';
import { speechAsset } from '../lib/speechAssets';
import { useCallback, useEffect, useRef, useState } from 'react';
import { radioClip, radioVoiceParts } from '../lib/radioVoice';

export interface RadioPlayback {
  available: boolean;
  canPlay: boolean;
  active: string | null;
  failed: string | null;
  toggle: (key: string, text: string) => void;
}

const assets = new Map<string, Promise<ArrayBuffer>>();
function loadRecording(name: string) {
  let recording = assets.get(name);
  if (!recording) {
    recording = fetch(speechAsset(`${import.meta.env.BASE_URL}${name.includes('/')||name==='flight17.mp3'?name:`assets/notebook/${name}`}`))
      .then(response => {
        if (!response.ok) throw new Error('Radio audio unavailable');
        return response.arrayBuffer();
      }).catch(error => { assets.delete(name); throw error; });
    assets.set(name, recording);
  }
  return recording;
}

// The receiver stem is independently mastered: .64s opening, nine seconds
// of steady interference and a two-second closing burst. Keep it audible
// beneath the words and their pauses, not just at the two ends.
function radioStatic(context: AudioContext, buffer: AudioBuffer, starts: number, ends: number, output: AudioNode) {
  const slice = (when: number, offset: number, duration: number, volume: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(output);
    source.start(when, offset, duration);
    return source;
  };
  slice(starts, 0, .64, 1);
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  noise.loopStart = .76;
  noise.loopEnd = 9.76;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, starts+.43);
  gain.gain.linearRampToValueAtTime(.85, starts+.63);
  gain.gain.setValueAtTime(.85, Math.max(starts+.63, ends-.08));
  gain.gain.linearRampToValueAtTime(0, ends);
  noise.connect(gain).connect(output);
  noise.start(starts+.43, .76);
  noise.stop(ends);
  return slice(ends, 9.88, Math.min(2,buffer.duration-9.88), 1.3);
}

function voiceChannel(context: AudioContext,output:AudioNode) {
  const high = context.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 260;
  const low = context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3800;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.ratio.value = 2.5;
  compressor.attack.value = .004;
  compressor.release.value = .08;
  high.connect(low).connect(compressor).connect(output);
  return high;
}

export function useRadioPlayback(page: number, blocked: boolean): RadioPlayback {
  const available = typeof AudioContext !== 'undefined';
  const canPlay = available && !blocked;
  const [active, setActive] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const current = useRef<{ key: string; dispose: () => void } | null>(null);

  const stop = useCallback(() => {
    const previous = current.current;
    current.current = null;
    if (previous) previous.dispose();
    setActive(null);
  }, []);

  useEffect(() => {
    stop();
    return stop;
  }, [canPlay, page, stop]);

  const toggle = useCallback((key: string, text: string) => {
    if (!canPlay) return;
    // A second press always restarts from the opening squelch.
    stop();
    setFailed(null);
    const direct=/^(flight17|pad\/\d+)$/.test(text);
    const convoy=text.startsWith('convoy/');
    const parts = direct?[]:convoy?text.split('/').slice(1):radioVoiceParts(text);
    const lookup=convoy?(k:string)=>NEWS_CLIPS[k]:radioClip;
    if(!direct&&(!parts.length||parts.some(part=>!lookup(part)))){setFailed(key);return;}
    const clips=parts.map(part=>{
      const [asset,offset,duration]=lookup(part);
      return {clip:[offset,duration] as const,bank:asset.replace('notebook/','')};
    });

    let context: AudioContext;
    try { context = new AudioContext(); }
    catch { setFailed(key); return; }
    let timeout: ReturnType<typeof setTimeout>;
    const session = { key, dispose: () => {
      clearTimeout(timeout);
      void context.close().catch(() => {});
    } };
    const finish = (error = false) => {
      if (current.current !== session) return;
      if (error) setFailed(key);
      stop();
    };
    current.current = session;
    setActive(key);
    timeout = setTimeout(() => finish(true), 12_000);
    // Resume during the actual user gesture, not after the network request.
    void (async () => {
      try {
        await context.resume();
        if(direct){
          const bytes=await loadRecording(`${text}.mp3`);
          const buffer=await context.decodeAudioData(bytes.slice(0));
          if(current.current!==session)return;
          const source=context.createBufferSource();
          source.buffer=buffer;
          source.connect(context.destination);
          source.onended=()=>finish();
          source.start();
          return;
        }
        const banks=[...new Set(clips.map(clip=>clip.bank))];
        const [staticBytes,...recordings]=await Promise.all([loadRecording('v4-radio-receiver.mp3'),...banks.map(loadRecording)]);
        if (current.current !== session) return;
        const [staticAudio,...decoded]=await Promise.all([staticBytes,...recordings].map(bytes=>context.decodeAudioData(bytes.slice(0))));
        const audio=new Map(banks.map((bank,index)=>[bank,decoded[index]]));
        if (current.current !== session) return;
        clearTimeout(timeout);
        const starts = context.currentTime + .06;
        let when = starts + .66;
        const mix=context.createDynamicsCompressor();
        mix.threshold.value=-5;mix.knee.value=0;mix.ratio.value=12;mix.attack.value=.003;mix.release.value=.09;
        mix.connect(context.destination);
        const channel = voiceChannel(context,mix);
        for (const {clip:[offset,duration],bank} of clips) {
          const source = context.createBufferSource();
          source.buffer = audio.get(bank)!;
          source.connect(channel);
          const rate=1; // All speech is mastered at natural pace.
          source.playbackRate.value=rate;
          source.start(when, offset, duration);
          when += duration + .14;
        }
        const closing = radioStatic(context, staticAudio, starts, when,mix);
        closing.onended = () => finish();
        timeout = setTimeout(() => finish(true), (when - context.currentTime + 3) * 1000);
      } catch { finish(true); }
    })();
  }, [canPlay, stop]);

  return { available, canPlay, active, failed, toggle };
}
