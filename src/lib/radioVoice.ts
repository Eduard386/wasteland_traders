import {GANGS,type GangId} from './gangs.ts';
import {REGION_IDS,regionalDispatch,regionalDispatchKey,dustRoadDispatch} from './regions.ts';
import {NEWS_CLIPS} from './newsSpeechBank.ts';
import {RADIO_CLIPS} from './radioVoiceBank.ts';
import {createCircuitGraph} from './graph.ts';
const graph=createCircuitGraph();
export const radioClip=(key:string)=>RADIO_CLIPS[key]??NEWS_CLIPS[key];
export function radioVoiceParts(text:string):string[]{
  const body=text.replace(/^Report from Day \d+: /,'');
  for(const city of graph.cities)for(const change of ['started','ended'] as const){
    if(body===dustRoadDispatch(city.name,change)){
      const parts=[`radio-destination-${city.id}`,`radio-dust-${change==='started'?'start':'end'}`];
      return parts.every(radioClip)?parts:[];
    }
  }
  for(const id of REGION_IDS)for(const change of ['started','ended'] as const){
    if(body===regionalDispatch(id,'dust-storm',change)){const key=regionalDispatchKey(id,'dust-storm',change);return NEWS_CLIPS[key]?[key]:[];}
  }
  const split=body.indexOf(' between ');if(split<0)return [];
  const prefix=body.slice(0,split),tail=body.slice(split+9);
  const places=graph.cities.flatMap(a=>graph.cities.filter(b=>a.id!==b.id&&tail.startsWith(`${a.name} and ${b.name}.`)).map(b=>[a.id,b.id]));
  if(!places.length)return [];
  const [,to]=places[0];
  let status='';
  for(const id of Object.keys(GANGS) as GangId[]){
    if(prefix===`${GANGS[id].name} are holding up caravans on the road`)status=`gang-${id}-start`;
    if(prefix===`${GANGS[id].name} have left the road`)status=`gang-${id}-end`;
  }
  if(prefix==='A patrol is securing the road')status='patrol-routine';
  if(prefix==='A patrol drove off the gang and is securing the road')status='patrol-victory';
  if(prefix==='The patrol has withdrawn from the road')status='patrol-end';
  // Two finished thoughts, one destination notice and one situation.
  // No longer assemble a city name, road name and status into a broken phrase.
  const parts=[`radio-destination-${to}`,`radio-${status}`];
  return status&&parts.every(radioClip)?parts:[];
}
