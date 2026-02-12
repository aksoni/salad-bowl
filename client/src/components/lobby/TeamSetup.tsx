import { motion } from 'motion/react';
import { socket } from '../../lib/socket';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';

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
    socket.emit('teams:randomize', undefined as never);
  };

  const handleConfirm = () => {
    socket.emit('teams:confirm', undefined as never);
  };

  return (
    <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-lg mx-auto w-full">
      <h1 className="text-2xl font-black text-soil">Set Up Teams</h1>

      {isHost && (
        <Button variant="ghost" size="sm" onClick={handleRandomize}>
          Shuffle Teams
        </Button>
      )}

      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Team Avocado */}
        <Card className="!bg-avocado/10 !border-avocado/30">
          <h3 className="font-black text-avocado-dark text-center mb-3">
            {gameState.teams[0]}
          </h3>
          <div className="flex flex-col gap-2">
            {team0.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-white rounded-xl px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar seed={player.avatarSeed} size={24} />
                  <span className="font-bold text-sm truncate">
                    {player.name}
                    {!player.connected && (
                      <span className="text-soil-light/50 ml-1">(away)</span>
                    )}
                  </span>
                </div>
                {isHost && (
                  <button
                    onClick={() => handleSwap(player.id, 1)}
                    className="text-xs font-bold text-tomato hover:text-tomato-dark cursor-pointer ml-1 shrink-0"
                    title={`Move to ${gameState.teams[1]}`}
                  >
                    →
                  </button>
                )}
              </motion.div>
            ))}
            {team0.length === 0 && (
              <p className="text-xs text-soil-light text-center py-2">
                No players
              </p>
            )}
          </div>
        </Card>

        {/* Team Tomato */}
        <Card className="!bg-tomato/10 !border-tomato/30">
          <h3 className="font-black text-tomato-dark text-center mb-3">
            {gameState.teams[1]}
          </h3>
          <div className="flex flex-col gap-2">
            {team1.map((player) => (
              <motion.div
                key={player.id}
                layout
                className="flex items-center justify-between bg-white rounded-xl px-3 py-2"
              >
                {isHost && (
                  <button
                    onClick={() => handleSwap(player.id, 0)}
                    className="text-xs font-bold text-avocado-dark hover:text-avocado cursor-pointer mr-1 shrink-0"
                    title={`Move to ${gameState.teams[0]}`}
                  >
                    ←
                  </button>
                )}
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar seed={player.avatarSeed} size={24} />
                  <span className="font-bold text-sm truncate">
                    {player.name}
                    {!player.connected && (
                      <span className="text-soil-light/50 ml-1">(away)</span>
                    )}
                  </span>
                </div>
              </motion.div>
            ))}
            {team1.length === 0 && (
              <p className="text-xs text-soil-light text-center py-2">
                No players
              </p>
            )}
          </div>
        </Card>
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
        <p className="text-soil-light font-semibold text-center">
          Host is arranging teams...
        </p>
      )}
    </div>
  );
}
