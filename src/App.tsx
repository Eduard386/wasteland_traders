import { useEffect, useState } from 'react';
import { gamePhase, useGameStore } from './state/store';
import Routes from './components/Routes';
import MarketOffers from './components/MarketOffers';
import BriefingDialog from './components/BriefingDialog';
import BankruptcyDialog from './components/BankruptcyDialog';
import RoadEncounterDialog from './components/RoadEncounterDialog';
import AmbientAudio from './components/AmbientAudio';
import SurvivalNotices from './components/SurvivalNotices';
import FieldDesk from './components/FieldDesk';
import CityScene, { BookHand } from './components/CityScene';
import { deskView } from './lib/tripPresentation';
import { cityScenePath } from './lib/cityScene';
import { getAssetPath } from './utils/assets';
import './App.css';

function App() {
  const state=useGameStore();
  const {world,initializeGame,trip,dismissEncounter}=state;
  const [requestSpeaking,setRequestSpeaking]=useState(false);
  useEffect(()=>{if(!world.cities.length)initializeGame();},[world.cities.length,initializeGame]);
  // Warm the actual arrival image while the screen is dark, including a
  // possible return to the departure city after an encounter.
  const arrivalCity=trip?state.player.cityId:null;
  useEffect(()=>{if(arrivalCity){const image=new Image();image.src=getAssetPath(cityScenePath(arrivalCity));}},[arrivalCity]);
  const flight=state.player.flight,check=state.checkFlight;
  useEffect(()=>{
    if(!flight?.due||flight.receipt||world.tick!==flight.day)return;
    const id=setTimeout(()=>check(),Math.max(0,flight.due-Date.now())+5);
    return ()=>clearTimeout(id);
  },[flight,world.tick,check]);
  if(!world.cities.length)return <div>Loading...</div>;
  const phase=gamePhase(state);
  const visible=deskView(world,state.player,trip);
  const cityName=visible.world.cities.find(city=>city.id===visible.player.cityId)?.name??visible.player.cityId;
  const encounter=phase==='encounter'?trip?.encounter:undefined;
  return <div className="app"><AmbientAudio>
    <main className="game-desk city-scene" style={{backgroundImage:`url("${getAssetPath(cityScenePath(visible.player.cityId))}")`}} key={world.seed} inert={phase==='bankrupt'||phase==='encounter'||phase==='briefing'}>
      <CityScene cityId={visible.player.cityId} cityName={cityName} inventory={visible.player.inv} interactive={!!state.player.market&&phase==='planning'&&!state.escortOpen} onRequestSpeaking={setRequestSpeaking}/>
      <div className="planning-desk"><section className="game-scene notebook-pane" aria-label="Travel notebook">
        <Routes journal={<FieldDesk key={trip?.departedAt??world.tick}/>} bookHand={<BookHand/>}/>
      </section></div>
      {state.player.market&&<MarketOffers requestSpeaking={requestSpeaking}/>}
      <SurvivalNotices player={state.player} traveling={!!trip} departureNoticeId={trip?.departureNoticeId}/>
      <div className={`journey-fade${trip?' journey-fade--dark':''}`} aria-hidden="true">{trip&&<span>Travelling…</span>}</div>
    </main>
    {phase==='briefing'&&<BriefingDialog world={world} player={state.player} onBegin={state.beginCampaign}/>}
    {encounter&&<RoadEncounterDialog guarded={encounter.guarded} gangId={encounter.gangId} stolenItems={encounter.stolenItems} onDismiss={dismissEncounter}/>}
    {phase==='bankrupt'&&<BankruptcyDialog world={world} player={state.player} onNewGame={()=>initializeGame()}/>}
  </AmbientAudio></div>;
}
export default App;
