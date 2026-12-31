import { speechAsset } from '../lib/speechAssets';
import { useCallback, useEffect, useRef } from 'react';
import { settlementScene, housePatrolScene, settlementDelay, soundSceneDuration, type SoundScene } from '../lib/settlementSound';
import { WORLD_CUE_BANK } from '../lib/worldCueBank';
import { HOSPITALITY_BANK } from '../lib/hospitalityBank';
import { SETTLEMENT_AUDIO_BANK } from '../lib/settlementAudioBank';
import { FACTION_AUDIO_BANK } from '../lib/factionAudioBank';
import { FACTION_RENEWAL_BANK } from '../lib/factionRenewalBank';
import { HOME_AUDIO_BANK } from '../lib/homeAudioBank';
import { CULTURE_DIALOGUE_BANK } from '../lib/cultureDialogueBank';
import { PILOT_DIALOGUE_BANK } from '../lib/pilotDialogueBank';
import { pilotSettlement } from '../lib/pilotWorld';
import { RESIDENT_AUDIO_BANK } from '../lib/residentAudioBank';
import { chooseFactionDialogue, type FactionSoundContext, type Dialogue } from '../lib/factionSound';
import type { AmbientLayer, EnvironmentTrack } from '../lib/ambience';
import { getAssetPath } from '../utils/assets';

const requests=new Map<string,Promise<ArrayBuffer>>();
function loadBank(file:string) {
  let request=requests.get(file);
  if(!request){
    request=fetch(speechAsset(getAssetPath(`ambience/${file}.mp3`))).then(r=>{
      if(!r.ok)throw Error('Settlement soundscape unavailable');
      return r.arrayBuffer();
    }).catch(error=>{requests.delete(file);throw error;});
    requests.set(file,request);
  }
  return request;
}
const files=['home-mae-v2','home-len-v2','settlement-soundscape','desert-world-cues','union-hospitality','faction-north-m','faction-north-f','faction-south-m','faction-south-f','faction-north-bed','faction-south-bed',...new Set([...Object.values(CULTURE_DIALOGUE_BANK),...Object.values(FACTION_RENEWAL_BANK)].map(range=>range[0]))];
// Separate buses for ambience, voices and effects. A foreground voice changes
// gains gently; ongoing background conversations and effects finish naturally.
export function useSettlementAudio(enabled:boolean,active:boolean,cityId:string,front:boolean,factionContext?:FactionSoundContext,seed?:number,dialoguePaused=false,environment:readonly AmbientLayer[]=[]) {
  const context=useRef<AudioContext|null>(null);
  const prepareRef=useRef<()=>void>(()=>{});
  const banks=useRef(new Map<string,AudioBuffer>());
  const bus=useRef<GainNode|null>(null);
  const speechBus=useRef<GainNode|null>(null);
  const bedBus=useRef<GainNode|null>(null);
  const environmentRef=useRef(environment);
  const environmentBus=useRef<GainNode|null>(null);
  const environmentSources=useRef(new Map<EnvironmentTrack,{source:AudioBufferSourceNode;gain:GainNode;target:number}>());
  const retiring=useRef(new Set<AudioBufferSourceNode>());
  const sources=useRef(new Set<AudioBufferSourceNode>());
  const dialogueSources=useRef(new Set<AudioBufferSourceNode>());
  const dialogueEpoch=useRef(0);
  const bed=useRef<{source:AudioBufferSourceNode;gain:GainNode;file:string}|null>(null);
  const speaking=useRef(false);
  const pauseConversations=useRef(dialoguePaused);
  const writing=useRef(false);
  const quietUntil=useRef(0);
  const quietTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const latest=useRef(factionContext);
  const activeRef=useRef(active);
  const heard=useRef(new Set<string>());
  const recent=useRef<string[]>([]);
  useEffect(()=>{latest.current=factionContext;activeRef.current=active;},[factionContext,active]);
  useEffect(()=>{heard.current.clear();recent.current=[];quietUntil.current=0;clearTimeout(quietTimer.current);},[seed]);

  const stopDialogue=useCallback(()=>{
    dialogueEpoch.current++;
    const ctx=context.current;
    for(const source of dialogueSources.current){try{source.stop(ctx?ctx.currentTime+.10:undefined);}catch{/* already ended */}}
    dialogueSources.current.clear();
  },[]);
  const stop=useCallback(()=>{
    stopDialogue();
    for(const s of sources.current){try{s.stop();}catch{/* already ended */}}
    sources.current.clear();
  },[stopDialogue]);
  const stopBed=useCallback(()=>{
    if(!bed.current)return;
    const {source,gain}=bed.current,ctx=context.current;
    bed.current=null;
    if(ctx){gain.gain.setTargetAtTime(0,ctx.currentTime,.12);try{source.stop(ctx.currentTime+.48);}catch{/* ended */}}
    else try{source.stop();}catch{/* ended */}
  },[]);
  const stopEnvironment=useCallback(()=>{
    for(const {source} of environmentSources.current.values()){try{source.stop();}catch{/* ended */}}
    for(const source of retiring.current){try{source.stop();}catch{/* ended */}}
    environmentSources.current.clear();retiring.current.clear();
  },[]);
  const syncEnvironment=useCallback(()=>{
    const ctx=context.current,destination=environmentBus.current;
    if(!ctx||!destination||!enabled||document.hidden){stopEnvironment();return;}
    if(ctx.state!=='running')return;
    const desired=new Map(environmentRef.current.map(layer=>[layer.track,layer.gain]));
    // Keep the previous soundscape until at least one incoming source is ready.
    if(desired.size&&!Array.from(desired.keys()).some(track=>banks.current.has(track)))return;
    for(const [track,entry] of environmentSources.current){
      if(desired.has(track))continue;
      entry.gain.gain.setTargetAtTime(0,ctx.currentTime,.24);
      retiring.current.add(entry.source);
      try{entry.source.stop(ctx.currentTime+1.2);}catch{/* ended */}
      environmentSources.current.delete(track);
    }
    for(const [track,target] of desired){
      const existing=environmentSources.current.get(track);
      if(existing){
        if(existing.target!==target){existing.target=target;existing.gain.gain.setTargetAtTime(target,ctx.currentTime,.28);}
        continue;
      }
      const buffer=banks.current.get(track);if(!buffer)continue;
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;source.loop=true;gain.gain.value=0;
      source.connect(gain).connect(destination);
      source.onended=()=>{retiring.current.delete(source);source.disconnect();gain.disconnect();};
      source.start(0,Math.random()*buffer.duration);
      gain.gain.setTargetAtTime(target,ctx.currentTime,.28);
      environmentSources.current.set(track,{source,gain,target});
    }
  },[enabled,stopEnvironment]);
  // Scene identity depends on track and gain, not unrelated journal updates.
  const environmentKey=environment.map(layer=>`${layer.track}:${layer.gain}`).join('|');
  useEffect(()=>{environmentRef.current=environment;prepareRef.current();syncEnvironment();},[environmentKey,syncEnvironment]); // eslint-disable-line react-hooks/exhaustive-deps
  const syncBed=useCallback(()=>{
    const ctx=context.current,destination=bedBus.current,owner=latest.current?.faction;
    if(!ctx||!destination||!enabled||!activeRef.current||document.hidden||!owner||latest.current?.circuit){stopBed();return;}
    const file=`faction-${owner}-bed`,buffer=banks.current.get(file);
    if(bed.current?.file===file)return;
    stopBed();
    if(!buffer||ctx.state!=='running')return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=0;
    source.connect(gain).connect(destination);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start();gain.gain.setTargetAtTime(latest.current?.strained ? .17 : .26,ctx.currentTime,.7);
    bed.current={source,gain,file};
  },[enabled,stopBed]);
  const duck=useCallback(()=>{
    const ctx=context.current;if(!ctx)return;
    const busy=speaking.current||performance.now()<quietUntil.current;
    bus.current?.gain.setTargetAtTime(busy ? .76 : writing.current ? .88 : 1,ctx.currentTime,.24);
    speechBus.current?.gain.setTargetAtTime(busy || pauseConversations.current ? .58 : writing.current ? .80 : 1,ctx.currentTime,.24);
    environmentBus.current?.gain.setTargetAtTime(busy ? .82 : writing.current ? .90 : 1,ctx.currentTime,.32);
    bedBus.current?.gain.setTargetAtTime(busy ? .72 : writing.current ? .85 : 1,ctx.currentTime,.32);
  },[]);
  useEffect(()=>{
    pauseConversations.current=dialoguePaused;
    duck();
  },[dialoguePaused,duck]);
  const setForegroundVoice=useCallback((value:boolean)=>{
    speaking.current=value;
    duck();
  },[duck]);
  const setNotebookWriting=useCallback((value:boolean)=>{writing.current=value;duck();},[duck]);
  // Effect confirmations reserve room before the next conversation.
  // An ongoing conversation is never aborted by them.
  const suppressDialogue=useCallback((ms:number)=>{
    quietUntil.current=Math.max(quietUntil.current,performance.now()+ms);
    duck();
    clearTimeout(quietTimer.current);
    quietTimer.current=setTimeout(duck,Math.max(0,quietUntil.current-performance.now())+30);
  },[duck]);
  useEffect(()=>{
    if(!enabled||typeof AudioContext==='undefined')return;
    let disposed=false;
    const pending=new Set<string>();
    const prepare=()=>{
      if(disposed||document.hidden)return;
      try{
        if(!context.current){
          try{context.current=new AudioContext({sampleRate:24000});}
          catch{context.current=new AudioContext();}
          bus.current=context.current.createGain();speechBus.current=context.current.createGain();bedBus.current=context.current.createGain();environmentBus.current=context.current.createGain();
          const master=context.current.createDynamicsCompressor();master.threshold.value=-10;master.knee.value=12;master.ratio.value=3;master.attack.value=.02;master.release.value=.26;
          bus.current.connect(master);speechBus.current.connect(master);bedBus.current.connect(master);environmentBus.current.connect(master);master.connect(context.current.destination);duck();
        }
        const ctx=context.current;
        const pilot=latest.current&&pilotSettlement(latest.current.cityId);
        const pilotFile=pilot?.circuit==='port'?'pilot-port-a':pilot?.circuit==='well'?'pilot-well-b':null;
        for(const file of [...environmentRef.current.map(layer=>layer.track),...files,...(latest.current?[`resident-${latest.current.cityId}`]:[]),...(pilotFile?[pilotFile]:[])])if(!banks.current.has(file)&&!pending.has(file)){
          pending.add(file);
          void loadBank(file).then(bytes=>ctx.decodeAudioData(bytes.slice(0))).then(decoded=>{
            if(!disposed){banks.current.set(file,decoded);syncBed();syncEnvironment();}
          }).catch(()=>{}).finally(()=>pending.delete(file));
        }
        void ctx.resume().then(()=>{syncBed();syncEnvironment();}).catch(()=>{});
      }catch{/* optional ambience never blocks game actions */}
    };
    const visibility=()=>{if(document.hidden){stop();stopBed();stopEnvironment();}else prepare();};
    prepareRef.current=prepare;prepare();
    document.addEventListener('click',prepare,true);
    document.addEventListener('keydown',prepare,true);
    document.addEventListener('visibilitychange',visibility);
    const buffers=banks.current;
    return ()=>{
      disposed=true;prepareRef.current=()=>{};clearTimeout(quietTimer.current);stop();stopBed();stopEnvironment();document.removeEventListener('click',prepare,true);
      document.removeEventListener('keydown',prepare,true);document.removeEventListener('visibilitychange',visibility);
      void context.current?.close().catch(()=>{});
      context.current=null;buffers.clear();bus.current=null;speechBus.current=null;bedBus.current=null;environmentBus.current=null;
    };
  },[enabled,stop,stopBed,syncBed,duck,stopEnvironment,syncEnvironment]);
  useEffect(()=>{if(active)prepareRef.current();},[cityId,active]);
  const faction=factionContext?.faction, strained=factionContext?.strained;
  useEffect(()=>{syncBed();if(bed.current&&context.current)bed.current.gain.gain.setTargetAtTime(strained ? .17 : .26,context.current.currentTime,.5);},[active,faction,strained,syncBed]);

  const slice=useCallback((file:string,offset:number,duration:number,volume:number,pan:number,moving:boolean,delay:number,isDialogue:boolean,rate=1)=>{
    const ctx=context.current,buffer=banks.current.get(file),output=isDialogue?speechBus.current:bus.current;
    if(!ctx||ctx.state!=='running'||!buffer||!output||document.hidden||offset+duration>buffer.duration+.05)return false;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;
    source.connect(gain);
    const at=ctx.currentTime+delay+.025;
    let stereo:StereoPannerNode|null=null;
    if(typeof ctx.createStereoPanner==='function'){
      stereo=ctx.createStereoPanner();
      stereo.pan.setValueAtTime(pan,at);
      if(moving)stereo.pan.linearRampToValueAtTime(-pan,at+duration);
      gain.connect(stereo).connect(output);
    }else gain.connect(output);
    const set=isDialogue?dialogueSources.current:sources.current;
    set.add(source);
    source.onended=()=>{set.delete(source);source.disconnect();gain.disconnect();stereo?.disconnect();};
    source.start(at,offset,duration);return true;
  },[]);
  const play=useCallback((scene:SoundScene)=>{
    const playClip=(key:string,volume:number,pan:number,moving:boolean,delay:number)=>{
      const cue=WORLD_CUE_BANK[key],range=cue??SETTLEMENT_AUDIO_BANK[key];return !!range&&slice(cue?'desert-world-cues':'settlement-soundscape',range[0],range[1],volume,pan,moving,delay,false);
    };
    if(scene.boots)playClip(scene.boots,.36,scene.pan,true,0);
    return playClip(scene.clip,scene.volume,scene.pan,!!scene.moving,scene.boots ? .65 : 0);
  },[slice]);
  const playDialogue=useCallback((scene:Dialogue)=>{
    const ranges=scene.clips.map(id=>{
      const hospitality=HOSPITALITY_BANK[id];if(hospitality)return ['union-hospitality',hospitality[0],hospitality[1]] as const;
      const resident=FACTION_RENEWAL_BANK[id]??CULTURE_DIALOGUE_BANK[id]??PILOT_DIALOGUE_BANK[id]??HOME_AUDIO_BANK[id]??RESIDENT_AUDIO_BANK[id];if(resident)return resident;
      const faction=FACTION_AUDIO_BANK[id];return faction?[`faction-${faction[0]}`,faction[1],faction[2]] as const:undefined;
    });
    if(ranges.some(range=>!range||!banks.current.has(range[0])))return 0;
    let delay=0;
    const center=(Math.random()-.5)*.6;
    for(let i=0;i<ranges.length;i++){
      const [file,offset,duration]=ranges[i]!;
      // Speech assets already use their native natural cadence. Never lower
      // playback rate to simulate gravity: it changes pitch and every pause.
      const rate=1;
      if(!slice(file,offset,duration,scene.volume,center+(i%2 ? .12 : -.12),false,delay,true,rate)){stopDialogue();return 0;}
      delay+=duration+.22+Math.random()*.15;
    }
    return delay;
  },[slice,stopDialogue]);
  useEffect(()=>{
    if(!enabled||!active)return;
    let insectTimer:ReturnType<typeof setTimeout>,flybyTimer:ReturnType<typeof setTimeout>,droidTimer:ReturnType<typeof setTimeout>,timer:ReturnType<typeof setTimeout>,frontTimer:ReturnType<typeof setTimeout>,markTimer:ReturnType<typeof setTimeout>,first=true,conversationNext=!!faction,previous:string|undefined,openingRetries=0,heavyNext=Math.random()<.5;
    const scheduleInsect=(delay=5500+Math.random()*6500)=>{
      insectTimer=setTimeout(()=>{
        if(document.hidden)return;
        if(!play({clip:Math.random()<.5?'mosquito-1':'mosquito-2',volume:.58,pan:Math.random()<.5?-.82:.82,moving:true})){scheduleInsect(1500);return;}
        scheduleInsect(16000+Math.random()*17000);
      },delay);
    };
    const scheduleFlyby=(delay=12000+Math.random()*8000)=>{
      flybyTimer=setTimeout(()=>{
        if(document.hidden)return;
        if(!play({clip:heavyNext?'transport-heavy':'transport-fast',volume:heavyNext?.40:.46,pan:Math.random()<.5?-.85:.85,moving:true})){scheduleFlyby(1500);return;}
        heavyNext=!heavyNext;
        scheduleFlyby(24000+Math.random()*18000);
      },delay);
    };
    const scheduleDroid=(delay=8000+Math.random()*8500)=>{
      droidTimer=setTimeout(()=>{
        if(document.hidden)return;
        if(!play({clip:Math.random()<.5?'droid-a':'droid-b',volume:.34,pan:(Math.random()-.5)*1.5,moving:true})){scheduleDroid(1500);return;}
        scheduleDroid(16000+Math.random()*19000);
      },delay);
    };
    const firstFrontier=()=>{
      if(!front||!faction)return;
      // Preserve the audible first burst on arrival independently of speech.
      // No intelligible voice is part of this initial environmental cue.
      frontTimer=setTimeout(()=>{if(!document.hidden)play(settlementScene(true,true,Math.random));},settlementDelay(true,true,Math.random()));
    };
    const schedule=(after?:number)=>{
      timer=setTimeout(()=>{
        if(document.hidden)return;
        duck();
        const local=latest.current,busy=speaking.current||performance.now()<quietUntil.current;
        if(conversationNext&&local&&!busy&&!pauseConversations.current){
          const scene=chooseFactionDialogue(local,heard.current,recent.current,Math.random);
          if(scene){
            const duration=playDialogue(scene);
            if(!duration&&(scene.id.startsWith('home-opening:')||scene.id.startsWith('hospitality:'))&&openingRetries++<12){schedule(350);return;}
            if(duration){
              const epoch=dialogueEpoch.current;
              // Interrupted conversations are not marked as heard; retry later.
              markTimer=setTimeout(()=>{
                if(epoch!==dialogueEpoch.current)return;
                if(scene.priority){heard.current.add(scene.id);if(heard.current.size>256)heard.current.delete(heard.current.values().next().value!);}
                else recent.current=[...recent.current.filter(id=>id!==scene.id),scene.id].slice(-3);
              },duration*1000);
              conversationNext=false;first=false;
              schedule(duration*1000+3500+Math.random()*4000);return;
            }
          }
        }
        // A normal town need not cough or cry every few seconds. Leave room
        // for the wind, machinery and merchant voices; frontier cues stay frequent.
        const patrol=local?.circuit?undefined:housePatrolScene(local?.faction,!!local?.occupation,front,Math.random);
        if(!patrol&&!front&&Math.random()<.35){first=false;conversationNext=!!local;schedule(settlementDelay(false,false,Math.random())+6000);return;}
        const scene=patrol??settlementScene(front,first,Math.random,previous,cityId,local?.faction);
        if(!play(scene)){schedule(1500);return;}
        first=false;previous=scene.clip;conversationNext=!!local;
        schedule(settlementDelay(front,false,Math.random())+soundSceneDuration(scene)*1000);
      },after??(faction?(latest.current?.events.some(e=>e.id.startsWith('home-opening:')&&!heard.current.has(e.id))?250:1300+Math.random()*1700):settlementDelay(front,first,Math.random())));
    };
    const visibility=()=>{clearTimeout(timer);clearTimeout(insectTimer);clearTimeout(flybyTimer);clearTimeout(droidTimer);clearTimeout(frontTimer);clearTimeout(markTimer);stop();if(!document.hidden){schedule();firstFrontier();scheduleInsect();scheduleFlyby();scheduleDroid();}};
    if(!document.hidden){schedule();firstFrontier();scheduleInsect();scheduleFlyby();scheduleDroid();}
    document.addEventListener('visibilitychange',visibility);
    return ()=>{clearTimeout(timer);clearTimeout(insectTimer);clearTimeout(flybyTimer);clearTimeout(droidTimer);clearTimeout(frontTimer);clearTimeout(markTimer);stop();document.removeEventListener('visibilitychange',visibility);};
  },[enabled,active,cityId,front,faction,play,playDialogue,stop,duck]);
  return {setForegroundVoice,setNotebookWriting,suppressDialogue};
}
