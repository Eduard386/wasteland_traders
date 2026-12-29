import { GOODS, type GoodId, type Player, type World } from "../lib/types";
import { campaignLegacy } from '../lib/legacy';
import GoodCardThumbnail from './GoodCardThumbnail';
export default function LegacySummary({world,player}:{world:World;player:Player}){
  return <>
    <p>Day {world.tick+1} · Deliveries completed: {player.completedContracts??0} · Failed: {player.failedContracts??0}</p>
    <ul className="campaign-legacy">{campaignLegacy(world,player).map(line=><li key={line}>{line}</li>)}</ul>
    <div className="campaign-cargo" aria-label="Remaining goods">{Object.entries(player.inv).filter(([,n])=>n>0).map(([id,n])=><span key={id}><GoodCardThumbnail goodId={id} count={n} pile="campaign" alt={GOODS[id as GoodId]}/> ×{n}</span>)}</div>
  </>;
}
