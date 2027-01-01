import {airwaves} from './airwaves.ts';
import {notebookItems,notebookPages,type NotebookItem} from './notebook.ts';
import {notebookTimeline,scheduleNotebookNote,type ScheduledNote} from './notebookTimeline.ts';
import type {Player,World} from './types.ts';

export function feed(world:World,p:Player,start:number,items:NotebookItem[]){
 const saved=p.feed?.day===world.tick?p.feed.entries:[];
 const seen=new Set(saved.map(n=>n.key));
 const past=notebookTimeline(saved,-Infinity);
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
 return [...past,...live.filter(n=>!seen.has(n.key))];
}

export function freezeFeed(world:World,p:Player,start:number,now:number){
 const page=notebookPages(world,p)[0];
 const entries=feed(world,p,start,notebookItems(world,page.entries,page.cityId))
   .filter(n=>n.startsAt<=now).map(({kind,key,text})=>({kind:kind as 'radio'|'text',key,text}));
 return {day:world.tick,entries};
}
