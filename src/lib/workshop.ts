import type {Player} from './types.ts';

export const jobs={
 tank:{name:'Extended tank',effect:'Increase fuel capacity from 2 to 6 cells.',parts:4,fee:'food',amount:2},
 filter:{name:'Intake filters',effect:'Save one Fuel Cell on each dust storm crossing.',parts:3,fee:'food',amount:3},
 locker:{name:'Concealed locker',effect:'Protect one Fuel Cell and one Supply from theft.',parts:5,fee:'medicine',amount:2},
} as const;
export type Job=keyof typeof jobs;
export function fit(player:Player,id:Job){
 const job=jobs[id],inv={...player.inv};
 if(!job||player.market||player.mods?.[id]||(inv.scrap??0)<job.parts||(inv[job.fee]??0)<job.amount)return null;
 inv.scrap=inv.scrap!-job.parts;
 inv[job.fee]=inv[job.fee]!-job.amount;
 return {...player,inv,mods:{...player.mods,[id]:true}};
}

export const capacity=(p:Player)=>p.mods?.tank?6:2;
export function refuel(p:Player,choice:1|2|3|'full'){
 const current=p.tank??0,free=capacity(p)-current;
 const n=choice==='full'?free:choice;
 if(p.market||!Number.isInteger(n)||n<=0||n>free||(choice!=='full'&&n>3)||(p.inv.fuel??0)<n)return null;
 const inv={...p.inv,fuel:p.inv.fuel!-n};
 return {...p,inv,tank:current+n};
}
