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
import TableSurface, { DeskLighting } from './components/TableSurface';
import { deskView } from './lib/tripPresentation';
import './App.css';

function App() {
  const state = useGameStore();
  const { world, initializeGame, trip, dismissEncounter, escortOpen } = state;
  const [pendingTrade, setPendingTrade] = useState(false);
  useEffect(() => { if (!world.cities.length) initializeGame(); }, [world.cities.length, initializeGame]);
  if (!world.cities.length) return <div>Loading...</div>;
  const phase = gamePhase(state);
  const bankrupt = phase === 'bankrupt';
  const ended = bankrupt || phase === 'finished' || phase === 'exiled';
  const encounter = phase === 'encounter' ? trip?.encounter : undefined;
  return (
    <div className="app">
      <AmbientAudio>
        <main className="game-desk" key={world.seed} inert={ended || phase === 'encounter' || phase === 'briefing'}>
          <TableSurface cityId={deskView(world, state.player, trip).player.cityId} />
          <div className="planning-desk">
            <section className="game-scene map-pane" aria-label="World map">
              <MapScreen pendingTrade={pendingTrade} />
            </section>
            <FieldDesk key={trip?.departedAt ?? world.tick} pendingTrade={pendingTrade} />
          </div>
          <section className="game-scene barter-pane" aria-label="City barter" inert={escortOpen || phase !== 'planning'}>
            <BarterPanel onDraftChange={setPendingTrade} />
          </section>
          <DeskLighting daylight={state.daylight} />
        </main>
        {phase === 'briefing' && <BriefingDialog onBegin={state.beginCampaign} />}
        {encounter && <RoadEncounterDialog guarded={encounter.guarded} stolenItems={encounter.stolenItems} onDismiss={dismissEncounter} />}
        {(phase === 'finished' || phase === 'exiled') && <CampaignDialog world={world} player={state.player} exiled={phase === 'exiled'} onNewGame={() => { setPendingTrade(false); initializeGame(); }} />}
        {bankrupt && <BankruptcyDialog onNewGame={() => { setPendingTrade(false); initializeGame(); }} />}
      </AmbientAudio>
    </div>
  );
}
export default App;
