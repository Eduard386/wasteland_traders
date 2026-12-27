import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { GameEffect } from '../context/ambience';
import { getAssetPath } from '../utils/assets';

// Decode the short effects once and trigger playback immediately on input.
export function useGameEffects(enabled: boolean) {
  const pageTurn = useRef<HTMLAudioElement>(null);
  const itemSelect = useRef<HTMLAudioElement>(null);
  const tradeSuccess = useRef<HTMLAudioElement>(null);
  const ambushRobbed = useRef<HTMLAudioElement>(null);
  const ambushGuarded = useRef<HTMLAudioElement>(null);
  const effects = useMemo(() => ({ 'page-turn': pageTurn, 'item-select': itemSelect, 'trade-success': tradeSuccess,
    'ambush-robbed': ambushRobbed, 'ambush-guarded': ambushGuarded }), []);
  const effectContext = useRef<AudioContext | null>(null);
  const effectBuffers = useRef(new Map<GameEffect, AudioBuffer>());
  const activeEffect = useRef<AudioBufferSourceNode | null>(null);
  const prepareEffects = useCallback(() => {
    // Unlock on the first user gesture. Decode once, before journal clicks;
    // don't wait for an asynchronous decode in the page-turn handler.
    try {
      let context = effectContext.current;
      if (!context) {
        if (typeof AudioContext === 'undefined') return;
        context = new AudioContext();
        effectContext.current = context;
        for (const [key, ref] of Object.entries(effects)) {
          if (!ref.current) continue;
          const src = ref.current.src;
          const audioContext = context;
          void fetch(src).then(response => {
            if (!response.ok) throw new Error('Sound unavailable');
            return response.arrayBuffer();
          }).then(bytes => audioContext.decodeAudioData(bytes)).then(buffer => {
            if (effectContext.current === audioContext) effectBuffers.current.set(key as GameEffect, buffer);
          }).catch(() => { /* Use the preloaded audio element if decoding fails. */ });
        }
      }
      void context.resume().catch(() => {});
    } catch { /* HTMLAudioElement remains available as fallback. */ }
  }, [effects]);
  const stopEffects = () => {
    activeEffect.current?.stop();
    activeEffect.current = null;
    Object.values(effects).forEach(ref => ref.current?.pause());
  };
  const playEffect = (effect: GameEffect) => {
    if (!enabled || document.hidden) return;
    const audio = effects[effect].current;
    if (!audio) return;
    stopEffects();
    const volume = effect === 'item-select' ? .65 : effect.startsWith('ambush-') ? .85 : 1;
    const context = effectContext.current;
    const buffer = effectBuffers.current.get(effect);
    if (context?.state === 'running' && buffer) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      activeEffect.current = source;
      source.onended = () => {
        if (activeEffect.current === source) activeEffect.current = null;
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      return;
    }
    // The fallback also begins in this click; never replay late when decode finishes.
    audio.currentTime = 0;
    audio.volume = volume;
    void audio.play().catch(() => {});
  };
  useEffect(() => {
    const stopIfHidden = () => {
      if (document.hidden) {
        activeEffect.current?.stop();
        activeEffect.current = null;
        pageTurn.current?.pause();
        itemSelect.current?.pause();
        tradeSuccess.current?.pause();
        ambushRobbed.current?.pause();
        ambushGuarded.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopIfHidden);
      activeEffect.current?.stop();
      activeEffect.current = null;
      void effectContext.current?.close().catch(() => {});
      effectContext.current = null;
    };
  }, []);

  const audioElements = <>
    <audio ref={pageTurn} src={getAssetPath('notebook/page-turn.mp3?v=2')} preload="auto" />
    <audio ref={itemSelect} src={getAssetPath('barter/item-select.mp3')} preload="auto" />
    <audio ref={tradeSuccess} src={getAssetPath('barter/trade-deal.mp3')} preload="auto" />
    <audio ref={ambushRobbed} src={getAssetPath('encounters/ambush-robbed.mp3')} preload="auto" />
    <audio ref={ambushGuarded} src={getAssetPath('encounters/ambush-guarded.mp3')} preload="auto" />
  </>;
  return { prepareEffects, stopEffects, playEffect, audioElements };
}
