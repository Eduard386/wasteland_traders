import { useContext, useState } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk() {
  const state = useGameStore();
  const { world, player } = deskView(state.world, state.player, state.trip);
  const [pageIndex, setPageIndex] = useState(0);
  const sound = useContext(AmbienceContext);

  const turnPage = (delta: number) => {
    const next = pageIndex + delta;
    if (next < 0 || next >= notebookPages(world, player).length) return;
    sound.playEffect('page-turn');
    setPageIndex(next);
  };

  return (
    <aside className="field-desk" aria-label="Travel journal">
      <TravelNotebook world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} radioEnabled={sound.enabled} radioBlocked={gamePhase(state) === 'encounter' || gamePhase(state) === 'bankrupt'}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)}
        footerControl={
          <button type="button" className="sound-btn" aria-pressed={sound.enabled}
            aria-label="Game sound" onClick={sound.toggle}
            title={sound.error ? 'Playback unavailable. Try again.' : 'Toggle environmental and interaction sounds — no music'}>
            {sound.error ? 'Sound unavailable' : sound.enabled ? 'Sound on' : 'Sound off'}
          </button>
        } />
    </aside>
  );
}
