import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { sounds } from '../../lib/sounds';

interface TimerProps {
  timeRemaining: number;
  totalTime: number;
}

export function Timer({ timeRemaining, totalTime }: TimerProps) {
  const percentage = (timeRemaining / totalTime) * 100;
  const isLow = timeRemaining <= 10;
  const isCritical = timeRemaining <= 5;
  const prevTime = useRef(timeRemaining);

  useEffect(() => {
    // Only beep on actual tick-down, not on initial render
    if (timeRemaining < prevTime.current && isCritical && timeRemaining > 0) {
      sounds.timerBeep();
      try { navigator.vibrate?.(100); } catch { /* iOS graceful degradation */ }
    }
    prevTime.current = timeRemaining;
  }, [timeRemaining, isCritical]);

  return (
    <div className="flex flex-col items-center gap-2">
      <motion.div
        key={isCritical ? timeRemaining : 'stable'}
        initial={isCritical ? { scale: 1.3 } : false}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 15 }}
        className={`text-5xl font-black tabular-nums ${
          isCritical
            ? 'text-tomato animate-pulse'
            : isLow
              ? 'text-carrot'
              : 'text-leaf-dark'
        }`}
        aria-live="assertive"
        aria-label={`${timeRemaining} seconds remaining`}
      >
        {timeRemaining}
      </motion.div>
      <div className="w-full h-3 bg-parchment rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${
            isCritical
              ? 'bg-tomato'
              : isLow
                ? 'bg-carrot'
                : 'bg-leaf'
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
