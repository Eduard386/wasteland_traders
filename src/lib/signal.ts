import {routeAction,type RouteProgress} from './forgotten.ts';
import type {Player} from './types.ts';

export type Signal = {
  route?:RouteProgress;
  heard?:boolean; logCity?:string; origin?:string; traced?:boolean;
  receiver?:'loan'|'repair'; tuned?:boolean; crossed?:boolean; found?:boolean;
}
export type SignalAction='listen'|'ask'|'trace'|'repair'|'tune'|'observe'|'examine'|'equip';
export function signalAction(p:Player,a:SignalAction):Player|null{
  const s=p.signal??{};
  if(p.signalDay===undefined||p.market)return null;
  if(a==='observe'||a==='examine'||a==='equip')return routeAction(p,a);
  const change=(patch:Signal)=>({...p,signal:{...s,...patch}});
  if(a==='listen')return change({heard:true});
  if(a==='ask'&&!s.logCity&&!s.receiver)return change({logCity:s.origin??p.cityId});
  if(a==='trace'&&s.logCity&&!s.traced)return change({traced:true});
  if(a==='tune'&&s.receiver)return change({tuned:!s.tuned});
  if(!s.traced||s.receiver)return null;
  if(a==='repair'&&(p.inv.scrap??0)>=2&&(p.inv.food??0)>=1){
    return {...change({receiver:'repair'}),inv:{...p.inv,scrap:p.inv.scrap!-2,food:p.inv.food!-1}};
  }
  return null;
}
export function flightSignal(before:Player,after:Player):Player{
  const s=before.signal;
  if(!s?.receiver||before.cityId===after.cityId)return after;
  const received=s.tuned;
  return {...after,signal:{...s,crossed:true,found:s.found||!!received}};
}
