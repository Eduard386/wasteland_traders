import GameDialog from './GameDialog';
import LegacySummary from './LegacySummary';
import type { Player, World } from '../lib/types';

export default function BankruptcyDialog({ onNewGame, world, player }: { onNewGame: () => void; world?: World; player?: Player }) {
  // Bankruptcy is terminal. Neither Escape nor a backdrop click can resume
  // play; the only action starts a fresh game.
  return (
    <GameDialog titleId="bankruptcy-title" className="bankruptcy-dialog">
      <h2 id="bankruptcy-title">You are bankrupt!</h2>
      <p>You can no longer obtain the supplies you need to keep going.</p>
      {world&&player&&<LegacySummary world={world} player={player} />}
      <button type="button" className="new-game-btn" onClick={onNewGame}>New Game</button>
    </GameDialog>
  );
}
