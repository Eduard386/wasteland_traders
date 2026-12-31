import { speechAsset } from './speechAssets.ts';
import { offerRecording, type BazaarOffer } from './bazaar.ts';

import { GOOD_IDS } from './markets.ts';
import type { GoodId } from './types.ts';
import { MERCHANT_DEAL_EFFECTS, type MerchantDealEffect } from '../context/ambience.ts';

let context:AudioContext|undefined;
const recordings=new Map<string,Promise<AudioBuffer>>();
function load(actor:number,ctx:AudioContext,compound:boolean):Promise<AudioBuffer>{
  const key=compound?`compound-${actor}`:`merchant-${actor}`;
  const cached=recordings.get(key);
  if(cached)return cached;
  const pending=fetch(speechAsset(`${import.meta.env?.BASE_URL??'/'}assets/bazaar/${key}.mp3`))
    .then(r=>{if(!r.ok)throw new Error('Merchant recording unavailable');return r.arrayBuffer();})
    .then(bytes=>ctx.decodeAudioData(bytes))
    .catch(error=>{recordings.delete(key);throw error;});
  recordings.set(key,pending);
  return pending;
}

// Unlock on the actual Trade-tab click, not the delayed announcement.
export function prepareBazaarVoice():void{
  if(typeof AudioContext==='undefined')return;
  try{
    context??=new AudioContext();
    void context.resume().catch(()=>{});
  }catch{/* audio unavailable: complete-sentence fallback */}
}

// Exact prerecorded terms are preferred. If a rare basket has no matching
// recording, the SAME actor introduces a written offer, naming a good that
// is actually for sale. Never use browser TTS or splice partial words.
export function offerCueGood(offer:BazaarOffer):GoodId {
  return GOOD_IDS.find(g=>(offer.take[g]??0)>0)??'water';
}
export function merchantDealEffect(speaker:number):MerchantDealEffect {
  return MERCHANT_DEAL_EFFECTS[speaker]??MERCHANT_DEAL_EFFECTS[0];
}
export function announceBazaarOffer(offer: BazaarOffer, enabled: boolean, finished: () => void): () => void {
  let cancelled=false, completed=false;
  let timeout:ReturnType<typeof setTimeout>;
  let source:AudioBufferSourceNode|undefined;
  let cue:HTMLAudioElement|undefined;
  const finish=()=>{
    if(cancelled||completed)return;
    completed=true;
    clearTimeout(timeout);
    timeout=setTimeout(()=>{if(!cancelled)finished();},550);
  };
  const fallback=()=>{
    if(cancelled||completed)return;
    clearTimeout(timeout);
    if(!enabled||typeof Audio==='undefined'||['water','food','ammo'].includes(offerCueGood(offer))){
      timeout=setTimeout(finish,350);return;
    }
    try {
      cue=new Audio(speechAsset(`${import.meta.env?.BASE_URL??'/'}assets/bazaar/offer-${offer.speaker}-${offerCueGood(offer)}.mp3`));
      cue.volume=.95;
      cue.onended=finish;
      cue.onerror=finish;
      timeout=setTimeout(()=>{cue?.pause();finish();},6500);
      void cue.play().catch(finish);
    } catch { timeout=setTimeout(finish,350); }
  };
  const recording=offerRecording(offer);
  if(enabled&&recording&&context&&context.state==='running'){
    const ctx=context;
    const [actor,offset,duration]=recording;
    let expired=false;
    timeout=setTimeout(()=>{expired=true;fallback();},4500);
    void load(actor,ctx,Object.keys(offer.give).length>1||Object.keys(offer.take).length>1).then(buffer=>{
      if(cancelled||completed||expired)return;
      clearTimeout(timeout);
      source=ctx.createBufferSource();source.buffer=buffer;
      const gain=ctx.createGain();gain.gain.value=.95;
      source.connect(gain);gain.connect(ctx.destination);
      source.onended=finish;
      source.start(0,offset,duration);
      timeout=setTimeout(finish,(duration+1)*1000);
    }).catch(()=>{if(!expired)fallback();});
  }else fallback();
  return ()=>{
    cancelled=true;clearTimeout(timeout);
    if(source){source.onended=null;try{source.stop();}catch{/* ended */}}
    if(cue){cue.onended=null;cue.onerror=null;cue.pause();}
  };
}

// Start from the actual icon click so the player's spoken inquiry is a
// separate, immediate action. A fresh click supersedes a previous inquiry.
export function announcePlayerRequest(good: import('./types.ts').GoodId, enabled:boolean, finished:()=>void):()=>void {
  let cancelled=false, done=false;
  let timeout:ReturnType<typeof setTimeout>|undefined;
  let audio:HTMLAudioElement|undefined;
  const finish=()=>{
    if(cancelled||done)return;
    done=true;clearTimeout(timeout);finished();
  };
  if(!enabled||typeof Audio==='undefined'||['water','food','ammo'].includes(good)){timeout=setTimeout(finish,0);}
  else {
    // Use an existing complete, correctly named question from the committed
    // cast, rather than playing obsolete commodity names or synthetic splices.
    audio=new Audio(speechAsset(`${import.meta.env?.BASE_URL??'/'}assets/bazaar/offer-3-${good}.mp3`));
    audio.volume=.95;audio.onended=finish;audio.onerror=finish;
    timeout=setTimeout(()=>{audio?.pause();finish();},4500);
    void audio.play().catch(finish);
  }
  return ()=>{cancelled=true;clearTimeout(timeout);if(audio){audio.onended=null;audio.onerror=null;audio.pause();}};
}
