import GameDialog from './GameDialog';
import type { Player, World } from '../lib/types';

export default function BriefingDialog({ onBegin, world, player }: { onBegin: () => void; world?: World; player?: Player }) {
  const opening=world?.opening;
  const name=(id:string)=>world?.cities.find(c=>c.id===id)?.name??id;
  return (
    <GameDialog titleId="briefing-title" className="briefing-dialog">
      <h2 id="briefing-title">Wasteland Traders</h2>
      <p>In the aftermath of a nuclear war, twelve settlements fight for scarce supplies. The <strong className="briefing-north">Northern Union</strong> and the <strong className="briefing-south">Southern Alliance</strong> are at war. The Union promises order through central supply and discipline. The Alliance defends local autonomy and mutual aid. Both demand sacrifices. You are an independent caravan trader.</p>
      {opening&&player&&<p className="opening-choice">You have {player.inv.medicine??0} units of medicine. {name(opening.clinic)} needs them to fight an outbreak, but {name(opening.market)} is also short on medicine. Sell for profit or help the clinic for less. The choice is yours.</p>}
      <h3>Stay alive</h3>
      <p>Barter to survive, reserve food and water for the road, and read your notebook and radio reports. Mark routes on the atlas; hire guards when needed.</p>
      <h3>Choose whom to help</h3>
      <p>Contracts may cost more than they pay. Supplies change local lives, and contracts strengthen one side while alienating the other. Hostile towns turn red and refuse entry.</p>
      <h3>Win or lose</h3>
      <p>Win by surviving until one faction controls all twelve towns, either as its trusted ally or as an independent trader. You lose if you go bankrupt, become stranded behind hostile gates, or end the war as the victor’s enemy.</p>
      <button type="button" className="new-game-btn" onClick={onBegin}>Begin journey</button>
    </GameDialog>
  );
}
