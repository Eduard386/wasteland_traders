import GameDialog from './GameDialog';
import type { Player, World } from '../lib/types';

export default function BriefingDialog({ onBegin, world, player }: { onBegin: () => void; world?: World; player?: Player }) {
  const opening=world?.opening;
  const name=(id:string)=>world?.cities.find(c=>c.id===id)?.name??id;
  return (
    <GameDialog titleId="briefing-title" className="briefing-dialog">
      <h2 id="briefing-title">Wasteland Traders</h2>
      {player?.homeCityId&&<p><strong>{name(player.homeCityId)} is your home.</strong> Mae and Len are still here. The war is closing in. What you carry may keep them alive—or keep you alive on the road.</p>}
      <p>The <strong className="briefing-north">Northern Union</strong> and <strong className="briefing-south">Southern Alliance</strong> fight over twelve settlements of the Serev Basin. Their pumps, foundries and old machines are the difference between survival and abandonment. Every delivery strengthens something; neutrality has a cost.</p>
      {opening&&player&&<p className="opening-choice">Your clinic needs medicine. A trader in {name(opening.market)} may pay more. The decision is yours.</p>}
      <p>Barter for a living, reserve food and water for the road, and use your notebook to judge risk. Win by surviving until one faction controls all twelve towns without becoming its enemy. You lose if you go bankrupt or become stranded behind hostile gates.</p>
      <button type="button" className="new-game-btn" onClick={onBegin}>Begin journey</button>
    </GameDialog>
  );
}
