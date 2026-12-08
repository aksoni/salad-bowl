import { useEffect, useRef } from 'react';
import { useSocket } from './hooks/useSocket';
import { useWakeLock } from './hooks/useWakeLock';
import { useGameStore } from './store/gameStore';
import { Home } from './components/lobby/Home';
import { Lobby } from './components/lobby/Lobby';
import { TeamSetup } from './components/lobby/TeamSetup';
import { WordSubmission } from './components/game/WordSubmission';
import { ActiveRound } from './components/game/ActiveRound';
import { RoundSummary } from './components/results/RoundSummary';
import { GameOver } from './components/results/GameOver';
import { HelpModal } from './components/ui/HelpModal';
import { TopBar } from './components/ui/TopBar';
import { AnimatePresence, motion } from 'motion/react';

// Translucent, so the wood grain still shows through. "none" is the wood's own brown at zero
// opacity, so fading in and out doesn't pass through a dark grey
const TABLE_TINT: Record<number | 'none', string> = {
  none: 'rgba(107, 66, 38, 0)',
  0: 'rgba(58, 110, 40, 0.72)', // Team Avocado
  1: 'rgba(168, 44, 30, 0.62)', // Team Tomato
};

function App() {
  useSocket();
  const { gameState, error } = useGameStore();
  const mainRef = useRef<HTMLDivElement>(null);
  const phase = gameState?.phase ?? 'home';
  // Keep phones awake from word entry until the game ends
  useWakeLock(phase === 'word-submission' || phase === 'playing' || phase === 'round-summary');
  // During play the whole table takes the colour of the team whose turn it is
  const turnTeam = phase === 'playing' ? (gameState?.currentTurn?.teamIndex ?? null) : null;

  useEffect(() => {
    // Auto-focus main container on phase change for screen readers
    mainRef.current?.focus();
  }, [phase]);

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
      {/* Team colour wash over the wooden table; sits behind everything else */}
      <motion.div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        initial={false}
        animate={{ backgroundColor: TABLE_TINT[turnTeam ?? 'none'] ?? TABLE_TINT.none }}
        transition={{ duration: 0.6 }}
      />

      <TopBar />

      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            role="alert"
            className="fixed top-4 left-4 right-14 z-50 bg-tomato text-cream px-4 py-3 rounded-lg font-bold text-center shadow-lg max-w-md mx-auto"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          ref={mainRef}
          tabIndex={-1}
          key={gameState?.phase ?? 'home'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex-1 flex flex-col outline-none"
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
