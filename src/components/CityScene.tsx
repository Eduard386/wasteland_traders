import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GOODS, type Inventory } from '../lib/types';
import { rugUnits, rugOverflow, type RugUnit } from '../lib/cityScene';
import { getAssetPath } from '../utils/assets';
import './CityScene.css';

const asset=(filename:string)=>getAssetPath(`city-scenes/vardesh/${filename}.webp`);
type Change={added:Set<string>;removed:RugUnit[]};
const EMPTY:Change={added:new Set(),removed:[]};

function Item({unit,change}:{unit:RugUnit;change?:'appearing'|'disappearing'}) {
  const style={left:`${unit.x}%`,top:`${unit.y}%`,width:`${unit.width}%`} as CSSProperties;
  return <span className={`rug-item${change?` ${change}`:''}`} style={style} aria-hidden="true" data-unit={unit.key}>
    <img src={asset(unit.good)} alt="" draggable={false}/>
    {change&&<span className="rug-particles">{Array.from({length:9},(_,i)=><i key={i} style={{'--i':i,'--a':`${i*40+14}deg`,'--r':`${20+i%3*6}px`} as CSSProperties}/>)}</span>}
  </span>;
}

/** Optional fixed-camera Vardesh pilot. No economic or simulation mutation. */
export default function CityScene({inventory,day}:{inventory:Inventory;day:number}) {
  const inventoryKey=Object.keys(GOODS).map(id=>inventory[id as keyof Inventory]??0).join(':');
  const {units,overflow}=useMemo(()=>{
    const counts=inventoryKey.split(':').map(Number);
    const snapshot=Object.fromEntries(Object.keys(GOODS).map((good,i)=>[good,counts[i]]));
    return {units:rugUnits(snapshot),overflow:rugOverflow(snapshot)};
  },[inventoryKey]);
  const previous=useRef({units,day});
  const [change,setChange]=useState<Change>(EMPTY);
  useEffect(()=>{
    const prior=previous.current;previous.current={units,day};
    if(prior.day!==day){setChange(EMPTY);return;}
    const oldKeys=new Set(prior.units.map(item=>item.key)),newKeys=new Set(units.map(item=>item.key));
    const added=new Set(units.filter(item=>!oldKeys.has(item.key)).map(item=>item.key));
    const removed=prior.units.filter(item=>!newKeys.has(item.key));
    if(!added.size&&!removed.length){setChange(EMPTY);return;}
    setChange({added,removed});
    const timer=setTimeout(()=>setChange(EMPTY),950);
    return ()=>clearTimeout(timer);
  },[units,day]);
  return <div className="city-camera" aria-label="Vardesh courtyard and your cargo">
    <div className="city-camera-plate">
      <img className="city-camera-image" src={asset('courtyard')} alt="Vardesh sandstone spaceport, viewed from a seated trader's rug" draggable={false}/>
      <div className="rug-inventory" aria-label={Object.entries(GOODS).map(([id,name])=>`${name}: ${inventory[id as keyof Inventory]??0}`).join(', ')}>
        {units.map(unit=><Item key={unit.key} unit={unit} change={change.added.has(unit.key)?'appearing':undefined}/>)}
        {change.removed.map(unit=><Item key={`fading:${unit.key}`} unit={unit} change="disappearing"/>)}
        {overflow.map(group=><span key={group.good} className="rug-quantity" style={{left:`${group.x}%`,top:`${group.y}%`}}>×{group.count}</span>)}
      </div>
    </div>
  </div>;
}

export function BookHand() {
  return <img className="city-book-hand" src={asset('book-hand')} alt="" draggable={false} aria-hidden="true"/>;
}
