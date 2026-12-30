import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import { cityScenePath, cargoSpritePath, rugGhosts, rugTargets, rugUnits, rugChange, type RugUnit } from '../lib/cityScene';
import { getAssetPath } from '../utils/assets';
import { gamePhase, useGameStore } from '../state/store';
import { AmbienceContext } from '../context/ambience';
import { announcePlayerRequest, prepareBazaarVoice } from '../lib/bazaarVoice';
import { canEnter } from '../lib/war';
import './CityScene.css';

const asset=(filename:string)=>getAssetPath(`city-scenes/vardesh/${filename}.webp`);
type Change={added:Set<string>;removed:RugUnit[]};
const EMPTY:Change={added:new Set(),removed:[]};

function Item({unit,change,ghost=false}:{unit:RugUnit;change?:'appearing'|'disappearing';ghost?:boolean}) {
  const style={left:`${unit.x}%`,top:`${unit.y}%`,width:`${unit.width}%`,'--item-angle':`${unit.angle}deg`} as CSSProperties;
  return <span className={`rug-item${ghost?' ghost':''}${change?` ${change}`:''}`} style={style} aria-hidden="true" data-unit={unit.key} data-good={unit.good}>
    <img src={getAssetPath(cargoSpritePath(unit))} alt="" draggable={false}/>
  </span>;
}

interface CitySceneProps {
  cityId:string;
  cityName:string;
  inventory:Inventory;
  interactive?:boolean;
  onRequestSpeaking?:(speaking:boolean)=>void;
}

/** One fixed camera plate per city, plus the shared rug and reusable cargo.
    Inquiry buttons never mutate the inventory or select a barter basket. */
export default function CityScene({cityId,cityName,inventory,interactive=false,onRequestSpeaking}:CitySceneProps) {
  const state=useGameStore();
  const sound=useContext(AmbienceContext);
  const cancelRequest=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>{cancelRequest.current?.();onRequestSpeaking?.(false);},[onRequestSpeaking]);
  useEffect(()=>{
    if(!interactive||!sound.enabled||!state.notebookTradeOpen){
      cancelRequest.current?.();cancelRequest.current=null;onRequestSpeaking?.(false);
    }
  },[interactive,sound.enabled,state.notebookTradeOpen,onRequestSpeaking]);
  const inquiry=(good:GoodId)=>{
    const current=useGameStore.getState();
    if(!interactive||gamePhase(current)!=='planning'||current.escortOpen||!canEnter(current.world,current.player,current.player.cityId))return;
    if(!current.notebookTradeOpen){
      if(sound.enabled)prepareBazaarVoice();
      sound.playEffect('page-turn');current.setNotebookTrade(true);
    }
    const next=current.bazaarRequested===good?null:good;
    current.requestBazaarGood(next);
    cancelRequest.current?.();cancelRequest.current=null;
    if(next&&sound.enabled){
      prepareBazaarVoice();onRequestSpeaking?.(true);
      cancelRequest.current=announcePlayerRequest(next,true,()=>{cancelRequest.current=null;onRequestSpeaking?.(false);});
    }else onRequestSpeaking?.(false);
  };

  const inventoryKey=Object.keys(GOODS).map(id=>inventory[id as keyof Inventory]??0).join(':');
  const {units,targets}=useMemo(()=>{
    const counts=inventoryKey.split(':').map(Number);
    const snapshot=Object.fromEntries(Object.keys(GOODS).map((good,i)=>[good,counts[i]]));
    return {units:[...rugGhosts(snapshot),...rugUnits(snapshot)],targets:rugTargets(snapshot)};
  },[inventoryKey]);
  const previous=useRef(units);
  const [change,setChange]=useState<Change>(EMPTY);
  useLayoutEffect(()=>{
    // The mounted scene's departure snapshot remains visible while travelling.
    // When the actual arrival/return inventory replaces it, animate exactly the
    // same diff as barter, waiting or contract settlement — regardless of day/city.
    const delta=rugChange(previous.current,units);
    previous.current=units;
    if(!delta.added.size&&!delta.removed.length)return;
    setChange(current=>({
      added:new Set([...current.added,...delta.added].filter(key=>units.some(unit=>unit.key===key))),
      removed:[...current.removed,...delta.removed].filter((unit,index,list)=>!units.some(next=>next.key===unit.key)&&list.findIndex(other=>other.key===unit.key)===index),
    }));
    const timer=setTimeout(()=>setChange(EMPTY),950);
    return ()=>clearTimeout(timer);
  },[units]);

  return <div className="city-camera" aria-label={`${cityName} courtyard and your cargo`}>
    <div className="city-camera-plate">
      <img className="city-camera-image" src={getAssetPath(cityScenePath(cityId))} alt={`${cityName}, viewed from a standing trader's rug`} draggable={false}/>
      <img className="shared-rug" src={asset('rug')} alt="" aria-hidden="true" draggable={false}/>
      <div className="rug-inventory" aria-label="Your goods">
        {units.map(unit=><Item key={unit.key} unit={unit} ghost={unit.ghost} change={change.added.has(unit.key)?'appearing':undefined}/>)}
        {change.removed.map(unit=><Item key={`fading:${unit.key}`} unit={unit} ghost={unit.ghost} change="disappearing"/>)}
        {targets.map(({good,count,left,top,width,height})=><button key={good} className="rug-inquiry" data-good={good} type="button"
          style={{left:`${left}%`,top:`${top}%`,width:`${width}%`,height:`${height}%`}}
          aria-label={`${GOODS[good]}: ${count}. Looking for ${GOODS[good]}`}
          title={state.bazaarRequested===good?`Clear request for ${GOODS[good]}`:`${GOODS[good]}: ${count}. Looking for ${GOODS[good]}`}
          aria-pressed={state.bazaarRequested===good} disabled={!interactive} onClick={()=>inquiry(good)}/>)}
      </div>
    </div>
  </div>;
}

export function BookHand() {
  return <>
    <img className="city-book-prop" src={asset('bound-notebook')} alt="" draggable={false} aria-hidden="true"/>
    <img className="city-book-grip" src={asset('bound-notebook')} alt="" draggable={false} aria-hidden="true"/>
  </>;
}
