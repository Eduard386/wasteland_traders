import {airwaves} from './airwaves.ts';
import {notebookItems,notebookPages,type NotebookItem} from './notebook.ts';
import {NEWS_INTERVAL_MS,notebookTimeline,scheduleNotebookNote,type ScheduledNote} from './notebookTimeline.ts';
import type {Player,World} from './types.ts';

export function feed(world:World,p:Player,start:number,items:NotebookItem[]){
 const saved=p.feed?.day===world.tick?p.feed.entries:[];
 const seen=new Set(saved.map(n=>n.key));
 // Keep only the position in the saved feed. Resolve live checkboxes from today's records.
 const orders=items.filter(i=>i.kind==='delivery');
 const previous:NotebookItem[]=[];
 for(const entry of saved){
   if(entry.kind==='delivery'){
     const order=orders.find(i=>i.key===entry.key);
     if(order)previous.push(order);
   }else previous.push({kind:entry.kind,key:entry.key,text:entry.text});
 }
 const past=notebookTimeline(previous,-Infinity);
 const anchor=p.feed?.day===world.tick?p.feed.startedAt??start:start;
 let live:ScheduledNote[];
 if(p.market){
   const visit=p.visits?.[world.tick]??start;
   live=notebookTimeline(items.filter(i=>i.kind==='text'&&i.speech&&!i.speech.parts[0].startsWith('destination-')),visit);
   const f=p.flight;
   if(f?.day===world.tick&&f.receipt){
     const at=Math.max(visit,f.reportAt??f.due??visit);
     live.push(scheduleNotebookNote({key:'unloaded',kind:'text',text:f.receipt},at));
     live.sort((a,b)=>a.startsAt-b.startsAt);
   }
 }else live=airwaves(world,p,items,start);
 // A shared clock keeps deliveries moving while the location-specific channels pause.
 let due=anchor+NEWS_INTERVAL_MS/2;
 for(const order of orders){
   const at=order.carried?-Infinity:due;
   if(!order.carried)due+=NEWS_INTERVAL_MS;
   if(!seen.has(order.key))live.push(scheduleNotebookNote(order,at));
 }
 live.sort((a,b)=>a.startsAt-b.startsAt);
 return [...past,...live.filter(n=>!seen.has(n.key))];
}

export function freezeFeed(world:World,p:Player,start:number,now:number){
 const page=notebookPages(world,p)[0];
 const entries=feed(world,p,start,notebookItems(world,page.entries,page.cityId))
   .filter(n=>n.startsAt<=now).map(({kind,key,text})=>({kind,key,text}));
 return {day:world.tick,startedAt:p.feed?.day===world.tick?p.feed.startedAt??start:start,entries};
}
