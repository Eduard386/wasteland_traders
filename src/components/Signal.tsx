import {relay} from '../lib/relay';
import {useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {AmbienceContext} from '../context/ambience';
import {gamePhase,useGameStore} from '../state/store';
import './Signal.css';

export default function Signal(){
 const state=useGameStore();
 const {player:p,investigate:act}=state;
 const s=p.signal??{};
 const yard=p.cityId==='metal_hill';
 const sound=useContext(AmbienceContext);
 const audio=useRef<HTMLAudioElement>(null);
 const [test,setTest]=useState('');
 const [ship,setShip]=useState(false);
 const [talk,setTalk]=useState(false);
 const [caption,setCaption]=useState(false);
 const locked=gamePhase(state)!=='planning'||state.escortOpen;
 useEffect(()=>{if(locked||!sound.enabled)audio.current?.pause()},[locked,sound.enabled]);
 const listen=()=>{
   if(sound.enabled&&audio.current){
     audio.current.currentTime=0;
     void audio.current.play().catch(()=>setCaption(true));
   }else setCaption(true);
   act('listen');
   if(yard&&!s.receiver)setTalk(true);
 };
 const ready=(p.inv.scrap??0)>=2&&(p.inv.food??0)>=1;
 const line=s.receiver==='loan'?'“Mara was relieved of duty. All traffic now goes through the House relay.”':
   s.receiver?'“I kept my post. The old channel is clear tonight. Listen over the ridge.”':
   '“That’s my father. I buried him eleven years ago. Look at the lamps in my watch book. If the House sees my signature, I lose this post.”';
 return <div className="signal-page">
 <audio ref={audio} src="./flight17.mp3" preload="none"/>
 <fieldset disabled={locked}>
 <b>Long Dusk · 02:13</b>
 <p>Found this on the old receiver. The strip was closed for four days.</p>
 <button onClick={listen}>▶ ı▴ıı▵▴ıı▴ı · 0:07</button> <button onClick={()=>setCaption(!caption)}>Transcript</button>
 {caption&&<p>“Drelan tower, this is cargo seventeen. Eight minutes out. Confirm the strip is clear.”</p>}
 {s.heard&&<p>Drelan. Who kept watch that night?</p>}
 {yard&&!s.seen&&<button onClick={()=>act('log')}>Inspect the landing log</button>}
 {s.seen&&<div className="watch-strip">DRELAN / WATCH 04<br/>02:13 — Strip closed<br/>02:20 — Clock pulse<br/>02:21 — Lamps · 14 A<br/>02:30 — No landing<br/><i>Mara, night watch</i></div>}
 {yard&&s.seen&&!s.witness&&<p>Mara is here. I could play her the call.</p>}
 {yard&&s.witness&&!s.traced&&s.seen&&<>
 <p>Which circuit answered the call?</p>
 <button onClick={()=>setTest('One pulse every ten minutes. Even before the call.')}>Test clock</button>{' '}
 <button onClick={()=>{if(sound.enabled)relay(2);act('trace');setTest('')}}>Test lamps</button><p>{test}</p></>}
 {s.traced&&<p>Two clicks from the lamp relay. The spare receiver has the same markings.</p>}
 {s.traced&&<button onClick={()=>setShip(!ship)}>{ship?'Fold diagram':'Ship · inspect receiver'}</button>}
 {ship&&!s.receiver&&(yard?<><p>Burnt relay. The shop can copy the wiring without taking the signed sheet.</p>
 <button disabled={!ready} onClick={()=>act('repair')}>Repair · 2 Components + 1 Textile · 1 day</button>
 {!ready&&<p>Short on materials. Check the market.</p>}
 <button onClick={()=>act('loan')}>Give House Vareth the signed log for a loan unit. Mara loses her post.</button></>:<p>The Drelan workshop has the relay.</p>)}
 {s.receiver&&<><p>{s.receiver==='loan'?'House loan':'Repaired'} · Test the aerial between Drelan and Sarnuk.</p>
 <button aria-pressed={!!s.tuned} onClick={()=>act('tune')}>◉ {s.tuned?'Old approach → switch to traffic':'Traffic → tune old approach'}</button></>}
 {s.found&&<p>Over the ridge, two clicks. Then a third, from under my seat. My own ship answered. <button onClick={()=>{if(sound.enabled)relay(3)}}>▶ Relay log</button></p>}
 {yard&&s.receiver&&s.crossed&&<button onClick={()=>setTalk(true)}>{s.receiver==='loan'?'Speak to the new dispatcher':'Visit Mara'}</button>}
 </fieldset>
 {talk&&!locked&&createPortal(<aside className="signal-talk"><strong>{s.receiver==='loan'?'House dispatcher':'Mara · Night watch'}</strong><p>{line}</p><button onClick={()=>setTalk(false)}>Back to the rug</button></aside>,document.body)}
 </div>
}
