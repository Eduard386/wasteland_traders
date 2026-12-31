import { survivalFailure } from '../lib/survival';
import GameDialog from './GameDialog';
import LegacySummary from './LegacySummary';
import type { Player, World } from '../lib/types';

export default function BankruptcyDialog({ onNewGame, world, player }: { onNewGame: () => void; world?: World; player?: Player }) {
  // Bankruptcy is terminal. Neither Escape nor a backdrop click can resume
  // play; the only action starts a fresh game.
  const cause = player && survivalFailure(player);
  return (
    <GameDialog titleId="bankruptcy-title" className="bankruptcy-dialog">
      <h2 id="bankruptcy-title">{cause==='thirst'?'You ran out of supplies.':cause==='hunger'?'You died of hunger.':'You are bankrupt!'}</h2>
      <p>{cause==='thirst'?'You died from hunger and thirst.':cause==='hunger'?'You went too long without food.':'You can no longer obtain the supplies you need to keep going.'}</p>
      {world&&player&&<LegacySummary world={world} player={player} />}
      <button type="button" className="new-game-btn" onClick={onNewGame}>New Game</button>
    </GameDialog>
  );
}
