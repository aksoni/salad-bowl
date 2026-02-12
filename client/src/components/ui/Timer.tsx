import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { sounds } from '../../lib/sounds';

interface TimerProps {
  timeRemaining: number;
  totalTime: number;
}

const SIZE = 120;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function Timer({ timeRemaining, totalTime }: TimerProps) {
  const fraction = timeRemaining / totalTime;
  const offset = CIRCUMFERENCE * (1 - fraction);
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

  const strokeColor = isCritical
    ? 'var(--color-tomato)'
    : isLow
      ? 'var(--color-carrot)'
      : 'var(--color-leaf)';

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} className="block">
          {/* Background circle */}
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="var(--color-parchment)"
            strokeWidth={STROKE}
          />
          {/* Foreground arc */}
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke={strokeColor}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            className="transition-all duration-1000 ease-linear"
            style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
          />
        </svg>
        {/* Number centered inside */}
        <motion.div
          key={isCritical ? timeRemaining : 'stable'}
          initial={isCritical ? { scale: 1.3 } : false}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 15 }}
          className={`absolute inset-0 flex items-center justify-center text-3xl font-black tabular-nums ${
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
      </div>
    </div>
  );
}
