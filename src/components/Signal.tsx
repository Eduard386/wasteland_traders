import {capacity,jobs,type Job} from '../lib/workshop';
import {GOODS} from '../lib/types';
import {relay} from '../lib/relay';
import {useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {AmbienceContext} from '../context/ambience';
import {gamePhase,useGameStore} from '../state/store';
import './Signal.css';

export default function Signal({ship=false}:{ship?:boolean}){
 const state=useGameStore();
 const {player:p,investigate:act}=state;
 const s=p.signal??{};
 const yard=p.cityId==='metal_hill';
 const sound=useContext(AmbienceContext);
 const audio=useRef<HTMLAudioElement>(null);
 const [test,setTest]=useState('');
 const [response,setResponse]=useState('');
 const space=capacity(p)-(p.tank??0);
 const fuelLine=(id:number)=>{
   voice.current?.pause();
   setResponse(["You haven't got any fuel cells in the hold.",'How much fuel do you want?', "Tank’s full already.",'','You’re fueled up. Safe flight.'][id]);
   if(sound.enabled){
     const clip=new Audio(`./pad/fuel-${id}.mp3`);
     voice.current=clip;
     void clip.play().catch(()=>{});
   }
 };
 const [mechanic,ask]=useState(false);
 const work=Object.keys(jobs) as Job[];
 const price=(parts:number,fee:'food'|'medicine',amount:number)=><p>Parts · {parts} Components (you have {p.inv.scrap??0})<br/>Labor · {amount} {GOODS[fee]} (you have {p.inv[fee]??0})</p>;
 const voice=useRef<HTMLAudioElement|null>(null);
 useEffect(()=>()=>voice.current?.pause(),[sound.enabled]);
 const say=(id:number)=>{
   voice.current?.pause();
   if(sound.enabled){
     const clip=new Audio(`./pad/${id}.mp3`);
     voice.current=clip;
     void clip.play().catch(()=>{});
   }
 };
 const paid=(id:number)=>{
   if(sound.enabled)void new Audio(`./pad/work-${id}.mp3`).play().catch(()=>{});
 };
 const [talk,setTalk]=useState(false);
 const [failed,setFailed]=useState(false);
 const locked=gamePhase(state)!=='planning'||state.escortOpen;
 useEffect(()=>{if(locked||!sound.enabled)audio.current?.pause()},[locked,sound.enabled]);
 const listen=()=>{
   if(!sound.enabled||!audio.current)return;
   setFailed(false);
   audio.current.pause();audio.current.currentTime=0;
   void audio.current.play().then(()=>{
     act('listen');
     if(yard&&s.seen&&!s.receiver&&!p.market)setTalk(true);
   }).catch(()=>setFailed(true));
 };
 const ready=(p.inv.scrap??0)>=2&&(p.inv.food??0)>=1;
 const line=s.receiver==='loan'?'“Mara was relieved of duty. All traffic now goes through the House relay.”':
   s.receiver?'“I kept my post. The old channel is clear tonight. Listen over the ridge.”':
   '“That’s my father. I buried him eleven years ago. Look at the lamps in my watch book. If the House sees my signature, I lose this post.”';
 return <div className="signal-page">
 <audio ref={audio} src="./flight17.mp3?v=3" preload="none"/>
 <fieldset disabled={locked}>
 {!ship?<><b>Cargo 17 · 02:13</b>
 {!s.heard&&<p>All fields were closed. Play the intercepted call at the landing pad.</p>}
 {!p.market&&<button disabled={!sound.enabled} onClick={listen}>{failed?'Retry recording':!sound.enabled?'Enable sound to listen':yard&&s.seen&&!s.witness?'Play the call for Mara':'▶ Play recording'}</button>}
 {s.heard&&!s.traced&&<p>{!yard?'Relay stamp: Drelan. Check the landing log there.':p.market?'Return to the landing pad in Drelan.':!s.seen?'Check the landing log for 02:13.':'Compare the lamp and clock circuits.'}</p>}
 {yard&&s.heard&&!p.market&&!s.seen&&<button onClick={()=>act('log')}>Inspect the landing log</button>}
 {s.seen&&<div className="watch-strip">DRELAN / WATCH 04<br/>02:13 — Strip closed<br/>02:20 — Clock pulse<br/>02:21 — Lamps · 14 A<br/>02:30 — No landing<br/><i>Mara, night watch</i></div>}
 {yard&&s.seen&&!s.witness&&<p>Mara is here. I could play her the call.</p>}
 {yard&&!p.market&&s.witness&&!s.traced&&s.seen&&<>
 <p>Which circuit answered the call?</p>
 <button onClick={()=>setTest('One pulse every ten minutes. Even before the call.')}>Test clock</button>{' '}
 <button onClick={()=>{if(sound.enabled)relay(2);act('trace');setTest('')}}>Test lamps</button><p>{test}</p></>}
 {s.traced&&<p>Two clicks from the lamp relay. The spare receiver has the same markings.</p>}
 {s.traced&&!s.receiver&&<p>Take the lamp trace to the mechanic at Drelan’s landing pad. Open Ship.</p>}
 </>:<>
 <b>Short-haul skiff</b><p>Fuel tank · {p.tank??0} / {capacity(p)}</p>
 <p>Hull · {['Fresh paint','Dusty','Scuffed','Scratched','Grimy','Weathered','Ash-caked'][p.wear??0]}</p>
 <p>Approach receiver · {s.receiver?'Installed':'Offline'}</p>
 {work.map(id=><p key={id}>{jobs[id].name} · {p.mods?.[id]?'Installed':'Available'}</p>)}
 <button onClick={()=>{setResponse('');ask(!mechanic);if(mechanic)voice.current?.pause();else if(s.traced&&!s.receiver&&yard)say(14)}}>{mechanic?'Close workshop':'Talk to mechanic'}</button>
 {mechanic&&!locked&&createPortal(<aside className="signal-talk"><button style={{float:'right'}} aria-label="Close workshop" onClick={()=>{voice.current?.pause();ask(false)}}>×</button><strong>Field mechanic</strong>
 <section>Tank {p.tank??0}/{capacity(p)} · Cargo {p.inv.fuel??0} Fuel Cells<br/>
 <button onClick={()=>fuelLine(!p.inv.fuel?0:!space?2:1)}>Refuel · Free</button>
 {response&&<p role="status">{response}</p>}
 {response==='How much fuel do you want?'&&([1,2,3,'full'] as const).map(n=>{
  const amount=n==='full'?space:n;
  return <button key={n} disabled={!amount||amount>space||amount>(p.inv.fuel??0)} onClick={()=>{if(state.fill(n))fuelLine(4)}}>{n==='full'?'Full tank':n}</button>;
 })}</section>
 <section><b>Wash &amp; touch up paint</b> · 1 Textile (you have {p.inv.food??0})<br/>
 <button disabled={!p.wear||!p.inv.food} onClick={()=>{state.cleanHull();paid(3);ask(false)}}>{p.wear?'Clean and repaint':'Already clean'}</button></section>
 {work.filter(id=>!p.mods?.[id]).map(id=>{
   const j=jobs[id];
   return <section key={id}><p><b>{j.name}</b> · {j.effect}</p>{price(j.parts,j.fee,j.amount)}
   <button disabled={(p.inv.scrap??0)<j.parts||(p.inv[j.fee]??0)<j.amount} onClick={()=>{voice.current?.pause();state.install(id);if(id==='tank')fuelLine(3);else paid(id==='filter'?0:1);ask(false)}}>Install {j.name.toLowerCase()}</button></section>;
 })}
 {s.receiver?<p>The aerial is live. Tune it before leaving Drelan.</p>:!s.traced?(p.signalDay===undefined?<p>Receiver repair · 2 Components + 1 Textile. I need a signal to test it first.</p>:<p>Receiver repair · 2 Components and 1 Textile for labor. First I need the lamp circuit from Drelan’s watch log.</p>):!yard?<p>Only Drelan has the right relay.</p>:<>
 <p>Burnt relay. I can copy the circuit and keep the watch log here.</p>
 {price(2,'food',1)}<button disabled={!ready} onClick={()=>{voice.current?.pause();act('repair');paid(2);ask(false)}}>Repair · 2 Components + 1 Textile · 1 day</button>
 {!ready&&<p>Short on materials. Check the market.</p>}
 <button onClick={()=>say(15)}>Ask about a loan</button><p>House Vareth offers a loan unit for the signed log. Mara loses her post.</p>
 <button onClick={()=>{act('loan');ask(false)}}>Hand over the log</button></>}
 </aside>,document.body)}
 </>}
 {s.receiver&&<><p>{s.receiver==='loan'?'House loan':'Repaired'} · Test the aerial between Drelan and Sarnuk.</p>
 <button aria-pressed={!!s.tuned} onClick={()=>act('tune')}>◉ {s.tuned?'Old approach → switch to traffic':'Traffic → tune old approach'}</button></>}
 {s.found&&<p>Over the ridge, two clicks. Then a third, from under my seat. My own ship answered. <button onClick={()=>{if(sound.enabled)relay(3)}}>▶ Relay log</button></p>}
 {yard&&!p.market&&s.receiver&&s.crossed&&<button onClick={()=>setTalk(true)}>{s.receiver==='loan'?'Speak to the new dispatcher':'Visit Mara'}</button>}
 {ship&&<section className="hold"><b>Cargo</b>{(Object.keys(GOODS) as (keyof typeof GOODS)[]).map(g=><div key={g}>{GOODS[g]} <strong>{p.inv[g]??0}</strong></div>)}</section>}
 </fieldset>
 {talk&&!locked&&createPortal(<aside className="signal-talk"><strong>{s.receiver==='loan'?'House dispatcher':'Mara · Night watch'}</strong><p>{line}</p><button onClick={()=>setTalk(false)}>Back to the pad</button></aside>,document.body)}
 </div>
}
