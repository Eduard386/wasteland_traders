import { canEnter, factionOf, FACTIONS, FACTION_NAMES, relation, ownsCount, sameFaction } from '../lib/war';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type GoodId } from '../lib/types';
import { getRoad } from '../lib/graph';
import { rationCount, quoteGuards, travelSupplyCost, travelSuppliesPerDay } from '../lib/travel';
import GoodCardThumbnail from './GoodCardThumbnail';
import { deskView } from '../lib/tripPresentation';
import { roadKey, type MapNote, type MapNoteKind } from '../lib/mapNotes';
import './MapScreen.css';
import { portraitPoint, roadPoints, roadPath, type RoadDrawing } from '../lib/mapGeometry';
import { annotationMinHeight, layoutPencilNotes, MAP_WRITE_MS } from '../lib/pencilMapNotes';
import { AmbienceContext } from '../context/ambience';
import RoadNoteMenu from './RoadNoteMenu';
import PencilNotes from './PencilNotes';
import JourneyMarker from './JourneyMarker';

function MapScreen({ pendingTrade = false }: { pendingTrade?: boolean }) {
  const state = useGameStore();
  const { escortOpen, setEscortOpen, startTravel, pauseEncounter, completeTravel, selectedCityId, setSelectedCity, mapNotes, placeNote, removeNote, trip } = state;
  const { world, player } = deskView(state.world, state.player, trip);
  const traveling = !!trip;
  const sound = useContext(AmbienceContext);
  const [erasing, setErasing] = useState<{note:MapNote;position:number}[]>([]);
  const [writing, setWriting] = useState<ReadonlySet<string>>(() => new Set());
  const writingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const eraseTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = eraseTimers.current, pencilTimers = writingTimers.current;
    return () => {
      timers.forEach(clearTimeout); timers.clear();
      pencilTimers.forEach(clearTimeout); pencilTimers.clear();
    };
  }, []);
  const selectedId = trip?.to ?? selectedCityId;
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const roadsRef = useRef<SVGSVGElement>(null);
  const [canvasSize,setCanvasSize] = useState({width:450,height:700});
  const [menu,setMenu] = useState<{roadId:string;x:number;y:number}|null>(null);
  const closeMenu=useCallback(()=>setMenu(null),[]);
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    const measure=()=>setCanvasSize({width:canvas.clientWidth,height:canvas.clientHeight});
    measure();
    const resize=new ResizeObserver(measure);
    resize.observe(canvas);
    return ()=>resize.disconnect();
  },[]);
  useEffect(()=>{if(traveling)closeMenu();},[traveling,closeMenu]);
  const current = world.cities.find(c => c.id === player.cityId);
  const currentX = current && 1-current.y, currentY = current?.x;
  useEffect(() => {
    const pane = scrollRef.current, canvas = canvasRef.current;
    if (!pane || !canvas || currentX === undefined || currentY === undefined) return;
    pane.scrollTo({ left: currentX * canvas.clientWidth - pane.clientWidth / 2,
      top: currentY * canvas.clientHeight - pane.clientHeight / 2 });
  }, [currentX, currentY]);

  const drawings: RoadDrawing[] = useMemo(()=>world.roads.flatMap(road => {
    const from = world.cities.find(c => c.id === road.from), to = world.cities.find(c => c.id === road.to);
    return from && to ? [{ road, id: roadKey(road), points: roadPoints(portraitPoint(from), portraitPoint(to), road), label: `${from.name} — ${to.name}` }] : [];
  }),[world.roads,world.cities]);
  // Keep fading notes in the layout as obstacles until the eraser finishes.
  // Other labels cannot jump into their space while they are still visible.
  const visualNotes = useMemo(() => {
    const notes = [...mapNotes];
    for (const fading of [...erasing].sort((a,b)=>a.position-b.position)) {
      notes.splice(fading.position, 0, fading.note);
    }
    return notes;
  }, [mapNotes, erasing]);
  const pencilNotes=useMemo(()=>layoutPencilNotes(drawings,visualNotes,world.cities,canvasSize.width,canvasSize.height),
    [drawings,visualNotes,world.cities,canvasSize]); 
  const isErasing = (note: MapNote) => erasing.some(fading=>fading.note===note);
  const roadLabels=useMemo(()=>new Map(drawings.map(d=>[d.id,d.label])),[drawings]);
  const menuRoad=menu&&drawings.find(d=>d.id===menu.roadId);
  const toggleNote=(kind:MapNoteKind)=>{
    if(!menuRoad||traveling)return;
    const roadId = menuRoad.id;
    const key = `${roadId}:${kind}`;
    if (eraseTimers.current.has(key) || writingTimers.current.has(key)) return;
    if (mapNotes.some(note=>note.roadId===roadId&&note.kind===kind)) {
      const note = mapNotes.find(note=>note.roadId===roadId&&note.kind===kind);
      if (note) {
        const fading = {note, position:visualNotes.indexOf(note)};
        setErasing(previous => [...previous, fading]);
        eraseTimers.current.set(key, setTimeout(() => {
          eraseTimers.current.delete(key);
          setErasing(previous => previous.filter(entry=>entry!==fading));
        }, 2000));
      }
      // Save the deletion now, while a presentation-only snapshot fades.
      // Travelling or reloading mid-erasure cannot resurrect the annotation.
      removeNote(kind,roadId);
      sound.playEffect('map-eraser');
    } else {
      // Animate only a new user-authored mark, not restored or existing notes.
      setWriting(previous => new Set([...previous, key]));
      writingTimers.current.set(key, setTimeout(() => {
        writingTimers.current.delete(key);
        setWriting(previous => {
          const next = new Set(previous);
          next.delete(key);
          return next;
        });
      }, MAP_WRITE_MS));
      placeNote(kind,roadId);
      sound.playEffect('map-pencil');
    }
    closeMenu();
  };
  const openMenu=(roadId:string,x:number,y:number)=>{
    if(!traveling)setMenu(previous=>previous?.roadId===roadId?null:{roadId,x,y});
  };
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
  const selected = world.cities.find(city => city.id === selectedId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const refused = !!selected && !canEnter(world,player,selected.id);
  const canTravel = !!route && !refused && rationCount(player.inv) >= travelSupplyCost(player.inv, route.length);
  const quote = escortOpen && selected ? quoteGuards(world, player, selected.id) : null;
  const selectCity = (id: string) => {
    if (traveling) return;
    if (escortOpen) setEscortOpen(false);
    closeMenu();
    setSelectedCity(id);
  };

  return (
    <div className="map-screen">
      <div ref={scrollRef} className="map-scroll" tabIndex={0} aria-label="Scrollable world map" onScroll={closeMenu}>
        <div ref={canvasRef} className="world-map" style={{minHeight:Math.max(world.war?680:490,annotationMinHeight(mapNotes.length + erasing.length))}}
          onClick={e=>{if(e.target===e.currentTarget||e.target===roadsRef.current)closeMenu();}}>
          <svg ref={roadsRef} className={`map-roads${traveling?' travelling':''}`} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Roads">
            {drawings.map(({road, id, points, label}) => {
              const isNear = road.from === player.cityId || road.to === player.cityId;
              const path = roadPath(points);
              return <g key={id} className={`road-group${menu?.roadId===id?' menu-open':''}`}>
                <path d={path} className="map-road-outline" vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className={`map-road ${isNear ? 'nearby' : ''} ${route === road ? 'selected' : ''}${!sameFaction(world,road.from,road.to)?' frontier':''}`} vectorEffect="non-scaling-stroke" aria-hidden="true" />
                <path d={path} className="road-hit" vectorEffect="non-scaling-stroke" data-road-id={id}
                  tabIndex={traveling ? -1 : 0} role="button" aria-label={`Mark road ${label}`} aria-haspopup="dialog" aria-expanded={menu?.roadId===id}
                  onClick={e=>openMenu(id,e.clientX,e.clientY)}
                  onKeyDown={e=>{
                    if(!traveling&&(e.key==='Enter'||e.key===' ')){
                      e.preventDefault();
                      const rect=e.currentTarget.getBoundingClientRect();
                      openMenu(id,rect.x+rect.width/2,rect.y+rect.height/2);
                    }
                  }} />
              </g>;
            })}
          </svg>
          {world.cities.map(city => {
            const point = portraitPoint(city);
            const neighboring = !!getRoad(player.cityId, city.id, world.roads);
            const isCurrent = city.id === player.cityId;
            const isHere = isCurrent && !traveling;
            const isSelected = city.id === selectedId;
            const faction = factionOf(world,city.id);
            const standing = faction ? relation(player,faction) : undefined;
            return (
              <button type="button" key={city.id}
                className={`map-city ${isHere ? 'current' : isCurrent ? 'departure' : neighboring ? 'neighbor' : 'distant'} ${isSelected ? 'selected' : ''}`}
                data-faction={faction} data-relation={standing}
                style={{ left: `${point.x*100}%`, top: `${point.y*100}%` }}
                onClick={() => selectCity(city.id)} disabled={traveling}
                aria-label={city.name + (isHere ? ', current city' : isCurrent ? ', departure city' : neighboring ? ', direct road' : '') + (faction ? `, ${FACTION_NAMES[faction]}, ${standing}` : '')}
                aria-current={isHere ? 'location' : undefined}
                aria-pressed={isSelected}>
                <span className="map-marker" aria-hidden="true" />
                <span className="map-city-label">{city.name}</span>
                {isHere && <span className="map-here" aria-hidden="true">You are here</span>}
              </button>
            );
          })}
          <PencilNotes writing={writing} notes={pencilNotes.filter(pencil=>!isErasing(pencil.note))} erasing={pencilNotes.filter(pencil=>isErasing(pencil.note))} width={canvasSize.width} height={canvasSize.height} day={world.tick} roadLabels={roadLabels}/>
          {traveling && trip && tripDrawing && <JourneyMarker drawing={tripDrawing} trip={trip} onMidpoint={pauseEncounter} onComplete={completeTravel} />}
        </div>
      </div>
      <section className="map-footer">
        {world.war && <div className="faction-legend" aria-label="Faction territories and relations">
          {FACTIONS.map(f=><div key={f} className="faction-status" data-faction={f} data-relation={relation(player,f)}>
            <i aria-hidden="true"/><span>{FACTION_NAMES[f]} <b>{ownsCount(world,f)}</b></span><small>{relation(player,f)==='hostile'?'Hostile':relation(player,f)==='trusted'?'Allied':'Neutral'}</small>
          </div>)}
        </div>}
        <div className="map-route-info" aria-live="polite">
          {traveling && trip ? <>
            <strong>{current?.name} → {selected?.name}</strong>
            <span>{trip.encounter?.phase === 'paused' ? 'Stopped on the road' : trip.encounter?.phase === 'resolved' && trip.encounter.returned ? 'Returning' : 'Travelling'} · {trip.duration} {trip.duration === 1 ? 'day' : 'days'}</span>
          </> : selected ? <>
            <strong>{selected.name}</strong>
            {route ? <span>{route.length} {route.length === 1 ? 'day' : 'days'} · {travelSuppliesPerDay(player.inv)} Food or Water per day</span> :
              <span>{selected.id === player.cityId ? 'Current city' : 'No direct road from your city'}</span>}
            {refused && <span className="map-warning">Hostile faction — entry denied.</span>}
            {route && !canTravel && !refused && <span className="map-warning">Not enough Food or Water for this road (need {travelSupplyCost(player.inv, route.length)})</span>}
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
            <button type="button" className="btn guard-btn" onClick={() => setEscortOpen(false)}>Decline</button>
            <button type="button" className="btn travel-btn" disabled={!quote || pendingTrade} onClick={() => {
              if (selected && !startTravel(selected.id, true)) setEscortOpen(false);
            }}>Agree &amp; travel</button>
          </div>
        </div> : <div className="map-actions">
          <button type="button" className="btn guard-btn" disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && setEscortOpen(true)}>Hire Guards</button>
          <button type="button" className="btn travel-btn" disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && startTravel(selected.id)}>
            {traveling ? 'Travelling…' : `Travel${route ? ` (${route.length} ${route.length === 1 ? 'day' : 'days'})` : ''}`}
          </button>
        </div>}
      </section>
      {!traveling&&menu&&menuRoad&&<RoadNoteMenu label={menuRoad.label} x={menu.x} y={menu.y}
        kinds={mapNotes.filter(note=>note.roadId===menuRoad.id).map(note=>note.kind)} erasingKinds={erasing.filter(pencil=>pencil.note.roadId===menuRoad.id).map(pencil=>pencil.note.kind)} writingKinds={mapNotes.filter(note=>note.roadId===menuRoad.id && writing.has(`${note.roadId}:${note.kind}`)).map(note=>note.kind)} onToggle={toggleNote} onClose={closeMenu}/>}
    </div>
  );
}

export default MapScreen;
