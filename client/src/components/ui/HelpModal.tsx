import { useEffect, useCallback, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useGameStore } from '../../store/gameStore';
import { DEFAULT_ROUNDS, ROUND_NAMES } from '../../lib/rounds';
import type { RoundType } from '@shared/types';

const ROUND_HELP: Record<RoundType, { emoji: string; text: ReactNode }> = {
  describe: {
    emoji: '🗣️',
    text: "Use any words you like to describe what's on the slip, but don't say it!",
  },
  'one-word': {
    emoji: '☝️',
    text: (
      <>
        Give exactly <strong>one word</strong> as a clue. Choose wisely!
      </>
    ),
  },
  charades: {
    emoji: '🎭',
    text: "No talking! Use gestures and body language to act out what's on the slip.",
  },
};

export function HelpModal() {
  const { showHelp, setShowHelp, gameState } = useGameStore();
  // In a room, the rounds as the host set them up; otherwise the usual order
  const rounds = gameState?.settings.rounds ?? DEFAULT_ROUNDS;
  const roundCount = rounds.length === 1 ? '1 round' : `${rounds.length} rounds`;

  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowHelp(false);
    },
    [setShowHelp]
  );

  useEffect(() => {
    if (showHelp) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [showHelp, handleEscape]);

  if (!showHelp) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40"
      onClick={() => setShowHelp(false)}
      role="dialog"
      aria-modal="true"
      aria-label="How to Play"
    >
      <motion.div
        initial={{ y: 100 }}
        animate={{ y: 0 }}
        exit={{ y: 100 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-cream rounded-t-lg sm:rounded-lg w-full sm:max-w-md max-h-[85vh] overflow-y-auto p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-3xl font-bold text-soil">How to Play</h2>
          <button
            onClick={() => setShowHelp(false)}
            className="w-8 h-8 rounded-full bg-parchment flex items-center justify-center font-bold text-soil cursor-pointer hover:bg-cream-dark transition-colors"
            aria-label="Close help"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-5 text-soil">
          <section>
            <h3 className="font-black text-leaf-dark text-lg mb-1">The Game</h3>
            <p className="text-sm leading-relaxed">
              Salad Bowl is a team guessing game. Everyone writes words, names or phrases on
              slips for the bowl, then teams take turns getting each other to guess them across{' '}
              {roundCount}.
            </p>
          </section>

          <section>
            <h3 className="font-black text-leaf-dark text-lg mb-1">Setup</h3>
            <ul className="text-sm leading-relaxed list-disc pl-4 space-y-1">
              <li>Create or join a room with a 4-letter code</li>
              <li>Players are split into 2 teams</li>
              <li>Each player fills in a few slips: a word, name or phrase of up to 5 words</li>
              <li>If the host picks a starting letter, every slip starts with it</li>
              <li>All the slips go into the bowl</li>
            </ul>
          </section>

          <section>
            <h3 className="font-black text-eggplant text-lg mb-2">
              The {rounds.length === 1 ? 'Round' : `${rounds.length} Rounds`}
            </h3>
            <div className="space-y-3">
              {rounds.map((round, i) => (
                <div
                  key={round}
                  className="bg-cream/80 rounded-lg p-3 border-[3px] border-parchment"
                >
                  <p className="font-black text-carrot">
                    Round {i + 1}: {ROUND_NAMES[round]} {ROUND_HELP[round].emoji}
                  </p>
                  <p className="text-sm text-soil-light mt-1">{ROUND_HELP[round].text}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-soil-light mt-2">
              The host can change the order, or leave a round out, before the game starts.
            </p>
          </section>

          <section>
            <h3 className="font-black text-leaf-dark text-lg mb-1">Key Rules</h3>
            <ul className="text-sm leading-relaxed list-disc pl-4 space-y-1">
              <li>The <strong>same slips</strong> are used in every round (re-shuffled)</li>
              <li>Teams alternate turns — one player gives clues, teammates guess</li>
              <li>Each turn has a timer (default 60 seconds)</li>
              <li>Correct guesses earn <strong>+1 point</strong></li>
              <li>Skipping costs <strong>-1 point</strong>, and you can't come back to that slip: it goes back in the bowl for the next player</li>
              <li>When the bowl is empty, the round ends and the slips go back in</li>
              <li>Whoever empties the bowl starts the next round with the time they had left</li>
              <li>Switching apps is fine: you keep your place. If it's your turn and you're gone for 30 seconds, the turn moves on</li>
              <li>Team with the most total points after all rounds wins!</li>
            </ul>
          </section>
        </div>
      </motion.div>
    </motion.div>
  );
}
