import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useGameStore } from '../../store/gameStore';
import { sounds } from '../../lib/sounds';
import { ClueGiverView } from './ClueGiverView';
import { GuesserView } from './GuesserView';
import { EmojiReactionBar, FloatingReactions } from './EmojiReactions';
import { TimesUpOverlay } from './TimesUpOverlay';
import type { RoundType } from '@shared/types';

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
  const [showTimesUp, setShowTimesUp] = useState(false);
  const prevIsActive = useRef<boolean | null>(null);

  const isActive = gameState?.currentTurn?.isActive ?? false;

  useEffect(() => {
    if (prevIsActive.current === null) {
      prevIsActive.current = isActive;
      if (isActive) {
        sounds.turnStart();
      }
      return;
    }

    // Turn just activated
    if (isActive && !prevIsActive.current) {
      sounds.turnStart();
    }

    // Turn just ended (was active, now inactive)
    if (!isActive && prevIsActive.current) {
      sounds.timesUp();
      setShowTimesUp(true);
      const timer = setTimeout(() => setShowTimesUp(false), 1500);
      prevIsActive.current = isActive;
      return () => clearTimeout(timer);
    }

    prevIsActive.current = isActive;
  }, [isActive]);

  if (!gameState || !gameState.currentTurn) return null;

  const currentRoundType = gameState.settings.rounds[gameState.currentRound];
  const roundInfo = ROUND_LABELS[currentRoundType];
  const isClueGiver = gameState.currentTurn.clueGiverId === myId;
  const isMyTeam = gameState.players.find((p) => p.id === myId)?.teamIndex === gameState.currentTurn.teamIndex;

  const timeRemaining = gameState.currentTurn.timeRemaining;
  const showPulse = gameState.currentTurn.isActive && timeRemaining <= 10;

  return (
    <div className="flex-1 flex flex-col items-center px-4 py-6 gap-4 max-w-lg mx-auto w-full relative">
      {/* Screen edge pulse when time is low */}
      {showPulse && (
        <div className="fixed inset-0 pointer-events-none z-20 animate-pulse rounded-lg border-4 border-tomato/40" />
      )}

      {/* Times Up overlay */}
      <AnimatePresence>
        {showTimesUp && (
          <TimesUpOverlay onDone={() => setShowTimesUp(false)} />
        )}
      </AnimatePresence>

      {/* Round header */}
      <div className="text-center">
        <div className="text-3xl mb-1">{roundInfo.emoji}</div>
        <h2 className="text-xl font-black text-cream">
          Round {gameState.currentRound + 1}: {roundInfo.name}
        </h2>
        <p className="text-sm font-semibold text-parchment">
          {roundInfo.description}
        </p>
      </div>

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
