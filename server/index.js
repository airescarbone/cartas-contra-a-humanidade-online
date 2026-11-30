const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { GameManager } = require('./gameEngine');

const PORT = process.env.PORT || 3000;
const CARDS_PATH = path.join(__dirname, 'data', 'cards.json');

let baseDeck = { white: [], black: [] };
if (fs.existsSync(CARDS_PATH)) {
  baseDeck = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf-8'));
  console.log(`Baralho carregado: ${baseDeck.white.length} cartas brancas, ${baseDeck.black.length} cartas pretas.`);
} else {
  console.warn('AVISO: cards.json não encontrado em', CARDS_PATH);
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

const gameManager = new GameManager(baseDeck);

function broadcastRoom(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.socketId && player.connected) {
      io.to(player.socketId).emit('room_state', gameManager.getPublicStateForPlayer(room, player.id));
    }
  }
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ playerName }, cb) => {
    const res = gameManager.createRoom(playerName);
    gameManager.setPlayerSocket(res.room.code, res.playerId, socket.id);
    socket.data.roomCode = res.room.code;
    socket.data.playerId = res.playerId;
    broadcastRoom(res.room);
    if (typeof cb === 'function') {
      cb({ ok: true, code: res.room.code, playerId: res.playerId, playerToken: res.playerToken });
    }
  });

  socket.on('join_room', ({ code, playerName, playerToken }, cb) => {
    const res = gameManager.joinRoom(code, playerName, playerToken);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    gameManager.setPlayerSocket(res.room.code, res.playerId, socket.id);
    socket.data.roomCode = res.room.code;
    socket.data.playerId = res.playerId;
    broadcastRoom(res.room);
    if (typeof cb === 'function') {
      cb({
        ok: true,
        code: res.room.code,
        playerId: res.playerId,
        playerToken: res.playerToken,
        reconnected: res.reconnected,
      });
    }
  });

  socket.on('update_settings', (settings, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.updateSettings(roomCode, playerId, settings);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('add_custom_card', ({ type, text, pick }, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.addCustomCard(roomCode, playerId, type, text, pick);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('start_game', (_, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.startGame(roomCode, playerId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('submit_cards', ({ selections }, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.submitCards(roomCode, playerId, selections);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('reveal_next', (_, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.revealNextSubmission(roomCode, playerId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('reveal_all', (_, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.revealAllSubmissions(roomCode, playerId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('pick_winner', ({ submissionId }, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.pickWinner(roomCode, playerId, submissionId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('next_round', (_, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.nextRound(roomCode, playerId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('restart_game', (_, cb) => {
    const { roomCode, playerId } = socket.data;
    const res = gameManager.restartGame(roomCode, playerId);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    broadcastRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('disconnect', () => {
    const room = gameManager.handleDisconnect(socket.id);
    if (room) {
      broadcastRoom(room);
    }
  });
});

// Serve built Vite frontend if available
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send('Servidor Cartas Contra a Humanidade Online ativo. Execute o build do frontend.');
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
