import Signal from './Signal';
import { useContext, useState } from 'react';
import { signalDemo, gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';

import TravelNotebook from './TravelNotebook';

import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk({pendingTrade=false}:{pendingTrade?:boolean}) {
  const state = useGameStore();
  const { world, player } = deskView(state.world, state.player, state.trip);

  const sound = useContext(AmbienceContext);
  const [section,setSection]=useState(signalDemo?'Journal':'Notes');
  const tab=section==='Ship'&&player.market?'Notes':section;
  const tabs=player.market?['Notes','Journal']:['Notes','Ship','Journal'];
  return <aside className="field-desk" aria-label="Travel journal">
    <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
      {tabs.map(name=><button key={name} role="tab" id={`${name.toLowerCase()}-tab`} aria-selected={tab===name}
        onClick={()=>{setSection(name);sound.playEffect('page-turn')}}>{name}{name==='Journal'&&player.signalDay!==undefined&&!player.signal?.heard?' •':''}</button>)}
    </div>
    {tab==='Ship'?<Signal ship/>:<TravelNotebook key={tab} journal={tab==='Journal'} world={world} player={player}
      arrivals={state.notebookArrivals} receptionPaused={gamePhase(state)==='briefing'} radioBlocked={gamePhase(state)!=='planning'}
      contractsLocked={pendingTrade||gamePhase(state)!=='planning'||state.escortOpen}
      />}
  </aside>;
}
