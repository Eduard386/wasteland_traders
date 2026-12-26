import { useEffect } from 'react';
import { useGameStore } from './state/store';
import CityScreen from './components/CityScreen';
import MapScreen from './components/MapScreen';
import BankruptcyScreen from './components/BankruptcyScreen';
import GuardsScreen from './components/GuardsScreen';
import TravelScreen from './components/TravelScreen';
import RobbedScreen from './components/RobbedScreen';
import AmbientAudio from './components/AmbientAudio';
import './App.css';

function App() {
  const { world, initializeGame, currentScreen, isBankrupt, selectedCityId, robbedItems, completeTravel, completeRobbery } = useGameStore();

  // Инициализация игры при первом запуске
  useEffect(() => {
    if (world.cities.length === 0) {
      initializeGame();
    }
  }, [world.cities.length, initializeGame]);

  // Проверяем банкротство
  if (!world.cities.length) return <div>Loading...</div>;
  if (currentScreen !== 'travel' && currentScreen !== 'robbed' && isBankrupt()) {
    return <BankruptcyScreen />;
  }

  // Рендер соответствующего экрана
  const renderScreen = () => {
    switch (currentScreen) {
      case 'city':
        return <CityScreen />;
      case 'map':
        return <MapScreen />;
      case 'guards':
        return selectedCityId ? (
          <GuardsScreen
            targetCityId={selectedCityId}
            onDecline={() => {
              const { setScreen } = useGameStore.getState();
              setScreen('map');
            }}
            onTurnBack={() => {
              const { setScreen } = useGameStore.getState();
              setScreen('map');
            }}
          />
        ) : (
          <MapScreen />
        );
      case 'travel':
        return (
          <TravelScreen
            onComplete={completeTravel}
          />
        );
      case 'robbed':
        return (
          <RobbedScreen
            stolenItems={robbedItems}
            onComplete={completeRobbery}
          />
        );
      default:
        return <CityScreen />;
    }
  };

  return (
    <div className="app">
      <AmbientAudio>{renderScreen()}</AmbientAudio>
    </div>
  );
}

export default App;
