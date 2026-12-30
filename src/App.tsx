import { useEffect, useState } from 'react';
import { gamePhase, useGameStore } from './state/store';
import BarterPanel from './components/BarterPanel';
import MapScreen from './components/MapScreen';
import CampaignDialog from './components/CampaignDialog';
import BriefingDialog from './components/BriefingDialog';
import BankruptcyDialog from './components/BankruptcyDialog';
import RoadEncounterDialog from './components/RoadEncounterDialog';
import AmbientAudio from './components/AmbientAudio';
import FieldDesk from './components/FieldDesk';
import KeepsakeDisplay from './components/KeepsakeDisplay';
import TableSurface, { DeskLighting } from './components/TableSurface';
import CityScene, { BookHand } from './components/CityScene';
import { deskView } from './lib/tripPresentation';
import './App.css';

function App() {
  const state = useGameStore();
  const { world, initializeGame, trip, dismissEncounter, escortOpen } = state;
  const [pendingTrade, setPendingTrade] = useState(false);
  const [manualOpen,setManualOpen]=useState(false);
  const sceneRequested=typeof window!=='undefined'&&['1','demo'].includes(new URLSearchParams(window.location.search).get('scene')??'');
  const [wide,setWide]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(min-width: 981px) and (min-aspect-ratio: 4/3)').matches);
  useEffect(()=>{
    if(!sceneRequested)return;
    const media=window.matchMedia('(min-width: 981px) and (min-aspect-ratio: 4/3)');
    const resize=()=>setWide(media.matches);
    media.addEventListener('change',resize);return ()=>media.removeEventListener('change',resize);
  },[sceneRequested]);
  const manualExperiment=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('manual')==='1';
  useEffect(() => { if (!world.cities.length) initializeGame(); }, [world.cities.length, initializeGame]);
  if (!world.cities.length) return <div>Loading...</div>;
  const phase = gamePhase(state);
  const visible = deskView(world, state.player, trip);
  const cityScene=sceneRequested&&wide&&visible.player.cityId==='rust_town'&&!manualOpen;
  const bankrupt = phase === 'bankrupt';
  const ended = bankrupt || phase === 'finished' || phase === 'exiled';
  const encounter = phase === 'encounter' ? trip?.encounter : undefined;
  return (
    <div className="app">
      <AmbientAudio manualMarketOpen={manualOpen}>
        <main className={`game-desk${cityScene?' city-scene-preview':''}`} key={world.seed} inert={ended || phase === 'encounter' || phase === 'briefing'}>
          {cityScene?<CityScene inventory={visible.player.inv} day={visible.world.tick}/>:<TableSurface cityId={visible.player.cityId} />}
          <div className="planning-desk">
            <section className="game-scene map-pane" aria-label="World map">
              <MapScreen manualOpen={manualOpen} showWait onToggleManual={manualExperiment?()=>setManualOpen(open=>!open):undefined} pendingTrade={pendingTrade} journal={<FieldDesk key={trip?.departedAt ?? world.tick} pendingTrade={pendingTrade} /> } bookHand={cityScene?<BookHand/>:undefined} />
            </section>
          </div>
          {!cityScene&&<KeepsakeDisplay world={visible.world} player={visible.player} area="table" />}
          {!cityScene&&<section className={`game-scene barter-pane${manualOpen ? '' : ' bazaar-mode'}`} aria-label="City barter" inert={escortOpen || phase !== 'planning'}>
            <BarterPanel manualOpen={manualOpen} showWait={false} onDraftChange={setPendingTrade} />
          </section>}
          {!cityScene&&<DeskLighting daylight={state.daylight} />}
        </main>
        {phase === 'briefing' && <BriefingDialog world={world} player={state.player} onBegin={state.beginCampaign} />}
        {encounter && <RoadEncounterDialog guarded={encounter.guarded} gangId={encounter.gangId} stolenItems={encounter.stolenItems} onDismiss={dismissEncounter} />}
        {(phase === 'finished' || phase === 'exiled') && <CampaignDialog world={world} player={state.player} exiled={phase === 'exiled'} onNewGame={() => { setPendingTrade(false); setManualOpen(false); initializeGame(); }} />}
        {bankrupt && <BankruptcyDialog world={world} player={state.player} onNewGame={() => { setPendingTrade(false); setManualOpen(false); initializeGame(); }} />}
      </AmbientAudio>
    </div>
  );
}
export default App;
