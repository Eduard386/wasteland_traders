import {capacity} from '../lib/workshop';
import {dusk} from "../lib/pad";
import {relay} from '../lib/relay';
import {useContext,useEffect,useState,type ReactNode} from 'react';
import {AmbienceContext} from '../context/ambience';
import {useGameStore,gamePhase} from '../state/store';
import {deskView,journeyAnimationDuration} from '../lib/tripPresentation';
import {GOODS,type World,type Road} from '../lib/types';
import Influence from './FactionInfluence';
import RouteAnnotationMenu from './RouteAnnotationMenu';
import {REGION_IDS,REGIONS,roadInRegion,travelDays} from '../lib/regions';
import {quoteGuards,travelFuelCost} from '../lib/travel';
import {cityScenePath} from '../lib/cityScene';
import {getAssetPath} from '../utils/assets';
import {fieldNotes,cleanRouteNotes,MAX_ROUTE_NOTES} from '../lib/routeNotes';
import './Routes.css';

function RouteCard({road,world,locked,select}:{select:(i:number)=>void;road:Road;world:World;locked:boolean}){
  const state=useGameStore();
  const sound=useContext(AmbienceContext);
  const [menu,setMenu]=useState<DOMRect|null>(null);
  const [confirm,setConfirm]=useState(false);
  const viewer={...state.player,cityId:road.from};
  const city=world.cities.find(c=>c.id===road.to)!;
  const ink=(text:string,fade:number)=>[text.startsWith('Surplus')||text==='Patrol'?'safe-ink':text.startsWith('Caravan')?'blue-ink':'risk-ink',world.tick>=fade?'old-ink':''].join(' ');
  const notes=world.freeRoutes?fieldNotes(viewer,road.to).map(n=>n.text):cleanRouteNotes(state.player.routeAnnotations?.[`${road.from}:${road.to}`]);
  const notesFull=notes.length>=MAX_ROUTE_NOTES;
  const quote=quoteGuards(world,state.player,road.to);
  const days=travelDays(world,road);
  const cost=travelFuelCost(road,world,state.player);
  const canTravel=!locked&&(state.player.tank??0)>=cost;
  const edit=(note:string)=>{if(!notes.includes(note)&&notesFull)return;state.toggleRouteAnnotation(road.to,note);sound.playEffect(notes.includes(note)?'map-eraser':'map-pencil');setMenu(null);};
  const depart=(guarded:boolean)=>{
    state.setEscortOpen(guarded);
    if(state.startTravel(road.to,guarded)){sound.playEffect('engine-start');setConfirm(false);if(sound.enabled&&!state.player.signal?.found&&useGameStore.getState().player.signal?.found)relay(3);}
    else state.setEscortOpen(false);
  };
  return <article className="route-card">
    {world.freeRoutes?<div className="flight-list">
      <div className="flight-line flight-labels"><span>Destination</span><span>Fuel</span><span>Days</span><span>Notes</span></div>
      {world.roads.filter(r=>r.from===road.from).map((r,i)=>{
        const name=world.cities.find(c=>c.id===r.to)!.name;
        const marks=fieldNotes(viewer,r.to);
        const fuel=travelFuelCost(r,world,state.player);
        return <div key={r.to} className={r.to===road.to?'flight-selected':''}>
          <button className="flight-line" disabled={locked} aria-expanded={r.to===road.to} onClick={()=>select(i)}>
            <strong>{name}</strong><span className={fuel>(state.player.tank??0)?'short-fuel':''}>{fuel}</span><span>{travelDays(world,r)}</span>
            <span className="flight-summary">{marks.length>0&&<><span className={ink(marks[0].text,marks[0].fadeAt)}>{marks[0].text.replace('Shortage:','Needs').replace('Caravan:','Car.').replace('Surplus:','Extra')}</span>{marks.length>1&&<small> +{marks.length-1}</small>}</>}</span>
          </button>
          {r.to===road.to&&<div className="flight-marks" aria-label={`Your notes for ${name}`}>
            {marks.map(m=><button type="button" key={m.text} disabled={locked} className={ink(m.text,m.fadeAt)} title={`Day ${m.day+1} · Erase note`} onClick={()=>edit(m.text)}>{m.text}</button>)}
            {!notesFull&&<button type="button" aria-haspopup="dialog" aria-expanded={!!menu} disabled={locked} onClick={e=>setMenu(menu?null:e.currentTarget.getBoundingClientRect())}>Add note…</button>}
            {menu&&!locked&&<RouteAnnotationMenu anchor={menu} notes={notes} onToggle={edit} onClose={()=>setMenu(null)}/>}
          </div>}
        </div>;
      })}
      <div className="flight-tank">Tank {state.player.tank??0}/{capacity(state.player)} · {city.name}{cost>capacity(state.player)?' · Beyond range':cost>(state.player.tank??0)?' · Low fuel':''}</div>
    </div>:<>
    <img className="route-photo" src={getAssetPath(cityScenePath(city.id))} alt={city.name}/>
    <div className="route-fuel">{cost} Fuel Cell{cost===1?'':'s'} · {days} day{days===1?'':'s'}{days>road.length?' · Dust storm':''}</div>
    <div className="route-fuel">Tank {state.player.tank??0}/{capacity(state.player)}{cost>capacity(state.player)?' · Larger tank needed':cost>(state.player.tank??0)?' · Refuel in Ship':''}</div>
    <div className="route-region">{REGION_IDS.filter(id=>roadInRegion(world,road,id)).map(id=>REGIONS[id].name).join(" · ")}</div>
    <Influence world={world} cityId={city.id}/>
    <div className="route-notes" aria-label={`Your notes for ${city.name}`}>
      <ul className="route-handwritten-notes">{notes.map(n=><li key={n}><button type="button" className="route-note" disabled={locked} onClick={()=>edit(n)} title="Erase note">{n}</button></li>)}</ul>
      {!notesFull&&<button className="route-add-note" type="button" aria-haspopup="dialog" aria-expanded={!!menu} disabled={locked} onClick={e=>setMenu(menu?null:e.currentTarget.getBoundingClientRect())}>Add note…</button>}
      {menu&&!locked&&!notesFull&&<RouteAnnotationMenu anchor={menu} notes={notes} onToggle={edit} onClose={()=>setMenu(null)}/>}
    </div>
    </>}
    {state.player.market?null:dusk(world.tick)?<b>The Dusk · Flights suspended</b>:confirm&&quote&&!locked?<div className="route-escort">Escort: {Object.entries(quote.items).map(([g,n])=>`${GOODS[g as keyof typeof GOODS]} ×${n}`).join(', ')}<div className="route-actions"><button onClick={()=>setConfirm(false)}>Cancel</button><button onClick={()=>depart(true)}>Agree &amp; travel</button></div></div>:
      <div className="route-actions"><button disabled={!canTravel||!quote} onClick={()=>setConfirm(true)}>Hire guards</button><button disabled={!canTravel} onClick={()=>depart(false)}>Travel alone</button></div>}
  </article>;
}
export default function Routes({journal,bookHand}:{journal:ReactNode;bookHand:ReactNode}){
  const state=useGameStore();
  const sound=useContext(AmbienceContext);
  const {world,player}=deskView(state.world,state.player,state.trip);
  const phase=gamePhase(state);
  const trip=state.trip;
  const encounterPhase=trip?.encounter?.phase;
  const complete=state.completeTravel,pause=state.pauseEncounter,playEffect=sound.playEffect;
  useEffect(()=>{
    if(!trip||encounterPhase==='paused')return;
    const timer=setTimeout(()=>{
      if(encounterPhase==='approaching')pause();else{complete();playEffect('engine-stop');}
    },journeyAnimationDuration(trip.duration)*(encounterPhase?0.5:1));
    return ()=>clearTimeout(timer);
  },[trip,encounterPhase,complete,pause,playEffect]);
  const routes=world.roads.filter(r=>r.from===player.cityId);
  const [selected,setSelected]=useState(0);
  const road=routes[selected]??routes[0];
  return <div className="notebook-screen routes-screen">
    <button className="route-sound" type="button" aria-label={sound.enabled?'Mute sound':'Enable sound'} onClick={sound.toggle}>{sound.enabled?'🔊':'🔇'}</button>
    <div className="notebook-frame"><div className="notebook-spread">
      {bookHand}
      <section className={world.freeRoutes?"routes-page free-routes":"routes-page"} aria-label="Routes"><header><h2>Routes</h2></header>
      {!world.freeRoutes&&<div className="route-tabs" role="tablist" aria-label="Roads">{routes.map((r,i)=><button key={r.to} role="tab" type="button" id={`road-tab-${i}`} aria-selected={i===selected} aria-controls="road-panel" onClick={()=>{setSelected(i);sound.playEffect('page-turn');}}>Road to {world.cities.find(c=>c.id===r.to)?.name}</button>)}</div>}
      <div className="route-cards" role={world.freeRoutes?"group":"tabpanel"} id="road-panel" aria-labelledby={world.freeRoutes?undefined:`road-tab-${selected}`}>{road&&<RouteCard select={i=>{setSelected(i);sound.playEffect("page-turn")}} key={`${road.from}:${road.to}:${!!player.market}`} road={road} world={world} locked={phase!=='planning'}/>}</div>
      {trip?<div className="route-travel-status" role="status">Travelling…</div>:<div className="route-actions"><button disabled={phase!=='planning'} onClick={()=>{state.visit();sound.playEffect('page-turn')}}>{player.market?'Landing Pad':'Market'}</button>{!player.market&&<button className="route-wait" disabled={phase!=='planning'} onClick={()=>state.doTick()}>Wait 1 day</button>}</div>}
      </section>{journal}
    </div></div>
  </div>;
}
