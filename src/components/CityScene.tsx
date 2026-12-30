import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import { cityScenePath, rugGhosts, rugTargets, rugUnits, rugOverflow, type RugUnit } from '../lib/cityScene';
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
  const style={left:`${unit.x}%`,top:`${unit.y}%`,width:`${unit.width}%`} as CSSProperties;
  return <span className={`rug-item${ghost?' ghost':''}${change?` ${change}`:''}`} style={style} aria-hidden="true" data-unit={unit.key}>
    <img src={asset(unit.good)} alt="" draggable={false}/>
  </span>;
}

interface CitySceneProps {
  cityId:string;
  cityName:string;
  inventory:Inventory;
  day:number;
  interactive?:boolean;
  onRequestSpeaking?:(speaking:boolean)=>void;
}

/** One fixed camera plate per city, plus the shared rug and reusable cargo.
    Inquiry buttons never mutate the inventory or select a barter basket. */
export default function CityScene({cityId,cityName,inventory,day,interactive=false,onRequestSpeaking}:CitySceneProps) {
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
  const {units,ghosts,overflow,targets}=useMemo(()=>{
    const counts=inventoryKey.split(':').map(Number);
    const snapshot=Object.fromEntries(Object.keys(GOODS).map((good,i)=>[good,counts[i]]));
    return {units:rugUnits(snapshot),ghosts:rugGhosts(snapshot),overflow:rugOverflow(snapshot),targets:rugTargets(snapshot)};
  },[inventoryKey]);
  const previous=useRef({units,day,cityId});
  const [change,setChange]=useState<Change>(EMPTY);
  useLayoutEffect(()=>{
    const prior=previous.current;previous.current={units,day,cityId};
    if(prior.day!==day||prior.cityId!==cityId){setChange(EMPTY);return;}
    const oldKeys=new Set(prior.units.map(item=>item.key)),newKeys=new Set(units.map(item=>item.key));
    const added=new Set(units.filter(item=>!oldKeys.has(item.key)).map(item=>item.key));
    const removed=prior.units.filter(item=>!newKeys.has(item.key));
    if(!added.size&&!removed.length){setChange(EMPTY);return;}
    setChange({added,removed});
    const timer=setTimeout(()=>setChange(EMPTY),950);
    return ()=>clearTimeout(timer);
  },[units,day,cityId]);

  return <div className="city-camera" aria-label={`${cityName} courtyard and your cargo`}>
    <div className="city-camera-plate">
      <img className="city-camera-image" src={getAssetPath(cityScenePath(cityId))} alt={`${cityName}, viewed from a seated trader's rug`} draggable={false}/>
      {cityId!=='rust_town'&&<img className="city-camera-image shared-rug" src={asset('courtyard')} alt="" aria-hidden="true" draggable={false}/>}
      <div className="rug-inventory" aria-label="Your goods">
        {ghosts.map(unit=><Item key={unit.key} unit={unit} ghost/>)}
        {units.map(unit=><Item key={unit.key} unit={unit} change={change.added.has(unit.key)?'appearing':undefined}/>)}
        {change.removed.map(unit=><Item key={`fading:${unit.key}`} unit={unit} change="disappearing"/>)}
        {overflow.map(group=><span key={group.good} className="rug-quantity" aria-hidden="true" style={{left:`${group.x}%`,top:`${group.y}%`}}>×{group.count}</span>)}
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
