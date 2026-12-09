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

// During a turn the table takes the colour of the team whose turn it is: Avocado, Tomato
const TEAM_TABLE = ['#486227', '#913421'];
// The wood (body in index.css; theme-color in index.html)
const WOOD = '#6b4226';
// The wood's brown at zero opacity, so fading the team colour in and out doesn't pass through grey
const NO_TINT = 'rgba(107, 66, 38, 0)';
// The leaves (public/img/leaves.svg) show up more on the brighter red, so they're toned down there
const LEAF_OPACITY = [1, 0.7];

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
    // Safari on iOS 26 colours its status bar and tab bar from the body's background colour (and
    // ignores theme-color). The body's wood gradient covers that colour, so the page is unchanged
    const color = (turnTeam !== null && TEAM_TABLE[turnTeam]) || WOOD;
    document.body.style.backgroundColor = color;
    // Older iOS Safari and Android Chrome take the bar colour from theme-color instead
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [turnTeam]);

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
      {/* Team colour over the wooden table, solid so it matches Safari's bars exactly, with faint
          leaves for texture in place of the wood grain. Behind everything else */}
      <motion.div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        initial={false}
        animate={{ backgroundColor: (turnTeam !== null && TEAM_TABLE[turnTeam]) || NO_TINT }}
        transition={{ duration: 0.6 }}
      />
      <motion.div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none bg-[url(/img/leaves.svg)] bg-size-[300px]"
        initial={false}
        animate={{ opacity: turnTeam !== null ? (LEAF_OPACITY[turnTeam] ?? 1) : 0 }}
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
