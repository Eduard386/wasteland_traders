import { useEffect, useState } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId, type Road } from '../lib/types';
import { activeDrought, activeWashout, isRoadClosed } from '../lib/worldEvents';
import { getRoad } from '../lib/graph';
import { rationCount } from '../lib/travel';
import { GOOD_IDS, stockOf } from '../lib/markets';
import { caravanDelayed, cargoSummary } from '../lib/freight';
import { getCityIcon, getCityImage, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import { estimatedRoadRisk, lastDroughtReport, lastRaidReport, lastBreakdownReport, lastEpidemicReport } from '../lib/radio';
import FieldDesk from './FieldDesk';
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
  const { world, player, setScreen, startTravel, selectedCityId, setSelectedCity } = useGameStore();
  useEffect(() => { setSelectedCity(null); }, [setSelectedCity]);
  const [ledger, setLedger] = useState(false);
  const [filter, setFilter] = useState<{ from: string; to: string } | null>(null);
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
  const initials = (id: string) => cityName(id).split(' ').map(word => word[0]).join('');
  const listed = filter ? caravans.filter(c => c.cityId === filter.from && c.leg?.to === filter.to) : caravans;
  const recentLosses = (player.reports ?? []).filter(l => l.kind === 'freight_loss' && (!filter || l.from === filter.from && l.to === filter.to));
  const routeIntel = route ? lastRaidReport(player, route) : undefined;
  const inbound = selected ? caravans.filter(caravan => caravan.destination === selected.id) : [];

  return (
    <div className="map-screen">
      <header className="map-header">
        <span><strong>{current?.name}</strong> · Day {world.tick}</span>
        {report && <span className="map-closure-news" role="status">Road washed out: {cityName(report.from)} — {cityName(report.to)}</span>}
        <FieldDesk inCity={false} />
        <button className="map-freight-header" aria-expanded={ledger} onClick={() => { setLedger(!ledger || !!filter); setFilter(null); }}>Caravans: <strong>{caravans.length}</strong>{delayed > 0 && <span className="map-warning"> · {delayed} delayed</span>} ▾</button>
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
            const raidReport = lastRaidReport(player, road);
            const threatened = raidReport?.kind === 'raiders' && raidReport.change === 'started';
            const directions = [[road.from, road.to], [road.to, road.from]]
              .map(([start, end]) => ({ start, end, cargo: traffic.filter(c => c.cityId === start) }))
              .filter(group => group.cargo.length);
            const dx = to.x - from.x, dy = to.y - from.y;
            const length = Math.hypot(dx, dy);
            // Separate opposite directions into parallel lanes.
            const nx = -dy / length, ny = dx / length;
            return (
              <div key={`${road.from}:${road.to}`} className="map-road-group">
                {points.slice(1).map((point, i) => (
                  <div key={i} className={`map-road ${near ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${washed ? 'closed' : threatened ? 'raiders' : ''}`}
                    style={{ clipPath: roadShape(points[i], point) }} aria-hidden="true" />
                ))}
                {washed && <span className="road-closed-marker" style={{ left: `${points[2].x*100}%`, top: `${points[2].y*100}%` }}
                  title={`Closed: ${from.name} — ${to.name}`} aria-label={`Road closed: ${from.name} — ${to.name}`}>×</span>}
                {threatened && !washed && <span className="road-raid-marker" style={{left: `${points[2].x*100}%`, top: `${points[2].y*100}%`}} title={`Raiders reported Day ${raidReport?.day}; current conditions unknown`}>!</span>}
                {directions.map(({start, end, cargo}, index) => {
                  // A compact manifest represents traffic in one direction.
                  // Multi-day legs shift its position as progress advances; keep
                  // it clear of settlement labels at the ends of each road.
                  const progress = cargo.reduce((sum, c) => sum + (1 - c.leg!.remaining / c.leg!.length), 0) / cargo.length;
                  const t = .32 + .36 * (start === road.from ? progress : 1 - progress);
                  const fraction = directions.length > 1 || cargo.every(c => c.leg!.length === 1) ? .5 : t;
                  const point = {x: from.x + dx * fraction, y: from.y + dy * fraction};
                  const variety = Math.max(...directions.map(group => new Set(group.cargo.map(c => c.good)).size));
                  const manifestWidth = Math.min(162, Math.max(90, variety * 50 + 12));
                  const laneGap = Math.min((manifestWidth / 2 + 8) / Math.max(.001, Math.abs(nx)),
                    (variety > 2 ? 49 : 35) / Math.max(.001, Math.abs(ny)));
                  const offset = directions.length > 1 ? (index === 0 ? -laneGap : laneGap) : washed || threatened ? -33 : 0;
                  const label = `${cityName(start)} → ${cityName(end)}: ${cargoSummary(cargo)}`;
                  return <button type="button" key={start} className={`map-freight-marker ${washed ? 'delayed' : ''}`}
                    style={{left: `calc(${point.x*100}% + ${nx*offset}px)`, top: `calc(${point.y*100}% + ${ny*offset}px)`}}
                    title={label} aria-label={label}
                    onClick={() => { setFilter({from: start, to: end}); setLedger(true); }}>
                    <span className="freight-direction">{initials(start)} <b>→</b> {initials(end)}{washed ? ' · HOLD' : ''}</span>
                    <span className="freight-cargo">
                      {GOOD_IDS.map(good => {
                        const count = cargo.filter(c => c.good === good).reduce((sum,c) => sum + c.quantity, 0);
                        return count ? <span key={good}><img src={getGoodImage(good)} alt={GOODS[good]}/>×{count}</span> : null;
                      })}
                    </span>
                  </button>;
                })}
              </div>
            );
          })}
          {world.cities.map(city => {
            const state = world.cityStates[city.id];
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
            const eventLabels = [
              knownOutbreak ? `Sickness${city.id !== player.cityId ? ` · D${outbreakReport?.day}` : ''}` : null,
              drought ? city.id === player.cityId ? 'Drought' : `Drought · D${droughtReport?.day}` : null,
              knownFailure ? `${GOODS[knownFailure.good]} halted${city.id !== player.cityId ? ` · D${failureReport?.day}` : ''}` : null,
            ].filter(Boolean);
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
                {eventLabels.length > 0 && <span className="map-event map-event-stack">{eventLabels.map(label => <span key={label}>{label}</span>)}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {ledger && <aside className="caravan-ledger" aria-label="Caravan ledger">
        <div className="ledger-heading"><strong>{filter ? `${cityName(filter.from)} → ${cityName(filter.to)}` : 'Caravan ledger'}</strong><button onClick={() => setLedger(false)} aria-label="Close caravan ledger">×</button></div>
        {filter && <button className="ledger-all" onClick={() => setFilter(null)}>Show all caravans</button>}
        {listed.length === 0 && <p>No caravans here. New shipments depart as shortages appear.</p>}
        {listed.map(c => <div className="ledger-row" key={c.id}>
          <img src={getGoodImage(c.good)} alt=""/>
          <div><strong>{GOODS[c.good]} ×{c.quantity}</strong>
            <span>{cityName(c.origin)} → {cityName(c.destination)}</span>
            <small>{c.leg ? `${cityName(c.cityId)} → ${cityName(c.leg.to)} · ${caravanDelayed(world, c, r => isRoadClosed(world,r)) ? 'Road closed' : `${c.leg.remaining} day(s) on this leg if clear`}` : c.cityId === c.destination ? 'Waiting for warehouse space' : `Waiting at ${cityName(c.cityId)} for an open route`}</small>
          </div>
        </div>)}
        {recentLosses.length > 0 && <div className="ledger-losses"><strong>Road watch — losses</strong>{recentLosses.slice(-8).reverse().map(l => l.kind === 'freight_loss' && <p key={l.id}>Day {l.day} · {cityName(l.from)} → {cityName(l.to)} · {GOODS[l.good]} ×{l.quantity} lost, bound for {cityName(l.destination)}</p>)}</div>}
      </aside>}
      <section className="map-footer">
        <div className="map-route-info" aria-live="polite">
          {selected ? (
            <>
              <strong>{selected.name}</strong>
              {closed ? <span className="map-warning">Road washed out — wait for repairs or take another route.</span> :
                route ? <span>{route.length} day(s) · {route.length} ration(s) · {Math.round(estimatedRoadRisk(player, route)*100)}% estimated ambush risk</span> :
                <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
              {route && !closed && <span className={routeIntel?.kind === 'raiders' && routeIntel.change === 'started' ? 'map-warning' : 'map-inbound'}>
                {routeIntel?.kind === 'raiders' ? `${routeIntel.change === 'started' ? 'Raiders reported' : 'Raiders moved on'} · Day ${routeIntel.day}; current conditions unknown.` : 'Ordinary road risk; no intercepted threat report.'}
              </span>}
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
