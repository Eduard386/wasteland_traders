
import { useState, useEffect } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type Road, type GoodId } from '../lib/types';
import { activeDrought } from '../lib/worldEvents';
import { getCityIcon, getGoodImage, getWorldMap } from '../utils/assets';
import './MapScreen.css';

const MapScreen = () => {
  const { world, player, setScreen, startTravel, selectedCityId, setSelectedCity } = useGameStore();
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    // Сбрасываем выбранный город при открытии карты
    setSelectedCity(null);

    // Fade in за 1 секунду
    const fadeInTimer = setTimeout(() => {
      setOpacity(1);
    }, 0);

    return () => {
      clearTimeout(fadeInTimer);
    };
  }, [setSelectedCity]);

  // Проверяем наличие ресурсов для действий
  const hasWater = (player.inv['water'] || 0) > 0;
  const hasFood = (player.inv['food'] || 0) > 0;
  const hasResources = hasWater || hasFood;

  const handleHireGuards = () => {
    if (selectedCityId) {
      setOpacity(0);
      setTimeout(() => {
        setScreen('guards');
      }, 1000);
    }
  };

  const currentCity = world.cities.find(c => c.id === player.cityId);
  const neighbors = currentCity
    ? world.cities.filter(c => currentCity.neighbors.includes(c.id))
    : [];

  const getRouteInfo = (toCityId: string): Road | null => {
    return world.roads.find(r =>
      (r.from === player.cityId && r.to === toCityId) ||
      (r.from === toCityId && r.to === player.cityId)
    ) || null;
  };

  // Получение информации о товарах города
  const getCityGoods = (cityId: string) => {
    const cityState = world.cityStates[cityId];
    if (!cityState) return { cheap: [], exp: [] };

    return {
      cheap: cityState.market.cheap || [],
      exp: cityState.market.exp || []
    };
  };

  const handleCityClick = (cityId: string) => {
    // Проверяем, является ли город соседним
    const isNeighbor = neighbors.some(c => c.id === cityId);
    if (isNeighbor) {
      setSelectedCity(cityId);
    }
    // Если не соседний - пока ничего не делаем
  };

  const handleTravel = () => {
    if (selectedCityId) {
      setIsFadingOut(true);

      // Через 1 секунду начинаем путешествие
      setTimeout(() => {
        startTravel(selectedCityId);
        setSelectedCity(null);
      }, 1000);
    }
  };



  const getCityPosition = (cityId: string) => {
    const positions: Record<string, { top: string; left: string }> = {
      'rust_town': { top: '25%', left: '25%' },
      'metal_hill': { top: '25%', left: '75%' },
      'dusty_oasis': { top: '75%', left: '25%' },
      'bottle_cap_canyon': { top: '75%', left: '75%' }
    };
    return positions[cityId] || { top: '50%', left: '50%' };
  };

  const isCurrentCity = (cityId: string) => cityId === player.cityId;
  const isNeighbor = (cityId: string) => neighbors.some(c => c.id === cityId);
  const isSelected = (cityId: string) => cityId === selectedCityId;

  return (
    <div
      className={`map-screen ${isFadingOut ? 'fade-out' : ''}`}
      style={{ opacity }}
    >
      <div
        className="map-background"
        style={{ backgroundImage: `url(${getWorldMap()})` }}
      >
        <div className="map-content">


          {/* Карта мира */}
          <div className="world-map">

            {/* Города */}
            {world.cities.map(city => {
              const position = getCityPosition(city.id);
              const route = getRouteInfo(city.id);
              const cityGoods = getCityGoods(city.id);
              const drought = activeDrought(world, city.id);
              const cityClass = `city-icon ${isCurrentCity(city.id) ? 'current' : ''} ${isNeighbor(city.id) ? 'neighbor' : ''} ${isSelected(city.id) ? 'selected' : ''}`;

              return (
                <div
                  key={city.id}
                  className={cityClass}
                  style={position}
                  onClick={() => handleCityClick(city.id)}
                >
                  {/* Товары над городом */}
                  <div className="city-goods">
                    {/* Дешевые товары (красные) */}
                    {cityGoods.cheap.map((goodId: GoodId) => (
                      <div key={`cheap-${goodId}`} className="good-indicator cheap">
                        <img
                          src={getGoodImage(goodId)}
                          alt={GOODS[goodId]}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <span className="good-name">{GOODS[goodId]}</span>
                      </div>
                    ))}
                    {/* Дорогие товары (зеленые) */}
                    {cityGoods.exp.map((goodId: GoodId) => (
                      <div key={`exp-${goodId}`} className="good-indicator expensive">
                        <img
                          src={getGoodImage(goodId)}
                          alt={GOODS[goodId]}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <span className="good-name">{GOODS[goodId]}</span>
                      </div>
                    ))}
                  </div>

                  <img
                    src={getCityIcon(city.id)}
                    alt={city.name}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="city-name">{city.name}</div>
                  {drought && (
                    <div className="city-event" title="Water and food are expensive. End date unknown.">
                      Drought
                    </div>
                  )}

                  {/* Информация о маршруте для выбранного соседнего города */}
                  {isSelected(city.id) && route && (
                    <div className="route-info-popup">
                      <div className="route-length">Distance: {route.length}</div>
                      <div className="route-risk">Risk: {Math.round(route.risk * 100)}%</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Кнопки действий */}
          <div className="action-buttons">
            <button
              className="btn return-btn"
              onClick={() => {
                setOpacity(0);
                setTimeout(() => {
                  setScreen('city');
                }, 1000);
              }}
            >
              Return to City
            </button>
            <button
              className={`btn guard-btn ${!hasResources ? 'disabled' : ''}`}
              disabled={!selectedCityId || !hasResources}
              onClick={handleHireGuards}
            >
              Hire Guards
            </button>
            <button
              className={`btn travel-btn ${!hasResources ? 'disabled' : ''}`}
              disabled={!selectedCityId || !hasResources}
              onClick={handleTravel}
            >
              Travel (1 water or 1 food)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapScreen;
