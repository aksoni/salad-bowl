import { motion } from 'motion/react';
import { useGameStore } from '../../store/gameStore';
import { Timer } from '../ui/Timer';
import { Bowl } from '../ui/Bowl';
import { saladStageForRound } from '../../lib/salad';
import { Card } from '../ui/Card';


interface GuesserViewProps {
  isMyTeam: boolean;
}

export function GuesserView({ isMyTeam }: GuesserViewProps) {
  const { gameState } = useGameStore();
  if (!gameState || !gameState.currentTurn) return null;

  const { isActive, isPaused, timeRemaining, clueGiverId } = gameState.currentTurn;
  const clueGiver = gameState.players.find((p) => p.id === clueGiverId);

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
        <Card className="text-center w-full">
          <p className="text-lg font-bold text-soil">
            <span className="text-eggplant">{clueGiver?.name}</span> is up next!
          </p>
          <p className="text-sm text-soil-light mt-1">
            {isMyTeam ? 'Get ready to guess!' : 'Sit back and watch...'}
          </p>
          {/* A turn that hasn't started with less than the full time carried over from last round */}
          {timeRemaining < gameState.settings.turnDuration && (
            <p className="text-sm font-bold text-leaf-dark mt-1">
              Carrying on from last round with {timeRemaining} seconds left
            </p>
          )}
        </Card>
      </div>
    );
  }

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

      {/* Status */}
      <motion.div
        className="w-full"
        animate={isMyTeam ? { scale: [1, 1.02, 1] } : {}}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <Card
          variant="elevated"
          className={`text-center !py-8 ${
            isMyTeam ? '!border-leaf' : '!border-parchment'
          }`}
        >
          {isMyTeam ? (
            <>
              <p className="text-2xl font-black text-leaf-dark">
                Guess the word!
              </p>
              <p className="text-soil-light font-semibold mt-1">
                {clueGiver?.name} is giving clues
              </p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold text-soil-light">
                Other team's turn
              </p>
              <p className="text-sm text-soil-light mt-1">
                {clueGiver?.name} is giving clues to{' '}
                {gameState.teams[gameState.currentTurn!.teamIndex]}
              </p>
            </>
          )}
        </Card>
      </motion.div>

      {/* Bowl centered in remaining space */}
      <div className="flex-1 flex items-center justify-center">
        <Bowl wordCount={gameState.bowlCount} totalWords={gameState.players.length * gameState.settings.wordsPerPlayer} stage={saladStageForRound(gameState.currentRound)} />
      </div>
    </div>
  );
}
