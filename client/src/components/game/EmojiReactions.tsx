import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { socket } from '../../lib/socket';

const EMOJIS = ['🔥', '👏', '😂', '😮', '💀', '🎉'];
const COOLDOWN_MS = 500;

interface FloatingEmoji {
  id: number;
  emoji: string;
  x: number;
}

let emojiIdCounter = 0;

export function EmojiReactionBar() {
  const lastSent = useRef(0);

  // Only ever called from a click, never during render
  const send = useCallback((emoji: string) => {
    const now = Date.now();
    if (now - lastSent.current < COOLDOWN_MS) return;
    lastSent.current = now;
    socket.emit('reaction:send', { emoji });
  }, []);

  return (
    <div className="flex gap-2 justify-center">
      {EMOJIS.map((emoji) => (
        <button
          key={emoji}
          onClick={() => send(emoji)}
          className="text-2xl w-10 h-10 rounded-full bg-cream/80 hover:bg-cream hover:scale-110 transition-all cursor-pointer flex items-center justify-center shadow-sm"
          aria-label={`React with ${emoji}`}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function FloatingReactions() {
  const [emojis, setEmojis] = useState<FloatingEmoji[]>([]);

  const handleReaction = useCallback(({ emoji }: { emoji: string; playerName: string }) => {
    const id = ++emojiIdCounter;
    const x = 20 + Math.random() * 60; // 20-80% from left
    setEmojis((prev) => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setEmojis((prev) => prev.filter((e) => e.id !== id));
    }, 2000);
  }, []);

  useEffect(() => {
    socket.on('reaction:broadcast', handleReaction);
    return () => {
      socket.off('reaction:broadcast', handleReaction);
    };
  }, [handleReaction]);

  return (
    <div className="fixed inset-0 pointer-events-none z-30 overflow-hidden">
      <AnimatePresence>
        {emojis.map((e) => (
          <motion.div
            key={e.id}
            className="absolute text-3xl select-none"
            style={{ left: `${e.x}%`, bottom: '10%' }}
            initial={{ opacity: 1, y: 0, scale: 1 }}
            animate={{ opacity: 0, y: -300, scale: 1.3 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2, ease: 'easeOut' }}
          >
            {e.emoji}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
