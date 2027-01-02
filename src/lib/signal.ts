import type {Player} from './types.ts';

export type Signal = {
  heard?:boolean; seen?:boolean; witness?:boolean; traced?:boolean;
  receiver?:'loan'|'repair'; tuned?:boolean; crossed?:boolean; found?:boolean;
}
export type SignalAction='listen'|'log'|'trace'|'loan'|'repair'|'tune';
export function signalAction(p:Player,a:SignalAction):Player|null{
  const s=p.signal??{};
  const yard=p.cityId==='metal_hill';
  const change=(patch:Signal)=>({...p,signal:{...s,...patch}});
  if(a==='listen')return change({heard:true,witness:s.witness||yard&&!!s.seen&&!s.receiver});
  if(a==='log'&&yard)return change({seen:true});
  if(a==='trace'&&yard&&s.seen&&s.witness)return change({traced:true});
  if(a==='tune'&&s.receiver)return change({tuned:!s.tuned});
  if(!yard||!s.traced||s.receiver)return null;
  if(a==='loan')return change({receiver:'loan'});
  if(a==='repair'&&(p.inv.scrap??0)>=2&&(p.inv.food??0)>=1){
    return {...change({receiver:'repair'}),inv:{...p.inv,scrap:p.inv.scrap!-2,food:p.inv.food!-1}};
  }
  return null;
}
export function flightSignal(before:Player,after:Player):Player{
  const s=before.signal;
  if(!s?.receiver||before.cityId===after.cityId)return after;
  const received=before.cityId==='metal_hill'&&after.cityId==='iron_wells'&&s.tuned;
  return {...after,signal:{...s,crossed:true,found:s.found||!!received}};
}
