export const MAX_ROUTE_NOTES=6;
const retiredNotes=new Set(['Needlefly swarm','Sunstatic','Glasswind','Sporefall']);

export function cleanRouteNotes(notes:readonly string[]=[]):string[]{
  return [...new Set(notes.filter(n=>!retiredNotes.has(n)))].slice(0,MAX_ROUTE_NOTES);
}

// Existing notes remain erasable at the limit. Never silently replace one.
export function toggleRoadNote(notes:readonly string[],note:string):string[]{
  const clean=cleanRouteNotes(notes);
  if(clean.includes(note))return clean.filter(n=>n!==note);
  return clean.length>=MAX_ROUTE_NOTES||retiredNotes.has(note)?clean:[...clean,note];
}

import {GOODS,type Player,type World} from './types.ts';

export function fieldNotes(player:Player,to:string){
  return (player.fieldNotes??[]).filter(n=>n.to===to&&(!n.from||n.from===player.cityId));
}

export function markRoute(world:World,player:Player,to:string,text:string):Player{
  const all=player.fieldNotes??[];
  const visible=fieldNotes(player,to);
  const existing=visible.find(n=>n.text===text);
  if(existing)return {...player,fieldNotes:all.filter(n=>n!==existing)};
  const city=/^(Shortage|Surplus|Caravan): /.test(text);
  // Reserve space for every other approach when adding a shared city note.
  if(visible.length>=MAX_ROUTE_NOTES||city&&world.cities.some(c=>fieldNotes({...player,cityId:c.id},to).length>=MAX_ROUTE_NOTES))return player;
  const sighting=player.reports?.find(r=>r.kind==='caravan'&&r.day===world.tick&&r.to===to&&text===`Caravan: ${GOODS[r.good]}`);
  const eta=sighting?.kind==='caravan'?sighting.expectedArrival:undefined;
  const days=text==='Dust storm'?1:!city?2:text.startsWith('Caravan:')?
    world.roads.find(r=>r.from===player.cityId&&r.to===to)?.length??2:4;
  return {...player,fieldNotes:[...all,{to,from:city?undefined:player.cityId,text,day:world.tick,fadeAt:eta??world.tick+days}]};
}
