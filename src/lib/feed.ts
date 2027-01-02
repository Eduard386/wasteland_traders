import {airwaves} from './airwaves.ts';
import {noteText,notebookItems,notebookPages,type NotebookItem} from './notebook.ts';
import {NEWS_INTERVAL_MS,notebookTimeline,scheduleNotebookNote,type ScheduledNote} from './notebookTimeline.ts';
import type {Player,World} from './types.ts';

// Arrival receipts (including gifts in existing saves) stay behind carried orders.
export function isReceipt(item:NotebookItem){
 return item.kind==='text'&&item.prewritten===true&&!item.speech;
}

export function feed(world:World,p:Player,start:number,items:NotebookItem[]){
 const saved=p.feed?.day===world.tick?p.feed.entries:[];
 const seen=new Set(saved.map(n=>n.key));
 // Keep only the position in the saved feed. Resolve live checkboxes from today's records.
 const orders=items.filter(i=>i.kind==='delivery');
 const carried=orders.filter(o=>o.carried).sort((a,b)=>Number(!!a.delivery.resolution)-Number(!!b.delivery.resolution));
 const pinned=notebookTimeline(carried.map(o=>({...o,prewritten:true as const})),-Infinity);
 const previous:NotebookItem[]=[];
 for(const entry of saved){
   if(entry.kind==='delivery'){
     const order=orders.find(i=>i.key===entry.key);
     if(order&&!order.carried)previous.push(order);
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
 // Merge both sources before assigning slots. A carried order never waits for the clock.
 for(const receipt of items.filter(isReceipt))live.unshift(scheduleNotebookNote(receipt,anchor));
 let due=anchor+NEWS_INTERVAL_MS/2;
 for(const order of orders){
   if(order.carried)continue;
   live.push(scheduleNotebookNote(order,due));
   due+=NEWS_INTERVAL_MS;
 }
 live.sort((a,b)=>a.startsAt-b.startsAt);
 let last=p.feed?.day===world.tick?p.feed.lastAt??anchor:anchor;
 const pending=live.filter(n=>!seen.has(n.key)).map(n=>{
   if(!Number.isFinite(last)||!Number.isFinite(n.startsAt))return n;
   const at=Math.max(n.startsAt,last+NEWS_INTERVAL_MS);
   last=at;
   const delay=at-n.startsAt;
   if(!delay)return n;
   return {...scheduleNotebookNote(n,at),...(n.speechAt===undefined?{}:{
     speechAt:n.speechAt+delay,speechEndsAt:(n.speechEndsAt??n.startsAt)+delay
   })};
 });
 return [...pinned,...past,...pending];
}

export function freezeFeed(world:World,p:Player,start:number,now:number){
 const page=notebookPages(world,p)[0];
 const visible=feed(world,p,start,notebookItems(world,page.entries,page.cityId))
   .filter(n=>n.startsAt<=now&&!(n.kind==='delivery'&&n.carried));
 const entries=visible.map(({kind,key,text})=>({kind,key,text}));
 const prior=p.feed?.day===world.tick?p.feed:undefined;
 const lastAt=visible.filter(n=>Number.isFinite(n.startsAt)).at(-1)?.startsAt??prior?.lastAt;
 return {day:world.tick,startedAt:prior?.startedAt??start,lastAt,entries};
}

import {pilotSettlement} from './pilotWorld.ts';
import {expandedSettlement} from './settlementSetting.ts';


// These observations belong to the visit, even if the player leaves
// before the first scheduled broadcast. Waiting does not repeat the intro.
export function arrivalNotes(world:World,p:Player):NotebookItem[]{
 const today=p.journal?.filter(e=>e.day===world.tick)??[];
 const intro=pilotSettlement(p.cityId)?.intro??expandedSettlement(p.cityId)?.observation;
 const lines=new Set<string>();
 const arriving=world.tick===0||today.some(e=>e.kind==='travel');
 for(const e of today){
   if(e.kind==='memory'&&!e.immediate||e.kind==='travel'){
     const text=noteText(e);
     if(text)lines.add(text);
   }
 }
 if(intro&&arriving){lines.delete(intro);lines.add(intro)}
 return [...lines].map((text,i)=>({kind:'text',key:`arrival:${i}`,text}));
}

export function newestFirst(items:NotebookItem[]){
 const pinned=(n:NotebookItem)=>n.kind==='delivery'&&n.delivery.acceptedAt!==undefined&&!n.delivery.resolution;
 return [...items.filter(pinned),...items.filter(n=>!pinned(n)).reverse()];
}

// Store only the received portion, never tomorrow's queue or live controls.
export function archiveDay(world:World,p:Player,start:number,now:number):Player{
 const page=notebookPages(world,p)[0];
 const visible=feed(world,p,start,notebookItems(world,page.entries,p.cityId)).filter(n=>n.startsAt<=now);
 const entries=[...arrivalNotes(world,p),...visible].reverse().map(n=>({
   kind:n.kind,text:n.kind==='delivery'?n.text.replace(/\nAccept delivery$/,''):n.text, ...(n.kind==='delivery'?{status:n.delivery.resolution?.kind??(n.delivery.acceptedAt!==undefined?'accepted':'offered')}:{})
 }));
 if(!entries.length)return p;
 return {...p,history:[{day:world.tick,cityId:p.cityId,entries},...p.history??[]]};
}
