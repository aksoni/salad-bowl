import { useGameStore } from '../../store/gameStore';
import { ClueGiverView } from './ClueGiverView';
import { GuesserView } from './GuesserView';
import type { RoundType } from '@shared/types';

const ROUND_LABELS: Record<RoundType, { name: string; description: string; emoji: string }> = {
  describe: {
    name: 'Describe It',
    description: 'Use words to describe — no saying the word!',
    emoji: '🗣️',
  },
  charades: {
    name: 'Act It Out',
    description: 'No talking! Use gestures and actions.',
    emoji: '🎭',
  },
  'one-word': {
    name: 'One Word',
    description: 'Give exactly ONE word as a clue!',
    emoji: '☝️',
  },
};

export function ActiveRound() {
  const { gameState, myId } = useGameStore();
  if (!gameState || !gameState.currentTurn) return null;

  const currentRoundType = gameState.settings.rounds[gameState.currentRound];
  const roundInfo = ROUND_LABELS[currentRoundType];
  const isClueGiver = gameState.currentTurn.clueGiverId === myId;
  const isMyTeam = gameState.players.find((p) => p.id === myId)?.teamIndex === gameState.currentTurn.teamIndex;

  return (
    <div className="flex-1 flex flex-col items-center px-4 py-6 gap-4 max-w-lg mx-auto w-full">
      {/* Round header */}
      <div className="text-center">
        <div className="text-3xl mb-1">{roundInfo.emoji}</div>
        <h2 className="text-xl font-black text-soil">
          Round {gameState.currentRound + 1}: {roundInfo.name}
        </h2>
        <p className="text-sm font-semibold text-soil-light">
          {roundInfo.description}
        </p>
      </div>

      {/* Main game area */}
      {isClueGiver ? (
        <ClueGiverView />
      ) : (
        <GuesserView isMyTeam={isMyTeam} />
      )}
    </div>
  );
}
