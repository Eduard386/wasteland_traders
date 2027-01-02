import GameDialog from './GameDialog';
import { FACTION_NAMES } from '../lib/factions';
import type { Player, World } from '../lib/types';

export default function BriefingDialog({ onBegin, world, player }: { onBegin: () => void; world?: World; player?: Player }) {
  const opening=world?.opening;
  const name=(id:string)=>world?.cities.find(c=>c.id===id)?.name??id;
  return (
    <GameDialog titleId="briefing-title" className="briefing-dialog">
      <h2 id="briefing-title">Wasteland Traders</h2>
      {player?.homeCityId&&<p><strong>{name(player.homeCityId)} is your home.</strong> Mae and Len are still here. What you carry may keep them alive—or keep you alive on the road.</p>}
      <p>The basin is one people divided by its future. <strong className="briefing-north">{FACTION_NAMES.north}</strong> relies on offworld contracts and technical support to consolidate power. <strong className="briefing-south">{FACTION_NAMES.south}</strong> defends the old obligations, local councils and the right to decide its own future. Both share every city. Their influence changes with the aid you provide, but your personal reputation travels with you.</p>
      {opening&&player&&<p className="opening-choice">Your clinic needs medpacks. A trader in {name(opening.market)} may pay more. The decision is yours.</p>}
      <p>Barter for a living. Keep Fuel Cells for travel and Supplies for survival. Listen for flights at the landing pad. Visit the market for barter and rumors. Check Notes for deliveries. The Dusk grounds all flights for two days. Supplies are consumed automatically.</p>
      {world?.freeRoutes&&<p>Choose any city in Routes. Add your own notes. Faded ink means the news may be stale. A larger tank opens longer flights.</p>}
      <button type="button"  className="new-game-btn" onClick={onBegin}>Begin journey</button>
    </GameDialog>
  );
}
