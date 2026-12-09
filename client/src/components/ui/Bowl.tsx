import { useEffect, useId, useRef } from 'react';
import { motion, AnimatePresence, useAnimate } from 'motion/react';
import type { SaladStage } from '../../lib/salad';

interface BowlProps {
  wordCount: number;
  totalWords?: number;
  // What the words look like; see lib/salad.ts. Defaults to paper slips.
  stage?: SaladStage;
  // New words arrive as paper slips and turn into vegetables as they land (Fill the Bowl)
  fromSlips?: boolean;
  // Seconds to wait before the pieces fall in one by one (words going back in the bowl).
  // Leave out to show the bowl already filled.
  dropInAfter?: number;
  showCount?: boolean;
  // Whether the dressing is on (tossed only); it pours when this turns on
  dressing?: boolean;
  // New pieces pop up where they sit instead of dropping in (they arrive some other way)
  popIn?: boolean;
  // A bed of spinach lining the bowl, under the salad (tossed only)
  spinach?: boolean;
}

export type Ingredient = 'lettuce' | 'tomato' | 'cucumber' | 'carrot' | 'onion';

// Where pieces sit, filled bottom layer first so the salad heaps up as words go in
const SLOTS: Array<{ x: number; y: number; r: number; kind: Ingredient }> = [
  // bottom layer, inside the bowl
  { x: 42, y: 53, r: -15, kind: 'lettuce' },
  { x: 70, y: 55, r: 10, kind: 'tomato' },
  { x: 100, y: 56, r: -5, kind: 'lettuce' },
  { x: 130, y: 55, r: 20, kind: 'cucumber' },
  { x: 158, y: 53, r: -10, kind: 'lettuce' },
  // second layer
  { x: 52, y: 45, r: 25, kind: 'carrot' },
  { x: 78, y: 46, r: -20, kind: 'lettuce' },
  { x: 104, y: 47, r: 5, kind: 'onion' },
  { x: 130, y: 46, r: -25, kind: 'tomato' },
  { x: 152, y: 44, r: 15, kind: 'carrot' },
  // third layer, heaping above the rim
  { x: 66, y: 37, r: -8, kind: 'onion' },
  { x: 92, y: 38, r: 18, kind: 'tomato' },
  { x: 118, y: 37, r: -18, kind: 'carrot' },
  { x: 140, y: 36, r: 10, kind: 'cucumber' },
  // top
  { x: 88, y: 29, r: 12, kind: 'lettuce' },
  { x: 113, y: 28, r: -10, kind: 'tomato' },
];

export function Bowl({
  wordCount,
  totalWords,
  stage = 'slips',
  fromSlips = false,
  dropInAfter,
  showCount = true,
  dressing = true,
  popIn = false,
  spinach = false,
}: BowlProps) {
  const prevCount = useRef(wordCount);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const clipId = `bowl-opening-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // Give the bowl a little shake whenever a word is taken out
  useEffect(() => {
    if (wordCount < prevCount.current && scope.current) {
      animate(scope.current, { rotate: [0, -3, 3, -1.5, 0] }, { duration: 0.4 });
    }
    prevCount.current = wordCount;
  }, [wordCount, animate, scope]);

  const total = totalWords ?? wordCount;

  // Scale visible slips proportionally across 0-8 range
  const maxSlips = 8;
  const slipCount = total > 0
    ? Math.round((wordCount / total) * maxSlips)
    : 0;

  // Vegetables: show at least one piece while any word is left
  const pieceCount = wordCount <= 0 || total <= 0
    ? 0
    : Math.min(SLOTS.length, Math.max(1, Math.round((wordCount / total) * SLOTS.length)));

  const pieces = SLOTS.slice(0, pieceCount);

  return (
    <div ref={scope} className="relative flex flex-col items-center">
      {/* Bowl SVG */}
      <svg
        viewBox="0 0 200 140"
        className="w-48 h-36 drop-shadow-lg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={showCount ? `${wordCount} ${wordCount === 1 ? 'slip' : 'slips'} in the bowl` : 'Salad bowl'}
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

        {stage === 'slips' ? (
          /* Word slips inside bowl — animate out individually */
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
        ) : (
          /* Vegetables: the front rim hides whatever sits below the bowl's opening */
          <>
          {spinach && stage === 'tossed' && <SpinachLeaves leaves={SPINACH_DRAPE} flatten={0.8} />}
          <g clipPath={`url(#${clipId})`}>
            {spinach && stage === 'tossed' && <SpinachLeaves leaves={SPINACH_LINING} flatten={0.6} />}
            <AnimatePresence initial={dropInAfter !== undefined}>
              {pieces.map((slot, i) => (
                <g key={`${i}-${stage}`} transform={`translate(${slot.x} ${slot.y})`}>
                  <motion.g
                    initial={popIn ? { scale: 0.4, opacity: 0 } : { y: -45, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: -25, opacity: 0, transition: { duration: 0.3 } }}
                    transition={
                      popIn
                        ? { type: 'spring', stiffness: 500, damping: 14, opacity: { duration: 0.08 } }
                        : { type: 'spring', stiffness: 260, damping: 18, delay: dropInAfter !== undefined ? dropInAfter + i * 0.07 : 0 }
                    }
                  >
                    <g transform={`rotate(${slot.r + (stage === 'tossed' ? 35 : 0)})`}>
                      {fromSlips ? (
                        <>
                          {/* Paper slip lands, then turns into the vegetable */}
                          <motion.g
                            initial={{ scale: 1, opacity: 1 }}
                            animate={{ scale: 0.2, opacity: 0 }}
                            transition={{ delay: 0.45, duration: 0.2 }}
                          >
                            <Slip />
                          </motion.g>
                          <motion.g
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: 0.55, type: 'spring', stiffness: 420, damping: 14 }}
                          >
                            <Piece kind={slot.kind} stage={stage} />
                          </motion.g>
                        </>
                      ) : (
                        <Piece kind={slot.kind} stage={stage} />
                      )}
                    </g>
                  </motion.g>
                </g>
              ))}
            </AnimatePresence>
            {stage === 'tossed' && dressing && <Dressing pieces={pieces} />}
          </g>
          </>
        )}

        {/* Words left, on the front of the bowl. Pops when it changes */}
        {showCount && (
          <g className="font-display" textAnchor="middle" fill="#fff6e2">
            <motion.text
              key={wordCount}
              x="100"
              y="108"
              fontSize="40"
              fontWeight="700"
              stroke="#4a3508"
              strokeOpacity="0.5"
              strokeWidth="3"
              paintOrder="stroke"
              initial={{ scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
            >
              {wordCount}
            </motion.text>
          </g>
        )}

        <defs>
          <linearGradient id="bowlGradient" x1="100" y1="50" x2="100" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#a07820" />
            <stop offset="1" stopColor="#6b4e10" />
          </linearGradient>
          {/* Visible area for vegetables: anything above the rim line, plus the bowl's opening */}
          <clipPath id={clipId}>
            <rect x="0" y="0" width="200" height="50" />
            <ellipse cx="100" cy="55" rx="80" ry="10" />
          </clipPath>
        </defs>
      </svg>
    </div>
  );
}

// One drizzle of dressing poured across the top of the pile, following it down as words leave
function Dressing({ pieces }: { pieces: typeof SLOTS }) {
  if (pieces.length === 0) return null;
  const topY = Math.min(...pieces.map((p) => p.y));
  const top = pieces.filter((p) => p.y <= topY + 9);
  const x0 = Math.min(...top.map((p) => p.x)) - 10;
  const x1 = Math.max(...top.map((p) => p.x)) + 10;

  // A wave from startX to endX; each 't' segment mirrors the last curve, alternating up and down
  const strand = (startX: number, endX: number, y: number, lift: number) => {
    const w = 11;
    let d = `M${startX} ${y} q${w / 2} ${-lift} ${w} 0`;
    for (let x = startX + w; x + w <= endX; x += w) d += ` t${w} 0`;
    return d;
  };

  return (
    <g stroke="#f7e8b8" strokeLinecap="round" opacity="0.95">
      <motion.path
        d={strand(x0, x1, topY - 3, 5)}
        strokeWidth="1.8"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, delay: 0.3, ease: 'easeInOut' }}
      />
      <motion.path
        d={strand(x0 + 8, x1 - 6, topY + 5, -4)}
        strokeWidth="1.4"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1, delay: 0.9, ease: 'easeInOut' }}
      />
    </g>
  );
}

// Spinach lining the bowl, under the salad: a ring round the walls pointing outwards, their tips
// peeking over the back and sides; a few across the middle; and more in front of the salad,
// pointing towards the front rim. Flattened for the bowl's perspective. Each is drawn pointing up from its stem end at (x, y), turned r
// degrees and scaled by s
type SpinachLeaf = { x: number; y: number; r: number; s: number; c: string };
const SPINACH_LINING: SpinachLeaf[] = [
  { x: 38, y: 54, r: -90, s: 1.45, c: '#2f6b2e' },
  { x: 41, y: 52, r: -73, s: 1.35, c: '#3b7a35' },
  { x: 49, y: 51, r: -56, s: 1.5, c: '#2a5f2a' },
  { x: 61, y: 49, r: -39, s: 1.4, c: '#356f33' },
  { x: 77, y: 48, r: -22, s: 1.45, c: '#2f6b2e' },
  { x: 95, y: 48, r: -5, s: 1.35, c: '#3b7a35' },
  { x: 113, y: 48, r: 12, s: 1.5, c: '#2a5f2a' },
  { x: 130, y: 49, r: 29, s: 1.4, c: '#356f33' },
  { x: 145, y: 50, r: 46, s: 1.45, c: '#2f6b2e' },
  { x: 155, y: 51, r: 63, s: 1.35, c: '#3b7a35' },
  { x: 161, y: 53, r: 80, s: 1.5, c: '#2a5f2a' },
  { x: 162, y: 54, r: 90, s: 1.4, c: '#356f33' },
  { x: 68, y: 55, r: -70, s: 1.3, c: '#3b7a35' },
  { x: 80, y: 53, r: -35, s: 1.2, c: '#2a5f2a' },
  { x: 100, y: 52, r: 0, s: 1.3, c: '#356f33' },
  { x: 120, y: 53, r: 35, s: 1.2, c: '#2f6b2e' },
  { x: 132, y: 55, r: 70, s: 1.3, c: '#3b7a35' },
  { x: 139, y: 58, r: 110, s: 1.3, c: '#2a5f2a' },
  { x: 127, y: 60, r: 140, s: 1.2, c: '#356f33' },
  { x: 107, y: 61, r: 170, s: 1.35, c: '#2f6b2e' },
  { x: 86, y: 61, r: 200, s: 1.3, c: '#3b7a35' },
  { x: 68, y: 60, r: 230, s: 1.2, c: '#2a5f2a' },
  { x: 59, y: 58, r: 255, s: 1.35, c: '#356f33' },
];
// And one hanging over each side of the front lip, drawn over the bowl rather than inside it
const SPINACH_DRAPE: SpinachLeaf[] = [
  { x: 36, y: 58, r: -122, s: 1.2, c: '#2f6b2e' },
  { x: 165, y: 58, r: 124, s: 1.15, c: '#3b7a35' },
];

function SpinachLeaves({ leaves, flatten }: { leaves: SpinachLeaf[]; flatten: number }) {
  return (
    <g>
      {leaves.map((leaf, i) => (
        <g
          key={i}
          transform={`translate(${leaf.x} ${leaf.y}) scale(1 ${flatten}) rotate(${leaf.r}) scale(${leaf.s})`}
        >
          <path d="M0 0 C-8 -3 -9 -14 -1 -21 C1 -22 2 -22 3 -20 C9 -13 7 -3 0 0 Z" fill={leaf.c} />
          <path d="M0 0 C0 -7 1 -14 1 -19" stroke="#5d9a46" strokeWidth="0.9" strokeLinecap="round" fill="none" />
          <path d="M0.4 -6 L-3 -9 M0.7 -10 L4 -13 M0.8 -13 L-2.5 -16" stroke="#5d9a46" strokeWidth="0.6" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function Slip() {
  return <rect x="-14" y="-5" width="28" height="10" rx="2" fill="#fffaf1" />;
}

// One piece of salad, drawn around (0, 0) at about 26 units across
function Piece({ kind, stage }: { kind: Ingredient; stage: SaladStage }) {
  if (stage === 'whole') return <Whole kind={kind} />;
  // Chopped pieces are drawn smaller, so scale them up to keep the bowl looking as full
  return (
    <g transform="scale(1.35)">
      <Chopped kind={kind} />
      {stage === 'tossed' && (
        <>
          {/* Herbs; the dressing is drawn once over the whole pile */}
          <circle cx="-3" cy="3.5" r="0.8" fill="#2f5d22" />
          <circle cx="4" cy="2" r="0.8" fill="#2f5d22" />
        </>
      )}
    </g>
  );
}

// One whole vegetable on its own, drawn the same way as the ones in the bowl, for decorating screens
export function VeggieIcon({ kind, size = 48 }: { kind: Ingredient; size?: number }) {
  return (
    <svg viewBox="-18 -13 36 26" width={size} height={(size * 26) / 36} aria-hidden="true">
      <Whole kind={kind} />
    </svg>
  );
}

function Whole({ kind }: { kind: Ingredient }) {
  switch (kind) {
    case 'lettuce':
      return (
        <g>
          <path d="M-13 3 C-13 -7 -3 -12 5 -10 C12 -8 14 -1 11 5 C8 10 -7 11 -13 3 Z" fill="#7cb84f" />
          <path d="M-10 3 C-4 1 3 -3 9 -7" stroke="#4f8a32" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M-4 1 L-3 -4 M2 -2 L4 -6 M-1 0 L1 4" stroke="#4f8a32" strokeWidth="0.9" strokeLinecap="round" />
        </g>
      );
    case 'tomato':
      return (
        <g>
          <circle r="8.5" fill="#d8432c" />
          <ellipse cx="-3" cy="-3" rx="2.5" ry="1.6" fill="#fff" opacity="0.35" />
          <path d="M-4 -7.5 L0 -6 L4 -7.5 M0 -6 L0 -10" stroke="#3f7a2e" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'cucumber':
      return (
        <g>
          <rect x="-14" y="-5" width="28" height="10" rx="5" fill="#3e7d3b" />
          <path d="M-10 -2 H9" stroke="#6aa85a" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="-6" cy="2" r="0.8" fill="#2c5c2a" />
          <circle cx="3" cy="2.5" r="0.8" fill="#2c5c2a" />
        </g>
      );
    case 'carrot':
      return (
        <g>
          <path d="M-10 -3.5 L11 -0.8 Q13 0 11 0.8 L-10 3.5 Q-12 0 -10 -3.5 Z" fill="#ea8a2e" />
          <path d="M-4 -2.6 L-3 -0.8 M2 -1.8 L3 0" stroke="#c46a1c" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M-11 0 L-16 -4 M-11 0 L-17 0 M-11 0 L-16 4" stroke="#4f8a32" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'onion':
      return (
        <g>
          <path d="M0 -9 C6 -6 8 0 7 3 C6 7 -6 7 -7 3 C-8 0 -6 -6 0 -9 Z" fill="#8a3a6a" />
          <path d="M0 -8 C3 -4 4 1 3 5 M0 -8 C-3 -4 -4 1 -3 5" stroke="#b86a98" strokeWidth="0.9" />
        </g>
      );
  }
}

function Chopped({ kind }: { kind: Ingredient }) {
  switch (kind) {
    case 'lettuce':
      return (
        <g>
          <path d="M-10 2 C-10 -4 -4 -7 1 -6 C5 -5 6 -1 4 2 C2 5 -6 6 -10 2 Z" fill="#7cb84f" />
          <path d="M-2 4 C-1 0 4 -3 8 -2 C11 -1 11 3 9 5 C6 8 -1 7 -2 4 Z" fill="#a3cf6e" />
        </g>
      );
    case 'tomato':
      return (
        <g>
          <circle r="7.5" fill="#d8432c" />
          <circle r="5.8" fill="#ec6f55" />
          <path d="M0 -5.5 V5.5 M-5.5 0 H5.5" stroke="#d8432c" strokeWidth="1.1" />
          <ellipse cx="-2.6" cy="-2.6" rx="1" ry="0.7" fill="#f5d37a" />
          <ellipse cx="2.6" cy="-2.6" rx="1" ry="0.7" fill="#f5d37a" />
          <ellipse cx="-2.6" cy="2.6" rx="1" ry="0.7" fill="#f5d37a" />
          <ellipse cx="2.6" cy="2.6" rx="1" ry="0.7" fill="#f5d37a" />
        </g>
      );
    case 'cucumber':
      return (
        <g>
          <circle r="7" fill="#3e7d3b" />
          <circle r="5.7" fill="#d4eab0" />
          <circle r="2.8" fill="#bcdc8c" />
          <ellipse cx="0" cy="-1.8" rx="0.6" ry="0.9" fill="#f3f8e4" />
          <ellipse cx="1.6" cy="1" rx="0.6" ry="0.9" fill="#f3f8e4" />
          <ellipse cx="-1.6" cy="1" rx="0.6" ry="0.9" fill="#f3f8e4" />
        </g>
      );
    case 'carrot':
      return (
        <g>
          <circle cx="-4" cy="1.5" r="4.2" fill="#ea8a2e" />
          <circle cx="-4" cy="1.5" r="2.2" fill="#f4ad63" />
          <circle cx="4" cy="-1.5" r="4.2" fill="#ea8a2e" />
          <circle cx="4" cy="-1.5" r="2.2" fill="#f4ad63" />
        </g>
      );
    case 'onion':
      return (
        <g>
          <circle r="6" stroke="#8a3a6a" strokeWidth="2.2" />
          <circle r="3" stroke="#c486ab" strokeWidth="1.6" />
        </g>
      );
  }
}
