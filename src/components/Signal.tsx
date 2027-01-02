import {capacity,jobs,type Job} from '../lib/workshop';
import {GOODS} from '../lib/types';
import {RouteNotes,RouteWorkshop} from './ForgottenRoute';
import {pulses,relay} from '../lib/relay';
import {type ReactNode,useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {AmbienceContext} from '../context/ambience';
import {gamePhase,useGameStore} from '../state/store';
import './Signal.css';
export default function Signal({ship=false,children}:{ship?:boolean;children?:ReactNode}){
 const state=useGameStore();
 const {player:p,investigate:act}=state;
 const s=p.signal??{};
 const station=state.world.cities.find(c=>c.id===s.logCity)?.name;
 const sound=useContext(AmbienceContext);
 const [logOpen,openLog]=useState(false);
 const [failed,setFailed]=useState(false);
 const playLog=()=>{setFailed(false);if(sound.enabled)relay(3,()=>setFailed(true))};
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
 const locked=gamePhase(state)!=='planning'||state.escortOpen;
 const ready=(p.inv.scrap??0)>=2&&(p.inv.food??0)>=1;
 return <div className="signal-page">
 <fieldset disabled={locked}>
 {!ship?<details className="story-chapter" key={s.found?'past':'current'} open={!s.found}>
 <summary>I. The Signal</summary>
 <b>Cargo 17 · 02:13</b>{children}
 {!s.logCity&&!s.receiver&&<p>Every landing pad was closed. Any pad mechanic can pull the log, even after I leave. Ship → Talk to mechanic.</p>}
 {s.logCity&&<div className="watch-strip">{station} · PAD LOG · DAY {(p.signalDay??0)+1}<br/>02:10 — Clock pulse<br/>02:13 — Cargo 17 · inbound call<br/>02:13 — Lamps · two pulses<br/>02:20 — Clock pulse<br/>02:30 — Strip closed · no landing</div>}
 {s.logCity&&!p.market&&!s.traced&&!s.receiver&&<>
 <p>Which circuit answered the call?</p>
 <button onClick={()=>setTest('One pulse every ten minutes. Even before the call.')}>Test clock</button>{' '}
 <button onClick={()=>{if(sound.enabled)relay(2);act('trace');setTest('')}}>Test lamps</button><p>{test}</p></>}
 {s.traced&&<p>Two clicks from the lamp relay. The spare receiver has the same markings.</p>}
 {s.traced&&!s.receiver&&<p>Ask the mechanic to repair the receiver under Ship. Bring 2 Components and 1 Textile.</p>}
 {s.receiver&&<>{!s.found&&<p>{s.tuned?'Fly either route with the receiver tuned.':'Tune the receiver to old approach under Ship before your next flight.'}</p>}
 </>}
 {s.found&&<><p>Over the ridge, two clicks. Then a third, from under my seat. My own ship answered.</p>
 <button aria-expanded={logOpen} onClick={()=>{if(!logOpen)playLog();openLog(!logOpen)}}>{logOpen?'Close relay log':'Open relay log'}</button>
 {logOpen&&<div className="watch-strip">{pulses.map((t,i)=><div key={t}>+{t.toFixed(2)} s · {i===2?'Cabin relay · reply':'Incoming pulse'}</div>)}
 {sound.enabled?<button onClick={playLog}>{failed?'Retry relay audio':'Replay three clicks'}</button>:<div>Sound off · enable audio to replay</div>}</div>}</>}
 </details>:<>

 <b>Short-haul skiff</b><p>Fuel tank · {p.tank??0} / {capacity(p)}</p>
 <p>Hull · {['Fresh paint','Dusty','Scuffed','Scratched','Grimy','Weathered','Ash-caked'][p.wear??0]}</p>
 <p>Approach receiver · {s.receiver?'Installed':'Offline'}</p>
 {work.map(id=><p key={id}>{jobs[id].name} · {p.mods?.[id]?'Installed':'Available'}</p>)}
 <button onClick={()=>{setResponse('');
   if(!mechanic&&s.route?.[p.cityId]==='observed')act('examine');
   ask(!mechanic);if(mechanic)voice.current?.pause();else if(s.traced&&!s.receiver)say(14);}}>{mechanic?'Close workshop':'Talk to mechanic'}</button>
 {mechanic&&!locked&&createPortal(<aside className="signal-talk"><button style={{float:'right'}} aria-label="Close workshop" onClick={()=>{voice.current?.pause();ask(false)}}>×</button><strong>Field mechanic</strong>
 {p.signalDay!==undefined&&!s.receiver&&<section>
 {!s.logCity?<button onClick={()=>act('ask')}>Ask about Cargo 17</button>:!s.traced?
 <p>“I pulled the pad log for you. Check your Journal. Something answered that call while the strip was shut.”</p>:<>
 <p>“Two pulses? Your old receiver can pick those up. Let me replace the relay.”</p>
  {price(2,'food',1)}<button disabled={!ready} onClick={()=>{voice.current?.pause();act('repair');paid(2);ask(false)}}>Repair · 2 Components + 1 Textile · 1 day</button> {!ready&&<p>Short on materials. Check the market.</p>}</>}</section>}
 {s.found&&<RouteWorkshop paid={()=>paid(2)}/>}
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
 </aside>,document.body)}
 </>}
 {s.receiver&&<>{!s.found&&<p>{s.tuned?'Fly either route with the receiver tuned.':'Tune the receiver to old approach under Ship before your next flight.'}</p>}
 {ship&&<button aria-pressed={!!s.tuned} onClick={()=>act('tune')}>◉ {s.tuned?'Old approach → switch to traffic':'Traffic → tune old approach'}</button>}</>}
 {s.found&&<>
 <RouteNotes ship={ship}/></>}
 {ship&&<section className="hold"><b>Cargo</b>{(Object.keys(GOODS) as (keyof typeof GOODS)[]).map(g=><div key={g}>{GOODS[g]} <strong>{p.inv[g]??0}</strong></div>)}</section>}
 </fieldset>
 </div>
}
