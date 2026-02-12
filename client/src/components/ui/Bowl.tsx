import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface BowlProps {
  wordCount: number;
  totalWords?: number;
}

export function Bowl({ wordCount, totalWords }: BowlProps) {
  const prevCount = useRef(wordCount);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (wordCount < prevCount.current) {
      setShaking(true);
      const timer = setTimeout(() => setShaking(false), 500);
      prevCount.current = wordCount;
      return () => clearTimeout(timer);
    }
    prevCount.current = wordCount;
  }, [wordCount]);

  // Scale visible slips proportionally across 0-8 range
  const maxSlips = 8;
  const total = totalWords ?? wordCount;
  const slipCount = total > 0
    ? Math.round((wordCount / total) * maxSlips)
    : 0;

  return (
    <motion.div
      className="relative flex flex-col items-center"
      animate={shaking ? { rotate: [0, -3, 3, -1.5, 0] } : { rotate: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* Bowl SVG */}
      <svg
        viewBox="0 0 200 140"
        className="w-48 h-36 drop-shadow-lg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Bowl body */}
        <ellipse cx="100" cy="50" rx="95" ry="18" fill="#8b6914" />
        <path
          d="M5 50 C5 50, 20 130, 100 130 C180 130, 195 50, 195 50"
          fill="#8b6914"
        />
        <path
          d="M5 50 C5 50, 20 130, 100 130 C180 130, 195 50, 195 50"
          fill="url(#bowlGradient)"
        />
        {/* Bowl rim highlight */}
        <ellipse cx="100" cy="50" rx="85" ry="12" fill="#c49a30" />
        {/* Inner shadow */}
        <ellipse cx="100" cy="55" rx="80" ry="10" fill="#4a3508" opacity="0.3" />

        {/* Word slips inside bowl — animate out individually */}
        <AnimatePresence>
          {Array.from({ length: slipCount }).map((_, i) => (
            <motion.rect
              key={i}
              x={45 + (i % 3) * 25 + Math.sin(i) * 10}
              y={42 + (i % 2) * 5}
              width="30"
              height="10"
              rx="2"
              fill="#fffaf1"
              transform={`rotate(${-20 + i * 12}, ${60 + (i % 3) * 25}, 47)`}
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0.9 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
            />
          ))}
        </AnimatePresence>

        <defs>
          <linearGradient id="bowlGradient" x1="100" y1="50" x2="100" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#a07820" />
            <stop offset="1" stopColor="#6b4e10" />
          </linearGradient>
        </defs>
      </svg>

      {/* Word count badge */}
      <motion.div
        key={wordCount}
        initial={{ scale: 1.3 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 15 }}
        className="absolute -top-2 -right-2 bg-gold text-soil text-sm font-black w-8 h-8 rounded-full flex items-center justify-center shadow-md"
      >
        {wordCount}
      </motion.div>
    </motion.div>
  );
}
