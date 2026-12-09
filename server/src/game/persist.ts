import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { Room, type RoomSnapshot } from './Room.js';

// Each room is saved to a file shortly after it changes, so a game carries on through a server
// restart (a deploy, or Azure restarting the app): its players' phones reconnect and rejoin, and
// the new server reads the room back then (see handlers.ts). Not when it starts: Azure starts the
// new server well before it switches players over, while the old one is still running games.
// On Azure, /home is the app's own storage, kept across restarts and deploys (which replace only
// /home/site/wwwroot). Elsewhere, a temporary folder
const DIR =
  process.env.ROOMS_DIR ??
  (process.env.WEBSITE_SITE_NAME ? '/home/data/salad-bowl/rooms' : path.join(os.tmpdir(), 'salad-bowl-rooms'));
const SAVE_DELAY = 250;
// Rooms in memory go 30 minutes after everyone's left (handlers.ts). A saved room nobody has come
// back to in this long won't be wanted either
const KEEP_FOR = 12 * 60 * 60 * 1000;

const unsaved = new Map<string, { room: Room; timer: ReturnType<typeof setTimeout> }>();

// Room codes are 4 capital letters; anything else (a code typed into Join) has no file
function fileFor(code: string): string | null {
  return /^[A-Z]{4}$/.test(code) ? path.join(DIR, `${code}.json`) : null;
}

export function saveSoon(room: Room): void {
  if (handedOver || unsaved.has(room.code)) return;
  unsaved.set(room.code, { room, timer: setTimeout(() => save(room), SAVE_DELAY) });
}

function save(room: Room): void {
  unsaved.delete(room.code);
  const file = fileFor(room.code);
  if (!file) return;
  try {
    writeWhole(file, JSON.stringify(room.snapshot()));
  } catch (err) {
    console.error(`Couldn't save room ${room.code}:`, err);
  }
}

// Written in full, then put in place, so a reader never sees half a file
function writeWhole(file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}

// The server is about to stop: save every room with changes not yet written
export function saveAllNow(): void {
  for (const { room, timer } of [...unsaved.values()]) {
    clearTimeout(timer);
    save(room);
  }
}

export function forgetRoom(code: string): void {
  if (handedOver) return;
  const pending = unsaved.get(code);
  if (pending) {
    clearTimeout(pending.timer);
    unsaved.delete(code);
  }
  const file = fileFor(code);
  if (file) rmSync(file, { force: true });
}

export function isSaved(code: string): boolean {
  const file = fileFor(code);
  return file !== null && existsSync(file);
}

function read(file: string): RoomSnapshot | null {
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as RoomSnapshot;
    if (saved.version !== 1) return null;
    if (Date.now() - saved.lastActivity > KEEP_FOR) {
      rmSync(file, { force: true });
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

export function loadRoom(code: string): Room | null {
  const file = fileFor(code);
  const saved = file && existsSync(file) ? read(file) : null;
  return saved ? Room.restore(saved) : null;
}

// The saved room a returning player's session belongs to, skipping rooms already in memory
export function loadRoomWithSession(sessionToken: string, inMemory: (code: string) => boolean): Room | null {
  for (const name of savedNames()) {
    const code = name.slice(0, -'.json'.length);
    if (inMemory(code)) continue;
    const saved = read(path.join(DIR, name));
    if (saved?.sessionTokens.some(([token]) => token === sessionToken)) return Room.restore(saved);
  }
  return null;
}

// Clears out saved rooms nobody came back to (read() removes those past KEEP_FOR). Rooms in memory
// are left alone: their files are kept up to date, and go when the room does
export function sweepSavedRooms(inMemory: (code: string) => boolean): void {
  for (const name of savedNames()) {
    if (!inMemory(name.slice(0, -'.json'.length))) read(path.join(DIR, name));
  }
}

function savedNames(): string[] {
  try {
    return readdirSync(DIR).filter((name) => /^[A-Z]{4}\.json$/.test(name));
  } catch {
    return [];
  }
}

// ---- Handing games over to a newer server
// On a deploy or restart Azure runs the new server alongside the old one: while the new one warms
// up (the old one has every player), then for about 20 seconds after it starts sending new
// connections to the new one, until it stops the old one. A phone reconnecting in those seconds
// would reach the new server while everyone else is still on the old, and get its own copy of the
// game read from the file; and whatever happened on the old server after that would be lost when
// the others moved over. So when the new server gets its first player, it asks the old one to hand
// over: the old server saves every game, stops writing, and disconnects its players, who reconnect
// to the new server. Which waits for that before it reads any game.
// Servers find each other through files in the rooms folder (shared by both on Azure). This is for
// one server at a time, as the game is: its rooms live in one server's memory
const SERVERS = path.join(DIR, 'servers');
const TAKEOVER = path.join(SERVERS, 'takeover.json');
const me = { id: randomUUID(), startedAt: Date.now() };
const myFile = path.join(SERVERS, `${me.id}.json`);
// Each server says it's running every 2 seconds, so one that stopped without a word (crashed, or
// killed: Azure's stop doesn't seem to reach the server) isn't waited for
const BEAT = 2000;
const GONE_AFTER = 6000;
let handedOver = false;
let tookOver = false;
let beat: ReturnType<typeof setInterval> | undefined;

// Says this server is running, and calls onTakeover (once) if a newer one asks for its games
export function joinServers(onTakeover: () => void): void {
  let ticks = 0;
  const tick = () => {
    if (ticks++ % (BEAT / 500) === 0) {
      try {
        writeWhole(myFile, JSON.stringify({ ...me, beat: Date.now() }));
      } catch (err) {
        console.error("Couldn't write this server's file:", err);
      }
    }
    const by = readJson(TAKEOVER);
    if (by && by.id !== me.id && by.startedAt > me.startedAt) onTakeover();
  };
  tick();
  beat = setInterval(tick, 500);
}

// The server is stopping, or has handed over: a newer one needn't wait for it
export function leaveServers(): void {
  if (beat) clearInterval(beat);
  beat = undefined;
  rmSync(myFile, { force: true });
}

// Saves every room's latest changes for the newer server, and writes nothing more
export function handOverRooms(): void {
  saveAllNow();
  handedOver = true;
  leaveServers();
}

export function hasHandedOver(): boolean {
  return handedOver;
}

// A player has reached this server, so Azure is sending players here now (it doesn't before the
// server is ready): ask any older server for its games
export function takeOver(): void {
  if (tookOver) return;
  tookOver = true;
  try {
    writeWhole(TAKEOVER, JSON.stringify(me));
  } catch (err) {
    console.error("Couldn't ask older servers to hand over:", err);
  }
}

let olderGone: Promise<void> | undefined;

// Resolves once every older server still running has handed its games over (at most a few
// seconds: one that doesn't answer is passed over). Rooms are read from their files only then
export function olderServersGone(): Promise<void> {
  olderGone ??= (async () => {
    const giveUpAt = Date.now() + 5000;
    while (olderServersRunning() && Date.now() < giveUpAt) await new Promise((r) => setTimeout(r, 100));
  })();
  return olderGone;
}

function olderServersRunning(): boolean {
  let names: string[];
  try {
    names = readdirSync(SERVERS);
  } catch {
    return false;
  }
  return names.some((name) => {
    if (!name.endsWith('.json') || name === 'takeover.json' || name === `${me.id}.json`) return false;
    const file = path.join(SERVERS, name);
    const other = readJson(file);
    if (!other || Date.now() - other.beat > GONE_AFTER) {
      rmSync(file, { force: true });
      return false;
    }
    return other.startedAt < me.startedAt;
  });
}

function readJson(file: string): { id: string; startedAt: number; beat: number } | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
