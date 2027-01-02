import {inbound,cargoOrder,dusk} from './pad.ts';
import type {Player,World} from './types.ts';
import type {NotebookItem} from './notebook.ts';
import {notebookTimeline} from './notebookTimeline.ts';

export function airwaves(world:World,p:Player,items:NotebookItem[],start:number){
 const queue:NotebookItem[]=[];
 const direct=(id:string)=>queue.push({key:id,kind:'radio',text:id});
 // Put road intelligence ahead of routine traffic while the pilot can still reroute.
 const roadNews=items.filter(item=>item.kind==='radio'&&!item.regional);
 queue.push(...roadNews);
 if(!dusk(world.tick))for(const item of items){
   if(item.kind==='text'&&item.speech?.parts[1]?.startsWith('loss-')){
     queue.push({kind:'radio',key:item.key,text:`convoy/${item.speech.parts.join('/')}`});
   }
 }
 const f=inbound(world,p);
 if(f&&!dusk(world.tick))direct(`pad/${1+cargoOrder.indexOf(f.cargo)}`);
 const phase=world.tick%16;
 if(phase<=6)direct(`pad/${7+phase}`);
 if(p.signalDay===world.tick)direct('flight17');
 for(const item of items){
   if(item.kind==='radio'&&item.regional)queue.push(item);
   else if(!dusk(world.tick)&&item.kind==='text'&&item.speech?.parts[0].startsWith('destination-'))
     queue.push({kind:'radio',key:item.key,text:`convoy/${item.speech.parts.join('/')}`});
 }
 return notebookTimeline(queue,start-10000);
}
