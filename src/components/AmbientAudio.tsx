import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AmbienceContext, type GameEffect } from '../context/ambience';
import { ambienceScene } from '../lib/ambience';
import { gamePhase, useGameStore } from '../state/store';
import { useGameEffects } from '../hooks/useGameEffects';
import { getAssetPath } from '../utils/assets';
import { factionSoundContext } from '../lib/factionSound';
import { isFront } from '../lib/war';
import { useSettlementAudio } from '../hooks/useSettlementAudio';

export default function AmbientAudio({ children }: { children: ReactNode }) {
  const state = useGameStore();
  const { world, player } = state;
  const inSettlement = gamePhase(state) === 'planning' && !state.escortOpen;
  const [enabled, setEnabled] = useState(() => {
    try { return typeof window === 'undefined' || window.localStorage.getItem('wasteland-sound') !== 'off'; }
    catch { return true; }
  });
  const [error, setError] = useState(false);
  const base = useRef<HTMLAudioElement>(null);
  const overlay = useRef<HTMLAudioElement>(null);
  const { prepareEffects, stopEffects, playEffect:playImmediateEffect, audioElements } = useGameEffects(enabled);
  const { track, volume, fire } = ambienceScene(world, player.cityId, inSettlement);
  const {setForegroundVoice,setNotebookWriting,suppressDialogue} = useSettlementAudio(enabled,inSettlement,player.cityId,isFront(world,player.cityId),factionSoundContext(world,player),world.seed,state.notebookTradeOpen);
  const playEffect=useCallback((effect:GameEffect)=>{
    // These confirmations contain speech or important acoustic feedback;
    // ordinary card clicks should never cut off a conversation.
    if(effect==='trade-success'||effect.startsWith('merchant-deal-'))suppressDialogue(4000);
    else if(effect==='home-relief-delivered')suppressDialogue(6500);
    else if(effect.startsWith('contract-'))suppressDialogue(4800);
    else if(effect.startsWith('engine-')||effect.startsWith('ambush-'))suppressDialogue(6500);
    else if(effect==='radio-arrival')suppressDialogue(1800);
    playImmediateEffect(effect);
  },[playImmediateEffect,suppressDialogue]);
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
      prepareEffects();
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

  return <AmbienceContext.Provider value={{ enabled, error, toggle, playEffect, setForegroundVoice, setNotebookWriting }}>
    <audio ref={base} src={baseSrc} preload="none" loop />
    <audio ref={overlay} src={overlaySrc} preload="none" loop />
    {audioElements}
    {children}
  </AmbienceContext.Provider>;
}
