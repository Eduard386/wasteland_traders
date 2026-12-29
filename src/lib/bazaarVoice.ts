import { offerKey, offerSpeech, type BazaarOffer } from './bazaar.ts';
import { BAZAAR_SPEECH_BANK } from './bazaarSpeechBank.ts';

let context:AudioContext|undefined;
const recordings=new Map<number,Promise<AudioBuffer>>();
function load(actor:number,ctx:AudioContext):Promise<AudioBuffer>{
  const cached=recordings.get(actor);
  if(cached)return cached;
  const pending=fetch(`${import.meta.env.BASE_URL}assets/bazaar/merchant-${actor}.mp3`)
    .then(r=>{if(!r.ok)throw new Error('Merchant recording unavailable');return r.arrayBuffer();})
    .then(bytes=>ctx.decodeAudioData(bytes))
    .catch(error=>{recordings.delete(actor);throw error;});
  recordings.set(actor,pending);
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

// The prerecorded line must match both goods and quantities. Never splice
// numbers or names. Unsupported or rare exact offers use one full utterance.
export function announceBazaarOffer(offer: BazaarOffer, enabled: boolean, finished: () => void): () => void {
  let cancelled=false, completed=false, utterance:SpeechSynthesisUtterance|undefined;
  let timeout:ReturnType<typeof setTimeout>;
  let source:AudioBufferSourceNode|undefined;
  const synth=typeof window!=='undefined'?window.speechSynthesis:undefined;
  const finish=()=>{
    if(cancelled||completed)return;
    completed=true;
    clearTimeout(timeout);
    timeout=setTimeout(()=>{if(!cancelled)finished();},550);
  };
  const fallback=()=>{
    if(cancelled||completed)return;
    clearTimeout(timeout);
    if(!enabled||!synth||typeof SpeechSynthesisUtterance==='undefined'){
      timeout=setTimeout(finish,350);return;
    }
    try{
      const voices=synth.getVoices().filter(v=>/^en(?:[-_]|$)/i.test(v.lang));
      const ranked=[...voices].sort((a,b)=>Number(/natural|enhanced|premium/i.test(b.name))-Number(/natural|enhanced|premium/i.test(a.name)));
      utterance=new SpeechSynthesisUtterance(offerSpeech(offer));
      const voice=ranked[offer.speaker%ranked.length];
      if(voice)utterance.voice=voice;
      utterance.lang=voice?.lang??'en-US';
      utterance.rate=[.94,1.06,.91,1][offer.speaker%4];
      utterance.pitch=ranked.length>1?1:[.91,1.09,.98,1.04][offer.speaker%4];
      utterance.volume=.9;
      utterance.onend=finish;
      utterance.onerror=finish;
      synth.speak(utterance);
      timeout=setTimeout(()=>{if(!completed){synth.cancel();finish();}},12_000);
    }catch{timeout=setTimeout(finish,350);}
  };
  const recording=BAZAAR_SPEECH_BANK[offerKey(offer)];
  if(enabled&&recording&&context&&context.state==='running'){
    const ctx=context;
    const [actor,offset,duration]=recording;
    let expired=false;
    timeout=setTimeout(()=>{expired=true;fallback();},4500);
    void load(actor,ctx).then(buffer=>{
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
    if(utterance&&!completed){
      utterance.onend=null;utterance.onerror=null;synth?.cancel();
    }
  };
}
