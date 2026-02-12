import { useSocket } from './hooks/useSocket';
import { useGameStore } from './store/gameStore';
import { Home } from './components/lobby/Home';
import { Lobby } from './components/lobby/Lobby';
import { TeamSetup } from './components/lobby/TeamSetup';
import { WordSubmission } from './components/game/WordSubmission';
import { ActiveRound } from './components/game/ActiveRound';
import { RoundSummary } from './components/results/RoundSummary';
import { GameOver } from './components/results/GameOver';
import { AnimatePresence, motion } from 'motion/react';

function App() {
  useSocket();
  const { gameState, error } = useGameStore();

  const renderPhase = () => {
    if (!gameState) return <Home />;

    switch (gameState.phase) {
      case 'lobby':
        return <Lobby />;
      case 'teams':
        return <TeamSetup />;
      case 'word-submission':
        return <WordSubmission />;
      case 'playing':
        return <ActiveRound />;
      case 'round-summary':
        return <RoundSummary />;
      case 'game-over':
        return <GameOver />;
      default:
        return <Home />;
    }
  };

  return (
    <>
      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            className="fixed top-4 left-4 right-4 z-50 bg-tomato text-white px-4 py-3 rounded-2xl font-bold text-center shadow-lg max-w-md mx-auto"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={gameState?.phase ?? 'home'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex-1 flex flex-col"
        >
          {renderPhase()}
        </motion.div>
      </AnimatePresence>
    </>
  );
}

export default App;
