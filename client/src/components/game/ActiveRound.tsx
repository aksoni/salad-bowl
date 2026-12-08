import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { ClueGiverView } from './ClueGiverView';
import { GuesserView } from './GuesserView';
import { EmojiReactionBar, FloatingReactions } from './EmojiReactions';
import { TimesUpOverlay } from './TimesUpOverlay';
import type { RoundType, TurnEndReason } from '@shared/types';

const ROUND_LABELS: Record<RoundType, { name: string; description: string; emoji: string }> = {
  describe: {
    name: 'Describe It',
    description: 'Use words to describe — no saying the word!',
    emoji: '🗣️',
  },
  charades: {
    name: 'Act It Out',
    description: 'No talking! Use gestures and actions.',
    emoji: '🎭',
  },
  'one-word': {
    name: 'One Word',
    description: 'Give exactly ONE word as a clue!',
    emoji: '☝️',
  },
};

export function ActiveRound() {
  const { gameState, myId } = useGameStore();
  // Which "turn over" message is showing, if any
  const [turnEndShown, setTurnEndShown] = useState<TurnEndReason | null>(null);
  const isActive = gameState?.currentTurn?.isActive ?? false;
  // When the last word is guessed the round ends, which also ends the turn. This screen stays
  // mounted while it fades out, so without this check it would treat that as running out of time
  // (buzzer and overlay) just as the round summary plays its fanfare
  const roundOver = gameState?.phase !== 'playing';
  const outOfWords = gameState?.lastTurnEnd === 'out-of-words';

  // Show "Time's Up!" (or "Bowl Cleared!") the moment a turn ends, by comparing with the previous
  // render (React's recommended way to respond to a change, instead of setting state in an effect)
  const [wasActive, setWasActive] = useState(isActive);
  if (isActive !== wasActive) {
    setWasActive(isActive);
    if (!isActive && !roundOver) setTurnEndShown(outOfWords ? 'out-of-words' : 'time-up');
  }

  // Hide it again after a moment (longer when there's a line to read); kept separate so a new
  // turn starting can't cancel it
  useEffect(() => {
    if (!turnEndShown) return;
    const timer = setTimeout(() => setTurnEndShown(null), turnEndShown === 'out-of-words' ? 2500 : 1500);
    return () => clearTimeout(timer);
  }, [turnEndShown]);

  // Sounds when a turn starts or ends
  const prevIsActive = useRef<boolean | null>(null);
  useEffect(() => {
    const prev = prevIsActive.current;
    prevIsActive.current = isActive;
    if (isActive && !prev) sounds.turnStart();
    if (!isActive && prev && !roundOver) {
      if (outOfWords) sounds.bowlCleared();
      else sounds.timesUp();
    }
  }, [isActive, roundOver, outOfWords]);

  if (!gameState || !gameState.currentTurn) return null;

  const currentRoundType = gameState.settings.rounds[gameState.currentRound];
  const roundInfo = ROUND_LABELS[currentRoundType];
  const isClueGiver = gameState.currentTurn.clueGiverId === myId;
  const isMyTeam = gameState.players.find((p) => p.id === myId)?.teamIndex === gameState.currentTurn.teamIndex;

  const timeRemaining = gameState.currentTurn.timeRemaining;
  const showPulse = gameState.currentTurn.isActive && timeRemaining <= 10;

  return (
    <div className="flex-1 flex flex-col items-center px-4 pt-2 pb-6 gap-4 max-w-lg mx-auto w-full relative">
      {/* Screen edge pulse when time is low */}
      {showPulse && (
        <div className="fixed inset-0 pointer-events-none z-20 animate-pulse rounded-lg border-4 border-tomato/40" />
      )}

      {/* Times Up overlay */}
      <AnimatePresence>
        {turnEndShown && (
          <TimesUpOverlay reason={turnEndShown} />
        )}
      </AnimatePresence>

      {/* Round header */}
      <motion.div
        initial={{ y: -15, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        className="text-center"
      >
        <h2 className="font-display text-2xl font-bold text-cream leading-tight">
          Round {gameState.currentRound + 1}: {roundInfo.name}
        </h2>
        <p className="text-sm font-semibold text-parchment">
          {roundInfo.description}
        </p>
      </motion.div>

      {/* Main game area */}
      {isClueGiver ? (
        <ClueGiverView />
      ) : (
        <GuesserView isMyTeam={isMyTeam} />
      )}

      {/* Emoji reactions: bar for non-clue-givers during active turns */}
      {!isClueGiver && gameState.currentTurn.isActive && (
        <div className="mt-auto pb-2">
          <EmojiReactionBar />
        </div>
      )}

      {/* Floating emojis visible to everyone */}
      <FloatingReactions />
    </div>
  );
}
