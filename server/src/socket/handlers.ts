import type { Server, Socket } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../../shared/types.js';
import { Room } from '../game/Room.js';
import {
  forgetRoom,
  handOverRooms,
  hasHandedOver,
  isSaved,
  joinServers,
  loadRoom,
  loadRoomWithSession,
  olderServersGone,
  saveSoon,
  sweepSavedRooms,
} from '../game/persist.js';

type IO = Server<ClientEvents, ServerEvents>;
type ClientSocket = Socket<ClientEvents, ServerEvents>;

const rooms = new Map<string, Room>();
const playerRooms = new Map<string, string>(); // socketId -> roomCode

// Disconnect timers: playerId -> timeout (remove after 2 min if no reconnect, before the game)
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
// During a game: playerId -> timeout (move their turn or host role on if they're not back)
const awayTimers = new Map<string, ReturnType<typeof setTimeout>>();

// The tests shorten these two waits (see server/test/harness.mjs)
const DISCONNECT_GRACE_PERIOD = Number(process.env.DISCONNECT_GRACE_MS) || 2 * 60 * 1000; // 2 minutes
const AWAY_WAIT = Number(process.env.AWAY_WAIT_MS) || 30 * 1000; // 30 seconds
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
  } while (rooms.has(code) || isSaved(code));
  return code;
}

function broadcastState(io: IO, room: Room): void {
  io.to(room.code).emit('game:state', room.getPublicState());
  saveSoon(room);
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
    saveSoon(room);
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

  socket.on('room:join', async ({ roomCode, playerName }) => {
    const code = roomCode.toUpperCase();
    if (!rooms.has(code)) {
      // Perhaps a room saved by another server: once it has handed over, if it's still running
      await olderServersGone();
      if (hasHandedOver() || !socket.connected) return;
    }
    const room = rooms.get(code) ?? adoptSavedRoom(io, loadRoom(code));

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

  socket.on('room:rejoin', async ({ sessionToken }) => {
    // The room this session belongs to: one in memory, or else one saved by another server, which
    // has stopped or is handing over to this one (see persist.ts)
    const rejoinInMemory = () => [...rooms.values()].some((room) => rejoinRoom(io, socket, room, sessionToken));
    if (rejoinInMemory()) return;
    await olderServersGone();
    if (hasHandedOver() || !socket.connected) return;
    // Another player's rejoin may have read the room in the meantime
    if (rejoinInMemory()) return;
    const saved = adoptSavedRoom(io, loadRoomWithSession(sessionToken, (code) => rooms.has(code)));
    if (saved && rejoinRoom(io, socket, saved, sessionToken)) return;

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
    // Back in the lobby, anyone still away gets the usual grace period again
    for (const player of room.players) {
      if (!player.connected && !disconnectTimers.has(player.id)) {
        startRemovalTimer(io, room.code, player.id);
      }
    }
    broadcastState(io, room);
  });

  socket.on('connection:check', (ack) => {
    if (typeof ack === 'function') ack();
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

    // Mark as away rather than removing, so a refresh, a phone locking or a switch to another
    // app doesn't drop the player (or the host) from the room
    room.disconnectPlayer(socket.id);

    // If this player was the active clue giver, pause the turn
    if (
      room.currentTurn?.isActive &&
      room.currentTurn.clueGiverId === socket.id
    ) {
      room.pauseTurn();
    }

    // Before the game they're removed if they're not back within the grace period. During it
    // they keep their place, but a turn or host role waiting on them moves on after AWAY_WAIT
    startRemovalTimer(io, roomCode, socket.id);
    if (room.gameUnderWay) startAwayTimer(io, room, socket.id);

    broadcastState(io, room);
  });
}

// Puts a returning player back in their room, if the session is one of its players'
function rejoinRoom(io: IO, socket: ClientSocket, room: Room, sessionToken: string): boolean {
  // The grace-period timer is keyed by the old socket ID, so look it up before reconnecting
  const oldId = room.sessionTokens.get(sessionToken);
  const player = room.reconnectPlayer(sessionToken, socket.id);
  if (!player) return false;

  if (oldId) {
    clearPlayerTimers(oldId);
    playerRooms.delete(oldId);
  }
  if (room.currentTurn?.clueGiverId === socket.id) room.turnPassesAt = null;

  playerRooms.set(socket.id, room.code);
  socket.join(room.code);

  // Send new session token
  const newToken = room.getNewSessionToken(socket.id);
  if (newToken) {
    socket.emit('game:session', { sessionToken: newToken });
  }

  // If the turn was paused because this player disconnected (or the server restarted), resume
  if (room.currentTurn?.isPaused && room.currentTurn.clueGiverId === socket.id) {
    room.resumeTurn();
    startTurnTimer(io, room);
    sendWordToClueGiver(io, room);
  }

  // Anyone still away gets the usual wait again if theirs ran out while nobody was here (everyone's
  // phone away for a break, say), so a turn or host role left with someone who doesn't come back
  // moves on to someone who has
  if (room.gameUnderWay) {
    for (const p of room.players) {
      if (!p.connected && !awayTimers.has(p.id)) startAwayTimer(io, room, p.id);
    }
  }

  broadcastState(io, room);
  return true;
}

// A room read back from its file after the server restarted. Its players are all away until they
// rejoin, so each gets the timers they'd get on disconnecting
function adoptSavedRoom(io: IO, room: Room | null): Room | undefined {
  if (!room || hasHandedOver()) return undefined;
  rooms.set(room.code, room);
  for (const player of room.players) {
    startRemovalTimer(io, room.code, player.id);
    if (room.gameUnderWay) startAwayTimer(io, room, player.id);
  }
  console.log(`Restored room ${room.code}`);
  return room;
}

function startRemovalTimer(io: IO, roomCode: string, playerId: string): void {
  const timer = setTimeout(() => {
    disconnectTimers.delete(playerId);

    const room = rooms.get(roomCode);
    // Once the game is under way, away players keep their place until Play Again, which starts
    // this timer again for anyone still away
    if (!room || room.gameUnderWay) return;

    room.removePlayer(playerId);
    playerRooms.delete(playerId);

    if (!room.hasConnectedPlayers()) {
      if (room.turnTimer) clearInterval(room.turnTimer);
      rooms.delete(roomCode);
      forgetRoom(roomCode);
    } else {
      broadcastState(io, room);
    }
  }, DISCONNECT_GRACE_PERIOD);

  disconnectTimers.set(playerId, timer);
}

function startAwayTimer(io: IO, room: Room, playerId: string): void {
  if (room.phase === 'playing' && room.currentTurn?.clueGiverId === playerId) {
    room.turnPassesAt = Date.now() + AWAY_WAIT;
  }

  const timer = setTimeout(() => {
    awayTimers.delete(playerId);
    // A player who came back has a new id (and this timer was cancelled), so still finding them
    // under this id means they're still away
    const player = room.getPlayer(playerId);
    if (rooms.get(room.code) !== room || !player || player.connected || !room.gameUnderWay) return;

    let changed = room.handHostOver(playerId);
    if (room.phase === 'playing' && room.currentTurn?.clueGiverId === playerId) {
      room.passTurnFromAwayClueGiver();
      changed = true;
    }
    if (changed) broadcastState(io, room);
  }, AWAY_WAIT);

  awayTimers.set(playerId, timer);
}

function clearPlayerTimers(playerId: string): void {
  for (const timers of [disconnectTimers, awayTimers]) {
    const timer = timers.get(playerId);
    if (timer) {
      clearTimeout(timer);
      timers.delete(playerId);
    }
  }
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

// Joins the servers sharing the rooms folder, ready to hand this one's games over to a newer one:
// saved, out of memory, and their players sent on to reconnect (see persist.ts)
export function startHandover(io: IO): void {
  joinServers(() => {
    if (hasHandedOver()) return;
    for (const room of rooms.values()) {
      if (room.turnTimer) clearInterval(room.turnTimer);
    }
    for (const timers of [disconnectTimers, awayTimers]) {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    }
    handOverRooms();
    const count = rooms.size;
    rooms.clear();
    playerRooms.clear();
    // Closing the connection itself, rather than disconnecting: phones reconnect after a dropped
    // connection, but take a disconnect as meant and stay off
    for (const socket of io.sockets.sockets.values()) socket.conn.close();
    console.log(`Handed ${count} room(s) over to a newer server`);
  });
}

export function startRoomCleanup(): void {
  const inMemory = (code: string) => rooms.has(code);
  sweepSavedRooms(inMemory);
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (
        !room.hasConnectedPlayers() &&
        now - room.lastActivity > ROOM_INACTIVE_THRESHOLD
      ) {
        if (room.turnTimer) clearInterval(room.turnTimer);
        rooms.delete(code);
        forgetRoom(code);
        console.log(`Cleaned up inactive room: ${code}`);
      }
    }
    sweepSavedRooms(inMemory);
  }, ROOM_CLEANUP_INTERVAL);
}
