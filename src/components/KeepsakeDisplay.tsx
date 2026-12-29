import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { awardIssuer, awardNames, heldKeepsakes } from '../lib/legacy';
import type { Keepsake, Player, World } from '../lib/types';
import { getAssetPath } from '../utils/assets';
import './KeepsakeDisplay.css';

const imageFor=(award:Keepsake)=>award.kind==='faction'?award.faction:award.kind;
type Area = 'atlas'|'table';

export default function KeepsakeDisplay({world,player,area}:{world:World;player:Player;area:Area}){
  const [selected,setSelected]=useState<{image:string;left:number;top:number}|null>(null);
  const detailRef=useRef<HTMLDivElement>(null);
  const rootRef=useRef<HTMLElement>(null);
  const groups=new Map<string,Keepsake[]>();
  for(const award of heldKeepsakes(player)){
    const image=imageFor(award);
    if(area==='table'&&image!=='clinic')continue;
    groups.set(image,[...(groups.get(image)??[]),award]);
  }
  const inspected=selected?groups.get(selected.image):undefined;
  useEffect(()=>{
    if(!selected)return;
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setSelected(null);};
    const outside=(event:PointerEvent)=>{
      if(event.target instanceof Node&&!detailRef.current?.contains(event.target)&&!rootRef.current?.contains(event.target))setSelected(null);
    };
    const resize=()=>setSelected(null);
    window.addEventListener('keydown',close);
    window.addEventListener('pointerdown',outside);
    window.addEventListener('resize',resize);
    return ()=>{window.removeEventListener('keydown',close);window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize);};
  },[selected]);
  if(!groups.size)return null;
  return <aside ref={rootRef} className={`desk-keepsakes desk-keepsakes--${area}`} aria-label="Keepsakes on the table">
    {[...groups].map(([image,awards])=><div className="keepsake-group" data-keepsake-slot={image} key={image}>
      <button type="button" className="keepsake-pile" aria-label={awards.map(a=>`${awardNames[a.kind]} — ${awardIssuer(world,a)}`).join('; ')}
        aria-expanded={selected?.image===image} onClick={event=>{
          const rect=event.currentTarget.getBoundingClientRect();
          const width=Math.min(280,window.innerWidth-24);
          const left=Math.max(12,Math.min(window.innerWidth-width-12,rect.right+12));
          const top=Math.max(12,Math.min(window.innerHeight*.45-12,rect.top));
          setSelected(prev=>prev?.image===image?null:{image,left,top});
        }}>
        {awards.slice(-3).map((award,i)=><img key={award.id} src={getAssetPath(`keepsakes/${image}.webp`)} alt="" draggable={false}
          style={{'--award-x':`${i*5}px`,'--award-y':`${-i*3}px`,'--award-rotation':`${(award.id.split('').reduce((sum,c)=>sum+c.charCodeAt(0),0)%17)-8+i*4}deg`} as CSSProperties}/>)}
      </button>
    </div>)}
    {selected&&inspected&&createPortal(<div className="keepsake-details" role="dialog" aria-label="Award details" ref={detailRef} style={{left:selected.left,top:selected.top}}>
      <button className="keepsake-close" type="button" aria-label="Close award details" onClick={()=>setSelected(null)}>×</button>
      {inspected.map(a=><div key={a.id}><strong>{awardNames[a.kind]}</strong><p>{awardIssuer(world,a)}</p><p>{a.reason}.</p><small>Day {a.issuedAt+1}</small></div>)}
    </div>,document.body)}
  </aside>;
}
