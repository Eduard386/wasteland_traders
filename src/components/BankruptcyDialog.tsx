import GameDialog from './GameDialog';

export default function BankruptcyDialog({ onNewGame }: { onNewGame: () => void }) {
  // Bankruptcy is terminal. Neither Escape nor a backdrop click can resume
  // play; the only action starts a fresh game.
  return (
    <GameDialog titleId="bankruptcy-title" className="bankruptcy-dialog">
      <h2 id="bankruptcy-title">You are bankrupt!</h2>
      <p>You can no longer obtain the supplies you need to keep going.</p>
      <button type="button" className="new-game-btn" onClick={onNewGame}>New Game</button>
    </GameDialog>
  );
}
