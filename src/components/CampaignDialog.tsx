import GameDialog from './GameDialog';
import { FACTION_NAMES, relation } from '../lib/war';
import { GOODS, type FactionId, type Player, type GoodId, type World } from '../lib/types';
import GoodCardThumbnail from './GoodCardThumbnail';

export default function CampaignDialog({world,player,exiled,onNewGame}:{world:World;player:Player;exiled:boolean;onNewGame:()=>void}){
  const victor=world.war?.winner as FactionId|undefined;
  const standing=victor?relation(player,victor):'hostile';
  return <GameDialog titleId="campaign-title" className="bankruptcy-dialog campaign-dialog">
    <h2 id="campaign-title">{exiled?'No safe passage':`${FACTION_NAMES[victor!]} prevails`}</h2>
    <p>{exiled?'You are stranded behind hostile gates and cannot reach a settlement that will admit you.':
      standing==='trusted'?'Your deliveries helped the winning side. You finished as a trusted ally.':
      standing==='hostile'?'The winning faction considers you an enemy. Your trading days here are over.':
      'The war is over. You survived as an independent trader.'}</p>
    <p>Day {world.tick+1} · Deliveries completed: {player.completedContracts??0} · Failed: {player.failedContracts??0}</p>
    <div className="campaign-cargo" aria-label="Remaining goods">{Object.entries(player.inv).filter(([,n])=>n>0).map(([id,n])=><span key={id}><GoodCardThumbnail goodId={id} count={n} pile="campaign" alt={GOODS[id as GoodId]}/> ×{n}</span>)}</div>
    <button type="button" className="new-game-btn" onClick={onNewGame}>New Game</button>
  </GameDialog>;
}
