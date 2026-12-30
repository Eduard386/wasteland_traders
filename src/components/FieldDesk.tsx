import { useContext, useState } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { canEnter } from '../lib/war';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
import TradeNotebook from './TradeNotebook';
import RewardsNotebook from './RewardsNotebook';
import { AmbienceContext } from '../context/ambience';
import { prepareBazaarVoice } from '../lib/bazaarVoice';
import './FieldDesk.css';

export default function FieldDesk({pendingTrade=false,requestSpeaking=false}:{pendingTrade?:boolean;requestSpeaking?:boolean}) {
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
  const rewardsOpen=state.notebookRewardsOpen;
  const planning=gamePhase(state)==='planning'&&!state.escortOpen&&canEnter(world,player,player.cityId);
  const tab=tradeOpen?'trade':rewardsOpen?'rewards':'notes';
  const toggleTab=(next:'notes'|'trade'|'rewards')=>{
    if(next===tab)return;
    if(next==='trade'&&sound.enabled)prepareBazaarVoice();
    sound.playEffect('page-turn');
    if(next==='trade')state.setNotebookTrade(true);
    else if(next==='rewards')state.setNotebookRewards(true);
    else if(tradeOpen)state.setNotebookTrade(false);
    else if(rewardsOpen)state.setNotebookRewards(false);
  };
  return (
    <aside className="field-desk" aria-label="Travel journal">
      <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
        <button type="button" role="tab" id="notes-tab" aria-controls="notes-sheet" aria-selected={tab==='notes'} onClick={()=>toggleTab('notes')}>Notes</button>
        <button type="button" role="tab" id="trade-tab" aria-controls="trade-sheet" aria-selected={tradeOpen} disabled={!planning} onClick={()=>toggleTab('trade')}>Trade</button>
        <button type="button" role="tab" id="rewards-tab" aria-controls="rewards-sheet" aria-selected={rewardsOpen} onClick={()=>toggleTab('rewards')}>Rewards</button>
      </div>
      <TravelNotebook hidden={tradeOpen||rewardsOpen} pausedAt={state.notesPausedAt} world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} receptionPaused={gamePhase(state) === 'briefing'} radioBlocked={tradeOpen || rewardsOpen || gamePhase(state) !== 'planning' && gamePhase(state) !== 'travelling'} contractsLocked={pendingTrade || gamePhase(state)!=='planning' || state.escortOpen} acceptanceLocked={gamePhase(state)!=='planning' || state.escortOpen}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)} />
      <TradeNotebook open={tradeOpen} requestSpeaking={requestSpeaking} pendingTrade={pendingTrade} />
      <RewardsNotebook open={rewardsOpen} world={world} player={player} />
    </aside>
  );
}
