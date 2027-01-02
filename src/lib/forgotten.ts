import type {Player} from './types.ts';

export const stations = [
 {id:'iron_wells',lead:'The monolith seems to pulse in pairs. Could it be keeping the same beat as my relay?',city:'Sarnuk',name:'Autonomous navigation',parts:4,fee:'medicine',amount:2,
  ask:'Compare the clicks with the monolith',
  reply:'“We use the stone to set our clocks. Those two beats are a bearing. Give me a gyro and I can hold it when the towers go quiet.”',
  note:'The monolith repeats the same pair of pulses. The interval gives a heading even in the dark.'},
 {id:'garrison',lead:'A mechanic here restores old droid power circuits. She might know what clicked under my seat.',city:'Dorvek',name:'Backup power',parts:3,fee:'fuel',amount:2,
  ask:'Trace the reply under my seat',
  reply:'“Pull up that seat. See the second bus? It feeds the beacon when the engine cuts out. I can rebuild the reserve.”',
  note:'A separate line under my seat powered the reply. Someone expected the main bus to fail.'},
 {id:'rust_town',lead:'The port mechanic keeps service sheets from before the flight ban. Maybe Cargo 17 is in there.',city:'Vardesh',name:'Reinforced filtration',parts:3,fee:'food',amount:4,
  ask:'Look up Cargo 17 in the port archive',
  reply:'“Seventeen flew on a closed night. Look here. Two ash screens on every intake. I can copy the weave from this service sheet.”',
  note:'Cargo 17 took off during Dusk. Its service sheet shows a second ash screen behind the ordinary filters.'},
 {id:'dusty_oasis',lead:'All three systems are ready. The mechanic here can fit an ancient beacon receiver.',city:'Nerath',name:'Ancient beacon receiver',parts:5,fee:'medicine',amount:3,
  ask:'Show the three systems to the beacon specialist',
  reply:'“Your approach set hears the clicks. To read the route between them, I need to wire a decoder into all three systems.”',
  note:'The old approach set heard the call. A second receiver can decode the route.'}
] as const;
export const finalStation=stations[3];
export type RouteProgress=Record<string,'observed'|'examined'|'installed'>;
export function readyForBeacon(route?:RouteProgress){
 return stations.slice(0,3).every(j=>route?.[j.id]==='installed');
}
export function localJob(p:Player){
 if(!p.signal?.found||p.market)return;
 return stations.find(j=>j.id===p.cityId&&(j!==finalStation||readyForBeacon(p.signal?.route)));
}
export function routeAction(p:Player,action:'observe'|'examine'|'equip'):Player|null{
 const j=localJob(p);
 if(!j)return null;
 const route={...p.signal?.route},inv={...p.inv};
 if(action==='observe'&&j.id==='iron_wells'&&!route[j.id])route[j.id]='observed';
 else if(action==='examine'&&(!route[j.id]||route[j.id]==='observed'))route[j.id]='examined';
 else if(action==='equip'&&route[j.id]==='examined'&&(inv.scrap??0)>=j.parts&&(inv[j.fee]??0)>=j.amount){
  inv.scrap=inv.scrap!-j.parts;
  inv[j.fee]=inv[j.fee]!-j.amount;
  route[j.id]='installed';
 }else return null;
 return {...p,inv,signal:{...p.signal,route}};
}
