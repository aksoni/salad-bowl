import { useSocket } from './hooks/useSocket';
import { useGameStore } from './store/gameStore';
import { Home } from './components/lobby/Home';
import { Lobby } from './components/lobby/Lobby';
import { TeamSetup } from './components/lobby/TeamSetup';
import { WordSubmission } from './components/game/WordSubmission';
import { ActiveRound } from './components/game/ActiveRound';
import { RoundSummary } from './components/results/RoundSummary';
import { GameOver } from './components/results/GameOver';
import { HelpModal } from './components/ui/HelpModal';
import { AnimatePresence, motion } from 'motion/react';

function App() {
  useSocket();
  const { gameState, error, setShowHelp } = useGameStore();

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
      {/* Help button — always visible */}
      <button
        onClick={() => setShowHelp(true)}
        className="fixed top-3 right-3 z-40 w-9 h-9 rounded-full bg-eggplant/90 text-white font-black text-sm flex items-center justify-center shadow-md hover:bg-eggplant transition-colors cursor-pointer"
        title="How to play"
      >
        ?
      </button>

      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            className="fixed top-4 left-4 right-14 z-50 bg-tomato text-white px-4 py-3 rounded-2xl font-bold text-center shadow-lg max-w-md mx-auto"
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

      {/* Help modal */}
      <AnimatePresence>
        <HelpModal />
      </AnimatePresence>
    </>
  );
}

export default App;
