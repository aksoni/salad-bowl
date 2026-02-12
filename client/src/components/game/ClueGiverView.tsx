import { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { Button } from '../ui/Button';
import { Timer } from '../ui/Timer';
import { Bowl } from '../ui/Bowl';
import { Card } from '../ui/Card';
import { ScoreDisplay } from '../ui/ScoreDisplay';

export function ClueGiverView() {
  const { gameState, currentWord } = useGameStore();
  const lastAction = useRef<'correct' | 'skip' | null>(null);

  if (!gameState || !gameState.currentTurn) return null;

  const { isActive, isPaused, timeRemaining } = gameState.currentTurn;

  const handleStart = () => {
    socket.emit('turn:start', undefined as never);
  };

  const handleCorrect = () => {
    lastAction.current = 'correct';
    sounds.correct();
    socket.emit('turn:correct', undefined as never);
  };

  const handleSkip = () => {
    lastAction.current = 'skip';
    sounds.skip();
    socket.emit('turn:skip', undefined as never);
  };

  if (isPaused) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        <Card variant="elevated" className="text-center w-full">
          <p className="text-lg font-bold text-carrot">Game Paused</p>
          <p className="text-sm text-soil-light mt-1">
            A player disconnected. Waiting for them to rejoin...
          </p>
        </Card>
      </div>
    );
  }

  if (!isActive) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        <Bowl wordCount={gameState.bowlCount} />
        <Card variant="elevated" className="text-center w-full">
          <p className="text-lg font-bold text-eggplant mb-1">
            You're the Clue Giver!
          </p>
          <p className="text-sm text-soil-light">
            {gameState.bowlCount} words in the bowl
          </p>
        </Card>
        <Button size="lg" className="w-full" onClick={handleStart}>
          Start My Turn!
        </Button>
      </div>
    );
  }

  const action = lastAction.current;

  return (
    <div className="flex-1 flex flex-col items-center gap-4 w-full">
      {/* Timer & Bowl count */}
      <div className="w-full flex items-start justify-between">
        <div className="flex items-center gap-2">
          <Bowl wordCount={gameState.bowlCount} />
        </div>
        <Timer
          timeRemaining={timeRemaining}
          totalTime={gameState.settings.turnDuration}
        />
      </div>

      {/* Current word */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentWord}
          initial={
            action === 'correct'
              ? { y: 40, opacity: 0, scale: 0.9 }
              : action === 'skip'
                ? { x: 60, opacity: 0, rotate: 2 }
                : { scale: 0.8, opacity: 0, y: 20 }
          }
          animate={{ y: 0, x: 0, opacity: 1, scale: 1, rotate: 0 }}
          exit={
            action === 'correct'
              ? { y: -80, opacity: 0, scale: 0.8 }
              : action === 'skip'
                ? { x: -80, opacity: 0, rotate: -3 }
                : { scale: 0.8, opacity: 0, y: -20 }
          }
          transition={{ duration: 0.25 }}
          className="w-full"
        >
          <Card variant="elevated" className="text-center !py-10">
            <p className="text-3xl md:text-4xl font-black text-eggplant-dark">
              {currentWord ?? '...'}
            </p>
          </Card>
        </motion.div>
      </AnimatePresence>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3 w-full mt-auto">
        <Button
          variant="danger"
          size="lg"
          className="w-full min-h-[56px]"
          onClick={handleSkip}
          disabled={gameState.bowlCount <= 1}
        >
          Skip (-1)
        </Button>
        <Button size="lg" className="w-full !text-xl min-h-[56px]" onClick={handleCorrect}>
          Got it!
        </Button>
      </div>

      <ScoreDisplay />
    </div>
  );
}
