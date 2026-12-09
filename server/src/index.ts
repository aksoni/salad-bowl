import express from 'express';
import { existsSync, readFileSync } from 'fs';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../shared/types.js';
import { registerHandlers, startHandover, startRoomCleanup } from './socket/handlers.js';
import { hasHandedOver, leaveServers, saveAllNow, takeOver } from './game/persist.js';

const app = express();
const httpServer = createServer(app);

// In production the server also serves the built game (client/dist), so the pages and the game's
// connection share one address. In development Vite serves the pages and this folder may be absent.
// From server/dist/server/src (built) or server/src (tsx), client/dist is found the same way
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = [path.resolve(here, '../../../../client/dist'), path.resolve(here, '../../client/dist')]
  .find((dir) => existsSync(path.join(dir, 'index.html')));

// Which deploy this server is (scripts/deploy-azure.sh writes server/dist/build-id.txt), so the
// script can tell when the new server has taken over: Azure keeps the old one answering meanwhile
const buildIdFile = path.resolve(here, '../../build-id.txt');
const buildId = existsSync(buildIdFile) ? readFileSync(buildIdFile, 'utf8').trim() : 'dev';
app.get('/version', (_req, res) => {
  res.set('Cache-Control', 'no-store').type('text/plain').send(buildId);
});

if (clientDist) {
  // File names under assets/ change whenever their contents do, so browsers can keep them
  app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(clientDist));
  // Any other page (/join/ABCD and so on) is the game, which reads the address itself
  app.get('/{*page}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

const io = new Server<ClientEvents, ServerEvents>(httpServer, {
  // Check connections every 10 seconds (rather than 25), so a phone that went quiet without
  // closing its connection is marked away within about 20 seconds rather than 45
  pingInterval: 10000,
  pingTimeout: 10000,
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
});

io.on('connection', (socket) => {
  // Once this server has handed its games to a newer one, players belong there (see persist.ts)
  // (Closing the connection itself, so it reconnects: see startHandover)
  if (hasHandedOver()) {
    socket.conn.close();
    return;
  }
  takeOver();
  console.log(`Player connected: ${socket.id}`);
  registerHandlers(io, socket);

  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
  });
});

startRoomCleanup();
startHandover(io);

// Stopping (the dev server reloading, or a host that says so first): write every room's latest
// changes, so its game carries on when the server is back. Azure's stop doesn't seem to reach the
// server (it's killed 5 seconds later), but every change is saved within a quarter second anyway,
// and on a deploy or restart the games have usually been handed over by then (see persist.ts)
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    saveAllNow();
    leaveServers();
    process.exit(0);
  });
}

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Salad Bowl server running on port ${PORT}`);
});
