import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import { canShare, copyText, isLocalOnlyAddress, shareLink } from '../../lib/share';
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
    <div className="flex-1 flex flex-col items-center px-4 pt-2 pb-6 gap-6 max-w-lg mx-auto w-full">
      <RoomInvite roomCode={gameState.roomCode} />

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

const PILL_BUTTON =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cream/15 border-2 border-parchment/40 text-cream font-bold text-sm hover:bg-cream/25 transition-colors cursor-pointer';

// The room code, with ways to get friends in: a QR code to scan off this phone, and a link to send
function RoomInvite({ roomCode }: { roomCode: string }) {
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/join/${roomCode}`;
  const share = canShare();
  const localOnly = isLocalOnlyAddress();

  const handleSend = async () => {
    if (share) {
      await shareLink(url, `Join my Salad Bowl game! Room code ${roomCode}`);
    } else if (await copyText(url)) {
      setCopied(true);
    }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="text-center"
    >
      <p className="text-sm font-bold text-parchment uppercase tracking-wider">
        Room Code
      </p>
      {/* The letter spacing also trails the last letter, so pad the left to keep it centred */}
      <p className="text-5xl font-black tracking-[0.2em] pl-[0.2em] text-cream">{roomCode}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button onClick={() => setShowQr(true)} className={PILL_BUTTON}>
          <QrIcon />
          Show QR code
        </button>
        <button onClick={handleSend} className={PILL_BUTTON}>
          <LinkIcon />
          {share ? 'Share invite' : copied ? 'Link copied!' : 'Copy link'}
        </button>
      </div>
      {localOnly && (
        <p className="text-xs text-parchment mt-2 max-w-xs mx-auto">
          <LocalOnlyNote />
        </p>
      )}

      <AnimatePresence>
        {showQr && (
          <QrOverlay url={url} roomCode={roomCode} localOnly={localOnly} onClose={() => setShowQr(false)} />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function LocalOnlyNote() {
  return (
    <>
      Phones can't open "localhost" links. Open this page at your computer's network address (the
      "Network" line in the terminal) and invite people from there.
    </>
  );
}

function QrOverlay({
  url,
  roomCode,
  localOnly,
  onClose,
}: {
  url: string;
  roomCode: string;
  localOnly: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Scan to join"
        className="bg-cream rounded-2xl p-6 text-center w-full max-w-xs shadow-xl"
        initial={{ scale: 0.9, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="font-black text-xl text-soil">Scan to join</p>
        <p className="text-sm text-soil-light">Point a phone's camera at the code</p>
        <div className="bg-white rounded-xl p-3 mt-4 inline-block">
          <QRCodeSVG value={url} size={220} marginSize={0} fgColor="#3d2c34" title={`Join room ${roomCode}`} />
        </div>
        <p className="mt-3 font-black text-2xl tracking-[0.2em] pl-[0.2em] text-eggplant">{roomCode}</p>
        {localOnly && (
          <p className="text-xs text-tomato-dark font-semibold mt-2">
            <LocalOnlyNote />
          </p>
        )}
        <Button className="w-full mt-4" onClick={onClose} autoFocus>
          Done
        </Button>
      </motion.div>
    </motion.div>
  );
}

function QrIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
      <path d="M3 3h8v8H3zm2 2v4h4V5zM13 3h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zM13 13h3v3h-3zM18 13h3v3h-3zM13 18h3v3h-3zM18 18h3v3h-3z" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </svg>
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
