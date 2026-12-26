import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../state/store';
import { GOODS, type City, type GoodId, type Road } from '../lib/types';
import { getRoad } from '../lib/graph';
import { rationCount, quoteGuards } from '../lib/travel';
import { ECONOMIES } from '../lib/markets';
import { getCityIcon, getCityImage, getGoodImage, getWorldMap, hasCityArtwork } from '../utils/assets';
import { estimatedRoadRisk, lastWashoutReport } from '../lib/radio';
import { dayLabel } from '../lib/reportDates';
import { MAP_NOTE_KINDS, roadKey, type MapNoteKind } from '../lib/mapNotes';
import './MapScreen.css';

type Point = Pick<City, 'x' | 'y'>;
type PickedNote = { kind: MapNoteKind; roadId?: string };
type RoadDrawing = { road: Road; id: string; points: Point[]; label: string };
type DragState = { note: PickedNote; x: number; y: number; moved: boolean };
const NOTE_LABELS: Record<MapNoteKind, string> = {
  raiders: 'Raiders', rangers: 'Rangers', washout: 'Washout', caravan: 'Caravan',
};

// Rotate the existing terrain and graph together; geography and topology
// remain identical, only the presentation orientation changes.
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
function segmentDistance(x: number, y: number, a: Point, b: Point, w: number, h: number): number {
  const ax = a.x*w, ay = a.y*h, dx = (b.x-a.x)*w, dy = (b.y-a.y)*h;
  const t = Math.max(0, Math.min(1, ((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-ax-t*dx, y-ay-t*dy);
}

function NoteGlyph({ kind }: { kind: MapNoteKind }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'raiders' && <><path d="M7 14a9 9 0 1 1 18 0c0 4-3 6-4 7v4H11v-4c-1-1-4-3-4-7Z"/><path d="M13 24v-3m6 3v-3M16 17l-1 2h2"/><circle cx="12" cy="13" r="2" fill="currentColor"/><circle cx="20" cy="13" r="2" fill="currentColor"/></>}
      {kind === 'rangers' && <><path d="M16 3 21 7l7 1-2 7c-1 7-5 10-10 14C11 25 7 22 6 15L4 8l7-1Z"/><path d="m16 9 2 4 5 .7-3.5 3.3.8 4.6-4.3-2.3-4.3 2.3.8-4.6L9 13.7l5-.7Z" fill="currentColor" strokeWidth="1"/></>}
      {kind === 'washout' && <><path d="M12 3 8 12m12-9 4 9M8 21 4 29m20-8 4 8M16 4v5m0 15v4"/><path d="M3 15c4-4 5 4 9 0s5 4 9 0 5 4 8 0M3 20c4-4 5 4 9 0s5 4 9 0 5 4 8 0"/></>}
      {kind === 'caravan' && <><path d="M3 22h26M5 22V9h15v13M20 15h6l3 5v2M8 8l5-4 5 4M8 12h9v6H8Z"/><circle cx="9" cy="24" r="3" fill="currentColor"/><circle cx="24" cy="24" r="3" fill="currentColor"/></>}
    </svg>
  );
}

function MapScreen({ pendingTrade = false }: { pendingTrade?: boolean }) {
  const { world, player, currentScreen, setScreen, startTravel, checkPassage, selectedCityId, setSelectedCity, mapNotes, placeNote, removeNote } = useGameStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [picked, setPicked] = useState<PickedNote | null>(null);
  const [ghost, setGhost] = useState<{kind: MapNoteKind; x: number; y: number} | null>(null);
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
  const nearRoad = (x: number, y: number): string | null => {
    const rect = canvasRef.current?.getBoundingClientRect(), pane = scrollRef.current?.getBoundingClientRect();
    if (!rect || !pane || x < Math.max(rect.left, pane.left) || x > Math.min(rect.right, pane.right) ||
      y < Math.max(rect.top, pane.top) || y > Math.min(rect.bottom, pane.bottom)) return null;
    let nearest: string | null = null, best = 30;
    for (const drawing of drawings) {
      const distance = Math.min(...drawing.points.slice(1).map((p, i) =>
        segmentDistance(x-rect.left, y-rect.top, drawing.points[i], p, rect.width, rect.height)));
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
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { note, x: e.clientX, y: e.clientY, moved: false };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX-drag.x, e.clientY-drag.y) < 6) return;
      drag.moved = true;
      setGhost({ kind: drag.note.kind, x: e.clientX, y: e.clientY });
      setDropRoad(nearRoad(e.clientX, e.clientY));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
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
    onPointerCancel: clearDrag,
    onLostPointerCapture: clearDrag,
    // Pointer clicks are handled on pointer-up; keyboard and assistive
    // technology clicks have no pointer sequence.
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail === 0) pick(note); },
  });
  const selected = world.cities.find(city => city.id === selectedCityId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const closureReport = route ? lastWashoutReport(player, route) : undefined;
  const closed = closureReport?.kind === 'washout' && closureReport.change === 'started';
  const canTravel = !!route && !closed && rationCount(player.inv) >= route.length;
  const escortOpen = currentScreen === 'guards';
  const quote = escortOpen && selected ? quoteGuards(world, player, selected.id) : null;
  const selectCity = (id: string) => {
    if (escortOpen) setScreen('city');
    setSelectedCity(id);
  };

  return (
    <div className="map-screen" onKeyDown={e => { if (e.key === 'Escape') { setPicked(null); clearDrag(); } }}>
      <div ref={scrollRef} className="map-scroll" tabIndex={0} aria-label="Scrollable world map">
        <div ref={canvasRef} className={`world-map ${picked || ghost ? 'placing-note' : ''}`}>
          <div className="map-terrain" style={{ backgroundImage: `url(${getWorldMap()})` }} aria-hidden="true" />
          <svg className="map-roads" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Roads">
            {drawings.map(({road, id, points, label}) => {
              const isNear = road.from === player.cityId || road.to === player.cityId;
              const path = roadPath(points);
              return <g key={id}>
                <path d={path} className="map-road-outline" vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className={`map-road ${isNear ? 'nearby' : ''} ${route === road ? 'selected' : ''} ${dropRoad === id ? 'drop-target' : ''}`} vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className="road-hit" vectorEffect="non-scaling-stroke" data-road-id={id}
                  tabIndex={picked ? 0 : -1} role="button" aria-label={`Place note on ${label}`}
                  onClick={() => picked && put(picked, id)}
                  onKeyDown={e => { if (picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); put(picked, id); } }} />
              </g>;
            })}
          </svg>
          {world.cities.map(city => {
            const point = portraitPoint(city);
            const neighboring = !!getRoad(player.cityId, city.id, world.roads);
            const isCurrent = city.id === player.cityId;
            const isSelected = city.id === selectedCityId;
            return (
              <button type="button" key={city.id}
                className={`map-city ${isCurrent ? 'current' : neighboring ? 'neighbor' : 'distant'} ${isSelected ? 'selected' : ''}`}
                style={{ left: `${point.x*100}%`, top: `${point.y*100}%` }}
                onClick={() => selectCity(city.id)}
                aria-label={city.name + (isCurrent ? ', current city' : neighboring ? ', direct road' : '')}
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
          {drawings.map(({id, points, label}) => {
            const notes = mapNotes.filter(note => note.roadId === id);
            if (!notes.length) return null;
            return <div key={id} className="road-notes" style={{left: `${points[2].x*100}%`, top: `${points[2].y*100}%`}}>
              {notes.map(note => {
                const age = Math.max(0, world.tick-note.markedAt);
                const active = picked?.kind === note.kind && picked.roadId === id;
                const description = `${NOTE_LABELS[note.kind]} · ${label} · marked ${dayLabel(note.markedAt)}`;
                return <button type="button" key={note.kind} data-note-road={id} data-note-kind={note.kind}
                  className={`map-token placed-token token-${note.kind} ${active ? 'picked' : ''}`}
                  style={{ opacity: active ? 1 : Math.max(.48, 1-age*.13) }}
                  aria-label={description} aria-pressed={active} title={description}
                  {...tokenEvents({kind: note.kind, roadId: id})}>
                  <NoteGlyph kind={note.kind} />
                </button>;
              })}
            </div>;
          })}
        </div>
      </div>
      <div ref={trayRef} className="map-note-tray" aria-label="Personal map notes">
        <div className="token-palette">
          {MAP_NOTE_KINDS.map(kind => <button type="button" key={kind}
            className={`palette-token token-${kind} ${picked?.kind === kind && !picked.roadId ? 'picked' : ''}`}
            aria-label={`Add ${NOTE_LABELS[kind]} note`} aria-pressed={picked?.kind === kind && !picked.roadId}
            title={`Drag or select to mark a road: ${NOTE_LABELS[kind]}`}
            {...tokenEvents({kind})}>
            <span className="map-token"><NoteGlyph kind={kind} /></span>
            <span>{NOTE_LABELS[kind]}</span>
          </button>)}
        </div>
        <div className="note-instructions" aria-live="polite">
          <span>{picked ? (picked.roadId ? `Move ${NOTE_LABELS[picked.kind]} to another road.` : `Choose a road for ${NOTE_LABELS[picked.kind]}.`) : 'Drag a token to a road, or select and click.'}</span>
          {picked?.roadId && <button type="button" onClick={() => { removeNote(picked.kind, picked.roadId!); setPicked(null); }}>Remove</button>}
          {picked && <button type="button" onClick={() => setPicked(null)}>Cancel</button>}
        </div>
      </div>
      <section className="map-footer">
        <div className="map-route-info" aria-live="polite">
          {selected ? <>
            <strong>{selected.name}</strong>
            {closed ? <span className="map-warning">Closure reported {dayLabel(closureReport?.day)} — check passage.</span> :
              route ? <span>{route.length} {route.length === 1 ? 'day' : 'days'} · 1 Food or Water per day · {Math.round(estimatedRoadRisk(player, route)*100)}% estimated ambush risk</span> :
              <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
            {route && !closed && !canTravel && <span className="map-warning">Not enough Food or Water for this road</span>}
            {route && pendingTrade && !closed && <span className="map-warning">Finish or clear your barter before departure.</span>}
          </> : <span>Select a settlement to inspect its route.</span>}
        </div>
        {escortOpen ? <div className="escort-offer">
          {quote ? <>
            <span>Escort payment · Estimated risk {Math.round(quote.unguardedRisk*100)}% → {Math.round(quote.risk*100)}%</span>
            <div className="escort-payment">
              {Object.entries(quote.items).map(([id,count]) => <span key={id}><img src={getGoodImage(id)} alt={GOODS[id as GoodId]} /> ×{count}</span>)}
            </div>
          </> : <span>Not enough cargo to pay for an escort, or passage is closed.</span>}
          <div className="map-actions">
            <button type="button" className="btn guard-btn" onClick={() => setScreen('city')}>Decline</button>
            <button type="button" className="btn travel-btn" disabled={!quote || pendingTrade} onClick={() => {
              if (selected && !startTravel(selected.id, true)) setScreen('city');
            }}>Agree &amp; travel</button>
          </div>
        </div> : <div className="map-actions">
          <button type="button" className="btn guard-btn" disabled={!canTravel || pendingTrade} onClick={() => selected && checkPassage(selected.id) && setScreen('guards')}>Hire Guards</button>
          <button type="button" className="btn travel-btn" disabled={!route || (!closed && (!canTravel || pendingTrade))} onClick={() => selected && (closed ? checkPassage(selected.id) : startTravel(selected.id))}>
            {closed ? 'Check passage' : `Travel${route ? ` (${route.length} ${route.length === 1 ? 'day' : 'days'})` : ''}`}
          </button>
        </div>}
      </section>
      {ghost && createPortal(<div className={`map-token drag-token token-${ghost.kind}`} style={{left: ghost.x, top: ghost.y}} aria-hidden="true"><NoteGlyph kind={ghost.kind}/></div>, document.body)}
    </div>
  );
}

export default MapScreen;
