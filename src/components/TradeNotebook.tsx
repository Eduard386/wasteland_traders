import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gamePhase, useGameStore } from '../state/store';
import { liveOffer, MAX_LIVE_OFFERS, MAX_DAILY_OFFERS, OFFER_INTERVAL_MS, merchantName, offerAvailable, offerText, type BazaarOffer } from '../lib/bazaar';
import { announceBazaarOffer, merchantDealEffect } from '../lib/bazaarVoice';
import { isNotebookWriting, revealedNotes, scheduleNotebookNote } from '../lib/notebookTimeline';
import { AmbienceContext } from '../context/ambience';
import { useWritingSound } from '../hooks/useWritingSound';
import { canEnter } from '../lib/war';

export function BazaarEntry({offer,text,locked,onDeal,onDecline}:{offer:BazaarOffer;text:string;locked:boolean;onDeal:()=>void;onDecline:()=>void}) {
  const active=offer.status==='active';
  const complete=text===offerText(offer);
  return <li className={`journal-note bazaar-entry bazaar-${offer.status}`} data-offer-id={offer.id}>
    <div className="bazaar-merchant">{merchantName(offer.cityId,offer.speaker)}</div>
    <div className="bazaar-terms">{text}</div>
    {complete&&<div className="bazaar-actions">
      <label className="contract-accept"><span>Deal</span><input type="checkbox" checked={offer.status==='dealt'}
        aria-label={`Deal: ${offerText(offer)}`} disabled={!active||locked} onChange={event=>{if(event.currentTarget.checked)onDeal();}} /></label>
      <label className="contract-accept"><span>Decline</span><input type="checkbox" checked={offer.status==='declined'}
        aria-label={`Decline: ${offerText(offer)}`} disabled={!active} onChange={event=>{if(event.currentTarget.checked)onDecline();}} /></label>
    </div>}
  </li>;
}

export default function TradeNotebook({open,pendingTrade,footerControl,requestSpeaking=false}:{open:boolean;pendingTrade:boolean;footerControl?:ReactNode;requestSpeaking?:boolean}) {
  const state=useGameStore();
  const sound=useContext(AmbienceContext);
  const {bazaarOffers:offers,world,player,tradeConfirmedUntil,nextBazaarOffer,revealBazaarOffer,dealBazaarOffer,declineBazaarOffer}=state;
  const [visible,setVisible]=useState(()=>typeof document==='undefined'||!document.hidden);
  const [now,setNow]=useState(Date.now);
  const entries=useRef<HTMLElement>(null);
  const followLatest=useRef(true);
  useEffect(()=>{
    const sync=()=>setVisible(!document.hidden);
    document.addEventListener('visibilitychange',sync);
    return ()=>document.removeEventListener('visibilitychange',sync);
  },[]);
  const eligible=open&&visible&&gamePhase(state)==='planning'&&!state.escortOpen&&canEnter(world,player,player.cityId);
  const current=offers.find(o=>o.status==='announcing');
  const count=offers.filter(liveOffer).length;
  const exhausted=state.bazaarSequence>=MAX_DAILY_OFFERS;
  const written=useMemo(()=>offers.filter(o=>o.status!=='announcing').map(o=>scheduleNotebookNote(
    {key:o.id,kind:'text',text:offerText(o)},o.revealedAt??0)),[offers]);
  const lastEnd=written.at(-1)?.endsAt??0;
  const end=Math.max(lastEnd,tradeConfirmedUntil);
  useEffect(()=>{
    if(!open)return;
    setNow(Date.now());
    if(end<=Date.now())return;
    const timer=window.setInterval(()=>{
      setNow(Date.now());if(Date.now()>=end)window.clearInterval(timer);
    },36);
    return ()=>window.clearInterval(timer);
  },[open,end]);
  const waiting=now<tradeConfirmedUntil;
  const setForegroundVoice=sound.setForegroundVoice;
  useEffect(()=>{
    if(!open)return;
    setForegroundVoice(sound.enabled&&eligible&&(requestSpeaking||!!current&&!waiting));
    return ()=>setForegroundVoice(false);
  },[open,sound.enabled,eligible,requestSpeaking,current,waiting,setForegroundVoice]);

  const writing=eligible&&isNotebookWriting(written,now);
  const writingAudio=useWritingSound(sound.enabled&&writing);
  const setNotebookWriting=sound.setNotebookWriting;
  useEffect(()=>{
    if(!open)return;
    setNotebookWriting(sound.enabled&&writing);
    return ()=>setNotebookWriting(false);
  },[open,sound.enabled,writing,setNotebookWriting]);

  useEffect(()=>{
    if(!eligible||requestSpeaking||current||exhausted||state.bazaarQuiet||count>=MAX_LIVE_OFFERS)return;
    // Wait until the previous line is written and the existing Deal
    // confirmation finishes; one offer at a time, no background backlog.
    const delay=Math.max(0,lastEnd-Date.now(),tradeConfirmedUntil-Date.now())+OFFER_INTERVAL_MS;
    const timer=window.setTimeout(()=>nextBazaarOffer(),delay);
    return ()=>window.clearTimeout(timer);
  },[eligible,requestSpeaking,current,count,lastEnd,tradeConfirmedUntil,nextBazaarOffer,offers,world,player,exhausted,state.bazaarRequested,state.bazaarQuiet]);

  useEffect(()=>{
    if(!eligible||!current||waiting||requestSpeaking)return;
    return announceBazaarOffer(current,sound.enabled,()=>revealBazaarOffer(current.id));
  },[eligible,current,waiting,sound.enabled,revealBazaarOffer,requestSpeaking]);

  const rows=revealedNotes(written,now);
  const newest=rows.at(-1);
  useEffect(()=>{
    if(open&&followLatest.current&&entries.current)entries.current.scrollTop=entries.current.scrollHeight;
  },[open,newest?.key,newest?.text]);
  const byId=new Map(offers.map(o=>[o.id,o]));
  return <div className="journal-layout" hidden={!open} id="trade-sheet" role="tabpanel" aria-labelledby="trade-tab">
    {writingAudio}
    <section className="field-entries" ref={entries} tabIndex={0} aria-label="Market offers" onScroll={event=>{
      const sheet=event.currentTarget;followLatest.current=sheet.scrollHeight-sheet.clientHeight-sheet.scrollTop<=12;
    }}>
      <div className="journal-sheet">
        <ul className="journal-notes bazaar-notes">
          {rows.map(row=>{
            const offer=byId.get(row.key)!;
            return <BazaarEntry key={offer.id} offer={offer} text={row.text}
              locked={!eligible||pendingTrade||waiting||!offerAvailable(world,player,offer)}
              onDeal={()=>{if(!pendingTrade&&eligible&&dealBazaarOffer(offer.id)){sound.playEffect('item-select');sound.playEffect(merchantDealEffect(offer.speaker));}}}
              onDecline={()=>{if(eligible&&declineBazaarOffer(offer.id))sound.playEffect('item-select');}}/>;
          })}
        </ul>
        {open&&!current&&(exhausted||state.bazaarQuiet)&&<p className="journal-note bazaar-quiet">{exhausted?"No new offers today.":"No other offers at the moment."}</p>}
      </div>
    </section>
    {footerControl&&<nav className="journal-navigation" aria-label="Notebook controls">{footerControl}</nav>}
  </div>;
}
