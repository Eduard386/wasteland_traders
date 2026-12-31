import GameDialog from './GameDialog';
import { FACTION_NAMES } from '../lib/war';
import type { Player, World } from '../lib/types';

export default function BriefingDialog({ onBegin, world, player }: { onBegin: () => void; world?: World; player?: Player }) {
  const opening=world?.opening;
  const name=(id:string)=>world?.cities.find(c=>c.id===id)?.name??id;
  return (
    <GameDialog titleId="briefing-title" className="briefing-dialog">
      <h2 id="briefing-title">Wasteland Traders</h2>
      {player?.homeCityId&&<p><strong>{name(player.homeCityId)} is your home.</strong> Mae and Len are still here. The war is closing in. What you carry may keep them alive—or keep you alive on the road.</p>}
      <p>The basin is one people divided by its future. <strong className="briefing-north">{FACTION_NAMES.north}</strong> relies on offworld contracts and technical support to consolidate power. <strong className="briefing-south">{FACTION_NAMES.south}</strong> defends the old obligations, local councils and the right to decide its own future. Both use the same machines and inherit the same customs. Every delivery strengthens someone; neutrality has a cost.</p>
      {opening&&player&&<p className="opening-choice">Your clinic needs medpacks. A trader in {name(opening.market)} may pay more. The decision is yours.</p>}
      <p>Barter for a living, keep fuel for travel and water and rations for survival, and use your notebook to judge risk. Win by surviving until one faction controls all twelve towns without becoming its enemy. You eat and drink automatically when needed. You lose if you die of thirst or hunger, or become stranded behind hostile gates.</p>
      <button type="button" className="new-game-btn" onClick={onBegin}>Begin journey</button>
    </GameDialog>
  );
}
