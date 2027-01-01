import type {Player} from './types.ts';

export const jobs={
 filter:{name:'Intake filters',effect:'Save one Fuel Cell on each dust storm crossing.',parts:1,fee:'food',amount:2},
 locker:{name:'Concealed locker',effect:'Protect one Fuel Cell and one Supply from theft.',parts:3,fee:'medicine',amount:1},
} as const;
export type Job=keyof typeof jobs;
export function fit(player:Player,id:Job){
 const job=jobs[id],inv={...player.inv};
 if(!job||player.market||player.mods?.[id]||(inv.scrap??0)<job.parts||(inv[job.fee]??0)<job.amount)return null;
 inv.scrap=inv.scrap!-job.parts;
 inv[job.fee]=inv[job.fee]!-job.amount;
 return {...player,inv,mods:{...player.mods,[id]:true}};
}
