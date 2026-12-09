// Shared helpers for the server tests. Each test runs the real server (from source, on a free port,
// with its own rooms folder) and talks to it over socket.io the way the app does, so the tests cover
// what players would see. Test files run in parallel, each with its own servers.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The server's waits, shortened for tests (in a real game, 30 seconds and 2 minutes)
export const AWAY_WAIT = 3000;
export const GRACE = 6000;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Waits until check() is true, or fails the test after `ms`
export async function until(check, what, ms = 8000) {
  const giveUpAt = Date.now() + ms;
  while (!check()) {
    if (Date.now() > giveUpAt) throw new Error(`Timed out waiting for ${what}`);
    await sleep(20);
  }
}

// A folder for saved rooms, removed after the test
export function roomsFolder(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'salad-bowl-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Starts a server; it's killed at the end of the test if it's still running. Set SHOW_SERVER_LOG=1
// to see what it prints
export async function startServer(t, { roomsDir = roomsFolder(t), port } = {}) {
  port ??= await freePort();
  // node --import tsx, rather than the tsx command, so the server is one process: a signal sent to
  // it reaches the server itself
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      ROOMS_DIR: roomsDir,
      AWAY_WAIT_MS: String(AWAY_WAIT),
      DISCONNECT_GRACE_MS: String(GRACE),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const server = { port, url: `http://localhost:${port}`, roomsDir, log: '' };
  const record = (data) => {
    server.log += data;
    if (process.env.SHOW_SERVER_LOG) process.stderr.write(`[:${port}] ${data}`);
  };
  child.stdout.on('data', record);
  child.stderr.on('data', record);
  const stopped = () => child.exitCode !== null || child.signalCode !== null;
  // SIGTERM: told to stop (it saves first). SIGKILL: a crash
  server.stop = (signal = 'SIGTERM') =>
    new Promise((resolve) => {
      if (stopped()) return resolve();
      child.once('exit', resolve);
      child.kill(signal);
    });
  t.after(() => server.stop('SIGKILL'));
  await until(() => server.log.includes('running on port') || stopped(), 'the server to start', 20000);
  if (stopped()) throw new Error(`The server didn't start:\n${server.log}`);
  return server;
}

// A player's phone. It keeps one connection to the server and, like the app, rejoins with its latest
// session token whenever it connects. If the connection drops (a server stopping, say) it reconnects
// shortly, to `connectTo()` (the server's address unless a test routes it elsewhere). leave() is the
// phone going away (locked, or another app in front); comeBack() is it returning. `drops` and
// `rejoins` record the game as the phone saw it when it lost its connection, and when it got back in
export function player(t, server, name) {
  const c = { name, state: null, word: null, wordCount: 0, token: null, errors: [], away: false, drops: [], rejoins: [] };
  c.connectTo = () => server.url;
  c.connect = () => {
    c.away = false;
    c.url = c.connectTo();
    const socket = io(c.url, { transports: ['websocket'], forceNew: true, reconnection: false });
    c.s = socket;
    let rejoining = false;
    const reconnectSoon = () => {
      if (c.s === socket && !c.away) setTimeout(() => c.s === socket && !c.away && c.connect(), 300);
    };
    socket.on('connect', () => {
      if (!c.token) return;
      rejoining = true;
      socket.emit('room:rejoin', { sessionToken: c.token });
    });
    socket.on('disconnect', (reason) => {
      if (c.state) c.drops.push({ at: Date.now(), reason, scores: [...c.state.scores], bowlCount: c.state.bowlCount });
      reconnectSoon();
    });
    socket.on('connect_error', reconnectSoon);
    socket.on('game:state', (state) => {
      c.state = state;
      if (rejoining) {
        rejoining = false;
        c.rejoins.push({ at: Date.now(), url: c.url, scores: [...state.scores], bowlCount: state.bowlCount });
      }
    });
    socket.on('game:session', ({ sessionToken }) => {
      c.token = sessionToken;
    });
    socket.on('turn:word', ({ word }) => {
      c.word = word;
      c.wordCount++;
    });
    // The countdown arrives on its own, not as a full update
    socket.on('turn:tick', ({ timeRemaining }) => {
      if (c.state?.currentTurn) c.state.currentTurn.timeRemaining = timeRemaining;
    });
    socket.on('game:error', ({ message }) => c.errors.push(message));
  };
  c.emit = (event, data) => c.s.emit(event, data);
  c.me = () => c.state?.players.find((p) => p.id === c.s.id);
  c.isIn = () => c.s.connected && c.me()?.connected === true;
  c.until = (check, what, ms) => until(check, `${what} (seen by ${name})`, ms);
  c.leave = () => {
    c.away = true;
    c.leftAt = Date.now();
    c.s.disconnect();
  };
  c.comeBack = async () => {
    c.connect();
    await c.until(c.isIn, `${name} to be back`);
  };
  c.connect();
  t.after(() => {
    c.away = true;
    c.s.removeAllListeners();
    c.s.disconnect();
  });
  return c;
}

// A game set up by `names[0]` (the host), with everyone else joining. Options: teams (each player's
// team, in `names` order; otherwise the server shuffles them), and upTo, where to stop: 'lobby'
// (everyone's in), 'slips' (time to write slips), 'ready' (slips in, not started) or, by default,
// 'playing' (the first turn is waiting to start)
export async function newGame(t, server, options = {}) {
  const {
    names = ['Host', 'Alice', 'Bob', 'Carol'],
    wordsPerPlayer = 3,
    turnDuration = 60,
    teams,
    upTo = 'playing',
  } = options;
  const players = names.map((name) => player(t, server, name));
  const [host] = players;
  await until(() => players.every((c) => c.s.connected), 'everyone to connect');
  host.emit('room:create', { playerName: host.name });
  await host.until(() => host.state?.roomCode, 'the room');
  for (const c of players.slice(1)) c.emit('room:join', { roomCode: host.state.roomCode, playerName: c.name });
  await host.until(() => host.state.players.length === names.length, 'everyone to join');
  host.emit('room:settings', { settings: { turnDuration, wordsPerPlayer } });
  await host.until(
    () => host.state.settings.turnDuration === turnDuration && host.state.settings.wordsPerPlayer === wordsPerPlayer,
    'the settings',
  );

  const game = {
    players,
    host,
    code: host.state.roomCode,
    byName: (name) => players.find((c) => c.name === name),
    // The game as someone who's in it sees it (the host, unless they're away)
    watcher: () => players.find((c) => c.isIn()) ?? host,
    view: () => game.watcher().state,
    // Whose turn it is (by name, as they may be away) and their phone, if they're here
    upNext: () => game.view().players.find((p) => p.id === game.view().currentTurn?.clueGiverId)?.name,
    giver: () => players.find((c) => c.isIn() && c.s.id === game.view().currentTurn?.clueGiverId),
    teamOf: (name) => game.view().players.find((p) => p.name === name)?.teamIndex,
    player: (name) => game.view().players.find((p) => p.name === name),
  };
  if (upTo === 'lobby') return game;

  host.emit('teams:setup');
  await host.until(() => host.state.phase === 'teams', 'team setup');
  if (teams) {
    players.forEach((c, i) => host.emit('teams:swap', { playerId: c.s.id, teamIndex: teams[i] }));
    await host.until(() => players.every((c, i) => c.me()?.teamIndex === teams[i]), 'the teams');
  }
  host.emit('teams:confirm');
  await host.until(() => host.state.phase === 'word-submission', 'slip writing');
  if (upTo === 'slips') return game;

  const letter = host.state.settings.startingLetter;
  for (const c of players) {
    c.emit('words:submit', { words: Array.from({ length: wordsPerPlayer }, (_, i) => `${letter}${c.name} ${i + 1}`) });
  }
  await host.until(() => host.state.players.every((p) => p.wordsSubmitted), 'everyone\'s slips');
  if (upTo === 'ready') return game;
  host.emit('game:start');
  await host.until(() => host.state.phase === 'playing' && host.state.currentTurn, 'the first turn');
  return game;
}
