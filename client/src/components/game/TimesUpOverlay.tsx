import { motion } from 'motion/react';
import type { TurnEndReason } from '@shared/types';

const MESSAGES: Record<TurnEndReason, { title: string; detail?: string; emoji: string }> = {
  'time-up': { title: "Time's Up!", emoji: '⏰' },
  // Everything left was guessed except the slips skipped this turn
  'out-of-words': {
    title: 'Bowl Cleared!',
    detail: 'Skipped slips go back in for the next player',
    emoji: '🥗',
  },
};

// Shown and hidden by ActiveRound, which removes it after a short timeout
export function TimesUpOverlay({ reason }: { reason: TurnEndReason }) {
  const message = MESSAGES[reason];
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        initial={{ scale: 0.3, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        exit={{ scale: 0.3, opacity: 0 }}
        transition={{ type: 'spring', bounce: 0.5 }}
        className="text-center"
      >
        <p className="font-display text-5xl sm:text-6xl font-bold text-white drop-shadow-lg px-4">
          {message.title}
        </p>
        {message.detail && (
          <p className="text-lg font-bold text-cream mt-2 px-6">{message.detail}</p>
        )}
        <p className="text-2xl mt-2">{message.emoji}</p>
      </motion.div>
    </motion.div>
  );
}
