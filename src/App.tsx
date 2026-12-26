import { useEffect, useState } from 'react';
import { useGameStore } from './state/store';
import CityScreen from './components/CityScreen';
import MapScreen from './components/MapScreen';
import BankruptcyScreen from './components/BankruptcyScreen';
import TravelScreen from './components/TravelScreen';
import RobbedScreen from './components/RobbedScreen';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import './App.css';

function App() {
  const { world, initializeGame, currentScreen, isBankrupt, robbedItems, completeTravel, completeRobbery, setScreen } = useGameStore();
  const [pendingTrade, setPendingTrade] = useState(false);

  useEffect(() => {
    if (world.cities.length === 0) initializeGame();
    else if (currentScreen === 'map') setScreen('city'); // Older in-memory state.
  }, [world.cities.length, initializeGame, currentScreen, setScreen]);

  if (!world.cities.length) return <div>Loading...</div>;
  const atDesk = currentScreen !== 'travel' && currentScreen !== 'robbed';
  if (atDesk && isBankrupt()) return <BankruptcyScreen />;

  return (
    <div className="app">
      <AmbientAudio>
        {atDesk ? (
          <main className="game-desk">
            <div className="planning-desk">
              <section className="game-scene map-pane" aria-label="World map">
                <MapScreen pendingTrade={pendingTrade} />
              </section>
              <FieldDesk key={world.tick} />
            </div>
            <section className="game-scene barter-pane" aria-label="City barter" inert={currentScreen === 'guards'}>
              <CityScreen onDraftChange={setPendingTrade} />
            </section>
          </main>
        ) : currentScreen === 'travel' ? (
          <TravelScreen onComplete={completeTravel} />
        ) : (
          <RobbedScreen stolenItems={robbedItems} onComplete={completeRobbery} />
        )}
      </AmbientAudio>
    </div>
  );
}

export default App;
