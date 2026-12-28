import { useCallback, useEffect, useRef } from 'react';
import { settlementScene, settlementDelay, soundSceneDuration, type SoundScene } from '../lib/settlementSound';
import { SETTLEMENT_AUDIO_BANK } from '../lib/settlementAudioBank';
import { getAssetPath } from '../utils/assets';

let bankRequest: Promise<ArrayBuffer> | undefined;
function loadBank() {
  return bankRequest ??= fetch(getAssetPath('ambience/settlement-soundscape.mp3')).then(r=>{
    if(!r.ok)throw Error('Settlement soundscape unavailable');
    return r.arrayBuffer();
  }).catch(error=>{bankRequest=undefined;throw error;});
}

// One audio bus for incidental life and combat, separate from foreground
// dialogue, the underlying loops and immediate interaction effects.
export function useSettlementAudio(enabled: boolean, active: boolean, cityId: string, front: boolean) {
  const context=useRef<AudioContext|null>(null);
  const bank=useRef<AudioBuffer|null>(null);
  const bus=useRef<GainNode|null>(null);
  const sources=useRef(new Set<AudioBufferSourceNode>());
  const speaking=useRef(false);
  const stop=useCallback(()=>{
    for(const s of sources.current) {try{s.stop();}catch{/* already ended */}}
    sources.current.clear();
  },[]);
  const setForegroundVoice=useCallback((value:boolean)=>{
    speaking.current=value;
    if(bus.current&&context.current) bus.current.gain.setTargetAtTime(value ? .30 : 1,context.current.currentTime,.12);
  },[]);
  useEffect(()=>{
    if(!enabled||typeof AudioContext==='undefined')return;
    let disposed=false, pending=false;
    const prepare=()=>{
      if(disposed||document.hidden)return;
      try{
        if(!context.current){
          try{context.current=new AudioContext({sampleRate:24000});}
          catch{context.current=new AudioContext();}
          bus.current=context.current.createGain();
          bus.current.gain.value=speaking.current ? .30 : 1;
          bus.current.connect(context.current.destination);
        }
        const ctx=context.current;
        if(!bank.current&&!pending){
          pending=true;
          void loadBank().then(bytes=>ctx.decodeAudioData(bytes.slice(0))).then(decoded=>{
            if(!disposed)bank.current=decoded;
          }).catch(()=>{}).finally(()=>{pending=false;});
        }
        void ctx.resume().catch(()=>{});
      }catch{/* optional ambience never blocks game actions */}
    };
    const visibility=()=>{if(document.hidden)stop();else prepare();};
    prepare();
    document.addEventListener('click',prepare,true);
    document.addEventListener('keydown',prepare,true);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      disposed=true;stop();
      document.removeEventListener('click',prepare,true);
      document.removeEventListener('keydown',prepare,true);
      document.removeEventListener('visibilitychange',visibility);
      void context.current?.close().catch(()=>{});
      context.current=null;bank.current=null;bus.current=null;
    };
  },[enabled,stop]);

  const play=useCallback((scene:SoundScene)=>{
    const ctx=context.current, buffer=bank.current, output=bus.current;
    if(!ctx||ctx.state!=='running'||!buffer||!output||document.hidden)return false;
    const slice=(key:string,volume:number,pan:number,moving:boolean,delay:number)=>{
      const range=SETTLEMENT_AUDIO_BANK[key];if(!range)return;
      const [offset,duration]=range;
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      source.buffer=buffer;gain.gain.value=volume;
      source.connect(gain);
      const at=ctx.currentTime+delay+.025;
      let stereo:StereoPannerNode|null=null;
      if(typeof ctx.createStereoPanner==='function'){
        stereo=ctx.createStereoPanner();
        stereo.pan.setValueAtTime(pan,at);
        if(moving)stereo.pan.linearRampToValueAtTime(-pan,at+duration);
        gain.connect(stereo).connect(output);
      }else gain.connect(output);
      sources.current.add(source);
      source.onended=()=>{sources.current.delete(source);source.disconnect();gain.disconnect();stereo?.disconnect();};
      source.start(at,offset,duration);
    };
    if(scene.boots)slice(scene.boots,.36,scene.pan,true,0);
    slice(scene.clip,scene.volume,scene.pan,!!scene.moving,scene.boots ? .65 : 0);
    return true;
  },[]);

  useEffect(()=>{
    if(!enabled||!active)return;
    let timer:ReturnType<typeof setTimeout>, first=true, previous:string|undefined;
    const schedule=(after?:number)=>{
      timer=setTimeout(()=>{
        if(document.hidden)return;
        const scene=settlementScene(front,first,Math.random,previous);
        // If browser autoplay is not unlocked or the bank still loading,
        // retry the schedule; do not mark a first scene as played.
        if(!play(scene)){schedule(1500);return;}
        first=false;previous=scene.clip;
        schedule(settlementDelay(front,false,Math.random())+soundSceneDuration(scene)*1000);
      },after??settlementDelay(front,first,Math.random()));
    };
    const visibility=()=>{clearTimeout(timer);stop();if(!document.hidden)schedule();};
    if(!document.hidden)schedule();
    document.addEventListener('visibilitychange',visibility);
    return ()=>{clearTimeout(timer);stop();document.removeEventListener('visibilitychange',visibility);};
  },[enabled,active,cityId,front,play,stop]);
  return setForegroundVoice;
}
