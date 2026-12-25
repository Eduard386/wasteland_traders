import { useEffect } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId } from '../lib/types';
import { activeDrought } from '../lib/worldEvents';
import { getRoad } from '../lib/graph';
import { rationCount } from '../lib/travel';
import { getCityIcon, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import './MapScreen.css';

// Draw a narrow CSS polygon between normalized positions. The coordinates
// remain aligned with markers at every screen size, without hardcoded paths.
function roadShape(from: City, to: City): string {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length * 0.003, ny = dx / length * 0.003;
  return `polygon(${(from.x+nx)*100}% ${(from.y+ny)*100}%, ${(to.x+nx)*100}% ${(to.y+ny)*100}%, ${(to.x-nx)*100}% ${(to.y-ny)*100}%, ${(from.x-nx)*100}% ${(from.y-ny)*100}%)`;
}

const MapScreen = () => {
  const { world, player, setScreen, startTravel, selectedCityId, setSelectedCity } = useGameStore();

  useEffect(() => { setSelectedCity(null); }, [setSelectedCity]);

  const current = world.cities.find(city => city.id === player.cityId);
  const selected = world.cities.find(city => city.id === selectedCityId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const rations = rationCount(player.inv);
  const canTravel = !!route && rations >= route.length;

  return (
    <div className="map-screen" style={{ backgroundImage: `url(${getWorldMap()})` }}>
      <header className="map-header">
        <span><strong>{current?.name}</strong> · Day {world.tick}</span>
        <span>Rations: <strong>{rations}</strong></span>
      </header>
      <div className="map-scroll">
        <div className="world-map">
          {world.roads.map(road => {
            const from = world.cities.find(c => c.id === road.from);
            const to = world.cities.find(c => c.id === road.to);
            if (!from || !to) return null;
            const near = road.from === player.cityId || road.to === player.cityId;
            return <div key={`${road.from}:${road.to}`}
              className={`map-road ${near ? 'nearby' : ''} ${route === road ? 'selected' : ''}`}
              style={{ clipPath: roadShape(from, to) }} aria-hidden="true" />;
          })}
          {world.cities.map(city => {
            const market = world.cityStates[city.id]?.market;
            const drought = activeDrought(world, city.id);
            const neighboring = !!getRoad(player.cityId, city.id, world.roads);
            const isCurrent = city.id === player.cityId;
            const isSelected = city.id === selectedCityId;
            const prices = [
              ...(market?.cheap ?? []).map((id: GoodId) => ({ id, price: 1 })),
              ...(market?.exp ?? []).map((id: GoodId) => ({ id, price: 4 })),
            ];
            return (
              <button type="button" key={city.id}
                className={`map-city ${isCurrent ? 'current' : ''} ${neighboring ? 'neighbor' : ''} ${isSelected ? 'selected' : ''}`}
                style={{ left: `${city.x*100}%`, top: `${city.y*100}%` }}
                onClick={() => setSelectedCity(city.id)}
                aria-label={city.name + (isCurrent ? ', current city' : neighboring ? ', direct road' : '')}
                aria-pressed={isSelected}>
                <span className="map-marker">
                  {hasCityArtwork(city.id) ? <img src={getCityIcon(city.id)} alt="" /> :
                    <span>{city.name.split(' ').map(word => word[0]).join('')}</span>}
                </span>
                <span className="map-city-label">{city.name}</span>
                <span className="map-goods">
                  {prices.map(({ id, price }) => (
                    <span key={id} className={`map-good ${price === 1 ? 'cheap' : 'expensive'}`}
                      title={`${GOODS[id]}: value ${price}`}>
                      <img src={getGoodImage(id)} alt={GOODS[id]} />{price}
                    </span>
                  ))}
                </span>
                {drought && <span className="map-event">Drought</span>}
              </button>
            );
          })}
        </div>
      </div>
      <section className="map-footer">
        <div className="map-route-info" aria-live="polite">
          {selected ? (
            <>
              <strong>{selected.name}</strong>
              {route ? <span>{route.length} day(s) · {route.length} ration(s) · {Math.round(route.risk*100)}% ambush risk</span> :
                <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
              {route && !canTravel && <span className="map-warning">Not enough rations for this road</span>}
            </>
          ) : <span>Select a settlement to inspect its route.</span>}
        </div>
        <div className="map-actions">
          <button className="btn return-btn" onClick={() => setScreen('city')}>Return to City</button>
          <button className="btn guard-btn" disabled={!canTravel} onClick={() => setScreen('guards')}>Hire Guards</button>
          <button className="btn travel-btn" disabled={!canTravel} onClick={() => selected && startTravel(selected.id)}>
            Travel{route ? ` (${route.length} ration(s))` : ''}
          </button>
        </div>
      </section>
    </div>
  );
};

export default MapScreen;
