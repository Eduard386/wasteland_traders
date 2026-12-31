import {useContext,useEffect,useState,useRef,useMemo} from 'react';
import {gamePhase,useGameStore} from '../state/store';
import {AmbienceContext} from '../context/ambience';
import {liveOffer,MAX_LIVE_OFFERS,OFFER_INTERVAL_MS,offerText,merchantName,offerAvailable,type BazaarOffer} from '../lib/bazaar';
import {announceBazaarOffer,merchantDealEffect,prepareBazaarVoice} from '../lib/bazaarVoice';
import './MarketOffers.css';
export default function MarketOffers({requestSpeaking}:{requestSpeaking:boolean}){
  const s=useGameStore();
  const sound=useContext(AmbienceContext);
  const eligible=gamePhase(s)==='planning'&&!s.escortOpen;
  const revealOffer=s.revealBazaarOffer;
  const announcing=s.bazaarOffers.find(o=>o.status==='announcing');
  const count=s.bazaarOffers.filter(liveOffer).length;
  const [now,setNow]=useState(Date.now);
  const [fading,setFading]=useState<BazaarOffer[]>([]);
  const previous=useRef<BazaarOffer[]>([]);
  const active=useMemo(()=>s.bazaarOffers.filter(o=>o.status==='active'),[s.bazaarOffers]);
  const fadeTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(fadeTimer.current),[]);
  useEffect(()=>{
    const next=active.map(o=>o.id);
    const removed=previous.current.filter(o=>!next.includes(o.id));
    previous.current=active;
    if(!removed.length)return;
    setFading(removed);
    clearTimeout(fadeTimer.current);
    fadeTimer.current=setTimeout(()=>setFading([]),500);
  },[active]);
  useEffect(()=>{
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,s.tradeConfirmedUntil-Date.now())+20);
    return ()=>clearTimeout(timer);
  },[s.tradeConfirmedUntil]);
  useEffect(()=>{
    if(!eligible||announcing||count>=MAX_LIVE_OFFERS||s.bazaarQuiet||requestSpeaking)return;
    const timer=setTimeout(s.nextBazaarOffer,Math.max(0,s.tradeConfirmedUntil-Date.now())+OFFER_INTERVAL_MS);
    return ()=>clearTimeout(timer);
  },[eligible,announcing,count,s.bazaarQuiet,s.nextBazaarOffer,s.tradeConfirmedUntil,s.bazaarSequence,s.bazaarRequested,requestSpeaking]);
  useEffect(()=>{
    if(!eligible||!announcing||requestSpeaking)return;
    prepareBazaarVoice();
    return announceBazaarOffer(announcing,sound.enabled,()=>revealOffer(announcing.id));
  },[eligible,announcing,sound.enabled,revealOffer,requestSpeaking]);
  if(!eligible)return null;
  return <section className="market-offers" aria-label="Barter offers">
    {[...active,...fading].slice(0,MAX_LIVE_OFFERS).map(o=>{
      const departing=!active.some(a=>a.id===o.id);
      return <article className={`market-offer${departing?' offer-fading':''}`} key={o.id}>
        <div><strong>{merchantName(o.cityId,o.speaker)}</strong><p>{offerText(o)}</p></div>
        <div className="market-offer-actions"><button disabled={departing||now<s.tradeConfirmedUntil||!offerAvailable(s.world,s.player,o)} onClick={()=>{if(s.dealBazaarOffer(o.id))sound.playEffect(merchantDealEffect(o.speaker));}}>Deal</button><button disabled={departing} onClick={()=>s.declineBazaarOffer(o.id)}>Decline</button></div>
      </article>;
    })}
  </section>;
}
