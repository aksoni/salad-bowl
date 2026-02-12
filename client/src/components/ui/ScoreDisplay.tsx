import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';

interface ScoreDisplayProps {
  compact?: boolean;
}

export function ScoreDisplay({ compact = false }: ScoreDisplayProps) {
  const { gameState, myId } = useGameStore();
  if (!gameState) return null;

  const isHost = gameState.players.find((p) => p.id === myId)?.isHost;
  const canAdjust = isHost && gameState.phase === 'playing';

  const handleAdjust = (teamIndex: number, delta: number) => {
    socket.emit('score:adjust', { teamIndex, delta });
  };

  if (compact) {
    return (
      <div className="flex gap-4 text-center items-end" aria-live="polite">
        <div>
          <p className="text-xs font-bold text-avocado-light">{gameState.teams[0]}</p>
          <p className="text-2xl font-black text-avocado-light">{gameState.scores[0]}</p>
        </div>
        <div className="text-parchment font-bold">vs</div>
        <div>
          <p className="text-xs font-bold text-tomato-light">{gameState.teams[1]}</p>
          <p className="text-2xl font-black text-tomato-light">{gameState.scores[1]}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-6 text-center items-end" aria-live="polite">
      <div>
        <p className="text-xs font-bold text-avocado-light">{gameState.teams[0]}</p>
        <p className="text-2xl font-black text-avocado-light">{gameState.scores[0]}</p>
        {canAdjust && (
          <div className="flex gap-1 justify-center mt-1">
            <button
              onClick={() => handleAdjust(0, -1)}
              className="w-6 h-6 rounded-full bg-parchment text-xs font-bold text-soil hover:bg-cream-dark cursor-pointer"
              aria-label={`Decrease ${gameState.teams[0]} score`}
            >
              -
            </button>
            <button
              onClick={() => handleAdjust(0, 1)}
              className="w-6 h-6 rounded-full bg-parchment text-xs font-bold text-soil hover:bg-cream-dark cursor-pointer"
              aria-label={`Increase ${gameState.teams[0]} score`}
            >
              +
            </button>
          </div>
        )}
      </div>
      <div className="text-parchment font-bold">vs</div>
      <div>
        <p className="text-xs font-bold text-tomato-light">{gameState.teams[1]}</p>
        <p className="text-2xl font-black text-tomato-light">{gameState.scores[1]}</p>
        {canAdjust && (
          <div className="flex gap-1 justify-center mt-1">
            <button
              onClick={() => handleAdjust(1, -1)}
              className="w-6 h-6 rounded-full bg-parchment text-xs font-bold text-soil hover:bg-cream-dark cursor-pointer"
              aria-label={`Decrease ${gameState.teams[1]} score`}
            >
              -
            </button>
            <button
              onClick={() => handleAdjust(1, 1)}
              className="w-6 h-6 rounded-full bg-parchment text-xs font-bold text-soil hover:bg-cream-dark cursor-pointer"
              aria-label={`Increase ${gameState.teams[1]} score`}
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
