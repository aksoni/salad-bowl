import { motion } from 'motion/react';

interface BowlProps {
  wordCount: number;
  animate?: boolean;
}

export function Bowl({ wordCount, animate = false }: BowlProps) {
  return (
    <motion.div
      className="relative flex flex-col items-center"
      animate={animate ? { rotate: [0, -2, 2, -1, 0] } : {}}
      transition={{ duration: 0.5 }}
    >
      {/* Bowl SVG */}
      <svg
        viewBox="0 0 200 140"
        className="w-48 h-36 drop-shadow-lg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Bowl body */}
        <ellipse cx="100" cy="50" rx="95" ry="18" fill="#8BC34A" />
        <path
          d="M5 50 C5 50, 20 130, 100 130 C180 130, 195 50, 195 50"
          fill="#8BC34A"
        />
        <path
          d="M5 50 C5 50, 20 130, 100 130 C180 130, 195 50, 195 50"
          fill="url(#bowlGradient)"
        />
        {/* Bowl rim highlight */}
        <ellipse cx="100" cy="50" rx="85" ry="12" fill="#AED581" />
        {/* Inner shadow */}
        <ellipse cx="100" cy="55" rx="80" ry="10" fill="#558B2F" opacity="0.3" />

        {/* Word slips inside bowl */}
        {Array.from({ length: Math.min(wordCount, 8) }).map((_, i) => (
          <rect
            key={i}
            x={45 + (i % 3) * 25 + Math.sin(i) * 10}
            y={42 + (i % 2) * 5}
            width="30"
            height="10"
            rx="2"
            fill="#FFF8E1"
            transform={`rotate(${-20 + i * 12}, ${60 + (i % 3) * 25}, 47)`}
            opacity={0.9}
          />
        ))}

        <defs>
          <linearGradient id="bowlGradient" x1="100" y1="50" x2="100" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#8BC34A" />
            <stop offset="1" stopColor="#558B2F" />
          </linearGradient>
        </defs>
      </svg>

      {/* Word count badge */}
      <div className="absolute -top-2 -right-2 bg-carrot text-white text-sm font-black w-8 h-8 rounded-full flex items-center justify-center shadow-md">
        {wordCount}
      </div>
    </motion.div>
  );
}
