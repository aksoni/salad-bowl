import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import { PILL_BUTTON } from '../ui/styles';

const TEAM_ART = ['/img/avocado.svg', '/img/tomato.svg'];

function EditableTeamName({
  teamIndex,
  name,
  isHost,
  bannerClass,
}: {
  teamIndex: number;
  name: string;
  isHost: boolean;
  // Background color of the name banner; the text is cream so it reads on the wood table
  bannerClass: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const save = () => {
    const trimmed = draft.trim().slice(0, 24);
    if (trimmed && trimmed !== name) {
      socket.emit('teams:rename', { teamIndex, name: trimmed });
    } else {
      setDraft(name);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        className={`font-display font-semibold text-center w-full rounded-lg px-2 py-1 text-cream border-b-2 border-current outline-none text-base ${bannerClass}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value.slice(0, 24))}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
        maxLength={24}
        autoFocus
      />
    );
  }

  return (
    <h3
      className={`w-full font-display font-semibold text-base leading-tight text-center text-balance rounded-lg px-2 py-1 text-cream ${bannerClass} ${isHost ? 'cursor-pointer hover:brightness-110' : ''}`}
      onClick={() => { if (isHost) { setDraft(name); setEditing(true); } }}
      title={isHost ? 'Tap to rename' : undefined}
    >
      {name}
      {isHost && <PencilIcon />}
    </h3>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline-block w-3.5 h-3.5 ml-1 -mt-0.5 opacity-70" fill="currentColor" aria-hidden="true">
      <path d="M15.2 4.3l4.5 4.5L8.5 20H4v-4.5zM17 2.5a1.6 1.6 0 0 1 2.3 0l2.2 2.2a1.6 1.6 0 0 1 0 2.3l-1 1-4.5-4.5z" />
    </svg>
  );
}

function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21M18 14l3 3-3 3" />
      <path d="M3 17h3.5c1.2 0 2.1-.4 2.8-1M21 7h-3.5c-1.2 0-2.1.4-2.8 1M18 4l3 3-3 3" />
    </svg>
  );
}

// A team's mascot above its name
function TeamHeader({ teamIndex, children }: { teamIndex: number; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 mb-3">
      <img src={TEAM_ART[teamIndex]} alt="" className="h-14 w-auto drop-shadow-[0_3px_2px_rgba(0,0,0,0.3)]" />
      {children}
    </div>
  );
}

const MOVE_BUTTON =
  'w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-black text-base cursor-pointer transition-colors';

export function TeamSetup() {
  const { gameState, myId } = useGameStore();
  if (!gameState) return null;

  const isHost = gameState.players.find((p) => p.id === myId)?.isHost;
  const team0 = gameState.players.filter((p) => p.teamIndex === 0);
  const team1 = gameState.players.filter((p) => p.teamIndex === 1);

  const handleSwap = (playerId: string, toTeam: number) => {
    socket.emit('teams:swap', { playerId, teamIndex: toTeam });
  };

  const handleRandomize = () => {
    socket.emit('teams:randomize');
  };

  const handleConfirm = () => {
    socket.emit('teams:confirm');
  };

  return (
    <div className="flex-1 flex flex-col items-center px-4 pt-2 pb-6 gap-6 max-w-lg mx-auto w-full">
      <h1 className="font-display text-3xl font-bold text-cream">Set Up Teams</h1>

      {isHost && (
        <button onClick={handleRandomize} className={PILL_BUTTON}>
          <ShuffleIcon />
          Shuffle Teams
        </button>
      )}

      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Team Avocado */}
        <motion.div
          initial={{ x: -30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.1 }}
        >
        <Card className="!p-3 !bg-avocado/10 !border-avocado/30">
          <TeamHeader teamIndex={0}>
            <EditableTeamName
              teamIndex={0}
              name={gameState.teams[0]}
              isHost={!!isHost}
              bannerClass="bg-avocado-dark"
            />
          </TeamHeader>
          <div className="flex flex-col gap-2">
            {team0.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-cream rounded-lg pl-2 pr-1.5 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar seed={player.avatarSeed} size={24} />
                  <span className="font-bold text-sm truncate">
                    {player.name}
                    {!player.connected && (
                      <span className="text-soil-light ml-1">(away)</span>
                    )}
                  </span>
                </div>
                {isHost && (
                  <button
                    onClick={() => handleSwap(player.id, 1)}
                    className={`${MOVE_BUTTON} ml-1 bg-tomato/15 text-tomato-dark hover:bg-tomato/30`}
                    title={`Move to ${gameState.teams[1]}`}
                    aria-label={`Move ${player.name} to ${gameState.teams[1]}`}
                  >
                    →
                  </button>
                )}
              </motion.div>
            ))}
            {team0.length === 0 && (
              <p className="text-xs text-parchment text-center py-2">
                No players
              </p>
            )}
          </div>
        </Card>
        </motion.div>

        {/* Team Tomato */}
        <motion.div
          initial={{ x: 30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.2 }}
        >
        <Card className="!p-3 !bg-tomato/10 !border-tomato/30">
          <TeamHeader teamIndex={1}>
            <EditableTeamName
              teamIndex={1}
              name={gameState.teams[1]}
              isHost={!!isHost}
              bannerClass="bg-tomato"
            />
          </TeamHeader>
          <div className="flex flex-col gap-2">
            {team1.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-cream rounded-lg pl-1.5 pr-2 py-1.5"
              >
                {isHost && (
                  <button
                    onClick={() => handleSwap(player.id, 0)}
                    className={`${MOVE_BUTTON} mr-1 bg-avocado/15 text-avocado-dark hover:bg-avocado/30`}
                    title={`Move to ${gameState.teams[0]}`}
                    aria-label={`Move ${player.name} to ${gameState.teams[0]}`}
                  >
                    ←
                  </button>
                )}
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar seed={player.avatarSeed} size={24} />
                  <span className="font-bold text-sm truncate">
                    {player.name}
                    {!player.connected && (
                      <span className="text-soil-light ml-1">(away)</span>
                    )}
                  </span>
                </div>
              </motion.div>
            ))}
            {team1.length === 0 && (
              <p className="text-xs text-parchment text-center py-2">
                No players
              </p>
            )}
          </div>
        </Card>
        </motion.div>
      </div>

      {isHost && (
        <Button
          size="lg"
          className="w-full"
          onClick={handleConfirm}
          disabled={team0.length === 0 || team1.length === 0}
        >
          Confirm Teams
        </Button>
      )}

      {!isHost && (
        <p className="text-cream font-semibold text-center">
          Host is arranging teams...
        </p>
      )}
    </div>
  );
}
