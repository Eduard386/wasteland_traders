import { useContext, useEffect, useRef, useState } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { deskView } from '../lib/tripPresentation';
import { canEnter } from '../lib/war';
import { notebookPages } from '../lib/notebook';
import TravelNotebook from './TravelNotebook';
import TradeNotebook from './TradeNotebook';
import NotebookCargo from './NotebookCargo';
import { AmbienceContext } from '../context/ambience';
import { announcePlayerRequest, prepareBazaarVoice } from '../lib/bazaarVoice';
import type { GoodId } from '../lib/types';
import './FieldDesk.css';

export default function FieldDesk({pendingTrade=false}:{pendingTrade?:boolean}) {
  const state = useGameStore();
  const { world, player } = deskView(state.world, state.player, state.trip);
  const [pageIndex, setPageIndex] = useState(0);
  const sound = useContext(AmbienceContext);
  const [requestSpeaking,setRequestSpeaking]=useState(false);
  const cancelRequest=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>{cancelRequest.current?.();},[]);
  useEffect(()=>{
    if(!sound.enabled||!state.notebookTradeOpen){cancelRequest.current?.();cancelRequest.current=null;setRequestSpeaking(false);}
  },[sound.enabled,state.notebookTradeOpen]);

  const turnPage = (delta: number) => {
    const count=notebookPages(world, player).length;
    const next = Math.min(pageIndex,count-1) + delta;
    if (next < 0 || next >= count) return;
    sound.playEffect('page-turn');
    setPageIndex(next);
  };

  const tradeOpen=state.notebookTradeOpen;
  const planning=gamePhase(state)==='planning'&&!state.escortOpen&&canEnter(world,player,player.cityId);
  const toggleTab=(trade:boolean)=>{
    if(trade===tradeOpen)return;
    if(trade&&sound.enabled)prepareBazaarVoice();
    sound.playEffect('page-turn');
    state.setNotebookTrade(trade);
  };
  const inquiry=(good:GoodId)=>{
    if(!planning||pendingTrade)return;
    if(!tradeOpen)toggleTab(true);
    const next=state.bazaarRequested===good?null:good;
    state.requestBazaarGood(next);
    cancelRequest.current?.();cancelRequest.current=null;
    if(next&&sound.enabled){
      prepareBazaarVoice();
      setRequestSpeaking(true);
      cancelRequest.current=announcePlayerRequest(next,true,()=>{cancelRequest.current=null;setRequestSpeaking(false);});
    }else setRequestSpeaking(false);
  };
  const cargo=<NotebookCargo inventory={player.inv} requested={state.bazaarRequested} onRequest={planning&&!pendingTrade?inquiry:undefined} />;
  return (
    <aside className="field-desk" aria-label="Travel journal">
      <div className="notebook-tabs" role="tablist" aria-label="Notebook sections">
        <button type="button" role="tab" id="notes-tab" aria-controls="notes-sheet" aria-selected={!tradeOpen} onClick={()=>toggleTab(false)}>Notes</button>
        <button type="button" role="tab" id="trade-tab" aria-controls="trade-sheet" aria-selected={tradeOpen} disabled={!planning} onClick={()=>toggleTab(true)}>Trade</button>
      </div>
      <TravelNotebook hidden={tradeOpen} pausedAt={state.notesPausedAt} world={world} player={player} pageIndex={pageIndex}
        arrivals={state.notebookArrivals} receptionPaused={gamePhase(state) === 'briefing'} radioBlocked={tradeOpen || gamePhase(state) !== 'planning' && gamePhase(state) !== 'travelling'} contractsLocked={pendingTrade || gamePhase(state)!=='planning' || state.escortOpen} acceptanceLocked={gamePhase(state)!=='planning' || state.escortOpen}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)}
        footerControl={!tradeOpen?cargo:undefined} />
      <TradeNotebook open={tradeOpen} requestSpeaking={requestSpeaking} pendingTrade={pendingTrade} footerControl={tradeOpen?cargo:undefined} />
    </aside>
  );
}
