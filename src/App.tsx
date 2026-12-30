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
import { canEnter } from './lib/war';
import { cityScenePath } from './lib/cityScene';
import { getAssetPath } from './utils/assets';
import './App.css';

function App() {
  const state = useGameStore();
  const { world, initializeGame, trip, dismissEncounter, escortOpen } = state;
  const [pendingTrade, setPendingTrade] = useState(false);
  const [manualOpen,setManualOpen]=useState(false);
  const [requestSpeaking,setRequestSpeaking]=useState(false);
  const manualExperiment=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('manual')==='1';
  useEffect(() => { if (!world.cities.length) initializeGame(); }, [world.cities.length, initializeGame]);
  if (!world.cities.length) return <div>Loading...</div>;
  const phase = gamePhase(state);
  const visible = deskView(world, state.player, trip);
  const cityScene=!manualOpen;
  const cityName=visible.world.cities.find(city=>city.id===visible.player.cityId)?.name??visible.player.cityId;
  const canInquire=phase==='planning'&&!escortOpen&&!pendingTrade&&canEnter(visible.world,visible.player,visible.player.cityId);
  const bankrupt = phase === 'bankrupt';
  const ended = bankrupt || phase === 'finished' || phase === 'exiled';
  const encounter = phase === 'encounter' ? trip?.encounter : undefined;
  return (
    <div className="app">
      <AmbientAudio manualMarketOpen={manualOpen}>
        <main className={`game-desk${cityScene?' city-scene':''}`} style={cityScene?{backgroundImage:`url("${getAssetPath(cityScenePath(visible.player.cityId))}")`}:undefined} key={world.seed} inert={ended || phase === 'encounter' || phase === 'briefing'}>
          {cityScene?<CityScene cityId={visible.player.cityId} cityName={cityName} inventory={visible.player.inv} day={visible.world.tick} interactive={canInquire} onRequestSpeaking={setRequestSpeaking}/>:<TableSurface cityId={visible.player.cityId} />}
          <div className="planning-desk">
            <section className="game-scene map-pane" aria-label="World map">
              <MapScreen manualOpen={manualOpen} showWait onToggleManual={manualExperiment?()=>setManualOpen(open=>!open):undefined} pendingTrade={pendingTrade} journal={<FieldDesk key={trip?.departedAt ?? world.tick} pendingTrade={pendingTrade} requestSpeaking={requestSpeaking} /> } bookHand={cityScene?<BookHand/>:undefined} />
            </section>
          </div>
          <KeepsakeDisplay world={visible.world} player={visible.player} area={cityScene?"city":"table"} />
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
