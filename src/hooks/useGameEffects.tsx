import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { GameEffect } from '../context/ambience';
import { getAssetPath } from '../utils/assets';

const channel = (effect: GameEffect) => effect.startsWith('frontier-') ? 'frontier' : effect.startsWith('map-') || effect === 'radio-arrival' ? effect : effect.startsWith('ambush-') ? 'encounter' : effect.startsWith('contract-') ? 'contract' : effect.startsWith('engine-') ? 'engine' : 'ui';

// Decode the short effects once and trigger playback immediately on input.
export function useGameEffects(enabled: boolean) {
  const pageTurn = useRef<HTMLAudioElement>(null);
  const itemSelect = useRef<HTMLAudioElement>(null);
  const tradeSuccess = useRef<HTMLAudioElement>(null);
  const ambushRobbed = useRef<HTMLAudioElement>(null);
  const ambushGuarded = useRef<HTMLAudioElement>(null);
  const mapPencil = useRef<HTMLAudioElement>(null);
  const mapEraser = useRef<HTMLAudioElement>(null);
  const contractAccepted = useRef<HTMLAudioElement>(null);
  const contractDelivered = useRef<HTMLAudioElement>(null);
  const engineStart = useRef<HTMLAudioElement>(null);
  const engineStop = useRef<HTMLAudioElement>(null);
  const radioArrival = useRef<HTMLAudioElement>(null);
  const frontierGunfire = useRef<HTMLAudioElement>(null);
  const frontierBullet = useRef<HTMLAudioElement>(null);
  const frontierExplosion = useRef<HTMLAudioElement>(null);
  const effects = useMemo(() => ({ 'page-turn': pageTurn, 'item-select': itemSelect, 'trade-success': tradeSuccess,
    'ambush-robbed': ambushRobbed, 'ambush-guarded': ambushGuarded, 'map-pencil': mapPencil, 'map-eraser': mapEraser, 'contract-accepted': contractAccepted, 'contract-delivered': contractDelivered, 'engine-start': engineStart, 'engine-stop': engineStop, 'radio-arrival': radioArrival, 'frontier-gunfire': frontierGunfire, 'frontier-bullet': frontierBullet, 'frontier-explosion': frontierExplosion }), []);
  const effectContext = useRef<AudioContext | null>(null);
  const effectBuffers = useRef(new Map<GameEffect, AudioBuffer>());
  // Map Foley and ordinary UI sounds use independent channels: making an
  // offer must not cut short a two-second erasure. Encounter dialogue has
  // its own channel so a quick barter or page turn cannot interrupt it.
  const activeEffects = useRef(new Map<string, AudioBufferSourceNode>());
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
    activeEffects.current.forEach(source => source.stop());
    activeEffects.current.clear();
    Object.values(effects).forEach(ref => ref.current?.pause());
  };
  const stopFrontier = useCallback(() => {
    activeEffects.current.get('frontier')?.stop();
    activeEffects.current.delete('frontier');
    frontierGunfire.current?.pause();
    frontierBullet.current?.pause();
    frontierExplosion.current?.pause();
  }, []);
  const playEffect = useCallback((effect: GameEffect) => {
    if (!enabled || document.hidden) return;
    const audio = effects[effect].current;
    if (!audio) return;
    const effectChannel = channel(effect);
    activeEffects.current.get(effectChannel)?.stop();
    activeEffects.current.delete(effectChannel);
    for (const [key, ref] of Object.entries(effects)) {
      if (channel(key as GameEffect) === effectChannel) ref.current?.pause();
    }
    const volume = effect === 'radio-arrival' ? .92 : effect === 'frontier-bullet' ? .70 : effect.startsWith('frontier-') ? .55 : effect === 'item-select' ? .65 : effect.startsWith('ambush-') ? .85 : effect.startsWith('map-') ? .55 : effect.startsWith('engine-') ? .75 : 1;
    const context = effectContext.current;
    const buffer = effectBuffers.current.get(effect);
    if (context?.state === 'running' && buffer) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      activeEffects.current.set(effectChannel, source);
      source.onended = () => {
        if (activeEffects.current.get(effectChannel) === source) activeEffects.current.delete(effectChannel);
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
  }, [enabled, effects]);
  useEffect(() => {
    const sources = activeEffects.current;
    const stopIfHidden = () => {
      if (document.hidden) {
        sources.forEach(source => source.stop());
        sources.clear();
        pageTurn.current?.pause();
        itemSelect.current?.pause();
        tradeSuccess.current?.pause();
        ambushRobbed.current?.pause();
        ambushGuarded.current?.pause();
        mapPencil.current?.pause();
        mapEraser.current?.pause();
        contractAccepted.current?.pause();
        contractDelivered.current?.pause();
        engineStart.current?.pause();
        engineStop.current?.pause();
        radioArrival.current?.pause();
        frontierGunfire.current?.pause();
        frontierBullet.current?.pause();
        frontierExplosion.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopIfHidden);
      sources.forEach(source => source.stop());
      sources.clear();
      void effectContext.current?.close().catch(() => {});
      effectContext.current = null;
    };
  }, []);

  const audioElements = <>
    <audio ref={pageTurn} src={getAssetPath('notebook/page-turn.mp3?v=2')} preload="auto" />
    <audio ref={itemSelect} src={getAssetPath('barter/item-select.mp3')} preload="auto" />
    <audio ref={tradeSuccess} src={getAssetPath('barter/trade-deal.mp3')} preload="auto" />
    <audio ref={ambushRobbed} src={getAssetPath('encounters/ambush-robbed.mp3?v=2')} preload="auto" />
    <audio ref={ambushGuarded} src={getAssetPath('encounters/ambush-guarded.mp3?v=2')} preload="auto" />
    <audio ref={mapPencil} src={getAssetPath('notebook/map-pencil.mp3')} preload="auto" />
    <audio ref={mapEraser} src={getAssetPath('notebook/map-eraser.mp3')} preload="auto" />
    <audio ref={contractAccepted} src={getAssetPath('contracts/accepted.mp3')} preload="auto" />
    <audio ref={contractDelivered} src={getAssetPath('contracts/delivered.mp3')} preload="auto" />
    <audio ref={engineStart} src={getAssetPath('travel/engine-start.mp3')} preload="auto" />
    <audio ref={radioArrival} src={getAssetPath('notebook/radio-arrival.mp3?v=2')} preload="auto" />
    <audio ref={frontierGunfire} src={getAssetPath('ambience/frontier-gunfire.mp3?v=2')} preload="auto" />
    <audio ref={frontierBullet} src={getAssetPath('ambience/frontier-bullet.mp3?v=2')} preload="auto" />
    <audio ref={frontierExplosion} src={getAssetPath('ambience/frontier-explosion.mp3?v=2')} preload="auto" />
    <audio ref={engineStop} src={getAssetPath('travel/engine-stop.mp3')} preload="auto" />
  </>;
  return { prepareEffects, stopEffects, playEffect, stopFrontier, audioElements };
}
