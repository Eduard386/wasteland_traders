import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId, type Road } from '../lib/types';
import { activeDrought } from '../lib/worldEvents';
import { getRoad } from '../lib/graph';
import { rationCount } from '../lib/travel';
import { GOOD_IDS, ECONOMIES, stockOf } from '../lib/markets';
import { getCityIcon, getCityImage, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import { estimatedRoadRisk, lastDroughtReport, latestThreatReport, lastWashoutReport, knownCaravans, touchesCity, lastBreakdownReport, lastEpidemicReport, lastFireReport, lastHarvestReport } from '../lib/radio';
import { knownMarketRumors, marketRumorLabel } from '../lib/marketRumors';
import { dayLabel, observationAge, observationDate } from '../lib/reportDates';
import { activeHarvest } from '../lib/harvest';
import { activeFire } from '../lib/fire';
import { activeEpidemic } from '../lib/epidemic';
import { activeBreakdown } from '../lib/industry';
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
  const [ledger, setLedger] = useState(false);
  const [filter, setFilter] = useState<{ from: string; to: string } | null>(null);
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
  const rations = rationCount(player.inv);
  const canTravel = !!route && !closed && rations >= route.length;
  const cityName = (id: string) => world.cities.find(c => c.id === id)?.name ?? id;
  const caravans = knownCaravans(world, player);
  const initials = (id: string) => cityName(id).split(' ').map(word => word[0]).join('');
  const listed = filter ? caravans.filter(c => c.from === filter.from && c.to === filter.to) : caravans;
  const recentLosses = (player.reports ?? []).filter(l => l.kind === 'freight_loss' && touchesCity(l, player.cityId) && (!filter || l.from === filter.from && l.to === filter.to));
  const routeIntel = route ? latestThreatReport(player, route) : undefined;
  const selectedRumors = selected && selected.id !== player.cityId ? knownMarketRumors(world, player, selected.id) : [];
  const inbound = selected ? caravans.filter(caravan => caravan.to === selected.id) : [];

  return (
    <div className="map-screen">
      <header className="map-header">
        <span><strong>{current?.name}</strong> · {dayLabel(world.tick)}</span>
        <button className="map-freight-header" aria-expanded={ledger} onClick={() => { setLedger(!ledger || !!filter); setFilter(null); }}>Caravan reports: <strong>{caravans.length}</strong> ▾</button>
        <span>Rations: <strong>{rations}</strong></span>
      </header>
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
            const traffic = caravans.filter(c =>
              (c.from === road.from && c.to === road.to) || (c.from === road.to && c.to === road.from));
            const raidReport = latestThreatReport(player, road);
            const threatened = raidReport?.kind === 'raiders' && raidReport.change === 'started';
            const patrolled = raidReport?.kind === 'patrol' && raidReport.change === 'started';
            const directions = [[road.from, road.to], [road.to, road.from]]
              .map(([start, end]) => ({ start, end, cargo: traffic.filter(c => c.from === start) }))
              .filter(group => group.cargo.length);
            const dx = to.x - from.x, dy = to.y - from.y;
            const length = Math.hypot(dx, dy);
            // Separate opposite directions into parallel lanes.
            const nx = -dy / length, ny = dx / length;
            return (
              <div key={`${road.from}:${road.to}`} className="map-road-group">
                {points.slice(1).map((point, i) => (
                  <div key={i} className={`map-road ${near ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${washed ? 'closed' : threatened ? 'raiders' : patrolled ? 'patrolled' : ''}`}
                    style={{ clipPath: roadShape(points[i], point) }} aria-hidden="true" />
                ))}
                {washed && <span className="road-closed-marker" style={{ left: `${points[2].x*100}%`, top: `${points[2].y*100}%` }}
                  title={`Closure reported ${dayLabel(washout?.day)}: ${from.name} — ${to.name}`} aria-label={`Road reported closed: ${from.name} — ${to.name}`}>×</span>}
                {threatened && !washed && <span className="road-raid-marker" style={{left: `${points[2].x*100}%`, top: `${points[2].y*100}%`}} title={`Raiders reported ${dayLabel(raidReport?.day)}; current conditions unknown`}>!</span>}
                {patrolled && !washed && <span className="road-raid-marker road-patrol-marker" style={{left: `${points[2].x*100}%`, top: `${points[2].y*100}%`}} title={`Rangers reported ${dayLabel(raidReport?.day)}; current conditions unknown`}>✓</span>}
                {directions.map(({start, end, cargo}, index) => {
                  // A dated sighting at a fixed midpoint, not real movement.
                  const point = {x: from.x + dx * .5, y: from.y + dy * .5};
                  const variety = Math.max(...directions.map(group => new Set(group.cargo.map(c => c.good)).size));
                  const manifestWidth = Math.min(162, Math.max(126, variety * 50 + 12));
                  const laneGap = Math.min((manifestWidth / 2 + 8) / Math.max(.001, Math.abs(nx)),
                    (variety > 2 ? 49 : 35) / Math.max(.001, Math.abs(ny)));
                  const offset = directions.length > 1 ? (index === 0 ? -laneGap : laneGap) : washed || threatened || patrolled ? -33 : 0;
                  const observed = Math.max(...cargo.map(c => c.day));
                  const label = `${cityName(start)} → ${cityName(end)}: ${[...new Set(cargo.map(c => GOODS[c.good]))].join(', ')} · observed ${observationDate(world.tick, observed)}`;
                  return <button type="button" key={start} className="map-freight-marker"
                    style={{left: `calc(${point.x*100}% + ${nx*offset}px)`, top: `calc(${point.y*100}% + ${ny*offset}px)`}}
                    title={label} aria-label={label}
                    onClick={() => { setFilter({from: start, to: end}); setLedger(true); }}>
                    <span className="freight-direction">{initials(start)} <b>→</b> {initials(end)} · {observationAge(world.tick, observed)}</span>
                    <span className="freight-cargo">
                      {GOOD_IDS.map(good => {
                        return cargo.some(c => c.good === good) ? <span key={good}><img src={getGoodImage(good)} alt={GOODS[good]}/></span> : null;
                      })}
                    </span>
                  </button>;
                })}
              </div>
            );
          })}
          {world.cities.map(city => {
            const state = city.id === player.cityId ? world.cityStates[city.id] : undefined;
            const market = state?.market;
            const stock = state && stockOf(state);
            const droughtReport = lastDroughtReport(player, city.id);
            const drought = city.id === player.cityId ? !!activeDrought(world, city.id) : droughtReport?.kind === 'drought' && droughtReport.change === 'started';
            const failure = city.id === player.cityId ? activeBreakdown(world, city.id) : undefined;
            const failureReport = lastBreakdownReport(player, city.id);
            const knownFailure = city.id === player.cityId ? failure :
              failureReport?.kind === 'breakdown' && failureReport.change === 'started' ? failureReport : undefined;
            const outbreakReport = lastEpidemicReport(player, city.id);
            const knownOutbreak = city.id === player.cityId ? activeEpidemic(world, city.id) :
              outbreakReport?.kind === 'epidemic' && outbreakReport.change === 'started' ? outbreakReport : undefined;
            const fireReport = lastFireReport(player, city.id);
            const knownFire = city.id === player.cityId ? activeFire(world, city.id) :
              fireReport?.kind === 'fire' && fireReport.change === 'started' ? fireReport : undefined;
            const harvestReport = lastHarvestReport(player, city.id);
            const knownHarvest = city.id === player.cityId ? activeHarvest(world, city.id) :
              harvestReport?.kind === 'harvest' && harvestReport.change === 'started' ? harvestReport : undefined;
            const eventLabels = [
              knownHarvest ? `Harvest${city.id !== player.cityId ? ` · ${observationAge(world.tick, harvestReport?.day)}` : ''}` : null,
              knownFire ? `Fire${city.id !== player.cityId ? ` · ${observationAge(world.tick, fireReport?.day)}` : ''}` : null,
              knownOutbreak ? `Sickness${city.id !== player.cityId ? ` · ${observationAge(world.tick, outbreakReport?.day)}` : ''}` : null,
              drought ? city.id === player.cityId ? 'Drought' : `Drought · ${observationAge(world.tick, droughtReport?.day)}` : null,
              knownFailure ? `${GOODS[knownFailure.good]} halted${city.id !== player.cityId ? ` · ${observationAge(world.tick, failureReport?.day)}` : ''}` : null,
            ].filter(Boolean);
            const directRoad = getRoad(player.cityId, city.id, world.roads);
            const blockingReport = directRoad ? lastWashoutReport(player, directRoad) : undefined;
            const blocked = blockingReport?.kind === 'washout' && blockingReport.change === 'started';
            const neighboring = !!directRoad && !blocked;
            const isCurrent = city.id === player.cityId;
            const isSelected = city.id === selectedCityId;
            const rumors = isCurrent ? [] : knownMarketRumors(world, player, city.id);
            const marketSignals = [
              ...(market?.cheap ?? []).map((id: GoodId) => ({ id, tier: 'cheap' })),
              ...(market?.exp ?? []).map((id: GoodId) => ({ id, tier: 'expensive' })),
            ];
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
                  {!isCurrent && rumors.slice(0,2).map(r => (
                    <span key={r.id} className={`map-good market-rumor rumor-${r.condition}`} title={`${GOODS[r.good]}: ${marketRumorLabel(r)} observed ${observationDate(world.tick, r.day)}; current stock and price unknown`}>
                      <img src={getGoodImage(r.good)} alt={GOODS[r.good]} /><span>{r.condition === 'scarce' ? '!' : r.condition === 'abundant' ? '+' : '~'}<small>{observationAge(world.tick, r.day)}</small></span>
                    </span>
                  ))}
                  {!isCurrent && !rumors.length && (ECONOMIES[city.id]?.produces ?? []).map(id => <span key={id} className="map-good specialty" title={`Typically produces ${GOODS[id]}; current stock and price unknown`}><img src={getGoodImage(id)} alt={GOODS[id]}/></span>)}
                  {marketSignals.map(({ id, tier }) => (
                    <span key={id} className={`map-good ${tier}`}
                      title={`${GOODS[id]}: ${stock?.[id] ?? 0} in stock`}>
                      <img src={getGoodImage(id)} alt={GOODS[id]} />{stock?.[id] === 0 ? '×' : null}
                    </span>
                  ))}
                </span>
                {eventLabels.length > 0 && <span className="map-event map-event-stack">{eventLabels.map(label => <span key={label} className={label?.startsWith('Harvest') ? 'map-harvest-label' : undefined}>{label}</span>)}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {ledger && <aside className="caravan-ledger" aria-label="Caravan reports">
        <div className="ledger-heading"><strong>{filter ? `${cityName(filter.from)} → ${cityName(filter.to)}` : 'Intercepted caravan reports'}</strong><button onClick={() => setLedger(false)} aria-label="Close caravan ledger">×</button></div>
        {filter && <button className="ledger-all" onClick={() => setFilter(null)}>Show all local reports</button>}
        {listed.length === 0 && <p>No recent intercepted sightings on these roads. Unreported traffic may exist.</p>}
        {listed.map(c => <div className="ledger-row" key={c.id}>
          <img src={getGoodImage(c.good)} alt=""/>
          <div><strong>{GOODS[c.good]}</strong>
            <span>{cityName(c.from)} → {cityName(c.to)}</span>
            <small>Observed {observationDate(world.tick, c.day)} · Quantity, current position and arrival unknown</small>
          </div>
        </div>)}
        {recentLosses.length > 0 && <div className="ledger-losses"><strong>Road watch — losses</strong>{recentLosses.slice(-8).reverse().map(l => l.kind === 'freight_loss' && <p key={l.id}>{dayLabel(l.day)} · {cityName(l.from)} → {cityName(l.to)} · {GOODS[l.good]} convoy attacked; losses unknown</p>)}</div>}
      </aside>}
      <section className="map-footer">
        <div className="map-route-info" aria-live="polite">
          {selected ? (
            <>
              <strong>{selected.name}</strong>
              {closed ? <span className="map-warning">Closure reported {dayLabel(closureReport?.day)} — passage may have changed. Check before departing.</span> :
                route ? <span>{route.length} day(s) · {route.length} ration(s) · {Math.round(estimatedRoadRisk(player, route)*100)}% estimated ambush risk</span> :
                <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
              {route && !closed && <span className={routeIntel?.kind === 'raiders' && routeIntel.change === 'started' ? 'map-warning' : 'map-inbound'}>
                {routeIntel?.kind === 'raiders' || routeIntel?.kind === 'patrol' ? `${routeIntel.kind === 'patrol' ? (routeIntel.change === 'started' ? 'Rangers patrolling' : 'Patrol withdrawn') : (routeIntel.change === 'started' ? 'Raiders reported' : 'Raiders moved on')} · ${dayLabel(routeIntel.day)}; current conditions unknown.` : 'Ordinary road risk; no intercepted threat report.'}
              </span>}
              {closureReport?.kind === 'washout' && closureReport.change === 'ended' && <span className="map-inbound">Passage reported open · {dayLabel(closureReport.day)}</span>}
              {route && !closed && !canTravel && <span className="map-warning">Not enough rations for this road</span>}
              {selected.id !== player.cityId && <div className="map-market-intel">
                <span className="map-market-specialty">Usually produces: {(ECONOMIES[selected.id]?.produces ?? []).map(g => GOODS[g]).join(', ') || 'Unknown'}</span>
                {selectedRumors.length ? <div className="map-market-rumors">
                  {selectedRumors.map(r => <span key={r.id} className={`route-rumor rumor-${r.condition}`} title={`Observed ${observationDate(world.tick, r.day)}; not a live quotation`}>
                    <img src={getGoodImage(r.good)} alt="" />{GOODS[r.good]} · {marketRumorLabel(r)} · {observationAge(world.tick, r.day)}
                  </span>)}
                </div> : <span>No recent market reports.</span>}
                {selectedRumors.length > 0 && <span>Reported conditions, not live prices or guaranteed stock.</span>}
              </div>}
              {inbound.length > 0 && <span className="map-inbound">Reported en route: {[...new Set(inbound.map(c => GOODS[c.good]))].join(', ')} · Arrival unknown</span>}
            </>
          ) : <span>Select a settlement to inspect its route.</span>}
        </div>
        <div className="map-actions">
          <button className="btn return-btn" onClick={() => setScreen('city')}>Return to City</button>
          <button className="btn guard-btn" disabled={!canTravel} onClick={() => selected && checkPassage(selected.id) && setScreen('guards')}>Hire Guards</button>
          <button className="btn travel-btn" disabled={!route || (!closed && !canTravel)} onClick={() => selected && (closed ? checkPassage(selected.id) : startTravel(selected.id))}>
            {closed ? 'Check passage' : `Travel${route ? ` (${route.length} ration(s))` : ''}`}
          </button>
        </div>
      </section>
    </div>
  );
};

export default MapScreen;
