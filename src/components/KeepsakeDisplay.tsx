import { useState, type CSSProperties } from 'react';
import { awardIssuer, awardNames, heldKeepsakes } from '../lib/legacy';
import type { Keepsake, Player, World } from '../lib/types';
import { getAssetPath } from '../utils/assets';
import './KeepsakeDisplay.css';

const imageFor=(award:Keepsake)=>award.kind==='faction'?award.faction:award.kind;
export default function KeepsakeDisplay({world,player}:{world:World;player:Player}){
  const [selected,setSelected]=useState<string|null>(null);
  const groups=new Map<string,Keepsake[]>();
  for(const award of heldKeepsakes(player)){
    const image=imageFor(award);
    groups.set(image,[...(groups.get(image)??[]),award]);
  }
  if(!groups.size)return null;
  return <aside className="desk-keepsakes" aria-label="Keepsakes on the table">
    {[...groups].map(([image,awards])=><div className="keepsake-group" key={image}>
      <button type="button" className="keepsake-pile" aria-label={awards.map(a=>`${awardNames[a.kind]} — ${awardIssuer(world,a)}`).join('; ')}
        aria-expanded={selected===image} onClick={()=>setSelected(prev=>prev===image?null:image)}>
        {awards.map((award,i)=><img key={award.id} src={getAssetPath(`keepsakes/${image}.webp`)} alt="" draggable={false}
          style={{'--award-x':`${(i%5)*2}px`,'--award-y':`${-(i%5)*2}px`,'--award-rotation':`${(award.id.split('').reduce((sum,c)=>sum+c.charCodeAt(0),0)%25)-12+i*3}deg`} as CSSProperties}/>)}
      </button>
      <div className="keepsake-details" data-open={selected===image}>
        {awards.map(a=><div key={a.id}><strong>{awardNames[a.kind]}</strong><p>{awardIssuer(world,a)}</p><p>{a.reason}.</p><small>Day {a.issuedAt+1}</small></div>)}
      </div>
    </div>)}
  </aside>;
}
