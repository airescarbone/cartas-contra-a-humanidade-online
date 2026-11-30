const crypto = require('crypto');

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateId() {
  return crypto.randomBytes(8).toString('hex');
}

class GameManager {
  constructor(baseDeck) {
    this.baseDeck = baseDeck;
    this.rooms = new Map();
  }

  createRoom(hostName) {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const playerId = generateId();
    const playerToken = generateId();

    const room = {
      code,
      phase: 'LOBBY', // LOBBY | CHOOSING | JUDGING | ROUND_END | GAME_END
      hostId: playerId,
      settings: {
        targetScore: 8,
        includeBlankCards: true,
      },
      customWhiteCards: [],
      customBlackCards: [],
      players: [
        {
          id: playerId,
          token: playerToken,
          name: hostName.trim().slice(0, 20) || 'Jogador 1',
          score: 0,
          hand: [],
          connected: true,
          socketId: null,
        },
      ],
      whiteDeck: [],
      whiteDiscard: [],
      blackDeck: [],
      blackDiscard: [],
      round: 0,
      czarIndex: -1,
      currentBlackCard: null,
      submissions: [], // { id, playerId, cards: [{ id, text, isBlank }], revealed: false }
      lastWinner: null, // { playerId, playerName, cards, blackCard }
    };

    this.rooms.set(code, room);
    return { room, playerId, playerToken };
  }

  joinRoom(code, playerName, existingToken = null) {
    const upperCode = (code || '').trim().toUpperCase();
    const room = this.rooms.get(upperCode);
    if (!room) {
      return { error: 'Sala não encontrada. Verifique o código.' };
    }

    if (existingToken) {
      const existing = room.players.find((p) => p.token === existingToken);
      if (existing) {
        existing.connected = true;
        if (playerName && playerName.trim()) {
          existing.name = playerName.trim().slice(0, 20);
        }
        return { room, playerId: existing.id, playerToken: existing.token, reconnected: true };
      }
    }

    if (room.players.length >= 12) {
      return { error: 'Sala cheia (máximo de 12 jogadores).' };
    }

    const cleanName = (playerName || '').trim().slice(0, 20);
    if (!cleanName) {
      return { error: 'Digite um apelido para entrar.' };
    }

    const playerId = generateId();
    const playerToken = generateId();
    const newPlayer = {
      id: playerId,
      token: playerToken,
      name: cleanName,
      score: 0,
      hand: [],
      connected: true,
      socketId: null,
    };

    // If joining mid-game, deal 10 white cards
    if (room.phase !== 'LOBBY') {
      this._refillHand(room, newPlayer, 10);
    }

    room.players.push(newPlayer);
    return { room, playerId, playerToken, reconnected: false };
  }

  setPlayerSocket(code, playerId, socketId) {
    const room = this.rooms.get(code);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (player) {
      player.socketId = socketId;
      player.connected = true;
    }
  }

  handleDisconnect(socketId) {
    for (const [code, room] of this.rooms.entries()) {
      const player = room.players.find((p) => p.socketId === socketId);
      if (player) {
        player.connected = false;
        player.socketId = null;

        // Reassign host if needed
        if (room.hostId === player.id) {
          const nextHost = room.players.find((p) => p.connected);
          if (nextHost) {
            room.hostId = nextHost.id;
          }
        }

        // If nobody is connected in lobby, we can keep room for a bit or clean up if empty
        const anyConnected = room.players.some((p) => p.connected);
        if (!anyConnected && room.phase === 'LOBBY') {
          // Keep room alive for 5 minutes in case of refresh
          setTimeout(() => {
            const current = this.rooms.get(code);
            if (current && !current.players.some((p) => p.connected)) {
              this.rooms.delete(code);
            }
          }, 5 * 60 * 1000);
        }

        // Check if remaining connected players have all submitted during CHOOSING
        if (room.phase === 'CHOOSING') {
          this._checkAllSubmitted(room);
        }

        return room;
      }
    }
    return null;
  }

  updateSettings(code, playerId, settings) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== playerId || room.phase !== 'LOBBY') return { error: 'Apenas o anfitrião pode alterar as configurações no lobby.' };

    if (typeof settings.targetScore === 'number') {
      room.settings.targetScore = Math.max(0, Math.min(30, settings.targetScore));
    }
    if (typeof settings.includeBlankCards === 'boolean') {
      room.settings.includeBlankCards = settings.includeBlankCards;
    }
    return { room };
  }

  addCustomCard(code, playerId, type, text, pick = 1) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'LOBBY') return { error: 'Cartas customizadas só podem ser adicionadas no lobby.' };
    const cleanText = (text || '').trim().slice(0, 140);
    if (!cleanText) return { error: 'Texto da carta não pode estar vazio.' };

    if (type === 'white') {
      room.customWhiteCards.push(cleanText);
    } else if (type === 'black') {
      const blankCount = (cleanText.match(/______/g) || []).length;
      const finalPick = blankCount >= 2 ? Math.min(3, blankCount) : Math.max(1, Math.min(3, pick));
      room.customBlackCards.push({
        text: cleanText,
        pick: finalPick,
        draw: finalPick === 3 ? 2 : 0,
      });
    }
    return { room };
  }

  startGame(code, playerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== playerId) return { error: 'Apenas o anfitrião pode iniciar o jogo.' };

    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length < 3) {
      return { error: 'São necessários pelo menos 3 jogadores conectados para começar.' };
    }

    // Build decks
    const allWhite = [
      ...this.baseDeck.white.map((text, idx) => ({ id: `w_${idx}`, text, isBlank: false })),
      ...room.customWhiteCards.map((text, idx) => ({ id: `wc_${idx}`, text, isBlank: false })),
    ];

    if (room.settings.includeBlankCards) {
      // PDF has 3 blank white cards
      for (let i = 0; i < 3; i++) {
        allWhite.push({ id: `w_blank_${i}`, text: '', isBlank: true });
      }
    }

    const allBlack = [
      ...this.baseDeck.black.map((c, idx) => ({ id: `b_${idx}`, ...c })),
      ...room.customBlackCards.map((c, idx) => ({ id: `bc_${idx}`, ...c })),
    ];

    room.whiteDeck = shuffle(allWhite);
    room.whiteDiscard = [];
    room.blackDeck = shuffle(allBlack);
    room.blackDiscard = [];
    room.round = 0;
    room.czarIndex = Math.floor(Math.random() * room.players.length) - 1;
    room.lastWinner = null;

    for (const p of room.players) {
      p.score = 0;
      p.hand = [];
      this._refillHand(room, p, 10);
    }

    this._startNextRound(room);
    return { room };
  }

  _drawWhite(room) {
    if (room.whiteDeck.length === 0) {
      if (room.whiteDiscard.length === 0) return null;
      room.whiteDeck = shuffle(room.whiteDiscard.map((c) => (c.isBlank ? { ...c, text: '' } : c)));
      room.whiteDiscard = [];
    }
    return room.whiteDeck.pop();
  }

  _drawBlack(room) {
    if (room.blackDeck.length === 0) {
      if (room.blackDiscard.length === 0) return null;
      room.blackDeck = shuffle(room.blackDiscard);
      room.blackDiscard = [];
    }
    return room.blackDeck.pop();
  }

  _refillHand(room, player, targetCount = 10) {
    while (player.hand.length < targetCount) {
      const card = this._drawWhite(room);
      if (!card) break;
      player.hand.push(card);
    }
  }

  _startNextRound(room) {
    room.round += 1;
    room.submissions = [];
    room.lastWinner = null;

    // Refill all hands to 10 first
    for (const p of room.players) {
      this._refillHand(room, p, 10);
    }

    // Rotate Card Czar to next connected player
    const total = room.players.length;
    for (let step = 1; step <= total; step++) {
      const idx = (room.czarIndex + step) % total;
      if (room.players[idx].connected) {
        room.czarIndex = idx;
        break;
      }
    }

    if (room.currentBlackCard) {
      room.blackDiscard.push(room.currentBlackCard);
    }
    room.currentBlackCard = this._drawBlack(room);

    // Handle DRAW 2 (or draw N) on special black cards like PICK 3
    const czarId = room.players[room.czarIndex]?.id;
    if (room.currentBlackCard && room.currentBlackCard.draw > 0) {
      for (const p of room.players) {
        if (p.id !== czarId) {
          this._refillHand(room, p, 10 + room.currentBlackCard.draw);
        }
      }
    }

    room.phase = 'CHOOSING';
  }

  submitCards(code, playerId, selections) {
    // selections: [{ cardId, customText? }]
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'CHOOSING') {
      return { error: 'Não é o momento de enviar cartas.' };
    }

    const czar = room.players[room.czarIndex];
    if (czar && czar.id === playerId) {
      return { error: 'O Juiz da Rodada não joga cartas nesta rodada.' };
    }

    if (room.submissions.some((s) => s.playerId === playerId)) {
      return { error: 'Você já enviou suas cartas nesta rodada.' };
    }

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };

    const requiredPick = room.currentBlackCard ? room.currentBlackCard.pick : 1;
    if (!Array.isArray(selections) || selections.length !== requiredPick) {
      return { error: `Você precisa escolher exatamente ${requiredPick} carta(s) em ordem.` };
    }

    const chosenCards = [];
    const seenIds = new Set();
    for (const sel of selections) {
      if (seenIds.has(sel.cardId)) {
        return { error: 'Cartas duplicadas não são permitidas.' };
      }
      seenIds.add(sel.cardId);

      const cardInHand = player.hand.find((c) => c.id === sel.cardId);
      if (!cardInHand) {
        return { error: 'Carta não encontrada na sua mão.' };
      }

      if (cardInHand.isBlank) {
        const customText = (sel.customText || '').trim().slice(0, 120);
        if (!customText) {
          return { error: 'Preencha o texto da sua Carta em Branco antes de enviar.' };
        }
        chosenCards.push({ ...cardInHand, text: customText });
      } else {
        chosenCards.push({ ...cardInHand });
      }
    }

    // Remove chosen cards from hand
    player.hand = player.hand.filter((c) => !seenIds.has(c.id));

    room.submissions.push({
      id: generateId(),
      playerId,
      cards: chosenCards,
      revealed: false,
    });

    this._checkAllSubmitted(room);
    return { room };
  }

  _checkAllSubmitted(room) {
    if (room.phase !== 'CHOOSING') return;
    const czarId = room.players[room.czarIndex]?.id;
    const eligiblePlayers = room.players.filter((p) => p.connected && p.id !== czarId);

    if (eligiblePlayers.length === 0) return;

    const allDone = eligiblePlayers.every((p) =>
      room.submissions.some((s) => s.playerId === p.id)
    );

    if (allDone && room.submissions.length > 0) {
      room.submissions = shuffle(room.submissions);
      room.phase = 'JUDGING';
    }
  }

  revealNextSubmission(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };

    const czar = room.players[room.czarIndex];
    if (!czar || czar.id !== playerId) {
      return { error: 'Apenas o Juiz da Rodada pode revelar as cartas.' };
    }

    const next = room.submissions.find((s) => !s.revealed);
    if (next) {
      next.revealed = true;
    }
    return { room };
  }

  revealAllSubmissions(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };

    const czar = room.players[room.czarIndex];
    if (!czar || czar.id !== playerId) {
      return { error: 'Apenas o Juiz da Rodada pode revelar as cartas.' };
    }

    room.submissions.forEach((s) => {
      s.revealed = true;
    });
    return { room };
  }

  pickWinner(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };

    const czar = room.players[room.czarIndex];
    if (!czar || czar.id !== playerId) {
      return { error: 'Apenas o Juiz da Rodada pode escolher o vencedor.' };
    }

    const winningSub = room.submissions.find((s) => s.id === submissionId);
    if (!winningSub) return { error: 'Combinação não encontrada.' };

    // Reveal all submissions so everyone sees everything at round end
    room.submissions.forEach((s) => {
      s.revealed = true;
    });

    const winner = room.players.find((p) => p.id === winningSub.playerId);
    if (winner) {
      winner.score += 1;
    }

    room.lastWinner = {
      submissionId: winningSub.id,
      playerId: winningSub.playerId,
      playerName: winner ? winner.name : 'Jogador',
      cards: winningSub.cards,
      blackCard: room.currentBlackCard,
    };

    // Discard all played white cards
    for (const s of room.submissions) {
      room.whiteDiscard.push(...s.cards);
    }

    if (room.settings.targetScore > 0 && winner && winner.score >= room.settings.targetScore) {
      room.phase = 'GAME_END';
    } else {
      room.phase = 'ROUND_END';
    }

    return { room };
  }

  nextRound(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'ROUND_END') return { error: 'Aguardando fim da rodada.' };

    const czar = room.players[room.czarIndex];
    if (playerId !== room.hostId && (!czar || czar.id !== playerId)) {
      return { error: 'Apenas o Juiz ou o Anfitrião pode avançar para a próxima rodada.' };
    }

    this._startNextRound(room);
    return { room };
  }

  restartGame(code, playerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== playerId) return { error: 'Apenas o anfitrião pode reiniciar o jogo.' };

    room.phase = 'LOBBY';
    room.round = 0;
    room.currentBlackCard = null;
    room.submissions = [];
    room.lastWinner = null;
    for (const p of room.players) {
      p.score = 0;
      p.hand = [];
    }
    return { room };
  }

  // Build sanitized state for a specific player (hides other players' hands and anonymous submission authors until ROUND_END)
  getPublicStateForPlayer(room, viewerId) {
    const czarId = room.czarIndex >= 0 && room.players[room.czarIndex] ? room.players[room.czarIndex].id : null;
    const showAuthors = room.phase === 'ROUND_END' || room.phase === 'GAME_END';

    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      czarId,
      round: room.round,
      settings: room.settings,
      customWhiteCount: room.customWhiteCards.length,
      customBlackCount: room.customBlackCards.length,
      currentBlackCard: room.currentBlackCard,
      lastWinner: room.lastWinner,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        connected: p.connected,
        isHost: p.id === room.hostId,
        isCzar: p.id === czarId,
        hasSubmitted: room.submissions.some((s) => s.playerId === p.id),
      })),
      myHand: room.players.find((p) => p.id === viewerId)?.hand || [],
      mySubmitted: room.submissions.some((s) => s.playerId === viewerId),
      submissions: room.submissions.map((s) => ({
        id: s.id,
        revealed: s.revealed,
        cards: s.revealed ? s.cards : null,
        playerId: showAuthors ? s.playerId : null,
        playerName: showAuthors
          ? room.players.find((p) => p.id === s.playerId)?.name || 'Jogador'
          : null,
      })),
      deckCounts: {
        white: room.whiteDeck.length,
        black: room.blackDeck.length,
      },
    };
  }
}

module.exports = { GameManager };
