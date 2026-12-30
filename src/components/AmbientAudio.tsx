import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AmbienceContext, type GameEffect } from '../context/ambience';
import { ambienceScene } from '../lib/ambience';
import { gamePhase, useGameStore } from '../state/store';
import { useGameEffects } from '../hooks/useGameEffects';
import { factionSoundContext } from '../lib/factionSound';
import { isFront } from '../lib/war';
import { useSettlementAudio } from '../hooks/useSettlementAudio';

export default function AmbientAudio({ children, manualMarketOpen=false }: { children: ReactNode; manualMarketOpen?:boolean }) {
  const state = useGameStore();
  const { world, player } = state;
  const inSettlement = gamePhase(state) === 'planning' && !state.escortOpen;
  const [enabled, setEnabled] = useState(() => {
    try { return typeof window === 'undefined' || window.localStorage.getItem('wasteland-sound') !== 'off'; }
    catch { return true; }
  });
  const { prepareEffects, stopEffects, playEffect:playImmediateEffect, audioElements } = useGameEffects(enabled);
  const { layers } = ambienceScene(world, player.cityId, inSettlement);
  const atMarket=state.notebookTradeOpen||manualMarketOpen;
  if(inSettlement && atMarket) layers.push({track:"bazaar-bed",gain:.20});
  const {setForegroundVoice,setNotebookWriting,suppressDialogue} = useSettlementAudio(enabled,inSettlement,player.cityId,isFront(world,player.cityId),factionSoundContext(world,player),world.seed,atMarket,layers);
  const playEffect=useCallback((effect:GameEffect)=>{
    // These confirmations contain speech or important acoustic feedback;
    // ordinary card clicks should never cut off a conversation.
    if(effect==='trade-success'||effect.startsWith('merchant-deal-'))suppressDialogue(4000);
    else if(effect==='home-relief-delivered')suppressDialogue(6500);
    else if(effect.startsWith('contract-'))suppressDialogue(4800);
    else if(effect.startsWith('ambush-'))suppressDialogue(11500);
    else if(effect.startsWith('engine-'))suppressDialogue(6500);
    else if(effect==='radio-arrival')suppressDialogue(1800);
    playImmediateEffect(effect);
  },[playImmediateEffect,suppressDialogue]);
  const toggle = () => {
    try { window.localStorage.setItem('wasteland-sound', enabled ? 'off' : 'on'); } catch { /* optional preference */ }
    if (enabled) stopEffects(); else prepareEffects();
    setEnabled(!enabled);
  };
  useEffect(() => {
    const unlock=()=>{if(enabled&&!document.hidden)prepareEffects();};
    document.addEventListener('click',unlock,true);
    document.addEventListener('keydown',unlock,true);
    return ()=>{document.removeEventListener('click',unlock,true);document.removeEventListener('keydown',unlock,true);};
  },[enabled,prepareEffects]);

  return <AmbienceContext.Provider value={{ enabled, error: false, toggle, playEffect, setForegroundVoice, setNotebookWriting }}>
    {audioElements}
    {children}
  </AmbienceContext.Provider>;
}
