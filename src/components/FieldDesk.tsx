import { useContext, useState } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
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

  return (
    <aside className="field-desk" aria-label="Travel journal">
      <TravelNotebook world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} receptionPaused={gamePhase(state) === 'briefing'} radioBlocked={gamePhase(state) !== 'planning' && gamePhase(state) !== 'travelling'} contractsLocked={pendingTrade || gamePhase(state)!=='planning' || state.escortOpen} acceptanceLocked={gamePhase(state)!=='planning' || state.escortOpen}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)}
        footerControl={
          <button type="button" className="sound-btn" aria-pressed={sound.enabled}
            aria-label="Game sound" onClick={sound.toggle}
            title={sound.error ? 'Playback unavailable. Try again.' : 'Toggle environmental and interaction sounds — radio recordings play separately'}>
            {sound.error ? 'Sound unavailable' : sound.enabled ? 'Sound on' : 'Sound off'}
          </button>
        } />
    </aside>
  );
}
