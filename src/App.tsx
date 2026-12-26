import { useEffect, useState } from 'react';
import { useGameStore } from './state/store';
import CityScreen from './components/CityScreen';
import MapScreen from './components/MapScreen';
import BankruptcyDialog from './components/BankruptcyDialog';
import { isBankrupt } from './lib/playerRules';
import RoadEncounterDialog from './components/RoadEncounterDialog';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import './App.css';

function App() {
  const { world, player, initializeGame, currentScreen, trip, robbedItems, completeTravel, completeRobbery, dismissEncounter, setScreen } = useGameStore();
  const [pendingTrade, setPendingTrade] = useState(false);

  useEffect(() => {
    if (world.cities.length === 0) initializeGame();
    else if (currentScreen === 'map') setScreen('city'); // Older in-memory state.
    else if (currentScreen === 'travel' && !trip) completeTravel(); // Legacy saved transit, already resolved.
  }, [world.cities.length, initializeGame, currentScreen, trip, completeTravel, setScreen]);

  if (!world.cities.length) return <div>Loading...</div>;
  const bankrupt = currentScreen !== 'robbed' && currentScreen !== 'travel' && isBankrupt(world, player);
  const encounter = trip?.encounter?.phase === 'paused' ? trip.encounter : null;

  return (
    <div className="app">
      <AmbientAudio>
          <main className="game-desk" key={world.seed} inert={bankrupt}>
            <div className="planning-desk">
              <section className="game-scene map-pane" aria-label="World map">
                <MapScreen pendingTrade={pendingTrade} />
              </section>
              <FieldDesk key={trip?.departedAt ?? world.tick} />
            </div>
            <section className="game-scene barter-pane" aria-label="City barter" inert={currentScreen === 'guards' || currentScreen === 'travel' || currentScreen === 'robbed'}>
              <CityScreen onDraftChange={setPendingTrade} />
            </section>
          </main>
          {encounter && <RoadEncounterDialog guarded={encounter.guarded} stolenItems={encounter.stolenItems} onDismiss={dismissEncounter} />}
          {currentScreen === 'robbed' && <RoadEncounterDialog guarded={false} stolenItems={robbedItems} onDismiss={completeRobbery} />}
          {bankrupt && <BankruptcyDialog onNewGame={() => { setPendingTrade(false); initializeGame(); }} />}
      </AmbientAudio>
    </div>
  );
}

export default App;
