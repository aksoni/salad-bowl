import { motion, AnimatePresence } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Timer } from '../ui/Timer';
import { Bowl } from '../ui/Bowl';
import { Card } from '../ui/Card';

export function ClueGiverView() {
  const { gameState, currentWord } = useGameStore();
  if (!gameState || !gameState.currentTurn) return null;

  const { isActive, timeRemaining } = gameState.currentTurn;

  const handleStart = () => {
    socket.emit('turn:start', undefined as never);
  };

  const handleCorrect = () => {
    socket.emit('turn:correct', undefined as never);
  };

  const handleSkip = () => {
    socket.emit('turn:skip', undefined as never);
  };

  if (!isActive) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        <Bowl wordCount={gameState.bowlCount} />
        <Card variant="elevated" className="text-center w-full">
          <p className="text-lg font-bold text-eggplant mb-1">You're the Clue Giver!</p>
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
          initial={{ scale: 0.8, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.8, opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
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
          className="w-full"
          onClick={handleSkip}
          disabled={gameState.bowlCount <= 1}
        >
          Skip
        </Button>
        <Button size="lg" className="w-full !text-xl" onClick={handleCorrect}>
          Got it!
        </Button>
      </div>

      {/* Score */}
      <div className="flex gap-6 text-center">
        <div>
          <p className="text-xs font-bold text-avocado-dark">{gameState.teams[0]}</p>
          <p className="text-2xl font-black text-avocado-dark">{gameState.scores[0]}</p>
        </div>
        <div className="text-soil-light font-bold self-end">vs</div>
        <div>
          <p className="text-xs font-bold text-tomato-dark">{gameState.teams[1]}</p>
          <p className="text-2xl font-black text-tomato-dark">{gameState.scores[1]}</p>
        </div>
      </div>
    </div>
  );
}
