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


// A light outline keeps the two buttons standing out on either team's colour
const ACTION_BUTTON = 'min-h-[76px] ring-[3px] ring-cream/55';

// Each slip sits at its own slight angle, like a scrap of paper pulled from the bowl
function tiltFor(word: string): number {
  let hash = 0;
  for (let i = 0; i < word.length; i++) hash = (hash * 31 + word.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 9) - 4) * 0.5; // -2 to 2 degrees
}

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
    // The bowl count includes this word, so 1 means it's the last one left. That ends the round
    // (fanfare) or, if words were skipped this turn, the turn ("Bowl Cleared!" sound); either
    // plays right away, so skip the chime so the two don't sound on top of each other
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
            {gameState.bowlCount} {gameState.bowlCount === 1 ? 'slip' : 'slips'} in the bowl
          </p>
          {timeRemaining < gameState.settings.turnDuration && (
            <p className="text-sm font-bold text-leaf-dark mt-1">
              You emptied the bowl, so you keep going with {timeRemaining} seconds left
            </p>
          )}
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
          {/* The word on a paper slip; the shadow is on the wrapper because the torn edges are a mask */}
          <div className="drop-shadow-[0_6px_6px_rgba(0,0,0,0.35)]">
            <div className="paper-slip px-6 py-11 text-center" style={{ rotate: `${tiltFor(currentWord ?? '')}deg` }}>
              <p className="font-display text-3xl md:text-4xl font-semibold text-eggplant-dark break-words">
                {currentWord ?? '...'}
              </p>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Bowl in the space between; left out on short screens so the buttons stay in view */}
      <div className="flex-1 min-h-0 flex items-center justify-center [@media(max-height:630px)]:hidden">
        <div className="scale-[0.8]">
          <Bowl wordCount={gameState.bowlCount} totalWords={gameState.players.length * gameState.settings.wordsPerPlayer} stage={saladStageForRound(gameState.currentRound)} />
        </div>
      </div>

      {/* Action buttons, at the bottom where a thumb reaches them; "Got it!" is the big one.
          The light edge and drop shadow keep them standing out on either team's colour */}
      <div className="flex gap-3 w-full mt-auto">
        <Button
          variant="danger"
          className={`flex-1 flex flex-col items-center justify-center leading-tight ${ACTION_BUTTON}`}
          onClick={handleSkip}
          disabled={gameState.bowlCount <= 1}
        >
          <span className="text-lg">Skip</span>
          <span className="text-xs font-semibold opacity-80">−1 point</span>
        </Button>
        <Button className={`flex-[2] font-display !text-2xl ${ACTION_BUTTON}`} onClick={handleCorrect}>
          Got it!
        </Button>
      </div>
    </div>
  );
}
