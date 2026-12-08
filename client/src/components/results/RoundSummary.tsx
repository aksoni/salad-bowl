import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Bowl } from '../ui/Bowl';
import { WaitingForHost } from '../ui/WaitingForHost';
import { saladStageForRound } from '../../lib/salad';
import type { RoundType } from '@shared/types';

const ROUND_LABELS: Record<RoundType, string> = {
  describe: 'Describe It',
  charades: 'Act It Out',
  'one-word': 'One Word',
};

export function RoundSummary() {
  const { gameState, myId } = useGameStore();
  const playedSound = useRef(false);

  useEffect(() => {
    if (!playedSound.current) {
      sounds.roundEnd();
      playedSound.current = true;
    }
  }, []);

  if (!gameState) return null;

  const isHost = gameState.players.find((p) => p.id === myId)?.isHost;
  const justFinishedRound = gameState.settings.rounds[gameState.currentRound];
  const hasNextRound = gameState.currentRound + 1 < gameState.settings.rounds.length;
  const nextRound = hasNextRound
    ? gameState.settings.rounds[gameState.currentRound + 1]
    : null;
  const totalWords = gameState.players.length * gameState.settings.wordsPerPlayer;
  // Whoever emptied the bowl starts the next round with the time they had left (server: Room
  // carryTurnIntoNewRound), as long as they're still here
  const lastTurn = gameState.currentTurn;
  const lastGiver = gameState.players.find((p) => p.id === lastTurn?.clueGiverId);
  const carryingOn =
    hasNextRound && lastTurn && lastTurn.timeRemaining > 0 && lastGiver?.connected
      ? { name: lastGiver.name, seconds: lastTurn.timeRemaining }
      : null;

  const handleNextRound = () => {
    socket.emit('round:next');
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 gap-6 max-w-lg mx-auto w-full">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.4 }}
        className="text-center"
      >
        <h1 className="font-display text-4xl font-bold text-cream">Round Complete!</h1>
        <p className="text-lg font-bold text-parchment">
          {ROUND_LABELS[justFinishedRound]}
        </p>
      </motion.div>

      {/* Scores */}
      <Card variant="elevated" className="w-full">
        <div className="flex justify-around items-center">
          <motion.div
            initial={{ x: -30, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="text-center"
          >
            <p className="font-bold text-avocado-dark">{gameState.teams[0]}</p>
            <p className="text-5xl font-black text-avocado-dark mt-1">
              {gameState.scores[0]}
            </p>
          </motion.div>

          <div className="text-2xl font-black text-soil-light">vs</div>

          <motion.div
            initial={{ x: 30, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="text-center"
          >
            <p className="font-bold text-tomato-dark">{gameState.teams[1]}</p>
            <p className="text-5xl font-black text-tomato-dark mt-1">
              {gameState.scores[1]}
            </p>
          </motion.div>
        </div>
      </Card>

      {/* Next round info */}
      {hasNextRound && nextRound && (
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="w-full"
        >
        <Card className="w-full text-center">
          {/* The words go back in, prepared for the next round */}
          <div className="mb-2">
            <Bowl
              wordCount={totalWords}
              totalWords={totalWords}
              stage={saladStageForRound(gameState.currentRound + 1)}
              dropInAfter={0.8}
            />
          </div>
          <p className="text-sm font-bold text-soil-light">Up Next</p>
          <p className="text-xl font-black text-eggplant">
            {ROUND_LABELS[nextRound]}
          </p>
          <p className="text-sm text-soil-light mt-1">
            All {gameState.bowlCount || 'the'} words go back in the bowl!
          </p>
          {carryingOn && (
            <p className="text-sm font-bold text-leaf-dark mt-2">
              {carryingOn.name} keeps going with {carryingOn.seconds} seconds left
            </p>
          )}
        </Card>
        </motion.div>
      )}

      {isHost && (
        <Button size="lg" className="w-full" onClick={handleNextRound}>
          {hasNextRound ? 'Start Next Round' : 'See Results'}
        </Button>
      )}

      {!isHost && <WaitingForHost />}
    </div>
  );
}
