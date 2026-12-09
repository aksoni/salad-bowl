import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Bowl } from '../ui/Bowl';
import { WaitingForHost } from '../ui/WaitingForHost';
import { sounds } from '../../lib/sounds';

const VEGGIE_CONFETTI = ['🥬', '🥕', '🍅', '🥑', '🌽', '🫑', '🥒', '🍆'];

function ConfettiPiece({ delay }: { delay: number }) {
  // Pick each piece's look once, so a re-render (e.g. a player reconnecting) doesn't make it jump
  const [piece] = useState(() => ({
    veggie: VEGGIE_CONFETTI[Math.floor(Math.random() * VEGGIE_CONFETTI.length)],
    x: Math.random() * 100,
    rotate: Math.random() * 720 - 360,
    duration: 3 + Math.random() * 2,
  }));

  return (
    <motion.div
      className="absolute text-2xl select-none"
      style={{ left: `${piece.x}%`, top: -30 }}
      initial={{ y: -30, rotate: 0, opacity: 1 }}
      animate={{
        y: '110vh',
        rotate: piece.rotate,
        opacity: [1, 1, 0],
      }}
      transition={{
        duration: piece.duration,
        delay,
        ease: 'easeIn',
      }}
    >
      {piece.veggie}
    </motion.div>
  );
}

export function GameOver() {
  const { gameState, myId } = useGameStore();
  const [showConfetti, setShowConfetti] = useState(true);
  const playedSound = useRef(false);

  // Drum roll and applause as the results come in, once
  useEffect(() => {
    if (playedSound.current) return;
    playedSound.current = true;
    sounds.gameOver();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setShowConfetti(false), 6000);
    return () => clearTimeout(timer);
  }, []);

  if (!gameState) return null;

  const isHost = gameState.players.find((p) => p.id === myId)?.isHost;
  const totalWords = gameState.players.length * gameState.settings.wordsPerPlayer;
  const winner =
    gameState.scores[0] > gameState.scores[1]
      ? 0
      : gameState.scores[1] > gameState.scores[0]
        ? 1
        : null;

  const handlePlayAgain = () => {
    socket.emit('game:playAgain');
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 gap-6 max-w-lg mx-auto w-full relative overflow-hidden">
      {/* Confetti falls behind the title and cards, so it never covers the scores */}
      {showConfetti && (
        <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
          {Array.from({ length: 30 }).map((_, i) => (
            <ConfettiPiece key={i} delay={i * 0.15} />
          ))}
        </div>
      )}

      <motion.div
        initial={{ scale: 0, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', bounce: 0.5, duration: 0.8 }}
        className="text-center"
      >
        {/* The finished salad, served */}
        <Bowl wordCount={totalWords} totalWords={totalWords} stage="tossed" showCount={false} />
        <h1 className="font-display text-5xl font-bold text-cream">Game Over!</h1>
        {winner !== null ? (
          <p
            className={`font-display text-3xl font-bold mt-2 ${
              winner === 0 ? 'text-avocado-light' : 'text-tomato-light'
            }`}
          >
            {gameState.teams[winner]} Wins!
          </p>
        ) : (
          <p className="font-display text-3xl font-bold mt-2 text-parchment">It's a Tie!</p>
        )}
      </motion.div>

      {/* Final scores */}
      <Card variant="elevated" className="w-full">
        <div className="flex justify-around items-center">
          <motion.div
            initial={{ x: -30, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
            className={`text-center ${winner === 0 ? 'scale-110' : ''}`}
          >
            <p className="font-bold text-avocado-dark">{gameState.teams[0]}</p>
            <p className="text-6xl font-black text-avocado-dark mt-1">
              {gameState.scores[0]}
            </p>
            {winner === 0 && <p className="text-2xl mt-1">🏆</p>}
          </motion.div>

          <div className="text-2xl font-black text-soil-light">vs</div>

          <motion.div
            initial={{ x: 30, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
            className={`text-center ${winner === 1 ? 'scale-110' : ''}`}
          >
            <p className="font-bold text-tomato-dark">{gameState.teams[1]}</p>
            <p className="text-6xl font-black text-tomato-dark mt-1">
              {gameState.scores[1]}
            </p>
            {winner === 1 && <p className="text-2xl mt-1">🏆</p>}
          </motion.div>
        </div>
      </Card>

      {/* Round breakdown */}
      {gameState.roundScores.length > 1 && (
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="w-full"
        >
        <Card className="w-full">
          <h3 className="font-black text-soil mb-3">Round Breakdown</h3>
          {gameState.roundScores.map((scores, i) => {
            const prevScores = i > 0 ? gameState.roundScores[i - 1] : [0, 0];
            const roundDelta: [number, number] = [
              scores[0] - prevScores[0],
              scores[1] - prevScores[1],
            ];
            return (
              <div
                key={i}
                className="flex justify-between items-center py-2 border-b border-parchment last:border-0"
              >
                <span className="font-bold text-sm text-soil-light">
                  Round {i + 1}
                </span>
                <div className="flex gap-6">
                  <span className="font-black text-avocado-dark">
                    +{roundDelta[0]}
                  </span>
                  <span className="font-black text-tomato-dark">
                    +{roundDelta[1]}
                  </span>
                </div>
              </div>
            );
          })}
        </Card>
        </motion.div>
      )}

      {/* Game Stats */}
      {gameState.stats && (
        <>
          {/* Player Leaderboard */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 1.0 }}
            className="w-full"
          >
          <Card className="w-full">
            <h3 className="font-black text-soil mb-3">Player Stats</h3>
            {[...gameState.stats.playerStats]
              .sort((a, b) => b.pointsScored - a.pointsScored)
              .map((ps, i) => {
                const isMvp =
                  gameState.stats!.mvp[ps.teamIndex] === ps.playerName;
                const teamColor =
                  ps.teamIndex === 0
                    ? 'text-avocado-dark'
                    : 'text-tomato-dark';
                return (
                  <div
                    key={ps.playerId}
                    className="flex items-center justify-between py-2 border-b border-parchment last:border-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-soil-light w-5">
                        {i + 1}.
                      </span>
                      <span className={`font-bold ${teamColor}`}>
                        {ps.playerName}
                      </span>
                      {isMvp && (
                        <span className="text-xs bg-carrot/20 text-carrot-dark font-black px-1.5 py-0.5 rounded-full">
                          MVP
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-black text-soil" title="Slips guessed">
                        {ps.pointsScored}
                      </span>
                      {ps.wordsSkipped > 0 && (
                        <span
                          className="text-tomato font-bold"
                          title="Slips skipped"
                        >
                          -{ps.wordsSkipped}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
          </Card>
          </motion.div>

          {/* Awards */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 1.2 }}
            className="w-full"
          >
          <Card className="w-full">
            <h3 className="font-black text-soil mb-3">Awards</h3>
            <div className="flex flex-col gap-2">
              {gameState.stats.speedDemon && (
                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🚀</span>
                    <span className="font-bold text-soil text-sm">
                      Speed Demon
                    </span>
                  </div>
                  <span className="text-sm font-bold text-eggplant">
                    {gameState.stats.speedDemon.playerName} (
                    {gameState.stats.speedDemon.count} in one turn)
                  </span>
                </div>
              )}
              {gameState.stats.toughestWord && (
                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">😰</span>
                    <span className="font-bold text-soil text-sm">
                      Hardest to Guess
                    </span>
                  </div>
                  <span className="text-sm font-bold text-tomato-dark">
                    {gameState.stats.toughestWord}
                  </span>
                </div>
              )}
              {gameState.stats.easiestWord && (
                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🎯</span>
                    <span className="font-bold text-soil text-sm">
                      Easiest to Guess
                    </span>
                  </div>
                  <span className="text-sm font-bold text-avocado-dark">
                    {gameState.stats.easiestWord}
                  </span>
                </div>
              )}
            </div>
          </Card>
          </motion.div>
        </>
      )}

      {isHost && (
        <Button size="lg" className="w-full" onClick={handlePlayAgain}>
          Play Again!
        </Button>
      )}

      {!isHost && <WaitingForHost />}
    </div>
  );
}
