import {useContext,useEffect,useRef} from 'react';
import {AmbienceContext} from '../context/ambience';
import {useGameStore} from '../state/store';
import {inbound,cargoOrder} from '../lib/pad';

const forecasts=['The Dusk expected this week. Set supplies aside.','The Dusk in about three days.','Two days to The Dusk.','Final departures today.','The Dusk. Fields closed for two days.','Flights expected tomorrow.','Fields open again.'];
export default function Dispatch(){
 const {world,player:p}=useGameStore();
 const sound=useContext(AmbienceContext);
 const day=world.tick%16;
 const f=inbound(world,p);
 const current=useRef<HTMLAudioElement|null>(null);
 useEffect(()=>()=>current.current?.pause(),[sound.enabled]);
 const play=(file:string)=>{
   current.current?.pause();
   const a=new Audio(file);
   current.current=a;
   void a.play().catch(()=>{});
 };
 const clip=(file:string,label:string)=><button disabled={!sound.enabled} aria-label={label} onClick={()=>play(file)}>▷ ıı▴ıı▵▴ıı▴ı</button>;
 return <div className="dispatch">
 {forecasts[day]&&<p>{forecasts[day]} {clip(`./pad/${7+day}.mp3`,'Field forecast')}</p>}
 {f&&<p>{clip(`./pad/${1+cargoOrder.indexOf(f.cargo)}.mp3`,'Incoming freighter')} {f.receipt&&p.visits?.[world.tick]&&f.receipt}</p>}
 {p.signalDay===world.tick&&<p>{clip('./flight17.mp3?v=2','Unknown transmission')} 02:13 · See Journal</p>}
 </div>
}
