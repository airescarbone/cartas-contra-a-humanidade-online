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
  cors: { origin: '*' },
});

const gameManager = new GameManager(baseDeck, (room) => broadcastRoom(room));

function broadcastRoom(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.socketId && player.connected) {
      io.to(player.socketId).emit('room_state', gameManager.getPublicStateForPlayer(room, player.id));
    }
  }
}

function handleAction(socket, fn, cb) {
  const { roomCode, playerId } = socket.data;
  const res = fn(roomCode, playerId);
  if (res.error) {
    if (typeof cb === 'function') cb({ ok: false, error: res.error });
    return res;
  }
  broadcastRoom(res.room);
  if (typeof cb === 'function') cb({ ok: true });
  return res;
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

  socket.on('update_settings', (settings, cb) =>
    handleAction(socket, (c, p) => gameManager.updateSettings(c, p, settings), cb)
  );

  socket.on('kick_player', ({ targetPlayerId }, cb) => {
    const res = handleAction(socket, (c, p) => gameManager.kickPlayer(c, p, targetPlayerId), cb);
    if (res && res.kickedSocketId) {
      io.to(res.kickedSocketId).emit('kicked', { message: 'Você foi removido da sala pelo anfitrião.' });
    }
  });

  socket.on('transfer_host', ({ targetPlayerId }, cb) =>
    handleAction(socket, (c, p) => gameManager.transferHost(c, p, targetPlayerId), cb)
  );

  socket.on('skip_round', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.skipRound(c, p), cb)
  );

  socket.on('trigger_happy_ending', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.triggerHappyEnding(c, p), cb)
  );

  socket.on('add_custom_card', ({ type, text, pick }, cb) =>
    handleAction(socket, (c, p) => gameManager.addCustomCard(c, p, type, text, pick), cb)
  );

  socket.on('remove_custom_card', ({ type, index }, cb) =>
    handleAction(socket, (c, p) => gameManager.removeCustomCard(c, p, type, index), cb)
  );

  socket.on('import_custom_cards', (payload, cb) =>
    handleAction(socket, (c, p) => gameManager.importCustomCards(c, p, payload), cb)
  );

  socket.on('start_game', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.startGame(c, p), cb)
  );

  socket.on('reboot_universe', ({ cardIds }, cb) =>
    handleAction(socket, (c, p) => gameManager.rebootUniverse(c, p, cardIds), cb)
  );

  socket.on('never_have_i_ever', ({ cardId }, cb) =>
    handleAction(socket, (c, p) => gameManager.neverHaveIEver(c, p, cardId), cb)
  );

  socket.on('submit_cards', ({ selections, bonusSelections }, cb) =>
    handleAction(socket, (c, p) => gameManager.submitCards(c, p, selections, bonusSelections), cb)
  );

  socket.on('reveal_next', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.revealNextSubmission(c, p), cb)
  );

  socket.on('reveal_all', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.revealAllSubmissions(c, p), cb)
  );

  socket.on('focus_submission', ({ submissionId }, cb) =>
    handleAction(socket, (c, p) => gameManager.focusSubmission(c, p, submissionId), cb)
  );

  socket.on('pick_winner', ({ submissionId }, cb) =>
    handleAction(socket, (c, p) => gameManager.pickWinner(c, p, submissionId), cb)
  );

  socket.on('submit_ranking', ({ orderedSubmissionIds }, cb) =>
    handleAction(socket, (c, p) => gameManager.submitRanking(c, p, orderedSubmissionIds), cb)
  );

  socket.on('cast_vote', ({ submissionId }, cb) =>
    handleAction(socket, (c, p) => gameManager.castVote(c, p, submissionId), cb)
  );

  socket.on('eliminate_submission', ({ submissionId }, cb) =>
    handleAction(socket, (c, p) => gameManager.eliminateSubmission(c, p, submissionId), cb)
  );

  socket.on('next_round', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.nextRound(c, p), cb)
  );

  socket.on('restart_game', (_, cb) =>
    handleAction(socket, (c, p) => gameManager.restartGame(c, p), cb)
  );

  socket.on('disconnect', () => {
    const room = gameManager.handleDisconnect(socket.id);
    if (room) {
      broadcastRoom(room);
    }
  });
});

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
