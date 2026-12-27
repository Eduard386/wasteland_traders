import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId, type Road } from '../lib/types';
import { getRoad } from '../lib/graph';
import { rationCount, quoteGuards, travelSupplyCost, travelSuppliesPerDay } from '../lib/travel';
import GoodCardThumbnail from './GoodCardThumbnail';
import { getAssetPath } from '../utils/assets';
import { deskView, journeyPosition, type TripPresentation } from '../lib/tripPresentation';
import { dayLabel } from '../lib/reportDates';
import { MAP_NOTE_KINDS, roadKey, type MapNoteKind } from '../lib/mapNotes';
import './MapScreen.css';

type Point = Pick<City, 'x' | 'y'>;
type PickedNote = { kind: MapNoteKind; roadId?: string };
type RoadDrawing = { road: Road; id: string; points: Point[]; label: string };
type DragState = { note: PickedNote; x: number; y: number; moved: boolean; pointerId: number };
const NOTE_LABELS: Record<MapNoteKind, string> = {
  raiders: 'Raiders', rangers: 'Rangers', washout: 'Washout', caravan: 'Caravan',
};

// The sheet reserves its left side for the notebook. Coordinates below
// refer only to the uncovered graph area; topology remains unchanged.
const portraitPoint = (city: Point): Point => ({ x: 1 - city.y, y: city.x });
function roadPoints(from: Point, to: Point, road: Road): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const bend = (road.length > 1 ? .025 : .012) * (road.from.localeCompare(road.to) < 0 ? 1 : -1);
  const at = (t: number, offset = 0) => ({ x: from.x + dx*t - dy/length*offset, y: from.y + dy*t + dx/length*offset });
  return [from, at(.27, bend*.7), at(.5, bend), at(.75, bend*.45), to];
}
const roadPath = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'} ${p.x*1000} ${p.y*1000}`).join(' ');

// Distances are in displayed pixels, so touch and mouse targets have the
// same forgiving radius irrespective of the canvas aspect ratio.
function segmentDistance(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x-a.x, dy = b.y-a.y;
  const t = Math.max(0, Math.min(1, ((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-a.x-t*dx, y-a.y-t*dy);
}

function NoteFigure({ kind }: { kind: MapNoteKind }) {
  return <img className="note-figure" src={getAssetPath(`map_figures/${kind}.webp`)}
    alt="" aria-hidden="true" draggable={false} />;
}

function JourneyMarker({drawing, trip, onMidpoint, onComplete}: {drawing: RoadDrawing; trip: TripPresentation; onMidpoint: () => void; onComplete: () => void}) {
  const phase = trip.encounter?.phase;
  const [progress, setProgress] = useState(phase === 'paused' || phase === 'resolved' ? .5 : 0);
  useEffect(() => {
    if (phase === 'paused') return;
    const from = phase === 'resolved' ? .5 : 0;
    const to = phase === 'approaching' ? .5 : 1;
    const finished = phase === 'approaching' ? onMidpoint : onComplete;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = setTimeout(finished, 250);
      return () => clearTimeout(timer);
    }
    const duration = (1000 + 900 * trip.duration) * (to-from);
    let frame = 0;
    const start = performance.now();
    const animate = (now: number) => {
      const fraction = Math.min(1, (now-start)/duration);
      setProgress(from + (to-from)*fraction);
      if (fraction < 1) frame = requestAnimationFrame(animate);
      else finished();
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [phase, trip.duration, onMidpoint, onComplete]);
  const point = journeyPosition(drawing.points, drawing.road.from !== trip.from, phase === 'paused' ? .5 : progress, trip);
  return <span className="journey-marker" role="img" aria-label="Your travelling caravan" style={{left: `${point.x*100}%`, top: `${point.y*100}%`}} />;
}

function MapScreen({ pendingTrade = false }: { pendingTrade?: boolean }) {
  const state = useGameStore();
  const { currentScreen, setScreen, startTravel, pauseEncounter, completeTravel, selectedCityId, setSelectedCity, mapNotes, placeNote, removeNote, trip } = state;
  const { world, player } = deskView(state.world, state.player, trip);
  const traveling = currentScreen === 'travel';
  const selectedId = trip?.to ?? selectedCityId;
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const roadsRef = useRef<SVGSVGElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [picked, setPicked] = useState<PickedNote | null>(null);
  const [ghost, setGhost] = useState<(PickedNote & {x: number; y: number}) | null>(null);
  const [dropRoad, setDropRoad] = useState<string | null>(null);
  const current = world.cities.find(c => c.id === player.cityId);
  const currentX = current && 1-current.y, currentY = current?.x;
  useEffect(() => {
    const pane = scrollRef.current, canvas = canvasRef.current;
    if (!pane || !canvas || currentX === undefined || currentY === undefined) return;
    pane.scrollTo({ left: currentX * canvas.clientWidth - pane.clientWidth / 2,
      top: currentY * canvas.clientHeight - pane.clientHeight / 2 });
  }, [currentX, currentY]);

  const drawings: RoadDrawing[] = world.roads.flatMap(road => {
    const from = world.cities.find(c => c.id === road.from), to = world.cities.find(c => c.id === road.to);
    return from && to ? [{ road, id: roadKey(road), points: roadPoints(portraitPoint(from), portraitPoint(to), road), label: `${from.name} — ${to.name}` }] : [];
  });
  useEffect(() => {
    if (traveling && window.matchMedia('(max-width: 980px)').matches) {
      scrollRef.current?.scrollIntoView({block:'center', inline:'nearest'});
    }
  }, [traveling]);
  const tripDrawing = trip ? drawings.find(d => d.id === roadKey({from:trip.from,to:trip.to})) : undefined;
  useEffect(() => {
    if (traveling && trip && !tripDrawing) {
      if (trip.encounter?.phase === 'approaching') pauseEncounter();
      else if (trip.encounter?.phase !== 'paused') completeTravel();
    }
  }, [traveling, trip, tripDrawing, completeTravel, pauseEncounter]);
  const nearRoad = (x: number, y: number): string | null => {
    const rect = canvasRef.current?.getBoundingClientRect(), pane = scrollRef.current?.getBoundingClientRect();
    const matrix = roadsRef.current?.getScreenCTM();
    if (!rect || !pane || !matrix || x < Math.max(rect.left, pane.left) || x > Math.min(rect.right, pane.right) ||
      y < Math.max(rect.top, pane.top) || y > Math.min(rect.bottom, pane.bottom)) return null;
    // The atlas is tilted. Project the actual printed road coordinates into
    // viewport pixels, rather than stretching them over an axis-aligned box.
    const screenPoint = (p: Point): Point => ({
      x: 1000*(p.x*matrix.a+p.y*matrix.c)+matrix.e,
      y: 1000*(p.x*matrix.b+p.y*matrix.d)+matrix.f,
    });
    let nearest: string | null = null, best = 30;
    for (const drawing of drawings) {
      const points = drawing.points.map(screenPoint);
      const distance = Math.min(...points.slice(1).map((p, i) =>
        segmentDistance(x, y, points[i], p)));
      if (distance < best) { nearest = drawing.id; best = distance; }
    }
    return nearest;
  };
  const pick = (note: PickedNote) => setPicked(prev =>
    prev?.kind === note.kind && prev.roadId === note.roadId ? null : note);
  const put = (note: PickedNote, id: string) => {
    placeNote(note.kind, id, note.roadId);
    setPicked(null);
  };
  const clearDrag = () => { dragRef.current = null; setGhost(null); setDropRoad(null); };
  const tokenEvents = (note: PickedNote) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !e.isPrimary || dragRef.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { note, x: e.clientX, y: e.clientY, moved: false, pointerId: e.pointerId };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.moved && Math.hypot(e.clientX-drag.x, e.clientY-drag.y) < 6) return;
      if (!drag.moved) setPicked(null);
      drag.moved = true;
      setGhost({ ...drag.note, x: e.clientX, y: e.clientY });
      setDropRoad(nearRoad(e.clientX, e.clientY));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.moved) pick(drag.note);
      else {
        const id = nearRoad(e.clientX, e.clientY);
        const tray = trayRef.current?.getBoundingClientRect();
        if (id) put(drag.note, id);
        else if (drag.note.roadId && tray && e.clientX >= tray.left && e.clientX <= tray.right &&
          e.clientY >= tray.top && e.clientY <= tray.bottom) {
          removeNote(drag.note.kind, drag.note.roadId);
          setPicked(null);
        }
      }
      clearDrag();
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => { if (dragRef.current?.pointerId === e.pointerId) clearDrag(); },
    onLostPointerCapture: (e: ReactPointerEvent<HTMLButtonElement>) => { if (dragRef.current?.pointerId === e.pointerId) clearDrag(); },
    // Pointer clicks are handled on pointer-up; keyboard and assistive
    // technology clicks have no pointer sequence.
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail === 0) pick(note); },
  });
  const selected = world.cities.find(city => city.id === selectedId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const canTravel = !!route && rationCount(player.inv) >= travelSupplyCost(player.inv, route.length);
  const escortOpen = currentScreen === 'guards';
  const quote = escortOpen && selected ? quoteGuards(world, player, selected.id) : null;
  const selectCity = (id: string) => {
    if (traveling) return;
    if (escortOpen) setScreen('city');
    setPicked(null);
    setSelectedCity(id);
  };

  return (
    <div className="map-screen" onKeyDown={e => { if (e.key === 'Escape') { setPicked(null); clearDrag(); } }}>
      <div ref={scrollRef} className="map-scroll" tabIndex={0} aria-label="Scrollable world map">
        <div ref={canvasRef} className={`world-map ${!traveling && picked ? 'placing-note' : ''}`}
          onClick={e => { if (e.target === e.currentTarget || e.target === roadsRef.current) setPicked(null); }}>
          <svg ref={roadsRef} className="map-roads" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Roads">
            {drawings.map(({road, id, points, label}) => {
              const isNear = road.from === player.cityId || road.to === player.cityId;
              const path = roadPath(points);
              return <g key={id}>
                <path d={path} className="map-road-outline" vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className={`map-road ${isNear ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${dropRoad === id ? 'drop-target' : ''}`} vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className="road-hit" vectorEffect="non-scaling-stroke" data-road-id={id}
                  tabIndex={picked && !traveling ? 0 : -1} role="button" aria-label={`Place note on ${label}`}
                  onClick={() => !traveling && picked && put(picked, id)}
                  onKeyDown={e => { if (!traveling && picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); put(picked, id); } }} />
              </g>;
            })}
          </svg>
          {world.cities.map(city => {
            const point = portraitPoint(city);
            const neighboring = !!getRoad(player.cityId, city.id, world.roads);
            const isCurrent = city.id === player.cityId;
            const isHere = isCurrent && !traveling;
            const isSelected = city.id === selectedId;
            return (
              <button type="button" key={city.id}
                className={`map-city ${isHere ? 'current' : isCurrent ? 'departure' : neighboring ? 'neighbor' : 'distant'} ${isSelected ? 'selected' : ''}`}
                style={{ left: `${point.x*100}%`, top: `${point.y*100}%` }}
                onClick={() => selectCity(city.id)} disabled={traveling}
                aria-label={city.name + (isHere ? ', current city' : isCurrent ? ', departure city' : neighboring ? ', direct road' : '')}
                aria-current={isHere ? 'location' : undefined}
                aria-pressed={isSelected}>
                <span className="map-marker" aria-hidden="true" />
                <span className="map-city-label">{city.name}</span>
                {isHere && <span className="map-here" aria-hidden="true">You are here</span>}
              </button>
            );
          })}
          {drawings.map(({id, points, label}) => {
            const notes = mapNotes.filter(note => note.roadId === id);
            if (!notes.length) return null;
            return <div key={id} className="road-notes" style={{left: `${points[2].x*100}%`, top: `${points[2].y*100}%`}}>
              {notes.map(note => {
                const age = Math.max(0, world.tick-note.markedAt);
                const active = picked?.kind === note.kind && picked.roadId === id;
                const description = `${NOTE_LABELS[note.kind]} · ${label} · marked ${dayLabel(note.markedAt)}`;
                return <button type="button" key={note.kind} data-note-road={id} data-note-kind={note.kind}
                  className={`map-token placed-token token-${note.kind} ${active ? 'picked' : ''} ${ghost?.kind === note.kind && ghost.roadId === id ? 'drag-source' : ''}`}
                  style={{ opacity: active ? 1 : Math.max(.48, 1-age*.13) }}
                  aria-label={description} aria-pressed={active} disabled={traveling}
                  {...tokenEvents({kind: note.kind, roadId: id})}>
                  <NoteFigure kind={note.kind} />
                </button>;
              })}
            </div>;
          })}
          {traveling && trip && tripDrawing && <JourneyMarker drawing={tripDrawing} trip={trip} onMidpoint={pauseEncounter} onComplete={completeTravel} />}
        </div>
      </div>
      <div ref={trayRef} className="map-note-tray" aria-label="Personal map notes">
        <div className="token-palette">
          {MAP_NOTE_KINDS.map(kind => <button type="button" key={kind}
            disabled={traveling} className={`palette-token token-${kind} ${picked?.kind === kind && !picked.roadId ? 'picked' : ''} ${ghost?.kind === kind && !ghost.roadId ? 'drag-source' : ''}`}
            aria-label={`Add ${NOTE_LABELS[kind]} note`} aria-pressed={picked?.kind === kind && !picked.roadId}
            {...tokenEvents({kind})}>
            <span className="map-token"><NoteFigure kind={kind} /></span>
            <span>{NOTE_LABELS[kind]}</span>
          </button>)}
        </div>
      </div>
      <section className="map-footer">
        <div className="map-route-info" aria-live="polite">
          {traveling && trip ? <>
            <strong>{current?.name} → {selected?.name}</strong>
            <span>{trip.encounter?.phase === 'paused' ? 'Stopped on the road' : trip.encounter?.phase === 'resolved' && trip.encounter.returned ? 'Returning' : 'Travelling'} · {trip.duration} {trip.duration === 1 ? 'day' : 'days'}</span>
          </> : selected ? <>
            <strong>{selected.name}</strong>
            {route ? <span>{route.length} {route.length === 1 ? 'day' : 'days'} · {travelSuppliesPerDay(player.inv)} Food or Water per day</span> :
              <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
            {route && !canTravel && <span className="map-warning">Not enough Food or Water for this road (need {travelSupplyCost(player.inv, route.length)})</span>}
            {route && pendingTrade && <span className="map-warning">Finish or clear your barter before departure.</span>}
          </> : <span>Select a settlement to inspect its route.</span>}
        </div>
        {escortOpen ? <div className="escort-offer">
          {quote ? <>
            <span>Escort payment</span>
            <div className="escort-payment">
              {Object.entries(quote.items).map(([id,count]) => <span key={id}><GoodCardThumbnail goodId={id} pile="escort" count={count} alt={GOODS[id as GoodId]} /> ×{count}</span>)}
            </div>
          </> : <span>Not enough cargo to pay for an escort.</span>}
          <div className="map-actions">
            <button type="button" className="btn guard-btn" onClick={() => setScreen('city')}>Decline</button>
            <button type="button" className="btn travel-btn" disabled={!quote || pendingTrade} onClick={() => {
              if (selected && !startTravel(selected.id, true)) setScreen('city');
            }}>Agree &amp; travel</button>
          </div>
        </div> : <div className="map-actions">
          <button type="button" className="btn guard-btn" disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && setScreen('guards')}>Hire Guards</button>
          <button type="button" className="btn travel-btn" disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && startTravel(selected.id)}>
            {traveling ? 'Travelling…' : `Travel${route ? ` (${route.length} ${route.length === 1 ? 'day' : 'days'})` : ''}`}
          </button>
        </div>}
      </section>
      {!traveling && ghost && createPortal(<div className={`map-token drag-token token-${ghost.kind}`} style={{left: ghost.x, top: ghost.y}} aria-hidden="true"><NoteFigure kind={ghost.kind}/></div>, document.body)}
    </div>
  );
}

export default MapScreen;
