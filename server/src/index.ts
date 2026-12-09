import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../shared/types.js';
import { registerHandlers, startRoomCleanup } from './socket/handlers.js';

const app = express();
const httpServer = createServer(app);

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
  console.log(`Player connected: ${socket.id}`);
  registerHandlers(io, socket);

  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
  });
});

startRoomCleanup();

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Salad Bowl server running on port ${PORT}`);
});
