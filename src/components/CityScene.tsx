import {dusk} from "../lib/pad";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import { cityScenePath, cargoSpritePath, rugGhosts, rugArt, rugUnits, rugDrawOrder, rugChange, RUG_PLACEMENT, type RugUnit } from '../lib/cityScene';
import { getAssetPath } from '../utils/assets';
import { gamePhase, useGameStore } from '../state/store';
import { AmbienceContext } from '../context/ambience';
import { announcePlayerRequest, prepareBazaarVoice } from '../lib/bazaarVoice';
import './CityScene.css';

const asset=(filename:string)=>getAssetPath(`city-scenes/vardesh/${filename}.webp`);
type Change={added:Set<string>;removed:RugUnit[]};
const EMPTY:Change={added:new Set(),removed:[]};

function Item({unit,change,ghost=false,selected=false,interactive=false,count=0,onInquiry}:{unit:RugUnit;change?:'appearing'|'disappearing';ghost?:boolean;selected?:boolean;interactive?:boolean;count?:number;onInquiry?:(good:GoodId)=>void}) {
  const style={left:`${unit.x}%`,top:`${unit.y}%`,width:`${unit.width}%`,'--item-angle':`${unit.angle}deg`} as CSSProperties;
  const art=rugArt(unit);
  // Art-aligned hit boxes follow the actual rotated item, never a neighboring
  // commodity's broad rectangle. Only the first unit per commodity is tabbable.
  const focusable=unit.ghost||unit.key.endsWith(':0');
  return <span className={`rug-item${ghost?' ghost':''}${selected?' requested':''}${change?` ${change}`:''}`} style={style} data-unit={unit.key} data-good={unit.good} data-layer={unit.layer}>
    <img src={getAssetPath(cargoSpritePath(unit))} alt="" draggable={false} aria-hidden="true"/>
    {onInquiry&&<button className="rug-inquiry" data-good={unit.good} type="button" tabIndex={focusable?0:-1}
      style={{left:`${art.left}%`,top:`${art.top}%`,width:`${art.width}%`,height:`${art.height}%`}}
      aria-label={`${GOODS[unit.good]}: ${count}. Looking for ${GOODS[unit.good]}`}
      title={selected?`Clear request for ${GOODS[unit.good]}`:`Looking for ${GOODS[unit.good]}`}
      aria-pressed={selected} disabled={!interactive} onClick={()=>onInquiry(unit.good)}/>}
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
    if(!interactive||!sound.enabled){
      cancelRequest.current?.();cancelRequest.current=null;onRequestSpeaking?.(false);
    }
  },[interactive,sound.enabled,onRequestSpeaking]);
  const inquiry=(good:GoodId)=>{
    const current=useGameStore.getState();
    if(!interactive||gamePhase(current)!=='planning'||current.escortOpen)return;
    const next=current.bazaarRequested===good?null:good;
    current.requestBazaarGood(next);
    cancelRequest.current?.();cancelRequest.current=null;
    if(next&&sound.enabled){
      prepareBazaarVoice();onRequestSpeaking?.(true);
      cancelRequest.current=announcePlayerRequest(next,true,()=>{cancelRequest.current=null;onRequestSpeaking?.(false);});
    }else onRequestSpeaking?.(false);
  };

  const inventoryKey=Object.keys(GOODS).map(id=>inventory[id as keyof Inventory]??0).join(':');
  const units=useMemo(()=>{
    const counts=inventoryKey.split(':').map(Number);
    const snapshot=Object.fromEntries(Object.keys(GOODS).map((good,i)=>[good,counts[i]]));
    return [...rugGhosts(snapshot),...rugUnits(snapshot)].sort(rugDrawOrder);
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
      <img className="city-camera-image" src={state.player.market?getAssetPath(cityScenePath(cityId)):'./pad/field.webp'} alt={`${cityName}, viewed from a standing trader's rug`} draggable={false}/>
      {!state.player.market?<div className="parked" style={{'--mask':'url(./pad/ship.webp)','--grit':'url(./pad/grit.svg)','--wear':(state.player.wear??0)/6} as CSSProperties}>
        <img className="hull" src="./pad/ship.webp" alt="Your local cargo skiff"/>
        <div className="abrasion"/>
        {state.player.mods?.tank&&<div className="tank-pod" title="Auxiliary fuel tank"/>}
        {state.player.mods?.filter&&<img className="intakes" src="./pad/filter.webp" alt="Intake filters"/>}
        {state.player.mods?.locker&&<img className="locker" src="./pad/locker.webp" alt="Concealed locker"/>}{state.player.signal?.receiver&&<i title="Approach aerial"/>}</div>:<div className="rug-inventory" aria-label="Your goods">
        <img className="shared-rug" src={asset('rug-crosswise')} style={{left:`${RUG_PLACEMENT.left}%`,top:`${RUG_PLACEMENT.top}%`,width:`${RUG_PLACEMENT.width}%`,height:`${RUG_PLACEMENT.height}%`}} alt="" aria-hidden="true" draggable={false}/>
        {[...units.map(unit=>({unit,removed:false})),...change.removed.map(unit=>({unit,removed:true}))]
          .sort((a,b)=>rugDrawOrder(a.unit,b.unit)).map(({unit,removed})=>removed
            ?<Item key={`fading:${unit.key}`} unit={unit} ghost={unit.ghost} change="disappearing"/>
            :<Item key={unit.key} unit={unit} ghost={unit.ghost} change={change.added.has(unit.key)?'appearing':undefined}
              selected={state.bazaarRequested===unit.good} interactive={interactive} count={inventory[unit.good]??0} onInquiry={inquiry}/>)}
      </div>}
      {dusk(state.world.tick)&&<div className="dusk-light"/>}
    </div>
  </div>;
}

export function BookHand() {
  return <>
    <img className="city-book-prop" src={asset('bound-notebook')} alt="" draggable={false} aria-hidden="true"/>
    <img className="city-book-grip" src={asset('bound-notebook')} alt="" draggable={false} aria-hidden="true"/>
  </>;
}
