import { useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { getRoomCodeFromURL, clearRoomCodeFromURL } from '../../lib/router';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Bowl } from '../ui/Bowl';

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
      {/* Decorative veggies */}
      <motion.div
        className="absolute top-8 left-4 text-5xl opacity-20 select-none"
        animate={{ y: [0, -10, 0], rotate: [0, 5, 0] }}
        transition={{ duration: 4, repeat: Infinity }}
      >
        🥬
      </motion.div>
      <motion.div
        className="absolute top-20 right-6 text-4xl opacity-20 select-none"
        animate={{ y: [0, -8, 0], rotate: [0, -5, 0] }}
        transition={{ duration: 3.5, repeat: Infinity, delay: 0.5 }}
      >
        🥕
      </motion.div>
      <motion.div
        className="absolute bottom-16 left-8 text-4xl opacity-20 select-none"
        animate={{ y: [0, -6, 0], rotate: [0, 3, 0] }}
        transition={{ duration: 3, repeat: Infinity, delay: 1 }}
      >
        🍅
      </motion.div>
      <motion.div
        className="absolute bottom-24 right-10 text-5xl opacity-20 select-none"
        animate={{ y: [0, -12, 0], rotate: [0, -3, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, delay: 0.8 }}
      >
        🥑
      </motion.div>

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
          <Bowl wordCount={5} />
        </motion.div>
        <h1 className="text-4xl md:text-5xl font-black text-cream tracking-tight">
          Salad Bowl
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
