import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { WaitingForHost } from '../ui/WaitingForHost';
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

  const handleNextRound = () => {
    socket.emit('round:next', undefined as never);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 gap-6 max-w-lg mx-auto w-full">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.4 }}
        className="text-center"
      >
        <h1 className="text-3xl font-black text-soil">Round Complete!</h1>
        <p className="text-lg font-bold text-soil-light">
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
        <Card className="w-full text-center">
          <p className="text-sm font-bold text-soil-light">Up Next</p>
          <p className="text-xl font-black text-eggplant">
            {ROUND_LABELS[nextRound]}
          </p>
          <p className="text-sm text-soil-light mt-1">
            All {gameState.bowlCount || 'the'} words go back in the bowl!
          </p>
        </Card>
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
