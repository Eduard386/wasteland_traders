import { useEffect, useState } from 'react';
import { useGameStore } from './state/store';
import CityScreen from './components/CityScreen';
import MapScreen from './components/MapScreen';
import BankruptcyScreen from './components/BankruptcyScreen';
import RoadEncounterDialog from './components/RoadEncounterDialog';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import './App.css';

function App() {
  const { world, initializeGame, currentScreen, trip, isBankrupt, robbedItems, completeTravel, completeRobbery, dismissEncounter, setScreen } = useGameStore();
  const [pendingTrade, setPendingTrade] = useState(false);

  useEffect(() => {
    if (world.cities.length === 0) initializeGame();
    else if (currentScreen === 'map') setScreen('city'); // Older in-memory state.
    else if (currentScreen === 'travel' && !trip) completeTravel(); // Legacy saved transit, already resolved.
  }, [world.cities.length, initializeGame, currentScreen, trip, completeTravel, setScreen]);

  if (!world.cities.length) return <div>Loading...</div>;
  if (currentScreen !== 'robbed' && currentScreen !== 'travel' && isBankrupt()) return <BankruptcyScreen />;
  const encounter = trip?.encounter?.phase === 'paused' ? trip.encounter : null;

  return (
    <div className="app">
      <AmbientAudio>
          <main className="game-desk">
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
      </AmbientAudio>
    </div>
  );
}

export default App;
