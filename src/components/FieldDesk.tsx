import Signal from './Signal';
import { useContext, useState } from 'react';
import { signalDemo, gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
import RewardsNotebook from './RewardsNotebook';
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

  const rewardsOpen=state.notebookRewardsOpen;
  const [journal,setJournal]=useState(signalDemo&&!state.trip&&!state.notebookRewardsOpen);
  const tab=journal&&!state.trip?'journal':rewardsOpen?'rewards':'notes';
  const toggleTab=(next:'notes'|'rewards'|'journal')=>{
    if(next===tab)return;
    sound.playEffect('page-turn');
    setJournal(next==='journal');
    if(next==='rewards')state.setNotebookRewards(true);
    else if(rewardsOpen)state.setNotebookRewards(false);
  };
  return (
    <aside className="field-desk" aria-label="Travel journal">
      <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
        <button type="button" role="tab" id="notes-tab" aria-controls="notes-sheet" aria-selected={tab==='notes'} onClick={()=>toggleTab('notes')}>News</button>
        <button type="button" role="tab" aria-selected={tab==='journal'} disabled={!!state.trip} onClick={()=>toggleTab('journal')}>Journal{!player.signal?.heard?' •':''}</button>
        <button type="button" role="tab" id="rewards-tab" aria-controls="rewards-sheet" aria-selected={rewardsOpen} onClick={()=>toggleTab('rewards')}>Rewards</button>
      </div>
      <TravelNotebook hidden={tab!=='notes'} pausedAt={state.notesPausedAt} world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} receptionPaused={gamePhase(state) === 'briefing'} radioBlocked={journal || rewardsOpen || gamePhase(state) !== 'planning' && gamePhase(state) !== 'travelling'} contractsLocked={pendingTrade || gamePhase(state)!=='planning' || state.escortOpen} acceptanceLocked={gamePhase(state)!=='planning' || state.escortOpen}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)} />
      {journal&&!state.trip&&<Signal/>}
      <RewardsNotebook open={rewardsOpen} world={world} player={player} />
    </aside>
  );
}
