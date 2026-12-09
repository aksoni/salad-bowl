import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react';
import { socket } from '../../lib/socket';
import { getRoomCodeFromURL, clearRoomCodeFromURL } from '../../lib/router';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Bowl, VeggieIcon, type Ingredient } from '../ui/Bowl';

// The last vegetables go into the bowl as the page opens. Each falls whole from above the
// screen onto its place in the salad (the bowl's top four pieces) and turns into the chopped
// piece. left/top are in the bowl's own pixels (its 192 x 144 box): x * 0.96 and 4.8 + y * 0.96
// for the slot at (x, y), and rotate is the piece's angle there
const FULL_BOWL = 16;
const BOWL_SCALE = 1.15;
const DROPS: Array<{ kind: Ingredient; left: number; top: number; rotate: number; at: number }> = [
  { kind: 'carrot', left: 113, top: 40, rotate: 17, at: 0.7 },
  { kind: 'cucumber', left: 134, top: 39, rotate: 45, at: 1.05 },
  { kind: 'lettuce', left: 85, top: 33, rotate: 47, at: 1.4 },
  { kind: 'tomato', left: 108, top: 32, rotate: 25, at: 1.75 },
];
// Falling under gravity, already moving when it comes into view: the last part of a fall from
// rest, where it enters at half the speed it lands at. That stretch of y = t^2 as a cubic
// bezier is (1/3, 2k/3, 2/3, 1/3 + 2k/3) with k = a / (1 + a) for entry speed a = 1/2
const GRAVITY = [1 / 3, 2 / 9, 2 / 3, 5 / 9] as const;
// Steady spin while falling
const SPIN = 120;
// Longer falls take longer, as they would: about half a second from the top of a phone screen
const fallTime = (distance: number) => Math.min(0.8, Math.max(0.42, 0.036 * Math.sqrt(distance)));

export function Home() {
  const urlCode = getRoomCodeFromURL();
  const [view, setView] = useState<'home' | 'create' | 'join'>(urlCode ? 'join' : 'home');
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(urlCode ?? '');

  // How many vegetables have reached the bowl. With reduced motion, the bowl starts full
  const reduceMotion = useReducedMotion();
  const [dropped, setDropped] = useState(0);
  const landed = reduceMotion ? DROPS.length : dropped;
  const [bowlScope, animateBowl] = useAnimate<HTMLDivElement>();
  // How far above the bowl the top of the screen is, in the bowl's pixels, so the vegetables
  // start out of sight. Measured before the first paint
  const bowlArea = useRef<HTMLDivElement>(null);
  const [sky, setSky] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (bowlArea.current) setSky(bowlArea.current.getBoundingClientRect().top / BOWL_SCALE);
  }, []);
  // A vegetable reached its place: it becomes the salad's next piece, and the bowl bounces.
  // Once each: its exit (turning into the piece) reports finishing too
  const landedSoFar = useRef(0);
  const land = (i: number) => {
    if (i < landedSoFar.current) return;
    landedSoFar.current = i + 1;
    setDropped(i + 1);
    if (bowlScope.current) animateBowl(bowlScope.current, { y: [0, 4, 0] }, { duration: 0.3, ease: 'easeOut' });
  };

  const handleCreate = () => {
    if (!playerName.trim()) return;
    socket.emit('room:create', { playerName: playerName.trim() });
  };

  const handleJoin = () => {
    if (!playerName.trim() || !roomCode.trim()) return;
    socket.emit('room:join', {
      roomCode: roomCode.trim().toUpperCase(),
      playerName: playerName.trim(),
    });
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 gap-6 relative overflow-hidden">
      {/* Logo & Bowl */}
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="flex flex-col items-center gap-2"
      >
        {/* The finished salad: what the words turn into by the last round */}
        <div ref={bowlArea} className="relative scale-[1.15] mb-3">
          <div ref={bowlScope}>
            <Bowl
              wordCount={FULL_BOWL - DROPS.length + landed}
              totalWords={FULL_BOWL}
              stage="tossed"
              showCount={false}
              dressing={false}
              popIn
              spinach
            />
          </div>
          <AnimatePresence>
            {sky !== null &&
              DROPS.map((drop, i) => {
                if (i < landed) return null;
                // Out of sight however it's turned, even after the logo above slides in
                const height = sky + drop.top + 90;
                const fall = fallTime(height);
                return (
                  <motion.div
                    key={drop.kind}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none will-change-transform drop-shadow-[0_3px_2px_rgba(0,0,0,0.3)]"
                    style={{ left: drop.left, top: drop.top }}
                    initial={{ y: -height, rotate: drop.rotate - SPIN, opacity: 0 }}
                    animate={{ y: 0, rotate: drop.rotate, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.12 } }}
                    transition={{
                      y: { delay: drop.at, duration: fall, ease: GRAVITY },
                      rotate: { delay: drop.at, duration: fall, ease: 'linear' },
                      // Hidden while it waits its turn
                      opacity: { delay: drop.at, duration: 0 },
                    }}
                    onAnimationComplete={() => land(i)}
                  >
                    <VeggieIcon kind={drop.kind} size={42} />
                  </motion.div>
                );
              })}
          </AnimatePresence>
        </div>
        <h1 className="font-display text-6xl font-bold tracking-tight leading-none text-center [text-shadow:0_4px_0_rgba(0,0,0,0.25)]">
          <span className="text-avocado-light">Salad</span>{' '}
          <span className="text-gold">Bowl</span>
        </h1>
        <p className="text-parchment font-semibold text-lg">
          The ultimate party word game
        </p>
      </motion.div>

      {/* Main content */}
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="w-full max-w-sm"
      >
        {view === 'home' && (
          <div className="flex flex-col gap-3">
            <Button size="lg" className="w-full" onClick={() => setView('create')}>
              Create Game
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => setView('join')}
            >
              Join Game
            </Button>
            {import.meta.env.DEV && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full !text-parchment"
                onClick={() =>
                  socket.emit('dev:quickstart', {
                    playerName: 'Dev',
                    phase: 'play',
                  })
                }
              >
                Quick Start (dev)
              </Button>
            )}
          </div>
        )}

        {view === 'create' && (
          <div className="flex flex-col gap-4">
            <Input
              label="Your Name"
              placeholder="Enter your name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              autoFocus
            />
            <Button
              size="lg"
              className="w-full"
              onClick={handleCreate}
              disabled={!playerName.trim()}
            >
              Create Room
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => { clearRoomCodeFromURL(); setView('home'); }}
            >
              Back
            </Button>
          </div>
        )}

        {view === 'join' && (
          <div className="flex flex-col gap-4">
            <Input
              label="Your Name"
              placeholder="Enter your name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              autoFocus
            />
            <Input
              label="Room Code"
              placeholder="ABCD"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              maxLength={4}
              className="text-center tracking-[0.3em] text-2xl"
            />
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={handleJoin}
              disabled={!playerName.trim() || roomCode.length !== 4}
            >
              Join Room
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => { clearRoomCodeFromURL(); setRoomCode(''); setView('home'); }}
            >
              Back
            </Button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
