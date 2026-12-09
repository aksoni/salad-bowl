import { useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { Bowl } from '../ui/Bowl';
import { MAX_WORDS_PER_SLIP, countWords } from '@shared/slips';

// What's wrong with one slip, if anything (an empty slip just isn't ready yet)
function slipProblem(text: string, startingLetter: string | null): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const words = countWords(trimmed);
  if (words > MAX_WORDS_PER_SLIP) return `Up to ${MAX_WORDS_PER_SLIP} words (this has ${words})`;
  if (startingLetter && !trimmed.toUpperCase().startsWith(startingLetter)) {
    return `Must start with ${startingLetter}`;
  }
  return undefined;
}

export function WordSubmission() {
  const { gameState, myId } = useGameStore();
  const me = gameState?.players.find((p) => p.id === myId);
  const wordsPerPlayer = gameState?.settings.wordsPerPlayer ?? 0;

  // Hooks must run on every render, so they come before the early return below
  const [words, setWords] = useState<string[]>(
    Array(wordsPerPlayer).fill('')
  );
  const [submitted, setSubmitted] = useState(me?.wordsSubmitted ?? false);

  if (!gameState) return null;

  const isHost = me?.isHost;
  const startingLetter = gameState.settings.startingLetter;

  const allValid = words.every((w) => w.trim() && !slipProblem(w, startingLetter));

  const handleSubmit = () => {
    if (!allValid) return;
    socket.emit('words:submit', { words: words.map((w) => w.trim()) });
    setSubmitted(true);
  };

  const handleStartGame = () => {
    socket.emit('game:start');
  };

  const submittedCount = gameState.players.filter((p) => p.wordsSubmitted).length;
  const totalPlayers = gameState.players.length;

  return (
    <div className="flex-1 flex flex-col items-center px-4 pt-2 pb-6 gap-6 max-w-lg mx-auto w-full">
      <div className="text-center">
        <Bowl wordCount={submittedCount * wordsPerPlayer} totalWords={totalPlayers * wordsPerPlayer} stage="whole" fromSlips />
        <h1 className="font-display text-3xl font-bold text-cream mt-2">Fill the Bowl!</h1>
        <p className="font-semibold text-parchment mt-1 text-balance">
          A word, name or phrase on each slip, up to {MAX_WORDS_PER_SLIP} words
        </p>
        {startingLetter && (
          <p className="text-lg font-bold text-gold mt-1">
            Each one starts with{' '}
            <span className="text-3xl font-black">{startingLetter}</span>
          </p>
        )}
      </div>

      {!submitted ? (
        <Card className="w-full">
          <div className="flex flex-col gap-3">
            {words.map((word, i) => (
              <motion.div
                key={i}
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.1 }}
              >
                <Input
                  placeholder={`Slip ${i + 1}${startingLetter ? ` (starts with ${startingLetter})` : ''}`}
                  value={word}
                  onChange={(e) => {
                    const newWords = [...words];
                    newWords[i] = e.target.value;
                    setWords(newWords);
                  }}
                  error={slipProblem(word, startingLetter)}
                />
              </motion.div>
            ))}
            <Button
              size="lg"
              className="w-full mt-2"
              onClick={handleSubmit}
              disabled={!allValid}
            >
              Drop in the Bowl!
            </Button>
          </div>
        </Card>
      ) : (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.4 }}
          className="w-full"
        >
          <Card className="w-full text-center">
            <p className="text-lg font-bold text-leaf-dark">
              Your slips are in the bowl!
            </p>
          </Card>
        </motion.div>
      )}

      {/* Submission progress */}
      <div className="text-center">
        <p className="font-bold text-parchment">
          {submittedCount} / {totalPlayers} players submitted
        </p>
        <div className="flex gap-1.5 mt-2 justify-center">
          {gameState.players.map((player) => (
            <motion.div
              key={player.id}
              initial={{ scale: 0 }}
              animate={{
                scale: 1,
                backgroundColor: player.wordsSubmitted ? 'var(--color-leaf)' : 'var(--color-parchment)',
              }}
              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              className="w-3 h-3 rounded-full"
              title={player.name}
            />
          ))}
        </div>
      </div>

      {isHost && gameState.players.every((p) => p.wordsSubmitted) && (
        <Button size="lg" className="w-full" onClick={handleStartGame}>
          Start Game!
        </Button>
      )}
    </div>
  );
}
