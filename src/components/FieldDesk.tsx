import { useContext, useState } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { canEnter } from '../lib/war';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
import TradeNotebook from './TradeNotebook';
import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk({pendingTrade=false}:{pendingTrade?:boolean}) {
  const state = useGameStore();
  const { world, player } = deskView(state.world, state.player, state.trip);
  const [pageIndex, setPageIndex] = useState(0);
  const sound = useContext(AmbienceContext);

  const turnPage = (delta: number) => {
    const count=notebookPages(world, player).length;
    const next = Math.min(pageIndex,count-1) + delta;
    if (next < 0 || next >= count) return;
    sound.playEffect('page-turn');
    setPageIndex(next);
  };

  const tradeOpen=state.notebookTradeOpen;
  const planning=gamePhase(state)==='planning'&&!state.escortOpen&&canEnter(world,player,player.cityId);
  const toggleTab=(trade:boolean)=>{
    if(trade===tradeOpen)return;
    sound.playEffect('page-turn');
    state.setNotebookTrade(trade);
  };
  const soundControl=<button type="button" className="sound-btn" aria-pressed={sound.enabled}
    aria-label="Game sound" onClick={sound.toggle}
    title={sound.error ? 'Playback unavailable. Try again.' : 'Toggle environmental and interaction sounds — radio recordings play separately'}>
    {sound.error ? 'Sound unavailable' : sound.enabled ? 'Sound on' : 'Sound off'}
  </button>;
  return (
    <aside className="field-desk" aria-label="Travel journal">
      <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
        <button type="button" role="tab" id="notes-tab" aria-controls="notes-sheet" aria-selected={!tradeOpen} onClick={()=>toggleTab(false)}>Notes</button>
        <button type="button" role="tab" id="trade-tab" aria-controls="trade-sheet" aria-selected={tradeOpen} disabled={!planning} onClick={()=>toggleTab(true)}>Trade</button>
      </div>
      <TravelNotebook hidden={tradeOpen} pausedAt={state.notesPausedAt} world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} receptionPaused={gamePhase(state) === 'briefing'} radioBlocked={tradeOpen || gamePhase(state) !== 'planning' && gamePhase(state) !== 'travelling'} contractsLocked={pendingTrade || gamePhase(state)!=='planning' || state.escortOpen} acceptanceLocked={gamePhase(state)!=='planning' || state.escortOpen}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)}
        footerControl={!tradeOpen?soundControl:undefined} />
      <TradeNotebook open={tradeOpen} pendingTrade={pendingTrade} footerControl={tradeOpen?soundControl:undefined} />
    </aside>
  );
}
