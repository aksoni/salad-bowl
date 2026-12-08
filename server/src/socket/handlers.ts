import type { Server, Socket } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../../shared/types.js';
import { Room } from '../game/Room.js';

type IO = Server<ClientEvents, ServerEvents>;
type ClientSocket = Socket<ClientEvents, ServerEvents>;

const rooms = new Map<string, Room>();
const playerRooms = new Map<string, string>(); // socketId -> roomCode

// Disconnect timers: playerId -> timeout (remove after 2 min if no reconnect)
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

const DISCONNECT_GRACE_PERIOD = 2 * 60 * 1000; // 2 minutes
const ROOM_CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes
const ROOM_INACTIVE_THRESHOLD = 30 * 60 * 1000; // 30 minutes

const ALLOWED_EMOJIS = ['🔥', '👏', '😂', '😮', '💀', '🎉'];
const reactionTimestamps = new Map<string, number[]>(); // socketId -> timestamps

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code: string;
  do {
    code = Array.from({ length: 4 }, () =>
      chars[Math.floor(Math.random() * chars.length)]
    ).join('');
  } while (rooms.has(code));
  return code;
}

function broadcastState(io: IO, room: Room): void {
  io.to(room.code).emit('game:state', room.getPublicState());
}

function sendWordToClueGiver(io: IO, room: Room): void {
  if (room.currentWord && room.currentTurn) {
    io.to(room.currentTurn.clueGiverId).emit('turn:word', {
      word: room.currentWord.text,
    });
  }
}

function startTurnTimer(io: IO, room: Room): void {
  if (room.turnTimer) clearInterval(room.turnTimer);

  room.turnTimer = setInterval(() => {
    if (!room.currentTurn || !room.currentTurn.isActive) {
      if (room.turnTimer) clearInterval(room.turnTimer);
      return;
    }

    // Don't tick if paused
    if (room.currentTurn.isPaused) return;

    room.currentTurn.timeRemaining--;
    io.to(room.code).emit('turn:tick', {
      timeRemaining: room.currentTurn.timeRemaining,
    });

    if (room.currentTurn.timeRemaining <= 0) {
      room.endTurn('time-up');
      room.setupNextTurn();
      broadcastState(io, room);
    }
  }, 1000);
}

export function registerHandlers(io: IO, socket: ClientSocket): void {
  socket.on('room:create', ({ playerName }) => {
    const code = generateRoomCode();
    const room = new Room(code);
    const { sessionToken } = room.addPlayer(socket.id, playerName, true);
    rooms.set(code, room);
    playerRooms.set(socket.id, code);

    socket.join(code);
    socket.emit('game:session', { sessionToken });
    broadcastState(io, room);
  });

  socket.on('room:join', ({ roomCode, playerName }) => {
    const code = roomCode.toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      socket.emit('game:error', { message: 'Room not found' });
      return;
    }

    if (room.phase !== 'lobby') {
      socket.emit('game:error', { message: 'Game already in progress' });
      return;
    }

    const { sessionToken } = room.addPlayer(socket.id, playerName, false);
    playerRooms.set(socket.id, code);

    socket.join(code);
    socket.emit('game:session', { sessionToken });
    broadcastState(io, room);
  });

  socket.on('room:rejoin', ({ sessionToken }) => {
    // Try to find which room this token belongs to
    for (const [code, room] of rooms) {
      // The grace-period timer is keyed by the old socket ID, so look it up before reconnecting
      const oldId = room.sessionTokens.get(sessionToken);
      const player = room.reconnectPlayer(sessionToken, socket.id);
      if (player) {
        if (oldId) {
          const timer = disconnectTimers.get(oldId);
          if (timer) {
            clearTimeout(timer);
            disconnectTimers.delete(oldId);
          }
          playerRooms.delete(oldId);
        }

        playerRooms.set(socket.id, code);
        socket.join(code);

        // Send new session token
        const newToken = room.getNewSessionToken(socket.id);
        if (newToken) {
          socket.emit('game:session', { sessionToken: newToken });
        }

        // If the turn was paused because this player disconnected, resume
        if (
          room.currentTurn?.isPaused &&
          room.currentTurn.clueGiverId === socket.id
        ) {
          room.resumeTurn();
          startTurnTimer(io, room);
          sendWordToClueGiver(io, room);
        }

        broadcastState(io, room);
        return;
      }
    }

    socket.emit('game:error', { message: 'Session expired. Please rejoin.' });
  });

  socket.on('room:settings', ({ settings }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.updateSettings(settings);
    broadcastState(io, room);
  });

  socket.on('teams:setup', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    if (room.players.length < 2) {
      socket.emit('game:error', { message: 'Need at least 2 players' });
      return;
    }

    room.autoBalanceTeams();
    room.phase = 'teams';
    broadcastState(io, room);
  });

  socket.on('teams:swap', ({ playerId, teamIndex }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.swapPlayerTeam(playerId, teamIndex);
    broadcastState(io, room);
  });

  socket.on('teams:randomize', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.autoBalanceTeams();
    broadcastState(io, room);
  });

  socket.on('teams:confirm', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    // Validate at least 1 player per team
    if (
      room.getTeamPlayers(0).length === 0 ||
      room.getTeamPlayers(1).length === 0
    ) {
      socket.emit('game:error', {
        message: 'Each team needs at least one player',
      });
      return;
    }

    room.phase = 'word-submission';

    room.pickStartingLetterIfRandom();

    broadcastState(io, room);
  });

  socket.on('teams:rename', ({ teamIndex, name }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.renameTeam(teamIndex, name);
    broadcastState(io, room);
  });

  socket.on('reaction:send', ({ emoji }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || room.phase !== 'playing') return;
    if (!ALLOWED_EMOJIS.includes(emoji)) return;

    // Rate limit: max 2 per second per player
    const now = Date.now();
    const timestamps = reactionTimestamps.get(socket.id) ?? [];
    const recent = timestamps.filter((t) => now - t < 1000);
    if (recent.length >= 2) return;
    recent.push(now);
    reactionTimestamps.set(socket.id, recent);

    const player = room.getPlayer(socket.id);
    if (!player) return;

    io.to(room.code).emit('reaction:broadcast', {
      emoji,
      playerName: player.name,
    });
  });

  socket.on('words:submit', ({ words }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || room.phase !== 'word-submission') return;

    const result = room.submitWords(socket.id, words);
    if (!result.success) {
      socket.emit('game:error', { message: result.error! });
      return;
    }
    broadcastState(io, room);
  });

  socket.on('game:start', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    if (!room.allWordsSubmitted()) {
      socket.emit('game:error', {
        message: 'Not all players have submitted words',
      });
      return;
    }

    room.startGame();
    broadcastState(io, room);
  });

  socket.on('turn:start', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !room.currentTurn) return;

    if (socket.id !== room.currentTurn.clueGiverId) return;

    room.startTurn();
    sendWordToClueGiver(io, room);
    startTurnTimer(io, room);
    broadcastState(io, room);
  });

  socket.on('turn:correct', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !room.currentTurn || !room.currentTurn.isActive) return;
    if (socket.id !== room.currentTurn.clueGiverId) return;

    room.markCorrect();

    if (room.onlySkippedWordsLeft) {
      room.endTurn('out-of-words');
      room.setupNextTurn();
      broadcastState(io, room);
    } else if (room.bowl.length === 0) {
      room.endRound();
      broadcastState(io, room);
    } else {
      sendWordToClueGiver(io, room);
      broadcastState(io, room);
    }
  });

  socket.on('turn:skip', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !room.currentTurn || !room.currentTurn.isActive) return;
    if (socket.id !== room.currentTurn.clueGiverId) return;

    room.skipWord();
    sendWordToClueGiver(io, room);
    broadcastState(io, room);
  });

  socket.on('turn:end', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !room.currentTurn) return;
    // Only the clue giver (or the host, to unstick a game) can end someone's turn
    if (socket.id !== room.currentTurn.clueGiverId && !isHost(socket.id, room)) return;

    room.endTurn();
    room.setupNextTurn();
    broadcastState(io, room);
  });

  socket.on('round:next', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.advanceToNextRound();
    broadcastState(io, room);
  });

  socket.on('game:playAgain', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.resetForNewGame();
    broadcastState(io, room);
  });

  socket.on('score:adjust', ({ teamIndex, delta }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    room.adjustScore(teamIndex, delta);
    broadcastState(io, room);
  });

  // Dev-only: quick start with bots for testing
  socket.on('dev:quickstart', ({ playerName, phase = 'play' }) => {
    const code = generateRoomCode();
    const room = new Room(code);

    // Add the real player as host
    const { sessionToken } = room.addPlayer(socket.id, playerName, true);
    rooms.set(code, room);
    playerRooms.set(socket.id, code);
    socket.join(code);
    socket.emit('game:session', { sessionToken });

    // Add 3 bot players
    const botNames = ['Bot Alice', 'Bot Bob', 'Bot Carol'];
    for (const name of botNames) {
      const botId = `bot-${name.toLowerCase().replace(' ', '-')}-${code}`;
      room.addPlayer(botId, name, false);
    }

    // Put real player on team 0 first, bots fill around them
    room.players[0].teamIndex = 0; // Dev (you)
    room.players[1].teamIndex = 1; // Bot Alice
    room.players[2].teamIndex = 0; // Bot Bob (your teammate)
    room.players[3].teamIndex = 1; // Bot Carol

    // Set a starting letter
    room.settings.startingLetter = 'S';

    if (phase === 'words') {
      // Stop at word submission
      room.phase = 'word-submission';
      broadcastState(io, room);
      return;
    }

    // Submit words for all players (including the real player)
    const sampleWords = [
      'Spaghetti', 'Superman', 'Sunflower', 'Skateboard', 'Saxophone',
      'Snowman', 'Safari', 'Sushi', 'Submarine', 'Strawberry',
      'Spider', 'Symphony',
    ];
    let wordIdx = 0;
    for (const player of room.players) {
      const words: string[] = [];
      for (let i = 0; i < room.settings.wordsPerPlayer; i++) {
        words.push(sampleWords[wordIdx % sampleWords.length]);
        wordIdx++;
      }
      room.submitWords(player.id, words);
    }

    // Start the game
    room.startGame();
    broadcastState(io, room);
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    const roomCode = playerRooms.get(socket.id);
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    if (!room) return;

    const player = room.getPlayer(socket.id);
    if (!player) return;

    // In every phase, lobby included: mark as disconnected and start the grace period,
    // so a refresh or a phone locking doesn't drop the player (or the host) from the room
    room.disconnectPlayer(socket.id);

    // If this player was the active clue giver, pause the turn
    if (
      room.currentTurn?.isActive &&
      room.currentTurn.clueGiverId === socket.id
    ) {
      room.pauseTurn();
    }

    broadcastState(io, room);

    // Start grace period timer — remove player if they don't reconnect
    const timer = setTimeout(() => {
      disconnectTimers.delete(socket.id);

      const currentRoom = rooms.get(roomCode);
      if (!currentRoom) return;

      currentRoom.removePlayer(socket.id);
      playerRooms.delete(socket.id);

      if (!currentRoom.hasConnectedPlayers()) {
        if (currentRoom.turnTimer) clearInterval(currentRoom.turnTimer);
        rooms.delete(roomCode);
      } else {
        // If the removed player was the clue giver, whether mid-turn (paused) or still waiting
        // to start, move the game on; otherwise nobody else can start a turn and it's stuck
        if (
          currentRoom.phase === 'playing' &&
          currentRoom.currentTurn?.clueGiverId === socket.id
        ) {
          currentRoom.replaceLeavingClueGiver();
        }
        broadcastState(io, currentRoom);
      }
    }, DISCONNECT_GRACE_PERIOD);

    disconnectTimers.set(socket.id, timer);
  });
}

function getRoomForPlayer(socketId: string): Room | undefined {
  const roomCode = playerRooms.get(socketId);
  if (!roomCode) return undefined;
  return rooms.get(roomCode);
}

function isHost(socketId: string, room: Room): boolean {
  const player = room.getPlayer(socketId);
  return player?.isHost ?? false;
}

export function startRoomCleanup(): void {
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (
        !room.hasConnectedPlayers() &&
        now - room.lastActivity > ROOM_INACTIVE_THRESHOLD
      ) {
        if (room.turnTimer) clearInterval(room.turnTimer);
        rooms.delete(code);
        console.log(`Cleaned up inactive room: ${code}`);
      }
    }
  }, ROOM_CLEANUP_INTERVAL);
}
