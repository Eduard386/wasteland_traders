import { useEffect, useState } from 'react';
import { useGameStore } from './state/store';
import CityScreen from './components/CityScreen';
import MapScreen from './components/MapScreen';
import BankruptcyScreen from './components/BankruptcyScreen';
import RobbedScreen from './components/RobbedScreen';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import './App.css';

function App() {
  const { world, initializeGame, currentScreen, trip, isBankrupt, robbedItems, completeTravel, completeRobbery, setScreen } = useGameStore();
  const [pendingTrade, setPendingTrade] = useState(false);

  useEffect(() => {
    if (world.cities.length === 0) initializeGame();
    else if (currentScreen === 'map') setScreen('city'); // Older in-memory state.
    else if (currentScreen === 'travel' && !trip) completeTravel(); // Legacy saved transit, already resolved.
  }, [world.cities.length, initializeGame, currentScreen, trip, completeTravel, setScreen]);

  if (!world.cities.length) return <div>Loading...</div>;
  const atDesk = currentScreen !== 'robbed';
  if (atDesk && currentScreen !== 'travel' && isBankrupt()) return <BankruptcyScreen />;

  return (
    <div className="app">
      <AmbientAudio>
        {atDesk ? (
          <main className="game-desk">
            <div className="planning-desk">
              <section className="game-scene map-pane" aria-label="World map">
                <MapScreen pendingTrade={pendingTrade} />
              </section>
              <FieldDesk key={trip?.departedAt ?? world.tick} />
            </div>
            <section className="game-scene barter-pane" aria-label="City barter" inert={currentScreen === 'guards' || currentScreen === 'travel'}>
              <CityScreen onDraftChange={setPendingTrade} />
            </section>
          </main>
        ) : (
          <RobbedScreen stolenItems={robbedItems} onComplete={completeRobbery} />
        )}
      </AmbientAudio>
    </div>
  );
}

export default App;
