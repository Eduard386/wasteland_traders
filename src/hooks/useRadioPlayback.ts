import { speechAsset } from '../lib/speechAssets';
import { useCallback, useEffect, useRef, useState } from 'react';
import { radioVoiceParts } from '../lib/radioVoice';
import { RADIO_CARGO_BANK } from '../lib/radioCargoBank';
import { RADIO_WAR_BANK } from '../lib/radioWarBank';
import { RADIO_VOICE_BANK } from '../lib/radioVoiceBank';
import { RADIO_REGIONAL_BANK } from '../lib/radioRegionalBank';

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
    recording = fetch(speechAsset(`${import.meta.env.BASE_URL}assets/notebook/${name}`))
      .then(response => {
        if (!response.ok) throw new Error('Radio audio unavailable');
        return response.arrayBuffer();
      }).catch(error => { assets.delete(name); throw error; });
    assets.set(name, recording);
  }
  return recording;
}

// The recorded receiver noise has a real opening squelch, steady interference
// and closure. Loop only the quiet center, never the opening/closing clicks.
function radioStatic(context: AudioContext, buffer: AudioBuffer, starts: number, ends: number) {
  const slice = (when: number, offset: number, duration: number, volume: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    source.start(when, offset, duration);
    return source;
  };
  slice(starts, 0, .52, .7);
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  noise.loopStart = .55;
  noise.loopEnd = 9.0;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, starts+.35);
  gain.gain.linearRampToValueAtTime(10, starts+.52);
  gain.gain.setValueAtTime(10, Math.max(starts+.52, ends-.08));
  gain.gain.linearRampToValueAtTime(0, ends);
  noise.connect(gain).connect(context.destination);
  noise.start(starts+.35, .55);
  noise.stop(ends);
  return slice(ends, 9.05, buffer.duration-9.05, .7);
}

function voiceChannel(context: AudioContext) {
  const high = context.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 320;
  const low = context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3100;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -23;
  compressor.ratio.value = 3;
  compressor.attack.value = .004;
  compressor.release.value = .08;
  high.connect(low).connect(compressor).connect(context.destination);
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
    if (current.current?.key === key) { stop(); return; }
    stop();
    setFailed(null);
    const parts = radioVoiceParts(text);
    const clips = parts.map(part => RADIO_CARGO_BANK[part]
      ? {clip:RADIO_CARGO_BANK[part],bank:'radio-cargo-v2.mp3'}
      : RADIO_VOICE_BANK[part]
      ? {clip:RADIO_VOICE_BANK[part],bank:'radio-voice-neural-v2.mp3'}
      : RADIO_WAR_BANK[part]
        ? {clip:RADIO_WAR_BANK[part],bank:'radio-war-v4.mp3'}
        : {clip:RADIO_REGIONAL_BANK[part],bank:'radio-regional-sectors.mp3'});
    if (!clips.length || clips.some(c => !c.clip)) { setFailed(key); return; }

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
        const banks=[...new Set(clips.map(clip=>clip.bank))];
        const [staticBytes,...recordings]=await Promise.all([loadRecording('radio-static.mp3'),...banks.map(loadRecording)]);
        if (current.current !== session) return;
        const [staticAudio,...decoded]=await Promise.all([staticBytes,...recordings].map(bytes=>context.decodeAudioData(bytes.slice(0))));
        const audio=new Map(banks.map((bank,index)=>[bank,decoded[index]]));
        if (current.current !== session) return;
        clearTimeout(timeout);
        const starts = context.currentTime + .06;
        let when = starts + .42;
        const channel = voiceChannel(context);
        for (const {clip:[offset,duration],bank} of clips) {
          const source = context.createBufferSource();
          source.buffer = audio.get(bank)!;
          source.connect(channel);
          const rate=1; // All speech is mastered at natural pace.
          source.playbackRate.value=rate;
          source.start(when, offset, duration);
          when += duration + (bank==='radio-voice-neural-v2.mp3' ? .035 : .20);
        }
        const closing = radioStatic(context, staticAudio, starts, when);
        closing.onended = () => finish();
        timeout = setTimeout(() => finish(true), (when - context.currentTime + 2) * 1000);
      } catch { finish(true); }
    })();
  }, [canPlay, stop]);

  return { available, canPlay, active, failed, toggle };
}
