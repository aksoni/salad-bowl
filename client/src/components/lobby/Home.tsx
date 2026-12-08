import { useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { getRoomCodeFromURL, clearRoomCodeFromURL } from '../../lib/router';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Bowl, VeggieIcon, type Ingredient } from '../ui/Bowl';

const DECORATIONS: Array<{
  kind: Ingredient;
  position: string;
  size: number;
  rotate: number;
  duration: number;
  delay: number;
}> = [
  { kind: 'lettuce', position: 'top-4 left-3', size: 64, rotate: -20, duration: 4, delay: 0 },
  { kind: 'carrot', position: 'top-14 right-3', size: 64, rotate: 35, duration: 3.5, delay: 0.5 },
  { kind: 'tomato', position: 'bottom-10 left-5', size: 52, rotate: 0, duration: 3, delay: 1 },
  { kind: 'cucumber', position: 'bottom-6 right-5', size: 60, rotate: -30, duration: 4.5, delay: 0.8 },
];

export function Home() {
  const urlCode = getRoomCodeFromURL();
  const [view, setView] = useState<'home' | 'create' | 'join'>(urlCode ? 'join' : 'home');
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(urlCode ?? '');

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
      {/* Vegetables floating round the table, drawn like the ones in the bowl */}
      {DECORATIONS.map((veg) => (
        <motion.div
          key={veg.kind}
          className={`absolute ${veg.position} select-none pointer-events-none drop-shadow-[0_4px_3px_rgba(0,0,0,0.3)]`}
          initial={{ rotate: veg.rotate }}
          animate={{ y: [0, -8, 0], rotate: [veg.rotate, veg.rotate + 6, veg.rotate] }}
          transition={{ duration: veg.duration, delay: veg.delay, repeat: Infinity, ease: 'easeInOut' }}
        >
          <VeggieIcon kind={veg.kind} size={veg.size} />
        </motion.div>
      ))}

      {/* Logo & Bowl */}
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="flex flex-col items-center gap-2"
      >
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          {/* The finished salad: what the words turn into by the last round */}
          <div className="scale-[1.15] mb-3">
            <Bowl wordCount={16} totalWords={16} stage="tossed" showCount={false} />
          </div>
        </motion.div>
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
