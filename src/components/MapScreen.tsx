import { REGIONS, REGION_IDS, REGION_EFFECT_IDS, REGION_EFFECT_LABELS, needleflyBlocked, glasswindWear, travelDays, type RegionEffect, type RegionId } from '../lib/regions';
import { canEnter, canUseRoad, factionOf, FACTION_NAMES, relation } from '../lib/war';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGameStore } from '../state/store';
import { GOODS, type GoodId, type RoadServiceKind } from '../lib/types';
import { currentRoadOrder, ROAD_SERVICE_KINDS, ROAD_SERVICES, roadServiceLabel, roadServiceQuote } from '../lib/roadServices';
import { getRoad } from '../lib/graph';
import { rationCount, quoteGuards, travelSupplyCost } from '../lib/travel';
import GoodCardThumbnail from './GoodCardThumbnail';
import { deskView } from '../lib/tripPresentation';
import { medalRevocation } from '../lib/legacy';
import { roadKey, type MapNote, type MapNoteKind } from '../lib/mapNotes';
import './MapScreen.css';
import { portraitPoint, roadPoints, roadPath, type RoadDrawing } from '../lib/mapGeometry';
import { atlasFieldStyle, townLayout } from '../lib/atlasLayout';
import { layoutPencilNotes, MAP_WRITE_MS } from '../lib/pencilMapNotes';
import { AmbienceContext } from '../context/ambience';
import { prepareBazaarVoice } from '../lib/bazaarVoice';
import RoadNoteMenu from './RoadNoteMenu';
import KeepsakeDisplay from './KeepsakeDisplay';
import PencilNotes from './PencilNotes';
import JourneyMarker from './JourneyMarker';
import RouteInk from './RouteInk';
import { ROUTE_DRAW_MS, TARGET_STROKE_MS, TARGET_STROKE_GAP_MS, TARGET_DRAW_MS, strokeProgress } from '../lib/routeInk';

function MapScreen({ pendingTrade = false, journal, manualOpen, onToggleManual, showWait=false }: { pendingTrade?: boolean; journal?: ReactNode; manualOpen?:boolean; onToggleManual?:()=>void; showWait?:boolean }) {
  const state = useGameStore();
  const { escortOpen, setEscortOpen, startTravel, pauseEncounter, completeTravel, selectedCityId, setSelectedCity, mapNotes, placeNote, removeNote, trip } = state;
  const { world, player } = deskView(state.world, state.player, trip);
  const traveling = !!trip;
  const sound = useContext(AmbienceContext);
  const [erasing, setErasing] = useState<{note:MapNote;position:number}[]>([]);
  const [fadingTargets, setFadingTargets] = useState<{id:string; from:string; serial:number; elapsed:number}[]>([]);
  const [targetSerial, setTargetSerial] = useState(0);
  const selectionStartedAt = useRef<number | null>(null);
  const [arrivalSerial, setArrivalSerial] = useState(0);
  const targetTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const targetSequence = useRef(0);
  const fadeTarget = useCallback((from: string, id: string) => {
    const elapsed = selectionStartedAt.current === null ? TARGET_DRAW_MS
      : Math.max(0, Math.min(TARGET_DRAW_MS, performance.now() - selectionStartedAt.current));
    const marker = { id, from, elapsed, serial: ++targetSequence.current };
    setFadingTargets(previous => [...previous.filter(mark => mark.id !== id), marker]);
    const timer = setTimeout(() => {
      targetTimers.current.delete(timer);
      setFadingTargets(previous => previous.filter(mark => mark !== marker));
    }, 2000);
    targetTimers.current.add(timer);
  }, []);
  const [writing, setWriting] = useState<ReadonlySet<string>>(() => new Set());
  const writingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const eraseTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = eraseTimers.current, pencilTimers = writingTimers.current, targets = targetTimers.current;
    return () => {
      timers.forEach(clearTimeout); timers.clear();
      pencilTimers.forEach(clearTimeout); pencilTimers.clear();
      targets.forEach(clearTimeout); targets.clear();
    };
  }, []);
  const selectedId = trip?.to ?? (selectedCityId&&canEnter(world,player,selectedCityId)?selectedCityId:null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const roadsRef = useRef<SVGSVGElement>(null);
  const [canvasSize,setCanvasSize] = useState({width:450,height:700});
  const [regionMenu,setRegionMenu]=useState<RegionId|null>(null);
  const [regionAnimation,setRegionAnimation]=useState<{region:RegionId;effect:RegionEffect;erasing:boolean}|null>(null);
  const regionTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(regionTimer.current),[]);
  const [menu,setMenu] = useState<{roadId:string;x:number;y:number}|null>(null);
  const closeMenu=useCallback(()=>{setMenu(null);setRegionMenu(null);},[]);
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
  const menuRoad=menu&&drawings.find(d=>d.id===menu.roadId&&canUseRoad(world,player,d.road));
  useEffect(()=>{if(menu&&!menuRoad)closeMenu();},[menu,menuRoad,closeMenu]);
  const roadOrder=currentRoadOrder(world);
  const getServiceQuotes=(road:typeof world.roads[number])=>Object.fromEntries(ROAD_SERVICE_KINDS.map(kind=>[kind,pendingTrade||escortOpen?{cost:ROAD_SERVICES[kind].cost,reason:'Finish your current action first.'}:roadServiceQuote(world,player,road,kind)])) as Record<RoadServiceKind,ReturnType<typeof roadServiceQuote>>;
  const fundService=(kind:RoadServiceKind)=>{
    if(!menuRoad||pendingTrade||traveling)return false;
    const paid=state.fundRoadService(kind,menuRoad.road.from,menuRoad.road.to);
    if(paid)sound.playEffect('item-select');
    return paid;
  };
  const toggleNote=(kind:MapNoteKind,cargo?:GoodId)=>{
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
      placeNote(kind,roadId,cargo);
      sound.playEffect('map-pencil');
    }
    closeMenu();
  };
  const openMenu=(roadId:string,x:number,y:number)=>{
    setRegionMenu(null);
    if(!traveling&&drawings.some(d=>d.id===roadId&&canUseRoad(world,player,d.road)))setMenu(previous=>previous?.roadId===roadId?null:{roadId,x,y});
  };
  const soundRef=useRef(sound);
  useEffect(()=>{soundRef.current=sound;},[sound]);
  const finishTravel=useCallback(()=>{
    if(completeTravel()){
      soundRef.current.playEffect('engine-stop');
      if(trip?.to) {
        fadeTarget(trip.from, trip.to);
        soundRef.current.playEffect('map-eraser');
      }
      setArrivalSerial(previous=>previous+1);
      soundRef.current.playEffect('map-pencil');
    }
  },[completeTravel,trip?.from,trip?.to,fadeTarget]);
  const depart=(id:string,guarded=false)=>{
    if(!startTravel(id,guarded))return false;
    sound.playEffect('engine-start');
    return true;
  };
  const tripDrawing = trip ? drawings.find(d => d.id === roadKey({from:trip.from,to:trip.to})) : undefined;
  useEffect(() => {
    if (traveling && trip && !tripDrawing) {
      if (trip.encounter?.phase === 'approaching') pauseEncounter();
      else if (trip.encounter?.phase !== 'paused') finishTravel();
    }
  }, [traveling, trip, tripDrawing, finishTravel, pauseEncounter]);
  const selected = world.cities.find(city => city.id === selectedId);
  const route = selected ? getRoad(player.cityId, selected.id, world.roads) : undefined;
  const selectedDrawing = route ? drawings.find(d => d.road === route) : undefined;
  const animateSelection = !traveling || targetSerial > 0;
  const days=route?travelDays(world,route,player.inv):0;
  const swarm=!!route&&needleflyBlocked(world,route);
  const canTravel = !!route && !swarm && rationCount(player.inv) >= travelSupplyCost(player.inv, days);
  const quote = escortOpen && selected ? quoteGuards(world, player, selected.id) : null;
  // Do not duplicate the selected town or its journey length in the footer.
  // Only actionable blockers retain a visible warning.
  const routeWarning = traveling ? null :
    swarm ? 'Needlefly swarm. Ground travel is suspended.' :
    route && !canTravel ? `Not enough Food or Water for this road (need ${travelSupplyCost(player.inv, days)})` :
    route && glasswindWear(world,route) ? ((player.inv.scrap??0)>0?'Glasswind: Spare Parts ×1 required.':'Glasswind: one extra day for repairs.') :
    route && selected && medalRevocation(world,player,selected.id) ? 'They may take back their service medal for aiding their enemy.' : null;
  const travelLabel = traveling ? trip?.encounter?.phase === 'paused' ? 'Stopped…' :
    trip?.encounter?.phase === 'resolved' && trip.encounter.returned ? 'Returning…' : 'Travelling…' :
    `Travel${route ? ` (${days} ${days === 1 ? 'day' : 'days'})` : ''}`;
  const selectCity = (id: string) => {
    if (traveling||!canEnter(world,player,id)) return;
    if (escortOpen) setEscortOpen(false);
    closeMenu();
    const target = id !== player.cityId && getRoad(player.cityId,id,world.roads) ? id : null;
    if (target === selectedId) return;
    if (selectedId && getRoad(player.cityId,selectedId,world.roads)) {
      fadeTarget(player.cityId, selectedId);
      sound.playEffect('map-eraser');
    }
    if (target) {
      setFadingTargets(previous => previous.filter(mark=>mark.id!==target));
      selectionStartedAt.current = performance.now();
      setTargetSerial(previous=>previous+1);
      sound.playEffect('map-pencil');
    }
    if (!target) selectionStartedAt.current = null;
    setSelectedCity(target);
  };

  return (
    <div className="map-screen" style={{
      '--route-draw-ms': `${ROUTE_DRAW_MS}ms`,
      '--cross-stroke-ms': `${TARGET_STROKE_MS}ms`,
      '--cross-gap-ms': `${TARGET_STROKE_GAP_MS}ms`,
    } as CSSProperties}>
      <div className="map-corner-controls">
        {onToggleManual&&<button type="button" className="map-icon-control" aria-label="Manual barter" aria-pressed={!!manualOpen}
          title={manualOpen?'Hide manual barter':'Show manual barter'} disabled={traveling} onClick={onToggleManual}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="4" width="11" height="16" rx="1.5" transform="rotate(-12 11 12)"/><path d="M18 6l3 1-3 15-3-.5M8 9h6m-7 4h6"/></svg>
        </button>}
        <button type="button" className="map-icon-control map-sound-control" aria-label="Game sound" aria-pressed={sound.enabled}
          title={sound.error?'Playback unavailable. Try again.':sound.enabled?'Mute game sound':'Enable game sound'} onClick={()=>{if(!sound.enabled&&state.notebookTradeOpen)prepareBazaarVoice();sound.toggle();}}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9h4l5-4v14l-5-4H3z"/>
            {sound.enabled&&!sound.error?<><path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></>:<path d="m16 9 5 6m0-6-5 6"/>}
          </svg>
        </button>
      </div>
      <div className="atlas-frame">
        <div className="atlas-objects">
        <div className="atlas-sheet" style={atlasFieldStyle() as CSSProperties}>
        <div ref={canvasRef} className="world-map"
          onClick={e=>{if(e.target===e.currentTarget||e.target===roadsRef.current)closeMenu();}}>
          <svg ref={roadsRef} className={`map-roads${traveling?' travelling':''}`} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Roads">
            {drawings.map(({id, points, label,road}) => {
              if(!canUseRoad(world,player,road))return null;
              const path = roadPath(points);
              return <g key={id} className={`road-group${menu?.roadId===id?' menu-open':''}`}>
                <path d={path} className="road-highlight" vectorEffect="non-scaling-stroke" aria-hidden="true" />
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
          <svg className="regional-pencil" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
            {REGION_IDS.filter(id=>state.regionNotes?.some(n=>n.region===id)||regionAnimation?.region===id&&regionAnimation.erasing).map(id=>{
              const area=REGIONS[id],points=Array.from({length:65},(_,i)=>{
                const angle=i/64*Math.PI*2, r=area.radius*(1+.024*Math.sin(angle*7)+.018*Math.cos(angle*11));
                return `${(area.x+r*Math.cos(angle))*1000} ${(area.y+r*Math.sin(angle))*1000}`;
              });
              const effects=REGION_EFFECT_IDS.filter(effect=>state.regionNotes?.some(n=>n.region===id&&n.effect===effect)||regionAnimation?.region===id&&regionAnimation.effect===effect&&regionAnimation.erasing);
              const animated=regionAnimation?.region===id;
              const whole=animated&&effects.length===1;
              return <g key={id} className={whole?(regionAnimation.erasing?'region-erasing':'region-writing'):undefined}>
                <path d={`M${points.join(' L')} Z`} pathLength="1" vectorEffect="non-scaling-stroke"/>
                {effects.map((effect,i)=><text key={effect} className={!whole&&animated&&regionAnimation.effect===effect?(regionAnimation.erasing?'region-erasing':'region-writing-label'):undefined} x={area.x*1000} y={(area.y+area.radius*.54)*1000+i*32} textAnchor="middle">{REGION_EFFECT_LABELS[effect]}</text>)}
              </g>;
            })}
          </svg>
          {REGION_IDS.map(id=>{
            const area=REGIONS[id];
            return <div key={id} className="region-anchor" data-bottom={area.y>.65} data-right={area.x>.68} style={{left:`${area.x*100}%`,top:`${area.y*100}%`}}>
              <button type="button" className="region-name" disabled={traveling} aria-label={`Notes for ${area.name}`} aria-expanded={regionMenu===id}
                onKeyDown={e=>{if(e.key==='Escape')closeMenu();}} onClick={()=>{setMenu(null);setRegionMenu(old=>old===id?null:id);}}>{area.name}</button>
              {regionMenu===id&&<div className="region-note-menu" role="dialog" aria-label={`Mark ${area.name}`}>
                {REGION_EFFECT_IDS.map(effect=>{
                  const marked=!!state.regionNotes?.some(n=>n.region===id&&n.effect===effect);
                  return <button key={effect} type="button" aria-pressed={marked} disabled={!!regionAnimation} onClick={()=>{
                    state.toggleRegionNote(id,effect);setRegionAnimation({region:id,effect,erasing:marked});closeMenu();
                    sound.playEffect(marked?'map-eraser':'map-pencil');
                    regionTimer.current=setTimeout(()=>setRegionAnimation(null),marked?2000:1550);
                  }}>{marked?`Erase ${REGION_EFFECT_LABELS[effect].toLowerCase()}`:REGION_EFFECT_LABELS[effect]}</button>;
                })}
              </div>}
            </div>;
          })}
          {fadingTargets.map(mark => {
            const drawing = drawings.find(d => d.id === roadKey({from:mark.from,to:mark.id}));
            return drawing && canEnter(world,player,mark.id) ? <RouteInk key={`fade-${mark.serial}`} drawing={drawing} from={mark.from}
              width={canvasSize.width} height={canvasSize.height} animate={false} eraseElapsed={mark.elapsed} /> : null;
          })}
          {selectedDrawing && <RouteInk key={`target-${targetSerial}`} drawing={selectedDrawing}
            from={player.cityId} width={canvasSize.width} height={canvasSize.height} animate={animateSelection} />}
          {world.cities.map(city => {
            const town = townLayout(city);
            const point = town.center;
            const neighboring = !!getRoad(player.cityId, city.id, world.roads);
            const isCurrent = city.id === player.cityId;
            const isHome = city.id === player.homeCityId;
            const isHere = isCurrent && !traveling;
            const isSelected = !isHere && city.id === selectedId;
            const faction = factionOf(world,city.id);
            const standing = faction ? relation(player,faction) : undefined;
            return (
              <button type="button" key={city.id}
                className={`map-city ${isHere ? 'current' : isCurrent ? 'departure' : neighboring ? 'neighbor' : 'distant'} ${isSelected ? 'selected' : ''}`}
                data-city-id={city.id} data-home={isHome||undefined} data-faction={faction} data-relation={standing}
                title={faction ? `${city.name} · ${FACTION_NAMES[faction]}${standing === 'hostile' ? ' (hostile)' : ''}` : city.name}
                style={{ left: `${point.x*100}%`, top: `${point.y*100}%`, width: `${town.width*100}%`, height: `${town.height*100}%` }}
                onClick={() => selectCity(city.id)} disabled={traveling||!canEnter(world,player,city.id)}
                aria-label={city.name + (isHome ? ', home' : '') + (isHere ? ', current city' : isCurrent ? ', departure city' : neighboring ? ', direct road' : '') + (faction ? `, ${FACTION_NAMES[faction]}, ${standing}` : '')}
                aria-current={isHere ? 'location' : undefined}
                aria-pressed={isSelected}>
                <span className="map-city-label" data-two-lines={city.name.length>12||undefined} style={{left: `${50+(town.label.x-point.x)/town.width*100}%`, top: `${50+(town.label.y-point.y)/town.height*100}%`}}>{city.name}</span>
                {isHome && <span className="map-home-label" aria-hidden="true" data-two-lines={city.name.length>12||undefined}
                  style={{left: `${50+(town.label.x-point.x)/town.width*100}%`, top: `${50+(town.label.y-point.y)/town.height*100}%`}}>Home</span>}
                {fadingTargets.filter(mark => canEnter(world,player,city.id) && mark.id === city.id && mark.elapsed > ROUTE_DRAW_MS).map(mark =>
                  <svg key={mark.serial} className="map-target erasing" viewBox="0 0 40 40" aria-hidden="true">
                    {['M6 6 Q20 20 34 34', 'M34 5 Q19 21 5 34'].map((path, i) => {
                      const progress = strokeProgress(mark.elapsed, ROUTE_DRAW_MS + i * (TARGET_STROKE_MS + TARGET_STROKE_GAP_MS), TARGET_STROKE_MS);
                      return progress > 0 ? <path key={i} pathLength={1} d={path} strokeDasharray={1} strokeDashoffset={1-progress} /> : null;
                    })}
                  </svg>)}
                {isSelected && (neighboring || traveling) && <svg key={targetSerial} className={`map-target${animateSelection ? ' drawing' : ''}`} viewBox="0 0 40 40" aria-hidden="true">
                  <path pathLength="1" d="M6 6 Q20 20 34 34" /><path pathLength="1" d="M34 5 Q19 21 5 34" />
                </svg>}
                {isHere && <span key={arrivalSerial} className={`map-here${arrivalSerial ? ' writing' : ''}`} aria-hidden="true">
                  <span className="map-here-label">{arrivalSerial ? [..."I'm here"].map((letter,i)=><span key={i} style={{animationDelay:`${i*85}ms`}}>{letter}</span>) : "I'm here"}</span>
                  <svg className="map-here-arrow" viewBox="0 0 38 24" aria-hidden="true">
                    <path pathLength="1" d="M 33 2 Q 22 7 19 21 M 12 13 L 19 21 L 27 13" />
                  </svg>
                </span>}
              </button>
            );
          })}
          <PencilNotes writing={writing} notes={pencilNotes.filter(pencil=>!isErasing(pencil.note))} erasing={pencilNotes.filter(pencil=>isErasing(pencil.note))} width={canvasSize.width} height={canvasSize.height} day={world.tick} roadLabels={roadLabels}/>
          {traveling && trip && tripDrawing && <JourneyMarker drawing={tripDrawing} trip={trip} onMidpoint={pauseEncounter} onComplete={finishTravel} />}
        </div>
        </div>
        {journal}
        <KeepsakeDisplay world={world} player={player} area="atlas" />
        </div>
      </div>
      <section className="map-footer">
        {routeWarning && <div className="map-warning" role="status">{routeWarning}</div>}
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
              if (selected && !depart(selected.id, true)) setEscortOpen(false);
            }}>Agree &amp; travel</button>
          </div>
        </div> : <div className="map-actions">
          {showWait&&<button type="button" className="btn wait-btn" aria-label="Wait (1 water or 1 food)"
            title="Wait one day (1 water or 1 food)" disabled={traveling||pendingTrade||rationCount(player.inv)<1}
            onClick={()=>state.doTick()}>Wait</button>}
          <button type="button" className="btn guard-btn" disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && setEscortOpen(true)}>Hire Guards</button>
          <button type="button" className="btn travel-btn" title={!traveling && selected && !route && selected.id !== player.cityId ? "No direct road from your city" : undefined} disabled={traveling || !canTravel || pendingTrade} onClick={() => selected && depart(selected.id)}>
            {travelLabel}
          </button>
        </div>}
      </section>
      {!traveling&&menu&&menuRoad&&<RoadNoteMenu key={menuRoad.id} label={menuRoad.label} caravanCargo={mapNotes.find(n=>n.roadId===menuRoad.id&&n.kind==='caravan')?.cargo} x={menu.x} y={menu.y}
        kinds={mapNotes.filter(note=>note.roadId===menuRoad.id).map(note=>note.kind)} erasingKinds={erasing.filter(pencil=>pencil.note.roadId===menuRoad.id).map(pencil=>pencil.note.kind)} writingKinds={mapNotes.filter(note=>note.roadId===menuRoad.id && writing.has(`${note.roadId}:${note.kind}`)).map(note=>note.kind)} onToggle={toggleNote} onClose={closeMenu}
        serviceQuotes={getServiceQuotes(menuRoad.road)}
        serviceStatus={roadOrder ? `${ROAD_SERVICES[roadOrder.kind].label}: ${roadServiceLabel(world,roadOrder)} · ${roadOrder.status==='pending'?'starts tomorrow':'underway'}` : undefined}
        onFund={fundService}/>}
    </div>
  );
}

export default MapScreen;
