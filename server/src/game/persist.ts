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
  if (unsaved.has(room.code)) return;
  unsaved.set(room.code, { room, timer: setTimeout(() => save(room), SAVE_DELAY) });
}

function save(room: Room): void {
  unsaved.delete(room.code);
  const file = fileFor(room.code);
  if (!file) return;
  try {
    mkdirSync(DIR, { recursive: true });
    // Written in full, then put in place, so a reader never sees half a file
    writeFileSync(`${file}.tmp`, JSON.stringify(room.snapshot()));
    renameSync(`${file}.tmp`, file);
  } catch (err) {
    console.error(`Couldn't save room ${room.code}:`, err);
  }
}

// The server is about to stop: save every room with changes not yet written
export function saveAllNow(): void {
  for (const { room, timer } of [...unsaved.values()]) {
    clearTimeout(timer);
    save(room);
  }
}

export function forgetRoom(code: string): void {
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
