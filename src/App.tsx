import { useEffect, useState } from 'react';
import { gamePhase, useGameStore } from './state/store';
import BarterPanel from './components/BarterPanel';
import MapScreen from './components/MapScreen';
import BankruptcyDialog from './components/BankruptcyDialog';
import RoadEncounterDialog from './components/RoadEncounterDialog';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import './App.css';

function App() {
  const state = useGameStore();
  const { world, initializeGame, trip, dismissEncounter, escortOpen } = state;
  const [pendingTrade, setPendingTrade] = useState(false);
  useEffect(() => { if (!world.cities.length) initializeGame(); }, [world.cities.length, initializeGame]);
  if (!world.cities.length) return <div>Loading...</div>;
  const phase = gamePhase(state);
  const bankrupt = phase === 'bankrupt';
  const encounter = phase === 'encounter' ? trip?.encounter : undefined;
  return (
    <div className="app">
      <AmbientAudio>
        <main className="game-desk" key={world.seed} inert={bankrupt || phase === 'encounter'}>
          <div className="planning-desk">
            <section className="game-scene map-pane" aria-label="World map">
              <MapScreen pendingTrade={pendingTrade} />
            </section>
            <FieldDesk key={trip?.departedAt ?? world.tick} />
          </div>
          <section className="game-scene barter-pane" aria-label="City barter" inert={escortOpen || phase !== 'planning'}>
            <BarterPanel onDraftChange={setPendingTrade} />
          </section>
        </main>
        {encounter && <RoadEncounterDialog guarded={encounter.guarded} stolenItems={encounter.stolenItems} onDismiss={dismissEncounter} />}
        {bankrupt && <BankruptcyDialog onNewGame={() => { setPendingTrade(false); initializeGame(); }} />}
      </AmbientAudio>
    </div>
  );
}
export default App;
