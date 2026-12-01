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

const HAIKU_TEXT = 'Faça um poema de três versos.';

class GameManager {
  constructor(baseDeck) {
    this.baseDeck = baseDeck;
    this.rooms = new Map();
  }

  _log(room, text) {
    room.activityLog.unshift({ id: generateId(), text, ts: Date.now() });
    if (room.activityLog.length > 25) {
      room.activityLog.length = 25;
    }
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
        judgingMode: 'CLASSIC', // CLASSIC | SERIOUS_BUSINESS | GOD_IS_DEAD | SURVIVAL
        gambling: false,
        happyEnding: false,
        rebootUniverse: false,
        packingHeat: false,
        randoCardrissian: false,
        neverHaveIEver: false,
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
      randoScore: 0,
      whiteDeck: [],
      whiteDiscard: [],
      blackDeck: [],
      blackDiscard: [],
      haikuCard: null,
      happyEndingPending: false,
      isHappyEndingRound: false,
      round: 0,
      czarIndex: -1,
      currentBlackCard: null,
      submissions: [], // { id, playerId, playerName?, isRando?, wagered?, cards, revealed, eliminated?, votes: [] }
      votes: {}, // { voterId: submissionId }
      eliminationOrder: [],
      eliminationTurnIndex: 0,
      rankingPicks: [], // [subId1st, subId2nd, subId3rd]
      lastWinner: null,
      activityLog: [],
    };

    this._log(room, `${room.players[0].name} criou a sala.`);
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

    if (room.phase !== 'LOBBY') {
      this._refillHand(room, newPlayer, 10);
    }

    room.players.push(newPlayer);
    this._log(room, `${cleanName} entrou na sala.`);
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

        if (room.hostId === player.id) {
          const nextHost = room.players.find((p) => p.connected);
          if (nextHost) {
            room.hostId = nextHost.id;
            this._log(room, `${nextHost.name} assumiu como anfitrião.`);
          }
        }

        const anyConnected = room.players.some((p) => p.connected);
        if (!anyConnected && room.phase === 'LOBBY') {
          setTimeout(() => {
            const current = this.rooms.get(code);
            if (current && !current.players.some((p) => p.connected)) {
              this.rooms.delete(code);
            }
          }, 5 * 60 * 1000);
        }

        if (room.phase === 'CHOOSING') {
          this._checkAllSubmitted(room);
        }

        return room;
      }
    }
    return null;
  }

  // HOST ADMIN CONTROLS
  updateSettings(code, playerId, settings) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== playerId || room.phase !== 'LOBBY') {
      return { error: 'Apenas o anfitrião pode alterar as configurações no lobby.' };
    }

    if (typeof settings.targetScore === 'number') {
      room.settings.targetScore = Math.max(0, Math.min(30, settings.targetScore));
    }
    if (typeof settings.includeBlankCards === 'boolean') {
      room.settings.includeBlankCards = settings.includeBlankCards;
    }
    if (['CLASSIC', 'SERIOUS_BUSINESS', 'GOD_IS_DEAD', 'SURVIVAL'].includes(settings.judgingMode)) {
      room.settings.judgingMode = settings.judgingMode;
    }
    for (const key of ['gambling', 'happyEnding', 'rebootUniverse', 'packingHeat', 'randoCardrissian', 'neverHaveIEver']) {
      if (typeof settings[key] === 'boolean') {
        room.settings[key] = settings[key];
      }
    }
    return { room };
  }

  kickPlayer(code, hostId, targetPlayerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== hostId) return { error: 'Apenas o anfitrião pode expulsar jogadores.' };
    if (hostId === targetPlayerId) return { error: 'Você não pode expulsar a si mesmo.' };

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) return { error: 'Jogador não encontrado.' };

    const [removed] = room.players.splice(idx, 1);
    if (removed.hand.length > 0) {
      room.whiteDiscard.push(...removed.hand);
    }
    this._log(room, `${removed.name} foi removido da sala pelo anfitrião.`);

    // Adjust czarIndex if needed
    if (room.czarIndex >= room.players.length) {
      room.czarIndex = 0;
    }

    if (room.phase !== 'LOBBY' && room.players.filter((p) => p.connected).length < 2) {
      room.phase = 'LOBBY';
      this._log(room, 'Jogadores insuficientes — partida retornada ao lobby.');
      return { room, kickedSocketId: removed.socketId };
    }

    if (room.phase === 'CHOOSING') {
      this._checkAllSubmitted(room);
    }
    return { room, kickedSocketId: removed.socketId };
  }

  transferHost(code, hostId, targetPlayerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== hostId) return { error: 'Apenas o anfitrião pode transferir o cargo.' };
    const target = room.players.find((p) => p.id === targetPlayerId && p.connected);
    if (!target) return { error: 'Jogador alvo não encontrado ou desconectado.' };

    room.hostId = target.id;
    this._log(room, `${target.name} agora é o anfitrião da sala.`);
    return { room };
  }

  skipRound(code, hostId) {
    const room = this.rooms.get(code);
    if (!room || room.phase === 'LOBBY' || room.phase === 'GAME_END') {
      return { error: 'Nenhuma rodada ativa para pular.' };
    }
    if (room.hostId !== hostId) return { error: 'Apenas o anfitrião pode pular a rodada.' };

    for (const s of room.submissions) {
      if (!s.isRando) room.whiteDiscard.push(...s.cards);
    }
    this._log(room, 'O anfitrião pulou a rodada atual.');
    this._startNextRound(room);
    return { room };
  }

  triggerHappyEnding(code, hostId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== hostId) return { error: 'Apenas o anfitrião pode acionar o Final Feliz.' };
    if (!room.settings.happyEnding) return { error: 'A regra Final Feliz não está ativada.' };

    room.happyEndingPending = true;
    this._log(room, 'Final Feliz acionado! A próxima rodada será o poema de encerramento.');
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
    const minPlayers = room.settings.judgingMode === 'GOD_IS_DEAD' ? 2 : 3;
    if (connectedPlayers.length < minPlayers) {
      return { error: `São necessários pelo menos ${minPlayers} jogadores conectados para começar.` };
    }

    const allWhite = [
      ...this.baseDeck.white.map((text, idx) => ({ id: `w_${idx}`, text, isBlank: false })),
      ...room.customWhiteCards.map((text, idx) => ({ id: `wc_${idx}`, text, isBlank: false })),
    ];

    if (room.settings.includeBlankCards) {
      for (let i = 0; i < 3; i++) {
        allWhite.push({ id: `w_blank_${i}`, text: '', isBlank: true });
      }
    }

    let allBlack = [
      ...this.baseDeck.black.map((c, idx) => ({ id: `b_${idx}`, ...c })),
      ...room.customBlackCards.map((c, idx) => ({ id: `bc_${idx}`, ...c })),
    ];

    room.haikuCard = null;
    room.happyEndingPending = false;
    room.isHappyEndingRound = false;

    if (room.settings.happyEnding) {
      const haikuIdx = allBlack.findIndex((c) => c.text === HAIKU_TEXT);
      if (haikuIdx !== -1) {
        room.haikuCard = allBlack.splice(haikuIdx, 1)[0];
      } else {
        room.haikuCard = { id: 'b_haiku', text: HAIKU_TEXT, pick: 3, draw: 2 };
      }
    }

    room.whiteDeck = shuffle(allWhite);
    room.whiteDiscard = [];
    room.blackDeck = shuffle(allBlack);
    room.blackDiscard = [];
    room.round = 0;
    room.randoScore = 0;
    room.czarIndex = Math.floor(Math.random() * room.players.length) - 1;
    room.lastWinner = null;

    for (const p of room.players) {
      p.score = 0;
      p.hand = [];
      this._refillHand(room, p, 10);
    }

    this._log(room, 'Partida iniciada!');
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

  _usesCzar(room) {
    return room.settings.judgingMode === 'CLASSIC' || room.settings.judgingMode === 'SERIOUS_BUSINESS';
  }

  _startNextRound(room) {
    room.round += 1;
    room.submissions = [];
    room.votes = {};
    room.rankingPicks = [];
    room.eliminationOrder = [];
    room.eliminationTurnIndex = 0;
    room.lastWinner = null;

    for (const p of room.players) {
      this._refillHand(room, p, 10);
    }

    if (this._usesCzar(room)) {
      const total = room.players.length;
      for (let step = 1; step <= total; step++) {
        const idx = (room.czarIndex + step) % total;
        if (room.players[idx].connected) {
          room.czarIndex = idx;
          break;
        }
      }
    } else {
      room.czarIndex = -1;
    }

    if (room.currentBlackCard && !room.isHappyEndingRound) {
      room.blackDiscard.push(room.currentBlackCard);
    }

    if (room.happyEndingPending && room.haikuCard) {
      room.currentBlackCard = room.haikuCard;
      room.happyEndingPending = false;
      room.isHappyEndingRound = true;
    } else {
      room.currentBlackCard = this._drawBlack(room);
      room.isHappyEndingRound = false;
    }

    const czarId = room.czarIndex >= 0 ? room.players[room.czarIndex]?.id : null;
    let extraDraw = room.currentBlackCard?.draw || 0;

    // Packing Heat: +1 extra card on PICK 2
    if (room.settings.packingHeat && room.currentBlackCard?.pick === 2 && extraDraw === 0) {
      extraDraw += 1;
    }

    if (extraDraw > 0) {
      for (const p of room.players) {
        if (p.id !== czarId) {
          this._refillHand(room, p, 10 + extraDraw);
        }
      }
    }

    // Rando Cardrissian plays automatic random cards
    if (room.settings.randoCardrissian) {
      const pick = room.currentBlackCard?.pick || 1;
      const randoCards = [];
      for (let i = 0; i < pick; i++) {
        let c = this._drawWhite(room);
        if (c && c.isBlank) {
          c = { ...c, text: 'Rando não sabe escrever.' };
        }
        if (c) randoCards.push(c);
      }
      if (randoCards.length === pick) {
        room.submissions.push({
          id: generateId(),
          playerId: 'RANDO',
          isRando: true,
          wagered: 0,
          cards: randoCards,
          revealed: false,
          eliminated: false,
        });
      }
    }

    room.phase = 'CHOOSING';
  }

  // REBOOTING THE UNIVERSE
  rebootUniverse(code, playerId, cardIds) {
    const room = this.rooms.get(code);
    if (!room || !room.settings.rebootUniverse) {
      return { error: 'Regra Reiniciar o Universo não está ativa.' };
    }
    if (room.phase !== 'CHOOSING' && room.phase !== 'ROUND_END') {
      return { error: 'Você só pode reiniciar sua mão durante a escolha ou fim de rodada.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };
    if (player.score < 1) return { error: 'Você precisa de pelo menos 1 Ponto Incrível.' };
    if (!Array.isArray(cardIds) || cardIds.length === 0) {
      return { error: 'Selecione ao menos 1 carta para trocar.' };
    }

    const toDiscard = player.hand.filter((c) => cardIds.includes(c.id));
    if (toDiscard.length === 0) return { error: 'Cartas inválidas.' };

    player.score -= 1;
    player.hand = player.hand.filter((c) => !cardIds.includes(c.id));
    room.whiteDiscard.push(...toDiscard);
    this._refillHand(room, player, Math.max(10, player.hand.length + toDiscard.length));
    this._log(room, `${player.name} gastou 1 ponto para Reiniciar o Universo (${toDiscard.length} cartas trocadas).`);
    return { room };
  }

  // NEVER HAVE I EVER
  neverHaveIEver(code, playerId, cardId) {
    const room = this.rooms.get(code);
    if (!room || !room.settings.neverHaveIEver) {
      return { error: 'Regra Eu Nunca não está ativa.' };
    }
    if (room.phase !== 'CHOOSING') {
      return { error: 'Disponível apenas durante a fase de escolha.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };
    const card = player.hand.find((c) => c.id === cardId);
    if (!card) return { error: 'Carta não encontrada na mão.' };

    player.hand = player.hand.filter((c) => c.id !== cardId);
    room.whiteDiscard.push(card);
    const replacement = this._drawWhite(room);
    if (replacement) player.hand.push(replacement);

    this._log(room, `Eu Nunca: ${player.name} confessou ignorância e descartou "${card.text || 'Carta em Branco'}".`);
    return { room };
  }

  submitCards(code, playerId, selections, bonusSelections = null) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'CHOOSING') {
      return { error: 'Não é o momento de enviar cartas.' };
    }

    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (czar && czar.id === playerId) {
      return { error: 'O Juiz da Rodada não joga cartas nesta rodada.' };
    }

    if (room.submissions.some((s) => s.playerId === playerId)) {
      return { error: 'Você já enviou suas cartas nesta rodada.' };
    }

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };

    const requiredPick = room.currentBlackCard ? room.currentBlackCard.pick : 1;
    const isGambling = Array.isArray(bonusSelections) && bonusSelections.length > 0;

    if (isGambling) {
      if (!room.settings.gambling) return { error: 'Aposta não está ativada nesta sala.' };
      if (player.score < 1) return { error: 'Você precisa de pelo menos 1 Ponto Incrível para apostar.' };
      if (bonusSelections.length !== requiredPick) {
        return { error: `Sua jogada extra também precisa de ${requiredPick} carta(s).` };
      }
    }

    if (!Array.isArray(selections) || selections.length !== requiredPick) {
      return { error: `Você precisa escolher exatamente ${requiredPick} carta(s) em ordem.` };
    }

    const allIds = [...selections, ...(isGambling ? bonusSelections : [])].map((s) => s.cardId);
    if (new Set(allIds).size !== allIds.length) {
      return { error: 'Cartas duplicadas não são permitidas.' };
    }

    const resolveCards = (sels) => {
      const out = [];
      for (const sel of sels) {
        const cardInHand = player.hand.find((c) => c.id === sel.cardId);
        if (!cardInHand) throw new Error('Carta não encontrada na sua mão.');
        if (cardInHand.isBlank) {
          const customText = (sel.customText || '').trim().slice(0, 120);
          if (!customText) throw new Error('Preencha o texto da sua Carta em Branco antes de enviar.');
          out.push({ ...cardInHand, text: customText });
        } else {
          out.push({ ...cardInHand });
        }
      }
      return out;
    };

    let mainCards = [];
    let bonusCards = [];
    try {
      mainCards = resolveCards(selections);
      if (isGambling) bonusCards = resolveCards(bonusSelections);
    } catch (err) {
      return { error: err.message };
    }

    const usedSet = new Set(allIds);
    player.hand = player.hand.filter((c) => !usedSet.has(c.id));

    if (isGambling) {
      player.score -= 1;
      this._log(room, `${player.name} apostou 1 ponto para jogar uma resposta extra!`);
    }

    room.submissions.push({
      id: generateId(),
      playerId,
      isRando: false,
      wagered: isGambling ? 1 : 0,
      cards: mainCards,
      revealed: false,
      eliminated: false,
    });

    if (isGambling) {
      room.submissions.push({
        id: generateId(),
        playerId,
        isRando: false,
        wagered: 0,
        cards: bonusCards,
        revealed: false,
        eliminated: false,
      });
    }

    this._checkAllSubmitted(room);
    return { room };
  }

  _checkAllSubmitted(room) {
    if (room.phase !== 'CHOOSING') return;
    const czarId = room.czarIndex >= 0 ? room.players[room.czarIndex]?.id : null;
    const eligiblePlayers = room.players.filter((p) => p.connected && p.id !== czarId);

    if (eligiblePlayers.length === 0) return;

    const allDone = eligiblePlayers.every((p) =>
      room.submissions.some((s) => s.playerId === p.id)
    );

    if (allDone && room.submissions.length > 0) {
      room.submissions = shuffle(room.submissions);
      // In GOD_IS_DEAD or SURVIVAL, reveal all cards immediately for group voting/elimination
      if (!this._usesCzar(room)) {
        room.submissions.forEach((s) => {
          s.revealed = true;
        });
      }
      if (room.settings.judgingMode === 'SURVIVAL') {
        room.eliminationOrder = room.players.filter((p) => p.connected).map((p) => p.id);
        room.eliminationTurnIndex = 0;
      }
      room.phase = 'JUDGING';
    }
  }

  revealNextSubmission(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode revelar.' };

    const next = room.submissions.find((s) => !s.revealed);
    if (next) next.revealed = true;
    return { room };
  }

  revealAllSubmissions(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode revelar.' };

    room.submissions.forEach((s) => {
      s.revealed = true;
    });
    return { room };
  }

  _finalizeRoundWinner(room, winningSub, pointsAwarded = 1) {
    room.submissions.forEach((s) => {
      s.revealed = true;
    });

    // Refund or transfer wagered gambling points
    const totalWagerPool = room.submissions.reduce((acc, s) => acc + (s.wagered || 0), 0);

    let winnerName = 'Rando Cardrissian';
    let winnerScoreAfter = 0;

    if (winningSub.isRando) {
      room.randoScore += pointsAwarded + totalWagerPool;
      winnerScoreAfter = room.randoScore;
    } else {
      const winner = room.players.find((p) => p.id === winningSub.playerId);
      if (winner) {
        winner.score += pointsAwarded + totalWagerPool;
        winnerName = winner.name;
        winnerScoreAfter = winner.score;
      }
    }

    room.lastWinner = {
      submissionId: winningSub.id,
      playerId: winningSub.playerId,
      playerName: winnerName,
      isRando: !!winningSub.isRando,
      cards: winningSub.cards,
      blackCard: room.currentBlackCard,
      pointsAwarded: pointsAwarded + totalWagerPool,
    };

    for (const s of room.submissions) {
      room.whiteDiscard.push(...s.cards);
    }

    if (room.isHappyEndingRound) {
      room.phase = 'GAME_END';
    } else if (room.settings.targetScore > 0 && winnerScoreAfter >= room.settings.targetScore) {
      room.phase = 'GAME_END';
    } else {
      room.phase = 'ROUND_END';
    }
  }

  // CLASSIC: Czar picks 1 winner
  pickWinner(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    if (room.settings.judgingMode !== 'CLASSIC') return { error: 'Modo de julgamento inválido.' };

    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode escolher.' };

    const winningSub = room.submissions.find((s) => s.id === submissionId);
    if (!winningSub) return { error: 'Combinação não encontrada.' };

    this._finalizeRoundWinner(room, winningSub, 1);
    return { room };
  }

  // SERIOUS BUSINESS: Czar ranks Top 3 (3, 2, 1 pts)
  submitRanking(code, playerId, orderedSubmissionIds) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    if (room.settings.judgingMode !== 'SERIOUS_BUSINESS') return { error: 'Modo inválido.' };

    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode ranquear.' };

    const maxRank = Math.min(3, room.submissions.length);
    if (!Array.isArray(orderedSubmissionIds) || orderedSubmissionIds.length !== maxRank) {
      return { error: `Selecione os ${maxRank} melhores em ordem.` };
    }

    const ptsMap = [3, 2, 1];
    // Award 2nd and 3rd places first
    for (let i = 1; i < orderedSubmissionIds.length; i++) {
      const sub = room.submissions.find((s) => s.id === orderedSubmissionIds[i]);
      if (sub) {
        if (sub.isRando) room.randoScore += ptsMap[i];
        else {
          const p = room.players.find((pl) => pl.id === sub.playerId);
          if (p) p.score += ptsMap[i];
        }
      }
    }

    const firstSub = room.submissions.find((s) => s.id === orderedSubmissionIds[0]);
    if (!firstSub) return { error: 'Combinação não encontrada.' };
    room.rankingPicks = orderedSubmissionIds;
    this._finalizeRoundWinner(room, firstSub, 3);
    return { room };
  }

  // GOD IS DEAD: Open vote
  castVote(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de votação.' };
    if (room.settings.judgingMode !== 'GOD_IS_DEAD') return { error: 'Modo de votação não ativo.' };

    const sub = room.submissions.find((s) => s.id === submissionId);
    if (!sub) return { error: 'Combinação não encontrada.' };
    if (sub.playerId === playerId) return { error: 'Você não pode votar na sua própria resposta.' };

    room.votes[playerId] = submissionId;

    const connectedVoters = room.players.filter((p) => p.connected);
    if (connectedVoters.every((p) => room.votes[p.id])) {
      // Tally votes
      const counts = {};
      for (const s of room.submissions) counts[s.id] = 0;
      for (const subId of Object.values(room.votes)) {
        counts[subId] = (counts[subId] || 0) + 1;
      }
      let bestId = room.submissions[0].id;
      let bestVotes = -1;
      for (const s of room.submissions) {
        if (counts[s.id] > bestVotes) {
          bestVotes = counts[s.id];
          bestId = s.id;
        }
      }
      const winningSub = room.submissions.find((s) => s.id === bestId);
      this._finalizeRoundWinner(room, winningSub, 1);
    }

    return { room };
  }

  // SURVIVAL OF THE FITTEST: Players take turns eliminating 1 card until 1 remains
  eliminateSubmission(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de eliminação.' };
    if (room.settings.judgingMode !== 'SURVIVAL') return { error: 'Modo Sobrevivência não ativo.' };

    const activeTurnId = room.eliminationOrder[room.eliminationTurnIndex % room.eliminationOrder.length];
    if (activeTurnId !== playerId) {
      return { error: 'Aguarde sua vez de eliminar uma resposta.' };
    }

    const sub = room.submissions.find((s) => s.id === submissionId && !s.eliminated);
    if (!sub) return { error: 'Resposta inválida ou já eliminada.' };

    sub.eliminated = true;
    room.eliminationTurnIndex += 1;

    const remaining = room.submissions.filter((s) => !s.eliminated);
    if (remaining.length === 1) {
      this._finalizeRoundWinner(room, remaining[0], 1);
    }

    return { room };
  }

  nextRound(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'ROUND_END') return { error: 'Aguardando fim da rodada.' };

    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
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
    room.randoScore = 0;
    room.currentBlackCard = null;
    room.submissions = [];
    room.votes = {};
    room.rankingPicks = [];
    room.lastWinner = null;
    room.happyEndingPending = false;
    room.isHappyEndingRound = false;
    for (const p of room.players) {
      p.score = 0;
      p.hand = [];
    }
    this._log(room, 'Partida reiniciada para o lobby.');
    return { room };
  }

  getPublicStateForPlayer(room, viewerId) {
    const czarId = room.czarIndex >= 0 && room.players[room.czarIndex] ? room.players[room.czarIndex].id : null;
    const showAuthors = room.phase === 'ROUND_END' || room.phase === 'GAME_END';
    const eliminationTurnPlayerId =
      room.settings.judgingMode === 'SURVIVAL' && room.phase === 'JUDGING' && room.eliminationOrder.length > 0
        ? room.eliminationOrder[room.eliminationTurnIndex % room.eliminationOrder.length]
        : null;

    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      czarId,
      round: room.round,
      settings: room.settings,
      randoScore: room.randoScore,
      happyEndingPending: room.happyEndingPending,
      isHappyEndingRound: room.isHappyEndingRound,
      customWhiteCount: room.customWhiteCards.length,
      customBlackCount: room.customBlackCards.length,
      currentBlackCard: room.currentBlackCard,
      lastWinner: room.lastWinner,
      eliminationTurnPlayerId,
      myVote: room.votes[viewerId] || null,
      voteCount: Object.keys(room.votes).length,
      activityLog: room.activityLog,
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
        eliminated: !!s.eliminated,
        isMine: s.playerId === viewerId,
        cards: s.revealed ? s.cards : null,
        playerId: showAuthors ? s.playerId : null,
        playerName: showAuthors
          ? s.isRando
            ? 'Rando Cardrissian'
            : room.players.find((p) => p.id === s.playerId)?.name || 'Jogador'
          : null,
      })),
    };
  }
}

module.exports = { GameManager };
