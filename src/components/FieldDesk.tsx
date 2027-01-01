import Signal from './Signal';
import { useContext, useState } from 'react';
import { signalDemo, gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';

import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk({pendingTrade=false}:{pendingTrade?:boolean}) {
  const state = useGameStore();
  const { world, player } = deskView(state.world, state.player, state.trip);
  const [pageIndex, setPageIndex] = useState(0);
  const sound = useContext(AmbienceContext);
  const turnPage = (delta: number) => {
    const count=notebookPages(world, player).length;
    const next = Math.min(pageIndex,count-1) + delta;
    if (next < 0 || next >= count) return;
    sound.playEffect('page-turn');
    setPageIndex(next);
  };

  const [section,setSection]=useState(signalDemo?'Journal':'Notes');
  const tab=section==='Ship'&&player.market?'Notes':section;
  const tabs=player.market?['Notes','Journal']:['Notes','Ship','Journal'];
  return <aside className="field-desk" aria-label="Travel journal">
    <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
      {tabs.map(name=><button key={name} role="tab" id={`${name.toLowerCase()}-tab`} aria-selected={tab===name}
        onClick={()=>{setSection(name);setPageIndex(0);sound.playEffect('page-turn')}}>{name}{name==='Journal'&&player.signalDay!==undefined&&!player.signal?.heard?' •':''}</button>)}
    </div>
    {tab==='Ship'?<Signal ship/>:<TravelNotebook key={tab} journal={tab==='Journal'} world={world} player={player} pageIndex={pageIndex}
      arrivals={state.notebookArrivals} receptionPaused={gamePhase(state)==='briefing'} radioBlocked={gamePhase(state)!=='planning'}
      contractsLocked={pendingTrade||gamePhase(state)!=='planning'||state.escortOpen}
      onBack={()=>turnPage(1)} onNext={()=>turnPage(-1)}/>}
  </aside>;
}
