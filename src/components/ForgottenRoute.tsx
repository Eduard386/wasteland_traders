import {stations,localJob,finalStation,readyForBeacon} from '../lib/forgotten';
import {GOODS} from '../lib/types';
import {useGameStore} from '../state/store';

export function RouteWorkshop({paid}:{paid:()=>void}){
 const {player:p,investigate}=useGameStore();
 const j=localJob(p);
 if(!j)return null;
 const route=p.signal?.route,status=route?.[j.id];
 if(!status)return <section><button onClick={()=>investigate('examine')}>{j.ask}</button></section>;
 if(status==='installed')return <section>{j.name} installed.
 {readyForBeacon(route)&&!route?.[finalStation.id]&&<p>“All three are linked. Take the ship to Nerath. Their mechanic still builds receivers for the old beacons.”</p>}
 {route?.[finalStation.id]==='installed'&&<p>“Two calls for you already. Check your Journal.”</p>}</section>;
 const parts=p.inv.scrap??0,fee=p.inv[j.fee]??0;
 return <section><p>{j.reply}</p><b>{j.name}</b>
 <p>Parts · {j.parts} Components (have {parts})<br/>Labor · {j.amount} {GOODS[j.fee]} (have {fee})</p>
 <button disabled={parts<j.parts||fee<j.amount} onClick={()=>{investigate('equip');paid()}}>Install {j.name}</button></section>;
}

export function RouteNotes({ship}:{ship:boolean}){
 const {player,investigate}=useGameStore();
 const route=player.signal?.route;
 if(ship)return <section><b>Dusk systems</b>{stations.map(j=>route?.[j.id]==='installed'&&<div key={j.id}>{j.name} · Installed</div>)}
 {!Object.values(route??{}).includes("installed")&&<p>See The Forgotten Route in Journal.</p>}</section>;
 const dates=player.signal?.dates??{};
 return <details className="story-chapter" open><summary>II. The Forgotten Route</summary>

 {route?.[finalStation.id]==='installed'&&<>
 <b>Two messages at the workshop</b>
 <p>House Vareth wants the first decoded route sent to its dispatch office before anyone flies it.</p>
 <p>The Union wants the same bearings posted at every landing pad. Both knew my call sign.</p>
 </>}
 {[...stations].sort((a,b)=>(dates[b.id]??-1)-(dates[a.id]??-1)).map(j=>{
  if(j===finalStation&&!readyForBeacon(route))return null;
  const status=route?.[j.id];
  return <p key={j.id}><b>{dates[j.id]!==undefined&&`Day ${dates[j.id]+1} · `}{j.city}</b> · {status?j.note:j.lead}
  {!status&&j.id==='iron_wells'&&localJob(player)===j&&<><br/><button onClick={()=>investigate('observe')}>Watch the monolith</button></>}
  {status==='observed'&&' I should take this to the mechanic under Ship.'}
  {status&&status!=='observed'&&<><br/>{status==='installed'?<s>{j.name} installed</s>:<>I need {j.parts} Components and {j.amount} {GOODS[j.fee]} for {j.name}.</>}</>}</p>;
 })}
</details>;
}
