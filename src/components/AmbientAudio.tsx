import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AmbienceContext, type GameEffect } from '../context/ambience';
import { ambienceScene } from '../lib/ambience';
import { useGameStore } from '../state/store';
import { getAssetPath } from '../utils/assets';

export default function AmbientAudio({ children }: { children: ReactNode }) {
  const { world, player, currentScreen } = useGameStore();
  const [enabled, setEnabled] = useState(() => {
    try { return typeof window === 'undefined' || window.localStorage.getItem('wasteland-sound') !== 'off'; }
    catch { return true; }
  });
  const [error, setError] = useState(false);
  const base = useRef<HTMLAudioElement>(null);
  const overlay = useRef<HTMLAudioElement>(null);
  const pageTurn = useRef<HTMLAudioElement>(null);
  const bookClose = useRef<HTMLAudioElement>(null);
  const bookOpen = useRef<HTMLAudioElement>(null);
  const itemSelect = useRef<HTMLAudioElement>(null);
  const tradeSuccess = useRef<HTMLAudioElement>(null);
  const ambushRobbed = useRef<HTMLAudioElement>(null);
  const ambushGuarded = useRef<HTMLAudioElement>(null);
  const effects = useMemo(() => ({ 'page-turn': pageTurn, 'book-close': bookClose, 'book-open': bookOpen, 'item-select': itemSelect, 'trade-success': tradeSuccess,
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
  const { track, volume, fire } = ambienceScene(world, player.cityId, currentScreen);
  const baseSrc = getAssetPath(`ambience/${track}.mp3`);
  const overlaySrc = fire ? getAssetPath('ambience/fire.mp3') : undefined;

  const toggle = () => {
    setError(false);
    try { window.localStorage.setItem('wasteland-sound', enabled ? 'off' : 'on'); } catch { /* In private mode the preference may not be writable. */ }
    if (enabled) {
      base.current?.pause();
      overlay.current?.pause();
      stopEffects();
      setEnabled(false);
    } else {
      prepareEffects();
      // Start directly inside the click for browsers requiring user activation.
      if (base.current) {
        base.current.volume = volume;
        void base.current.play().catch(() => {});
      }
      if (fire && overlay.current) {
        overlay.current.volume = .28;
        void overlay.current.play().catch(() => {});
      }
      setEnabled(true);
    }
  };

  useEffect(() => {
    const ambient = base.current;
    const localFire = overlay.current;
    if (!ambient || !localFire) return;
    let cancelled = false;
    const pause = () => {
      ambient.pause();
      localFire.pause();
    };
    const play = () => {
      if (!enabled || document.hidden) { pause(); return; }
      ambient.volume = volume;
      localFire.volume = .28;
      const failed = (e: unknown) => {
        if (cancelled || (e instanceof DOMException && (e.name === 'AbortError' || e.name === 'NotAllowedError'))) return;
        pause();
        setEnabled(false);
        setError(true);
      };
      if (ambient.paused) void ambient.play().catch(failed);
      if (overlaySrc) {
        if (localFire.paused) void localFire.play().catch(failed);
      } else localFire.pause();
    };
    // Browsers may block sound until an ordinary click/keypress. Keep the
    // preference enabled and retry inside that gesture, without a separate
    // Sound on click. Capture runs before the card's own click sound handler.
    const unlock = () => {
      if (!enabled || document.hidden) return;
      if (effectContext.current?.state !== 'running') prepareEffects();
      play();
    };
    play();
    document.addEventListener('click', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', play);
    return () => {
      cancelled = true;
      pause();
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', play);
    };
  }, [enabled, baseSrc, overlaySrc, volume, prepareEffects]);

  useEffect(() => {
    const stopIfHidden = () => {
      if (document.hidden) {
        activeEffect.current?.stop();
        activeEffect.current = null;
        pageTurn.current?.pause();
        bookClose.current?.pause();
        bookOpen.current?.pause();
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

  return <AmbienceContext.Provider value={{ enabled, error, toggle, playEffect }}>
    <audio ref={base} src={baseSrc} preload="none" loop />
    <audio ref={overlay} src={overlaySrc} preload="none" loop />
    <audio ref={pageTurn} src={getAssetPath('notebook/page-turn.mp3?v=2')} preload="auto" />
    <audio ref={bookClose} src={getAssetPath('notebook/book-close.mp3?v=2')} preload="auto" />
    <audio ref={bookOpen} src={getAssetPath('notebook/book-open.mp3?v=2')} preload="auto" />
    <audio ref={itemSelect} src={getAssetPath('barter/item-select.mp3')} preload="auto" />
    <audio ref={tradeSuccess} src={getAssetPath('barter/trade-deal.mp3')} preload="auto" />
    <audio ref={ambushRobbed} src={getAssetPath('encounters/ambush-robbed.mp3')} preload="auto" />
    <audio ref={ambushGuarded} src={getAssetPath('encounters/ambush-guarded.mp3')} preload="auto" />
    {children}
  </AmbienceContext.Provider>;
}
