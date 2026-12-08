import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { Button } from '../ui/Button';
import { Timer } from '../ui/Timer';
import { Bowl } from '../ui/Bowl';
import { saladStageForRound } from '../../lib/salad';
import { Card } from '../ui/Card';


export function ClueGiverView() {
  const { gameState, currentWord } = useGameStore();
  // State, not a ref: the word card leaving the screen must re-render with the new exit direction
  const [lastAction, setLastAction] = useState<'correct' | 'skip' | null>(null);

  if (!gameState || !gameState.currentTurn) return null;

  const { isActive, isPaused, timeRemaining } = gameState.currentTurn;

  const handleStart = () => {
    socket.emit('turn:start');
  };

  const handleCorrect = () => {
    setLastAction('correct');
    // The bowl count includes this word, so 1 means it's the round's last. That ends the round,
    // and the round summary's fanfare (which opens with the same notes) plays right away;
    // skip the chime so the two don't sound on top of each other
    if (gameState.bowlCount > 1) sounds.correct();
    socket.emit('turn:correct');
  };

  const handleSkip = () => {
    setLastAction('skip');
    sounds.skip();
    socket.emit('turn:skip');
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
        <Bowl wordCount={gameState.bowlCount} totalWords={gameState.players.length * gameState.settings.wordsPerPlayer} stage={saladStageForRound(gameState.currentRound)} />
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

  const action = lastAction;

  return (
    <div className="flex-1 flex flex-col items-center gap-4 w-full">
      {/* Scores flanking timer */}
      <div className="w-full flex items-center justify-between">
        <div className="flex-1 relative w-24 h-24 mx-auto">
          <img src="/img/avocado.svg" alt="" className="absolute inset-0 w-full h-full opacity-60 object-contain translate-x-1 pt-1" />
          <motion.p
            key={`a${gameState.scores[0]}`}
            initial={{ scale: 1.4 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 12 }}
            className="absolute inset-0 flex items-center justify-center text-4xl font-black text-white pt-5"
          >{gameState.scores[0]}</motion.p>
        </div>
        <Timer
          timeRemaining={timeRemaining}
          totalTime={gameState.settings.turnDuration}
        />
        <div className="flex-1 relative w-24 h-24 mx-auto">
          <img src="/img/tomato.svg" alt="" className="absolute inset-0 w-full h-full opacity-60" />
          <motion.p
            key={`t${gameState.scores[1]}`}
            initial={{ scale: 1.4 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 12 }}
            className="absolute inset-0 flex items-center justify-center text-4xl font-black text-white pt-4"
          >{gameState.scores[1]}</motion.p>
        </div>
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
      <div className="grid grid-cols-2 gap-3 w-full">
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

      {/* Bowl centered in remaining space */}
      <div className="flex-1 flex items-center justify-center">
        <Bowl wordCount={gameState.bowlCount} totalWords={gameState.players.length * gameState.settings.wordsPerPlayer} stage={saladStageForRound(gameState.currentRound)} />
      </div>
    </div>
  );
}
