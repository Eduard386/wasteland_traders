import GameDialog from './GameDialog';

export default function BriefingDialog({ onBegin }: { onBegin: () => void }) {
  return (
    <GameDialog titleId="briefing-title" className="briefing-dialog">
      <h2 id="briefing-title">Wasteland Traders</h2>
      <p>In the aftermath of a nuclear war, twelve settlements fight for scarce supplies. The <strong className="briefing-north">Northern Union</strong> and the <strong className="briefing-south">Southern Alliance</strong> are at war. You are an independent caravan trader.</p>
      <h3>Stay alive</h3>
      <p>Barter goods, keep food and water for the road, and use your notebook and radio reports to plan safe, profitable routes. Mark what you learn on the old atlas. Only the handwritten settlements and stronger printed roads are open to caravans. Hire guards when the risk is worth the cost.</p>
      <h3>Choose whom to help</h3>
      <p>Complete delivery requests to strengthen a faction and earn its trust. Breaking contracts or supplying its enemy with strategic goods can turn it against you. Hostile towns turn red on the atlas and refuse entry.</p>
      <h3>Win or lose</h3>
      <p>Win by surviving until one faction controls all twelve towns, either as its trusted ally or as an independent trader. You lose if you go bankrupt, become stranded behind hostile gates, or end the war as the victor’s enemy.</p>
      <button type="button" className="new-game-btn" onClick={onBegin}>Begin journey</button>
    </GameDialog>
  );
}
