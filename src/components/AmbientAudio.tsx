import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AmbienceContext, type GameEffect } from '../context/ambience';
import { ambienceScene } from '../lib/ambience';
import { useGameStore } from '../state/store';
import { getAssetPath } from '../utils/assets';

export default function AmbientAudio({ children }: { children: ReactNode }) {
  const { world, player, currentScreen } = useGameStore();
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  const base = useRef<HTMLAudioElement>(null);
  const overlay = useRef<HTMLAudioElement>(null);
  const pageTurn = useRef<HTMLAudioElement>(null);
  const bookClose = useRef<HTMLAudioElement>(null);
  const bookOpen = useRef<HTMLAudioElement>(null);
  const itemSelect = useRef<HTMLAudioElement>(null);
  const effects = { 'page-turn': pageTurn, 'book-close': bookClose, 'book-open': bookOpen, 'item-select': itemSelect };
  const stopEffects = () => {
    Object.values(effects).forEach(ref => ref.current?.pause());
  };
  const playEffect = (effect: GameEffect) => {
    if (!enabled || document.hidden) return;
    const audio = effects[effect].current;
    if (!audio) return;
    stopEffects();
    audio.currentTime = 0;
    audio.volume = effect === 'item-select' ? .65 : .85;
    void audio.play().catch(() => {});
  };
  const { track, volume, fire } = ambienceScene(world, player.cityId, currentScreen);
  const baseSrc = getAssetPath(`ambience/${track}.mp3`);
  const overlaySrc = fire ? getAssetPath('ambience/fire.mp3') : undefined;

  const toggle = () => {
    setError(false);
    if (enabled) {
      base.current?.pause();
      overlay.current?.pause();
      stopEffects();
      setEnabled(false);
    } else {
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
        if (cancelled || (e instanceof DOMException && e.name === 'AbortError')) return;
        pause();
        setEnabled(false);
        setError(true);
      };
      void ambient.play().catch(failed);
      if (overlaySrc) void localFire.play().catch(failed);
      else localFire.pause();
    };
    play();
    document.addEventListener('visibilitychange', play);
    return () => {
      cancelled = true;
      pause();
      document.removeEventListener('visibilitychange', play);
    };
  }, [enabled, baseSrc, overlaySrc, volume]);

  useEffect(() => {
    const stopIfHidden = () => {
      if (document.hidden) {
        pageTurn.current?.pause();
        bookClose.current?.pause();
        bookOpen.current?.pause();
        itemSelect.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    return () => document.removeEventListener('visibilitychange', stopIfHidden);
  }, []);

  return <AmbienceContext.Provider value={{ enabled, error, toggle, playEffect }}>
    <audio ref={base} src={baseSrc} preload="none" loop />
    <audio ref={overlay} src={overlaySrc} preload="none" loop />
    <audio ref={pageTurn} src={getAssetPath('notebook/page-turn.mp3')} preload="auto" />
    <audio ref={bookClose} src={getAssetPath('notebook/book-close.mp3')} preload="auto" />
    <audio ref={bookOpen} src={getAssetPath('notebook/book-open.mp3')} preload="auto" />
    <audio ref={itemSelect} src={getAssetPath('barter/item-select.mp3')} preload="auto" />
    {children}
  </AmbienceContext.Provider>;
}
