import { createRef, useCallback, useEffect, useMemo, useRef } from 'react';
import { MERCHANT_DEAL_EFFECTS, type GameEffect } from '../context/ambience';
import { getAssetPath } from '../utils/assets';

const channel = (effect: GameEffect) => (effect === 'trade-success' || effect.startsWith('merchant-deal-')) ? 'trade' : effect.startsWith('map-') || effect === 'radio-arrival' || effect === 'drink-water' || effect === 'eat-ration' ? effect : effect.startsWith('ambush-') ? 'encounter' : (effect.startsWith('contract-') || effect==='home-relief-delivered') ? 'contract' : effect.startsWith('engine-') ? 'engine' : 'ui';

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
  const homeRelief = useRef<HTMLAudioElement>(null);
  const contractDelivered = useRef<HTMLAudioElement>(null);
  const engineStart = useRef<HTMLAudioElement>(null);
  const engineStop = useRef<HTMLAudioElement>(null);
  const drinkWater = useRef<HTMLAudioElement>(null);
  const eatRation = useRef<HTMLAudioElement>(null);
  const radioArrival = useRef<HTMLAudioElement>(null);
  const merchantDeals=useMemo(()=>MERCHANT_DEAL_EFFECTS.map(()=>createRef<HTMLAudioElement>()),[]);
  const effects = useMemo(() => ({ 'page-turn': pageTurn, 'item-select': itemSelect, 'trade-success': tradeSuccess,
    'ambush-robbed': ambushRobbed, 'ambush-guarded': ambushGuarded, 'map-pencil': mapPencil, 'map-eraser': mapEraser, 'contract-accepted': contractAccepted, 'contract-delivered': contractDelivered, 'home-relief-delivered': homeRelief, 'engine-start': engineStart, 'engine-stop': engineStop, 'radio-arrival': radioArrival, 'drink-water':drinkWater, 'eat-ration':eatRation,
    'merchant-deal-0':merchantDeals[0], 'merchant-deal-1':merchantDeals[1], 'merchant-deal-2':merchantDeals[2],
    'merchant-deal-3':merchantDeals[3], 'merchant-deal-4':merchantDeals[4], 'merchant-deal-5':merchantDeals[5] }), [merchantDeals]);
  const effectContext = useRef<AudioContext | null>(null);
  const effectBuffers = useRef(new Map<GameEffect, AudioBuffer>());
  // Map Foley and ordinary UI sounds use independent channels: making an
  // offer must not cut short a two-second erasure. Encounter dialogue has
  // its own channel so a quick barter or page turn cannot interrupt it.
  const activeEffects = useRef(new Map<string, AudioBufferSourceNode>());
  const activeVoiceFallbacks=useRef(new Set<HTMLAudioElement>());
  const voiceSequence=useRef(0);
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
    activeVoiceFallbacks.current.forEach(audio=>audio.pause());activeVoiceFallbacks.current.clear();
    Object.values(effects).forEach(ref => ref.current?.pause());
  };
  const playEffect = useCallback((effect: GameEffect) => {
    if (!enabled || document.hidden) return;
    const audio = effects[effect].current;
    if (!audio) return;
    const effectChannel = channel(effect);
    // A second voiced scene never stops the first one midway. Only very
    // short repeated button/Foley events remain monophonic within their lane.
    const voiced=['trade','encounter','contract'].includes(effectChannel);
    const playbackKey=voiced?`${effectChannel}:${++voiceSequence.current}`:effectChannel;
    if(!voiced){
      activeEffects.current.get(playbackKey)?.stop();
      activeEffects.current.delete(playbackKey);
      for (const [key, ref] of Object.entries(effects)) {
        if (channel(key as GameEffect) === effectChannel) ref.current?.pause();
      }
    }
    const volume = effect === 'drink-water' || effect === 'eat-ration' ? .78 : effect === 'radio-arrival' ? .92 : effect === 'item-select' ? .65 : effect.startsWith('ambush-') ? .85 : effect.startsWith('map-') ? .55 : effect.startsWith('engine-') ? .75 : 1;
    const context = effectContext.current;
    const buffer = effectBuffers.current.get(effect);
    if (context?.state === 'running' && buffer) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      activeEffects.current.set(playbackKey, source);
      source.onended = () => {
        if (activeEffects.current.get(playbackKey) === source) activeEffects.current.delete(playbackKey);
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      return;
    }
    // The fallback also begins in this click; never replay late when decode finishes.
    const element=voiced?new Audio(audio.src):audio;
    if(voiced){
      const release=()=>activeVoiceFallbacks.current.delete(element);
      activeVoiceFallbacks.current.add(element);
      element.addEventListener('ended',release,{once:true});
      element.addEventListener('error',release,{once:true});
    }
    element.currentTime = 0;
    element.volume = volume;
    void element.play().catch(() => {activeVoiceFallbacks.current.delete(element);});
  }, [enabled, effects]);
  useEffect(() => {
    const sources = activeEffects.current, voices=activeVoiceFallbacks.current;
    const stopIfHidden = () => {
      if (document.hidden) {
        sources.forEach(source => source.stop());
        sources.clear();
        voices.forEach(audio=>audio.pause());voices.clear();
        pageTurn.current?.pause();
        itemSelect.current?.pause();
        tradeSuccess.current?.pause();
        ambushRobbed.current?.pause();
        ambushGuarded.current?.pause();
        mapPencil.current?.pause();
        mapEraser.current?.pause();
        contractAccepted.current?.pause();
        contractDelivered.current?.pause();
        homeRelief.current?.pause();
        engineStart.current?.pause();
        engineStop.current?.pause();
        radioArrival.current?.pause();
        drinkWater.current?.pause();
        eatRation.current?.pause();
        merchantDeals.forEach(ref=>ref.current?.pause());
      }
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopIfHidden);
      sources.forEach(source => source.stop());
      sources.clear();
      voices.forEach(audio=>audio.pause());voices.clear();
      void effectContext.current?.close().catch(() => {});
      effectContext.current = null;
    };
  }, [merchantDeals]);

  const audioElements = <>
    <audio ref={pageTurn} src={getAssetPath('notebook/page-turn.mp3?v=2')} preload="auto" />
    <audio ref={itemSelect} src={getAssetPath('barter/item-select.mp3')} preload="auto" />
    {merchantDeals.map((ref,i)=><audio key={i} ref={ref} src={getAssetPath(`bazaar/deal-${i}.mp3`)} preload="auto" />)}
    <audio ref={tradeSuccess} src={getAssetPath('barter/trade-deal.mp3?v=2')} preload="auto" />
    <audio ref={ambushRobbed} src={getAssetPath('encounters/ambush-robbed.mp3?v=3')} preload="auto" />
    <audio ref={ambushGuarded} src={getAssetPath('encounters/ambush-guarded.mp3?v=3')} preload="auto" />
    <audio ref={mapPencil} src={getAssetPath('notebook/map-pencil.mp3')} preload="auto" />
    <audio ref={mapEraser} src={getAssetPath('notebook/map-eraser.mp3')} preload="auto" />
    <audio ref={contractAccepted} src={getAssetPath('contracts/accepted.mp3')} preload="auto" />
    <audio ref={homeRelief} src={getAssetPath('contracts/home-relief-delivered.mp3')} preload="auto" />
    <audio ref={contractDelivered} src={getAssetPath('contracts/delivered.mp3')} preload="auto" />
    <audio ref={engineStart} src={getAssetPath('travel/engine-start.mp3')} preload="auto" />
    <audio ref={radioArrival} src={getAssetPath('notebook/radio-arrival.mp3?v=2')} preload="auto" />
    <audio ref={drinkWater} src={getAssetPath('survival/drink-water.mp3')} preload="auto" />
    <audio ref={eatRation} src={getAssetPath('survival/eat-ration.mp3')} preload="auto" />
    <audio ref={engineStop} src={getAssetPath('travel/engine-stop.mp3')} preload="auto" />
  </>;
  return { prepareEffects, stopEffects, playEffect, audioElements };
}
