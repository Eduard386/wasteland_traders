import { useCallback, useEffect, useRef, useState } from 'react';

export interface RadioPlayback {
  available: boolean;
  canPlay: boolean;
  active: string | null;
  failed: string | null;
  toggle: (key: string, text: string) => void;
}

// Quiet band-limited radio noise, with irregular little bursts of interference.
// Separate from speech so it works with the system's English synthesizer.
function radioStatic(): () => void {
  if (typeof AudioContext === 'undefined') return () => {};
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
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
    gain.gain.value = .13;
    noise.connect(filter).connect(gain).connect(context.destination);
    noise.start();
    void context.resume().catch(() => {});
    const audio = context;
    return () => {
      try { noise.stop(); } catch { /* already stopped */ }
      void audio.close().catch(() => {});
    };
  } catch {
    if (context) void context.close().catch(() => {});
    return () => {};
  }
}

export function useRadioPlayback(enabled: boolean, page: number, blocked: boolean): RadioPlayback {
  const available = enabled && typeof window !== 'undefined' &&
    'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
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

  // No overlapping radio messages, or playback carrying into a different page,
  // travel/encounter, muted session or a new game.
  useEffect(() => {
    stop();
    return stop;
  }, [canPlay, page, stop]);

  const toggle = useCallback((key: string, text: string) => {
    if (!canPlay) return;
    if (current.current?.key === key) { stop(); return; }
    stop();
    setFailed(null);
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = .93;
    utterance.pitch = .85;
    const english = synth.getVoices().filter(voice => /^en[-_]/i.test(voice.lang));
    const voice = english.find(voice => voice.localService && /^en[-_]US/i.test(voice.lang)) ??
      english.find(voice => voice.localService) ?? english[0];
    if (voice) utterance.voice = voice;
    let closeStatic = () => {};
    let timeout: ReturnType<typeof setTimeout>;
    const session = { key, dispose: () => {
      clearTimeout(timeout);
      closeStatic();
      utterance.onstart = utterance.onend = utterance.onerror = null;
      synth.cancel();
    } };
    const finish = (error = false) => {
      if (current.current !== session) return;
      if (error) setFailed(key);
      stop();
    };
    utterance.onstart = () => {
      if (current.current === session) {
        clearTimeout(timeout);
        timeout = setTimeout(() => finish(true), Math.max(20_000, text.length * 180));
      }
    };
    utterance.onend = () => finish();
    utterance.onerror = () => finish(true);
    current.current = session;
    setActive(key);
    // User gesture unlocks the audio context immediately.
    closeStatic = radioStatic();
    timeout = setTimeout(() => finish(true), 5_000);
    try { synth.speak(utterance); } catch { finish(true); }
  }, [canPlay, stop]);

  return { available, canPlay, active, failed, toggle };
}
