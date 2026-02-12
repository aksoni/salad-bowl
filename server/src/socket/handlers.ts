import type { Server, Socket } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../../shared/types.js';
import { Room } from '../game/Room.js';

type IO = Server<ClientEvents, ServerEvents>;
type ClientSocket = Socket<ClientEvents, ServerEvents>;

const rooms = new Map<string, Room>();
const playerRooms = new Map<string, string>(); // socketId -> roomCode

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

function sendWordToClueGiver(socket: ClientSocket | IO, room: Room): void {
  if (room.currentWord && room.currentTurn) {
    const target = 'to' in socket
      ? (socket as IO).to(room.currentTurn.clueGiverId)
      : socket;
    target.emit('turn:word', { word: room.currentWord.text });
  }
}

function startTurnTimer(io: IO, room: Room): void {
  if (room.turnTimer) clearInterval(room.turnTimer);

  room.turnTimer = setInterval(() => {
    if (!room.currentTurn || !room.currentTurn.isActive) {
      if (room.turnTimer) clearInterval(room.turnTimer);
      return;
    }

    room.currentTurn.timeRemaining--;
    io.to(room.code).emit('turn:tick', {
      timeRemaining: room.currentTurn.timeRemaining,
    });

    if (room.currentTurn.timeRemaining <= 0) {
      room.endTurn();
      room.setupNextTurn();
      broadcastState(io, room);
    }
  }, 1000);
}

export function registerHandlers(io: IO, socket: ClientSocket): void {
  socket.on('room:create', ({ playerName }) => {
    const code = generateRoomCode();
    const room = new Room(code);
    room.addPlayer(socket.id, playerName, true);
    rooms.set(code, room);
    playerRooms.set(socket.id, code);

    socket.join(code);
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

    room.addPlayer(socket.id, playerName, false);
    playerRooms.set(socket.id, code);

    socket.join(code);
    broadcastState(io, room);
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

  socket.on('teams:confirm', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    // Validate at least 1 player per team
    if (room.getTeamPlayers(0).length === 0 || room.getTeamPlayers(1).length === 0) {
      socket.emit('game:error', { message: 'Each team needs at least one player' });
      return;
    }

    room.phase = 'word-submission';

    // Assign a random starting letter if not set
    if (room.settings.startingLetter === null) {
      const letters = 'ABCDEFGHIJKLMNOPRSTW';
      room.settings.startingLetter =
        letters[Math.floor(Math.random() * letters.length)];
    }

    broadcastState(io, room);
  });

  socket.on('words:submit', ({ words }) => {
    const room = getRoomForPlayer(socket.id);
    if (!room || room.phase !== 'word-submission') return;

    room.submitWords(socket.id, words);
    broadcastState(io, room);
  });

  socket.on('game:start', () => {
    const room = getRoomForPlayer(socket.id);
    if (!room || !isHost(socket.id, room)) return;

    if (!room.allWordsSubmitted()) {
      socket.emit('game:error', { message: 'Not all players have submitted words' });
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

    const guessedWord = room.markCorrect();

    if (room.bowl.length === 0) {
      // Round is over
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

  // Handle disconnect
  socket.on('disconnect', () => {
    const roomCode = playerRooms.get(socket.id);
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    if (!room) return;

    room.removePlayer(socket.id);
    playerRooms.delete(socket.id);

    if (room.players.length === 0) {
      // Clean up empty room
      if (room.turnTimer) clearInterval(room.turnTimer);
      rooms.delete(roomCode);
    } else {
      broadcastState(io, room);
    }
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
