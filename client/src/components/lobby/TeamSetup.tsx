import { useState } from 'react';
import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';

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
        className={`font-black text-center mb-3 w-full rounded-md px-2 py-1 text-cream border-b-2 border-current outline-none text-base ${bannerClass}`}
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
      className={`font-black text-center mb-3 rounded-md px-2 py-1 text-cream ${bannerClass} ${isHost ? 'cursor-pointer hover:brightness-110' : ''}`}
      onClick={() => { if (isHost) { setDraft(name); setEditing(true); } }}
      title={isHost ? 'Click to rename' : undefined}
    >
      {name}
      {isHost && <span className="ml-1 text-xs opacity-50">✏️</span>}
    </h3>
  );
}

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
      <h1 className="text-2xl font-black text-cream">Set Up Teams</h1>

      {isHost && (
        <Button variant="ghost" size="sm" onClick={handleRandomize}>
          Shuffle Teams
        </Button>
      )}

      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Team Avocado */}
        <motion.div
          initial={{ x: -30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.1 }}
        >
        <Card className="!bg-avocado/10 !border-avocado/30">
          <EditableTeamName
            teamIndex={0}
            name={gameState.teams[0]}
            isHost={!!isHost}
            bannerClass="bg-avocado-dark"
          />
          <div className="flex flex-col gap-2">
            {team0.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-cream rounded-lg px-3 py-2"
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
                    className="text-xs font-bold text-tomato hover:text-tomato-dark cursor-pointer ml-1 shrink-0"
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
        <Card className="!bg-tomato/10 !border-tomato/30">
          <EditableTeamName
            teamIndex={1}
            name={gameState.teams[1]}
            isHost={!!isHost}
            bannerClass="bg-tomato"
          />
          <div className="flex flex-col gap-2">
            {team1.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-cream rounded-lg px-3 py-2"
              >
                {isHost && (
                  <button
                    onClick={() => handleSwap(player.id, 0)}
                    className="text-xs font-bold text-avocado-dark hover:text-avocado cursor-pointer mr-1 shrink-0"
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
