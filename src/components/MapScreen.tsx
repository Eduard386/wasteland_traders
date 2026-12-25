import { useEffect } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId, type Road } from '../lib/types';
import { activeDrought, activeWashout, isRoadClosed } from '../lib/worldEvents';
import { getRoad } from '../lib/graph';
import { rationCount } from '../lib/travel';
import { stockOf } from '../lib/markets';
import { caravanDelayed, cargoSummary } from '../lib/freight';
import { getCityIcon, getCityImage, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import './MapScreen.css';

type Point = Pick<City, 'x' | 'y'>;

// Subtle angular bends follow the rough character of the terrain map.
// A path consists of four short sections with identical visual styling.
function roadPoints(from: Point, to: Point, road: Road): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const bend = (road.length > 1 ? .025 : .012) *
    (road.from.localeCompare(road.to) < 0 ? 1 : -1);
  const at = (t: number, offset = 0) => ({
    x: from.x + dx*t - dy/length*offset,
    y: from.y + dy*t + dx/length*offset,
  });
  return [from, at(.27, bend*.7), at(.5, bend), at(.75, bend*.45), to];
}
function roadShape(from: Point, to: Point): string {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length * .0027, ny = dx / length * .0027;
  return `polygon(${(from.x+nx)*100}% ${(from.y+ny)*100}%, ${(to.x+nx)*100}% ${(to.y+ny)*100}%, ${(to.x-nx)*100}% ${(to.y-ny)*100}%, ${(from.x-nx)*100}% ${(from.y-ny)*100}%)`;
}

const MapScreen = () => {
  const { world, player, setScreen, startTravel, selectedCityId, setSelectedCity } = useGameStore();
  useEffect(() => { setSelectedCity(null); }, [setSelectedCity]);
  const current = world.cities.find(city => city.id === player.cityId);
  const selected = world.cities.find(city => city.id === selectedCityId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const closed = route ? isRoadClosed(world, route) : false;
  const report = activeWashout(world);
  const rations = rationCount(player.inv);
  const canTravel = !!route && !closed && rations >= route.length;
  const cityName = (id: string) => world.cities.find(c => c.id === id)?.name ?? id;
  const caravans = world.caravans ?? [];
  const delayed = caravans.filter(caravan => caravanDelayed(world, caravan, road => isRoadClosed(world, road))).length;
  const inbound = selected ? caravans.filter(caravan => caravan.destination === selected.id) : [];

  return (
    <div className="map-screen">
      <header className="map-header">
        <span><strong>{current?.name}</strong> · Day {world.tick}</span>
        {report && <span className="map-closure-news" role="status">Road washed out: {cityName(report.from)} — {cityName(report.to)}</span>}
        <span className="map-freight-header">Freight: <strong>{caravans.length}</strong> caravans{delayed > 0 && <span className="map-warning"> · {delayed} delayed</span>}</span>
        <span>Rations: <strong>{rations}</strong></span>
      </header>
      <div className="map-scroll">
        <div className="world-map" style={{ backgroundImage: `url(${getWorldMap()})` }}>
          {world.roads.map(road => {
            const from = world.cities.find(c => c.id === road.from);
            const to = world.cities.find(c => c.id === road.to);
            if (!from || !to) return null;
            const near = road.from === player.cityId || road.to === player.cityId;
            const washed = isRoadClosed(world, road);
            const points = roadPoints(from, to, road);
            const traffic = caravans.filter(caravan => caravan.leg &&
              ((caravan.cityId === road.from && caravan.leg.to === road.to) ||
                (caravan.cityId === road.to && caravan.leg.to === road.from)));
            const trafficLabel = traffic.map(c => `${cityName(c.origin)} → ${cityName(c.destination)}: ${GOODS[c.good]} ×${c.quantity}`).join('; ');
            return (
              <div key={`${road.from}:${road.to}`} className="map-road-group">
                {points.slice(1).map((point, i) => (
                  <div key={i} className={`map-road ${near ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${washed ? 'closed' : ''}`}
                    style={{ clipPath: roadShape(points[i], point) }} aria-hidden="true" />
                ))}
                {washed && <span className="road-closed-marker" style={{ left: `${points[2].x*100}%`, top: `${points[2].y*100}%` }}
                  title={`Closed: ${from.name} — ${to.name}`} aria-label={`Road closed: ${from.name} — ${to.name}`}>×</span>}
                {traffic.length > 0 && <span className={`map-freight-marker ${washed ? 'delayed' : ''}`}
                  style={{ left: `${points[2].x*100}%`, top: `calc(${points[2].y*100}% - 24px)` }}
                  title={`${washed ? 'Delayed' : 'In transit'}: ${trafficLabel}`}>
                  ◆ {traffic.length}
                </span>}
              </div>
            );
          })}
          {world.cities.map(city => {
            const state = world.cityStates[city.id];
            const market = state?.market;
            const stock = state && stockOf(state);
            const drought = activeDrought(world, city.id);
            const directRoad = getRoad(player.cityId, city.id, world.roads);
            const blocked = directRoad ? isRoadClosed(world, directRoad) : false;
            const neighboring = !!directRoad && !blocked;
            const isCurrent = city.id === player.cityId;
            const isSelected = city.id === selectedCityId;
            const prices = [
              ...(market?.cheap ?? []).map((id: GoodId) => ({ id, price: 1 })),
              ...(market?.exp ?? []).map((id: GoodId) => ({ id, price: 4 })),
            ];
            return (
              <button type="button" key={city.id}
                className={`map-city ${isCurrent ? 'current' : ''} ${neighboring ? 'neighbor' : ''} ${isSelected ? 'selected' : ''} ${blocked ? 'blocked' : ''}`}
                style={{ left: `${city.x*100}%`, top: `${city.y*100}%` }}
                onClick={() => setSelectedCity(city.id)}
                aria-label={city.name + (isCurrent ? ', current city' : blocked ? ', road closed' : neighboring ? ', direct road' : '')}
                aria-pressed={isSelected}>
                <span className={`map-marker ${hasCityArtwork(city.id) ? '' : 'new-settlement'}`}>
                  {hasCityArtwork(city.id) ? <img src={getCityIcon(city.id)} alt="" /> :
                    <><img src={getCityImage(city.id)} alt="" /><span className="map-initials">{city.name.split(' ').map(word => word[0]).join('')}</span></>}
                </span>
                <span className="map-city-label">{city.name}</span>
                <span className="map-goods">
                  {prices.map(({ id, price }) => (
                    <span key={id} className={`map-good ${price === 1 ? 'cheap' : 'expensive'}`}
                      title={`${GOODS[id]}: ${stock?.[id] ?? 0} in stock · buy value ${price}`}>
                      <img src={getGoodImage(id)} alt={GOODS[id]} />{stock?.[id] === 0 ? '×' : price}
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
              {closed ? <span className="map-warning">Road washed out — wait for repairs or take another route.</span> :
                route ? <span>{route.length} day(s) · {route.length} ration(s) · {Math.round(route.risk*100)}% ambush risk</span> :
                <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
              {route && !closed && !canTravel && <span className="map-warning">Not enough rations for this road</span>}
              {inbound.length > 0 && <span className="map-inbound">Incoming freight: {cargoSummary(inbound)}</span>}
            </>
          ) : <span>Select a settlement to inspect its route.</span>}
        </div>
        <div className="map-actions">
          <button className="btn return-btn" onClick={() => setScreen('city')}>Return to City</button>
          <button className="btn guard-btn" disabled={!canTravel} onClick={() => setScreen('guards')}>Hire Guards</button>
          <button className="btn travel-btn" disabled={!canTravel} onClick={() => selected && startTravel(selected.id)}>
            Travel{route && !closed ? ` (${route.length} ration(s))` : ''}
          </button>
        </div>
      </section>
    </div>
  );
};

export default MapScreen;
