import { offerSpeech, type BazaarOffer } from './bazaar.ts';

// Live bids can contain hundreds of legal quantity combinations. Speak the
// complete sentence in one installed English voice; no recorded word joins,
// paid runtime provider or network key. The text is authoritative if audio
// is unsupported or blocked. This is deliberately a prototype voice layer.
export function announceBazaarOffer(offer: BazaarOffer, enabled: boolean, finished: () => void): () => void {
  let cancelled=false, completed=false, utterance:SpeechSynthesisUtterance|undefined;
  let timeout:ReturnType<typeof setTimeout>;
  const synth=typeof window!=='undefined'?window.speechSynthesis:undefined;
  const finish=()=>{
    if(cancelled||completed)return;
    completed=true;
    clearTimeout(timeout);
    timeout=setTimeout(()=>{if(!cancelled)finished();},550);
  };
  if(!enabled||!synth||typeof SpeechSynthesisUtterance==='undefined'){
    timeout=setTimeout(finish,350);
  }else{
    try{
      const voices=synth.getVoices().filter(v=>/^en(?:[-_]|$)/i.test(v.lang));
      // Prefer installed enhanced/natural voices and vary speakers reliably
      // when several voices exist, rather than repeatedly using the default.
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
  }
  return ()=>{
    cancelled=true;clearTimeout(timeout);
    if(utterance&&!completed){
      utterance.onend=null;utterance.onerror=null;
      synth?.cancel();
    }
  };
}
