import {getAssetPath} from '../utils/assets.ts';
import {speechAsset} from './speechAssets.ts';
export type Clip=readonly [asset:string,offset:number,duration:number];
let context:AudioContext|undefined;
const cache=new Map<string,Promise<AudioBuffer>>();
export function prepareSpeech(){
  if(typeof AudioContext==='undefined')return;
  try{context??=new AudioContext();void context.resume().catch(()=>{});}catch{/* no browser audio */}
}
function load(ctx:AudioContext,asset:string,revision:(url:string)=>string){
  let pending=cache.get(asset);
  if(!pending){
    pending=fetch(revision(getAssetPath(asset))).then(r=>{if(!r.ok)throw Error('Speech unavailable');return r.arrayBuffer();}).then(bytes=>ctx.decodeAudioData(bytes)).catch(err=>{cache.delete(asset);throw err;});
    cache.set(asset,pending);
  }
  return pending;
}
export function playRecordedParts(parts:readonly Clip[],finished:()=>void,revision=speechAsset):()=>void{
  let cancelled=false,done=false;
  const sources:AudioBufferSourceNode[]=[];
  let timer:ReturnType<typeof setTimeout>;
  const finish=()=>{if(!cancelled&&!done){done=true;clearTimeout(timer);finished();}};
  prepareSpeech();
  const ctx=context;
  if(!ctx||!parts.length){timer=setTimeout(finish,0);return ()=>clearTimeout(timer);}
  timer=setTimeout(finish,4500+parts.reduce((n,p)=>n+p[2]*1000,0));
  void Promise.all(parts.map(p=>load(ctx,p[0],revision))).then(buffers=>{
    if(cancelled||done)return;
    let when=ctx.currentTime+.03;
    parts.forEach(([,offset,duration],i)=>{
      const source=ctx.createBufferSource();source.buffer=buffers[i];const gain=ctx.createGain();gain.gain.value=.94;source.connect(gain).connect(ctx.destination);sources.push(source);
      if(i===parts.length-1)source.onended=finish;
      source.start(when,offset,duration);when+=duration+.18;
    });
  }).catch(finish);
  return ()=>{cancelled=true;clearTimeout(timer);for(const source of sources){source.onended=null;try{source.stop();}catch{/* finished */}}};
}
