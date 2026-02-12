import { useMemo } from 'react';

interface AvatarProps {
  seed: string;
  size?: number;
}

// Simple deterministic avatar generator using the seed to pick colors and a veggie emoji
const VEGGIE_EMOJIS = ['🥬', '🥕', '🍅', '🥑', '🌽', '🫑', '🥒', '🍆', '🧅', '🥦', '🌶️', '🍠'];
const BG_COLORS = [
  '#e8d8b8', '#d4c4a0', '#c9b896', '#dcc9a3',
  '#bfa882', '#e0ceaa', '#d1bf98', '#c4b28c',
];

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

export function Avatar({ seed, size = 32 }: AvatarProps) {
  const { emoji, bgColor } = useMemo(() => {
    const hash = hashCode(seed);
    return {
      emoji: VEGGIE_EMOJIS[hash % VEGGIE_EMOJIS.length],
      bgColor: BG_COLORS[(hash >> 4) % BG_COLORS.length],
    };
  }, [seed]);

  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 select-none"
      style={{
        width: size,
        height: size,
        backgroundColor: bgColor,
        fontSize: size * 0.55,
      }}
    >
      {emoji}
    </div>
  );
}
