import {useEffect,useRef} from 'react';
import type {ScheduledNote} from '../lib/notebookTimeline';
import {newsSpeechClips} from '../lib/newsSpeech';
import {dueReception} from '../lib/receptionAudio';
import {playRecordedParts,prepareSpeech} from '../lib/recordedSpeech';

export function useIncomingAudio(timeline:readonly ScheduledNote[],now:number,enabled:boolean,speechActive:boolean,cueActive:boolean,radioCue:()=>void){
  const seen=useRef(new Set<string>());
  const pending=useRef(new Set<()=>void>());
  useEffect(()=>{
    if(!enabled)return;
    document.addEventListener('pointerdown',prepareSpeech,true);document.addEventListener('keydown',prepareSpeech,true);
    return ()=>{document.removeEventListener('pointerdown',prepareSpeech,true);document.removeEventListener('keydown',prepareSpeech,true);};
  },[enabled]);
  useEffect(()=>{
    const playing=pending.current;
    if(!enabled||!speechActive){playing.forEach(stop=>stop());playing.clear();}
    return ()=>{playing.forEach(stop=>stop());playing.clear();};
  },[enabled,speechActive]);
  useEffect(()=>{
    for(const item of dueReception(timeline,now,seen.current)){
      if(!enabled||document.hidden)continue;
      if(item.kind==='radio'){if(cueActive)radioCue();continue;}
      if(!speechActive||item.kind!=='text'||!item.speech)continue;
      const stop=playRecordedParts(newsSpeechClips(item.speech),()=>pending.current.delete(stop));pending.current.add(stop);
    }
  },[timeline,now,enabled,speechActive,cueActive,radioCue]);
}
