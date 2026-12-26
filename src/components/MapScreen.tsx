import { useEffect, useRef } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type City, type Road } from '../lib/types';
import { getRoad } from '../lib/graph';
import { rationCount } from '../lib/travel';
import { ECONOMIES } from '../lib/markets';
import { getCityIcon, getCityImage, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import { estimatedRoadRisk, lastWashoutReport } from '../lib/radio';
import { dayLabel } from '../lib/reportDates';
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
  const { world, player, setScreen, startTravel, checkPassage, selectedCityId, setSelectedCity } = useGameStore();
  useEffect(() => { setSelectedCity(null); }, [setSelectedCity]);
  const current = world.cities.find(city => city.id === player.cityId);
  const mapScroll = useRef<HTMLDivElement>(null);
  const currentX = current?.x, currentY = current?.y;
  // On a narrow pane the map retains readable markers and pans internally.
  // Start at the player's settlement instead of an arbitrary cropped edge.
  useEffect(() => {
    const pane = mapScroll.current;
    const canvas = pane?.firstElementChild;
    if (!pane || !canvas || currentX === undefined || currentY === undefined) return;
    pane.scrollTo({
      left: currentX * canvas.clientWidth - pane.clientWidth / 2,
      top: currentY * canvas.clientHeight - pane.clientHeight / 2,
    });
  }, [currentX, currentY]);
  const selected = world.cities.find(city => city.id === selectedCityId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const closureReport = route ? lastWashoutReport(player, route) : undefined;
  const closed = closureReport?.kind === 'washout' && closureReport.change === 'started';
  const canTravel = !!route && !closed && rationCount(player.inv) >= route.length;

  return (
    <div className="map-screen">
      <div ref={mapScroll} className="map-scroll" tabIndex={0} aria-label="Scrollable world map">
        <div className="world-map" style={{ backgroundImage: `url(${getWorldMap()})` }}>
          {world.roads.map(road => {
            const from = world.cities.find(c => c.id === road.from);
            const to = world.cities.find(c => c.id === road.to);
            if (!from || !to) return null;
            const near = road.from === player.cityId || road.to === player.cityId;
            const washout = lastWashoutReport(player, road);
            const washed = washout?.kind === 'washout' && washout.change === 'started';
            const points = roadPoints(from, to, road);
            return (
              <div key={`${road.from}:${road.to}`} className="map-road-group">
                {points.slice(1).map((point, i) => (
                  <div key={i} className={`map-road ${near ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${washed ? 'closed' : ''}`}
                    style={{ clipPath: roadShape(points[i], point) }} aria-hidden="true" />
                ))}
                {washed && <span className="road-closed-marker" style={{ left: `${points[2].x*100}%`, top: `${points[2].y*100}%` }}
                  title={`Closure reported ${dayLabel(washout?.day)}: ${from.name} — ${to.name}`} aria-label={`Road reported closed: ${from.name} — ${to.name}`}>×</span>}
              </div>
            );
          })}
          {world.cities.map(city => {
            const directRoad = getRoad(player.cityId, city.id, world.roads);
            const blockingReport = directRoad ? lastWashoutReport(player, directRoad) : undefined;
            const blocked = blockingReport?.kind === 'washout' && blockingReport.change === 'started';
            const neighboring = !!directRoad && !blocked;
            const isCurrent = city.id === player.cityId;
            const isSelected = city.id === selectedCityId;
            return (
              <button type="button" key={city.id}
                className={`map-city ${isCurrent ? 'current' : ''} ${neighboring ? 'neighbor' : ''} ${isSelected ? 'selected' : ''} ${blocked ? 'blocked' : ''}`}
                style={{ left: `${city.x*100}%`, top: `${city.y*100}%` }}
                onClick={() => setSelectedCity(city.id)}
                aria-label={city.name + (isCurrent ? ', current city' : blocked ? ', road reported closed' : neighboring ? ', direct road' : '')}
                aria-pressed={isSelected}>
                <span className={`map-marker ${hasCityArtwork(city.id) ? '' : 'new-settlement'}`}>
                  {hasCityArtwork(city.id) ? <img src={getCityIcon(city.id)} alt="" /> :
                    <><img src={getCityImage(city.id)} alt="" /><span className="map-initials">{city.name.split(' ').map(word => word[0]).join('')}</span></>}
                </span>
                <span className="map-city-label">{city.name}</span>
                <span className="map-goods">
                  {(ECONOMIES[city.id]?.produces ?? []).map(id => (
                    <span key={id} className="map-good specialty" title={`Typically produces ${GOODS[id]}`}>
                      <img src={getGoodImage(id)} alt={GOODS[id]} />
                    </span>
                  ))}
                </span>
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
              {closed ? <span className="map-warning">Closure reported {dayLabel(closureReport?.day)} — passage may have changed. Check before departing.</span> :
                route ? <span>{route.length} {route.length === 1 ? 'day' : 'days'} · 1 Food or Water per day · {Math.round(estimatedRoadRisk(player, route)*100)}% estimated ambush risk</span> :
                <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
              {route && !closed && !canTravel && <span className="map-warning">Not enough Food or Water for this road</span>}
            </>
          ) : <span>Select a settlement to inspect its route.</span>}
        </div>
        <div className="map-actions">
          <button className="btn return-btn" onClick={() => setScreen('city')}>Return to City</button>
          <button className="btn guard-btn" disabled={!canTravel} onClick={() => selected && checkPassage(selected.id) && setScreen('guards')}>Hire Guards</button>
          <button className="btn travel-btn" disabled={!route || (!closed && !canTravel)} onClick={() => selected && (closed ? checkPassage(selected.id) : startTravel(selected.id))}>
            {closed ? 'Check passage' : `Travel${route ? ` (${route.length} ${route.length === 1 ? 'day' : 'days'})` : ''}`}
          </button>
        </div>
      </section>
    </div>
  );
};

export default MapScreen;
