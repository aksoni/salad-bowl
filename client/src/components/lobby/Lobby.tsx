import { useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import type { RoomSettings, RoundType } from '@shared/types';

const ROUND_LABELS: Record<RoundType, string> = {
  describe: 'Describe It',
  charades: 'Act It Out',
  'one-word': 'One Word',
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function Lobby() {
  const { gameState, myId } = useGameStore();
  if (!gameState) return null;

  const isHost = gameState.players.find((p) => p.id === myId)?.isHost;

  const handleCopyCode = () => {
    const url = `${window.location.origin}/join/${gameState.roomCode}`;
    navigator.clipboard.writeText(url);
  };

  const handleStartTeams = () => {
    socket.emit('teams:setup');
  };

  const updateSetting = <K extends keyof RoomSettings>(
    key: K,
    value: RoomSettings[K]
  ) => {
    socket.emit('room:settings', { settings: { [key]: value } });
  };

  return (
    <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-lg mx-auto w-full">
      {/* Room code */}
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-center"
      >
        <p className="text-sm font-bold text-parchment uppercase tracking-wider">
          Room Code
        </p>
        <button
          onClick={handleCopyCode}
          className="text-5xl font-black tracking-[0.2em] text-cream hover:text-leaf-light transition-colors cursor-pointer"
          title="Click to copy"
        >
          {gameState.roomCode}
        </button>
        <p className="text-xs text-parchment mt-1">Tap to copy link</p>
      </motion.div>

      {/* Players */}
      <Card className="w-full">
        <h2 className="font-black text-lg text-soil mb-3">
          Players ({gameState.players.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {gameState.players.map((player, i) => (
            <motion.div
              key={player.id}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.1 }}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-bold text-sm ${
                player.isHost
                  ? 'bg-carrot/20 text-carrot-dark border-2 border-carrot'
                  : 'bg-leaf/10 text-leaf-dark border-2 border-leaf/30'
              }`}
            >
              <Avatar seed={player.avatarSeed} size={22} />
              {player.name}
              {player.isHost && ' (Host)'}
              {!player.connected && (
                <span className="font-semibold opacity-60">(away)</span>
              )}
            </motion.div>
          ))}
        </div>
      </Card>

      {/* Settings (host only) */}
      {isHost && (
        <SettingsPanel settings={gameState.settings} onUpdate={updateSetting} />
      )}

      {/* Start */}
      {isHost && (
        <Button
          size="lg"
          className="w-full"
          onClick={handleStartTeams}
          disabled={gameState.players.length < 2}
        >
          {gameState.players.length < 2
            ? 'Waiting for players...'
            : 'Set Up Teams'}
        </Button>
      )}

      {!isHost && (
        <p className="text-cream font-semibold text-center">
          Waiting for host to start...
        </p>
      )}
    </div>
  );
}

function SettingsPanel({
  settings,
  onUpdate,
}: {
  settings: RoomSettings;
  onUpdate: <K extends keyof RoomSettings>(
    key: K,
    value: RoomSettings[K]
  ) => void;
}) {
  const [showRounds, setShowRounds] = useState(false);
  const [showLetterPicker, setShowLetterPicker] = useState(false);

  return (
    <Card className="w-full">
      <h2 className="font-black text-lg text-soil mb-4">Game Settings</h2>
      <div className="flex flex-col gap-4">
        {/* Words per player */}
        <div className="flex items-center justify-between">
          <span className="font-bold text-sm">Words per player</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                onUpdate(
                  'wordsPerPlayer',
                  Math.max(1, settings.wordsPerPlayer - 1)
                )
              }
              className="w-8 h-8 rounded-full bg-parchment font-bold text-soil hover:bg-cream-dark transition-colors cursor-pointer"
              aria-label="Decrease words per player"
            >
              -
            </button>
            <span className="w-8 text-center font-black text-lg">
              {settings.wordsPerPlayer}
            </span>
            <button
              onClick={() =>
                onUpdate(
                  'wordsPerPlayer',
                  Math.min(8, settings.wordsPerPlayer + 1)
                )
              }
              className="w-8 h-8 rounded-full bg-parchment font-bold text-soil hover:bg-cream-dark transition-colors cursor-pointer"
              aria-label="Increase words per player"
            >
              +
            </button>
          </div>
        </div>

        {/* Turn duration */}
        <div className="flex items-center justify-between">
          <span className="font-bold text-sm">Turn duration</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                onUpdate(
                  'turnDuration',
                  Math.max(15, settings.turnDuration - 15)
                )
              }
              className="w-8 h-8 rounded-full bg-parchment font-bold text-soil hover:bg-cream-dark transition-colors cursor-pointer"
              aria-label="Decrease turn duration"
            >
              -
            </button>
            <span className="w-12 text-center font-black text-lg">
              {settings.turnDuration}s
            </span>
            <button
              onClick={() =>
                onUpdate(
                  'turnDuration',
                  Math.min(120, settings.turnDuration + 15)
                )
              }
              className="w-8 h-8 rounded-full bg-parchment font-bold text-soil hover:bg-cream-dark transition-colors cursor-pointer"
              aria-label="Increase turn duration"
            >
              +
            </button>
          </div>
        </div>

        {/* Starting letter */}
        <div>
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm">Starting letter</span>
            <button
              onClick={() => setShowLetterPicker(!showLetterPicker)}
              className="font-black text-lg text-eggplant hover:text-eggplant-light transition-colors cursor-pointer"
            >
              {settings.startingLetter ?? 'Random'}
            </button>
          </div>
          {showLetterPicker && (
            <div className="mt-2 flex flex-wrap gap-1">
              <button
                onClick={() => {
                  onUpdate('startingLetter', null);
                  setShowLetterPicker(false);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  settings.startingLetter === null
                    ? 'bg-eggplant text-white'
                    : 'bg-parchment text-soil hover:bg-cream-dark'
                }`}
              >
                Random
              </button>
              {LETTERS.map((letter) => (
                <button
                  key={letter}
                  onClick={() => {
                    onUpdate('startingLetter', letter);
                    setShowLetterPicker(false);
                  }}
                  className={`w-8 h-8 rounded-lg text-xs font-black cursor-pointer transition-all ${
                    settings.startingLetter === letter
                      ? 'bg-eggplant text-white'
                      : 'bg-parchment text-soil hover:bg-cream-dark'
                  }`}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Rounds */}
        <div>
          <button
            onClick={() => setShowRounds(!showRounds)}
            className="font-bold text-sm text-leaf-dark hover:text-leaf transition-colors cursor-pointer"
          >
            {showRounds ? 'Hide' : 'Customize'} Rounds
          </button>
          {showRounds && (
            <div className="mt-2 flex flex-col gap-2">
              {(['describe', 'charades', 'one-word'] as RoundType[]).map(
                (round) => {
                  const active = settings.rounds.includes(round);
                  return (
                    <button
                      key={round}
                      onClick={() => {
                        const newRounds = active
                          ? settings.rounds.filter((r) => r !== round)
                          : [...settings.rounds, round];
                        if (newRounds.length > 0) {
                          onUpdate('rounds', newRounds);
                        }
                      }}
                      className={`px-4 py-2 rounded-lg font-bold text-sm text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-leaf/15 text-leaf-dark border-2 border-leaf'
                          : 'bg-parchment/50 text-soil-light border-2 border-transparent'
                      }`}
                    >
                      {ROUND_LABELS[round]}
                    </button>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
