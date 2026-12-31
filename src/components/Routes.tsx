import {useContext,useEffect,useState,type ReactNode} from 'react';
import {AmbienceContext} from '../context/ambience';
import {useGameStore,gamePhase} from '../state/store';
import {deskView,journeyAnimationDuration} from '../lib/tripPresentation';
import {GOODS,type World,type Road} from '../lib/types';
import {influenceOf,FACTION_NAMES} from '../lib/war';
import {REGION_EFFECT_LABELS,REGION_IDS,REGIONS,roadInRegion,needleflyBlocked} from '../lib/regions';
import {quoteGuards,travelFuelCost} from '../lib/travel';
import {cityScenePath} from '../lib/cityScene';
import {getAssetPath} from '../utils/assets';
import './MapScreen.css';
import './Routes.css';

export function Influence({world,cityId}:{world:World;cityId:string}){
  const share=influenceOf(world,cityId);
  return <div className="route-influence"><div className="influence-label"><span>{FACTION_NAMES.north} {share.north}%</span><span>{FACTION_NAMES.south} {share.south}%</span></div><div className="influence-line" aria-hidden="true"><i style={{width:`${share.north}%`}}/><i style={{width:`${share.south}%`}}/></div></div>;
}
function RouteCard({road,world,locked}:{road:Road;world:World;locked:boolean}){
  const state=useGameStore();
  const sound=useContext(AmbienceContext);
  const [category,setCategory]=useState('');
  const [confirm,setConfirm]=useState(false);
  const city=world.cities.find(c=>c.id===road.to)!;
  const notes=state.player.routeAnnotations?.[`${road.from}:${road.to}`]??[];
  const quote=quoteGuards(world,state.player,road.to);
  const canTravel=!locked&&!needleflyBlocked(world,road)&&(state.player.inv.fuel??0)>=travelFuelCost(road);
  const edit=(note:string)=>{state.toggleRouteAnnotation(road.to,note);sound.playEffect(notes.includes(note)?'map-eraser':'map-pencil');setCategory('');};
  const depart=(guarded:boolean)=>{
    state.setEscortOpen(guarded);
    if(state.startTravel(road.to,guarded)){sound.playEffect('engine-start');setConfirm(false);}
    else state.setEscortOpen(false);
  };
  return <article className="route-card">
    <h3>{city.name}</h3>
    <img className="route-photo" src={getAssetPath(cityScenePath(city.id))} alt={city.name}/>
    <div className="route-fuel">{travelFuelCost(road)} Fuel Cells</div>
    <div className="route-region">{REGION_IDS.filter(id=>roadInRegion(world,road,id)).map(id=>REGIONS[id].name).join(" · ")}</div>
    <Influence world={world} cityId={city.id}/>
    <div className="route-notes" aria-label={`Your notes for ${city.name}`}>
      {notes.map(n=><button type="button" className="route-note" disabled={locked} key={n} onClick={()=>edit(n)} title="Erase note">{n} ×</button>)}
      <select aria-label={`Add note for ${city.name}`} value={category} disabled={locked} onChange={e=>{
        const v=e.target.value;if(v==='Patrol'||v==='Bandits'||Object.values(REGION_EFFECT_LABELS).some(x=>x===v))edit(v);else setCategory(v);
      }}><option value="">Add note…</option><option>Patrol</option><option>Bandits</option><option>Caravan</option><option>Shortage</option><option>Surplus</option><optgroup label="Regional effects">{Object.values(REGION_EFFECT_LABELS).map(n=><option key={n}>{n}</option>)}</optgroup></select>
      {['Caravan','Shortage','Surplus'].includes(category)&&<select autoFocus aria-label={`Goods for ${category}`} value="" onChange={e=>{if(e.target.value)edit(`${category}: ${e.target.value}`);}}><option value="">Choose goods…</option>{Object.values(GOODS).map(g=><option key={g}>{g}</option>)}</select>}
    </div>
    {confirm&&quote&&!locked?<div className="route-escort">Escort: {Object.entries(quote.items).map(([g,n])=>`${GOODS[g as keyof typeof GOODS]} ×${n}`).join(', ')}<div className="route-actions"><button onClick={()=>setConfirm(false)}>Cancel</button><button onClick={()=>depart(true)}>Agree &amp; travel</button></div></div>:
      <div className="route-actions"><button disabled={!canTravel||!quote} onClick={()=>setConfirm(true)}>Hire guards</button><button disabled={!canTravel} onClick={()=>depart(false)}>Travel</button></div>}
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
  return <div className="map-screen routes-screen">
    <button className="route-sound" type="button" aria-label={sound.enabled?'Mute sound':'Enable sound'} onClick={sound.toggle}>{sound.enabled?'🔊':'🔇'}</button>
    <div className="atlas-frame"><div className="atlas-objects">
      {bookHand}
      <section className="routes-page" aria-label="Routes"><header><h2>Routes</h2><p>{world.cities.find(c=>c.id===player.cityId)?.name} · here</p><Influence world={world} cityId={player.cityId}/></header>
      <div className="route-cards">{routes.map(r=><RouteCard key={`${r.from}:${r.to}`} road={r} world={world} locked={phase!=='planning'}/>)}</div>
      {trip?<div className="route-travel-status" role="status">Travelling…</div>:<button className="route-wait" disabled={phase!=='planning'} onClick={()=>state.doTick()}>Wait 1 day</button>}
      </section>{journal}
    </div></div>
  </div>;
}
