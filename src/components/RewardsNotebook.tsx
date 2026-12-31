import { useState, type CSSProperties } from 'react';
import { awardIssuer, awardNames, heldKeepsakes } from '../lib/legacy';
import type { Keepsake, Player, World } from '../lib/types';
import { FACTION_NAMES,relation } from '../lib/factions';
import { getAssetPath } from '../utils/assets';
import './RewardsNotebook.css';

const imageFor=(award:Keepsake)=>award.kind==='faction'?award.faction:award.kind;
const angleFor=(id:string)=>[...id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%19-9;

/** One visual reward per actual held keepsake. Details remain on the paper
 * and use the recorded issuer and date, never an invented reward. */
export default function RewardsNotebook({open,world,player}:{open:boolean;world:World;player:Player}){
  const [selected,setSelected]=useState<string|null>(null);
  const awards=heldKeepsakes(player);
  const inspected=awards.find(award=>award.id===selected);
  return <div className="journal-layout rewards-layout" role="tabpanel" id="rewards-sheet" aria-labelledby="rewards-tab" hidden={!open}>
    <section className="field-entries rewards-paper" aria-label="Your rewards" tabIndex={0}>
      {world.war?.influence&&<div className="personal-reputation">{(['north','south'] as const).map(f=><p key={f}>{FACTION_NAMES[f]}: {player.reputation?.[f]??0} · {relation(player,f)}</p>)}</div>}
      <div className="rewards-cluster">
        {awards.map(award=><button type="button" className="reward-item" key={award.id} data-reward-id={award.id} data-reward-kind={imageFor(award)}
          aria-label={`${awardNames[award.kind]} — ${awardIssuer(world,award)}`}
          title={`${awardNames[award.kind]} — ${awardIssuer(world,award)}`}
          aria-pressed={selected===award.id}
          onClick={()=>setSelected(previous=>previous===award.id?null:award.id)}
          style={{'--reward-angle':`${angleFor(award.id)}deg`} as CSSProperties}>
          <img src={getAssetPath(`keepsakes/${imageFor(award)}.webp`)} alt="" draggable={false}/>
        </button>)}
      </div>
      {!awards.length&&<p className="rewards-empty">No rewards yet.</p>}
    </section>
    {inspected&&<div className="reward-inspection" aria-live="polite">
      <button type="button" className="reward-close" aria-label="Close reward details" onClick={()=>setSelected(null)}>×</button>
      <strong>{awardNames[inspected.kind]}</strong>
      <p>{awardIssuer(world,inspected)}</p>
      <p>{inspected.reason}.</p>
      <small>Day {inspected.issuedAt+1}</small>
    </div>}
  </div>;
}
