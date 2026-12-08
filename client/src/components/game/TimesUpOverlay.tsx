import { motion } from 'motion/react';

// Shown and hidden by ActiveRound, which removes it after a short timeout
export function TimesUpOverlay() {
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
        <p className="font-display text-6xl font-bold text-white drop-shadow-lg">
          Time's Up!
        </p>
        <p className="text-2xl mt-2">⏰</p>
      </motion.div>
    </motion.div>
  );
}
