import { useCallback, useEffect, useRef, useState } from 'react';
import { radioVoiceParts } from '../lib/radioVoice';
import { RADIO_VOICE_BANK } from '../lib/radioVoiceBank';

export interface RadioPlayback {
  available: boolean;
  canPlay: boolean;
  active: string | null;
  failed: string | null;
  toggle: (key: string, text: string) => void;
}

let bank: Promise<ArrayBuffer> | undefined;
function loadBank() {
  bank ??= fetch(`${import.meta.env.BASE_URL}assets/notebook/radio-voice.mp3`)
    .then(response => {
      if (!response.ok) throw new Error('Radio voice asset unavailable');
      return response.arrayBuffer();
    }).catch(error => {
      bank = undefined;
      throw error;
    });
  return bank;
}

// Band-limited, irregular interference plays continuously beneath the voice.
function radioStatic(context: AudioContext, starts: number, ends: number) {
  const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / context.sampleRate;
    const crackle = Math.sin(t * 27) > .94 || Math.sin(t * 43) > .98;
    data[i] = (Math.random() * 2 - 1) * (crackle ? .7 : .12);
  }
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1900;
  filter.Q.value = .8;
  const gain = context.createGain();
  gain.gain.value = .18;
  noise.connect(filter).connect(gain).connect(context.destination);
  noise.start(starts - .06);
  noise.stop(ends);
}

export function useRadioPlayback(enabled: boolean, page: number, blocked: boolean): RadioPlayback {
  const available = enabled && typeof AudioContext !== 'undefined';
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
    const clips = parts.map(part => RADIO_VOICE_BANK[part]);
    if (!clips.length || clips.some(clip => !clip)) { setFailed(key); return; }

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
        const bytes = await loadBank();
        if (current.current !== session) return;
        const audio = await context.decodeAudioData(bytes.slice(0));
        if (current.current !== session) return;
        clearTimeout(timeout);
        let when = context.currentTime + .12;
        const starts = when;
        let last: AudioBufferSourceNode | undefined;
        for (const [offset, duration] of clips) {
          const source = context.createBufferSource();
          source.buffer = audio;
          source.connect(context.destination);
          source.start(when, offset, duration);
          when += duration + .045;
          last = source;
        }
        radioStatic(context, starts, when);
        if (last) last.onended = () => finish();
        timeout = setTimeout(() => finish(true), (when - context.currentTime + 2) * 1000);
      } catch { finish(true); }
    })();
  }, [canPlay, stop]);

  return { available, canPlay, active, failed, toggle };
}
