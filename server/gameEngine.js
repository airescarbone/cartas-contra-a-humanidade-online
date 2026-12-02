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

const HAIKU_TEXT = 'Faça um poema de três versos: ______ / ______ / ______.';
const VALID_MODES = [
  'CLASSIC',
  'SERIOUS_BUSINESS',
  'GOD_IS_DEAD',
  'SURVIVAL',
  'MENTE_SUJA',
  'FRANKENSTEIN',
  'PRESENTE_DE_GREGO',
];

const TWO_PLAYER_MODES = ['GOD_IS_DEAD', 'MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'];
const VALID_TIMERS = [0, 30, 45, 60, 90, 120];

/**
 * Note: decks are popped from the END of the array (`deck.pop()`).
 * So "top of the deck" = end of the array (indices near `length - 1`).
 */
function buildSmartWhiteDeck(baseCards, customCards, smartEnabled) {
  if (!smartEnabled || customCards.length === 0) {
    return shuffle([...baseCards, ...customCards]);
  }
  const shuffledBase = shuffle(baseCards);
  const shuffledCustom = shuffle(customCards);

  // Pull top 45 base cards to form the initial/early draw window
  const windowSize = Math.min(45, shuffledBase.length);
  const earlyWindow = shuffledBase.splice(shuffledBase.length - windowSize, windowSize);
  const mixedEarly = shuffle([...earlyWindow, ...shuffledCustom]);

  return [...shuffledBase, ...mixedEarly];
}

function buildSmartBlackDeck(baseCards, customCards, smartEnabled) {
  if (!smartEnabled || customCards.length === 0) {
    return shuffle([...baseCards, ...customCards]);
  }
  const deck = shuffle(baseCards);
  const shuffledCustom = shuffle(customCards);

  // Insert custom black cards within the top ~15 draws (from the end of array),
  // spaced by at least 2 normal cards so they feel organic and never appear back-to-back.
  const maxOffset = Math.min(deck.length, Math.max(15, shuffledCustom.length * 3 + 2));
  const candidateOffsets = [];
  // Choose spaced offsets from top (offset 1 = 2nd card drawn, etc.)
  let cursor = Math.floor(Math.random() * 2); // 0 or 1
  for (let i = 0; i < shuffledCustom.length; i++) {
    const step = 2 + Math.floor(Math.random() * 2); // 2 or 3 normal cards between custom cards
    cursor += step;
    if (cursor > maxOffset) {
      candidateOffsets.push(Math.min(deck.length, cursor));
    } else {
      candidateOffsets.push(cursor);
    }
  }

  // Insert from largest offset to smallest so earlier indices don't shift later ones
  for (let i = shuffledCustom.length - 1; i >= 0; i--) {
    const offsetFromTop = candidateOffsets[i];
    const insertIdx = Math.max(0, deck.length - offsetFromTop);
    deck.splice(insertIdx, 0, shuffledCustom[i]);
  }

  return deck;
}

class GameManager {
  constructor(baseDeck, onRoomUpdate = null) {
    this.baseDeck = baseDeck;
    this.onRoomUpdate = onRoomUpdate;
    this.rooms = new Map();
  }

  _clearRoomTimer(room) {
    if (!room) return;
    if (room._timerHandle) {
      clearTimeout(room._timerHandle);
      room._timerHandle = null;
    }
    room.roundDeadline = null;
  }

  _scheduleRoomTimer(room) {
    this._clearRoomTimer(room);
    if (!room) return;
    if (room.settings.judgingMode !== 'CLASSIC') return;
    if (room.phase !== 'CHOOSING' && room.phase !== 'JUDGING') return;
    const secs = Number(room.settings.roundTimer || 0);
    if (secs <= 0) return;

    room.roundDeadline = Date.now() + secs * 1000;
    const handle = setTimeout(() => {
      this._handleRoomTimeout(room.code);
    }, secs * 1000);
    if (typeof handle.unref === 'function') handle.unref();
    room._timerHandle = handle;
  }

  _handleRoomTimeout(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    this._clearRoomTimer(room);
    if (room.settings.judgingMode !== 'CLASSIC' || Number(room.settings.roundTimer || 0) <= 0) return;

    if (room.phase === 'CHOOSING') {
      const czarId = room.czarIndex >= 0 && room.players[room.czarIndex] ? room.players[room.czarIndex].id : null;
      const pick = room.currentBlackCard?.pick || 1;
      let autoCount = 0;

      for (const p of room.players) {
        if (!p.connected || p.id === czarId) continue;
        if (room.submissions.some((s) => s.playerId === p.id)) continue;

        const chosen = [];
        for (let i = 0; i < pick && p.hand.length > 0; i++) {
          const idx = Math.floor(Math.random() * p.hand.length);
          const [card] = p.hand.splice(idx, 1);
          if (card.isBlank && !card.text) {
            chosen.push({ ...card, text: 'Fiquei sem tempo pra pensar.' });
          } else {
            chosen.push(card);
          }
        }
        if (chosen.length === pick) {
          room.submissions.push({
            id: generateId(),
            playerId: p.id,
            isRando: false,
            wagered: 0,
            cards: chosen,
            revealed: false,
            eliminated: false,
          });
          autoCount++;
        }
      }

      if (autoCount > 0) {
        this._log(room, `Tempo esgotado! ${autoCount} carta(s) enviada(s) automaticamente.`);
      }
      this._checkAllSubmitted(room);
      if (this.onRoomUpdate) this.onRoomUpdate(room);
    } else if (room.phase === 'JUDGING' && room.submissions.length > 0) {
      room.submissions.forEach((s) => {
        s.revealed = true;
      });
      const win = room.submissions[Math.floor(Math.random() * room.submissions.length)];
      this._log(room, 'Tempo do Juiz esgotado! Vencedora escolhida automaticamente.');
      this._finalizeRoundWinner(room, win, 1);
      if (this.onRoomUpdate) this.onRoomUpdate(room);
    }
  }

  _log(room, text) {
    room.activityLog.unshift({ id: generateId(), text, ts: Date.now() });
    if (room.activityLog.length > 30) {
      room.activityLog.length = 30;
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
        roundTimer: 0, // 0 (Infinito) | 30 | 45 | 60 | 90 | 120 (seconds, Classic mode)
        includeBlankCards: true,
        smartCustomDeck: true,
        judgingMode: 'CLASSIC',
        gambling: false,
        happyEnding: false,
        rebootUniverse: false,
        packingHeat: false,
        randoCardrissian: false,
        neverHaveIEver: false,
      },
      roundDeadline: null,
      _timerHandle: null,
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
      coopScore: 0,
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
      // Special 2P mode fields
      frankensteinSlots: {}, // { playerId: 0 | 1 }
      gregoPairs: [], // [{ targetPlayerId, blackCard, senderPlayerId, card, finalOwnerId }]
      gregoSwapped: false,
      submissions: [],
      votes: {}, // { voterId: submissionId | 'GENIAL' | 'DESASTRE' }
      eliminationOrder: [],
      eliminationTurnIndex: 0,
      rankingPicks: [],
      lastWinner: null,
      roundHistory: [],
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
    if (!room || room.hostId !== playerId) {
      return { error: 'Apenas o anfitrião pode alterar as configurações.' };
    }

    const keys = Object.keys(settings || {});
    const isTimerOnly = keys.length > 0 && keys.every((k) => k === 'roundTimer');
    if (room.phase !== 'LOBBY' && !isTimerOnly) {
      return { error: 'Apenas o timer das rodadas pode ser alterado durante a partida.' };
    }

    if (typeof settings.roundTimer === 'number' && VALID_TIMERS.includes(settings.roundTimer)) {
      const prev = room.settings.roundTimer;
      room.settings.roundTimer = settings.roundTimer;
      if (room.phase !== 'LOBBY' && prev !== settings.roundTimer) {
        const label = settings.roundTimer > 0 ? `${settings.roundTimer}s` : 'Infinito';
        this._log(room, `Anfitrião alterou o timer da rodada para ${label}.`);
        this._scheduleRoomTimer(room);
      }
    }

    if (room.phase === 'LOBBY') {
      if (typeof settings.targetScore === 'number') {
        room.settings.targetScore = Math.max(0, Math.min(30, settings.targetScore));
      }
      if (typeof settings.includeBlankCards === 'boolean') {
        room.settings.includeBlankCards = settings.includeBlankCards;
      }
      if (typeof settings.smartCustomDeck === 'boolean') {
        room.settings.smartCustomDeck = settings.smartCustomDeck;
      }
      if (VALID_MODES.includes(settings.judgingMode)) {
        room.settings.judgingMode = settings.judgingMode;
      }
      for (const key of ['gambling', 'happyEnding', 'rebootUniverse', 'packingHeat', 'randoCardrissian', 'neverHaveIEver']) {
        if (typeof settings[key] === 'boolean') {
          room.settings[key] = settings[key];
        }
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
      if (!s.isRando && !s.isDecoy) room.whiteDiscard.push(...s.cards);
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

  removeCustomCard(code, hostId, type, index) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'LOBBY') return { error: 'Cartas customizadas só podem ser removidas no lobby.' };
    if (room.hostId !== hostId) return { error: 'Apenas o anfitrião pode remover cartas customizadas.' };
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0) return { error: 'Índice inválido.' };
    if (type === 'white' && idx < room.customWhiteCards.length) {
      room.customWhiteCards.splice(idx, 1);
    } else if (type === 'black' && idx < room.customBlackCards.length) {
      room.customBlackCards.splice(idx, 1);
    } else {
      return { error: 'Carta não encontrada.' };
    }
    return { room };
  }

  importCustomCards(code, playerId, payload) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'LOBBY') return { error: 'Importação só permitida no lobby.' };

    let addedW = 0;
    let addedB = 0;
    if (Array.isArray(payload?.white)) {
      for (const item of payload.white.slice(0, 60)) {
        const t = typeof item === 'string' ? item.trim().slice(0, 140) : '';
        if (t) {
          room.customWhiteCards.push(t);
          addedW++;
        }
      }
    }
    if (Array.isArray(payload?.black)) {
      for (const item of payload.black.slice(0, 30)) {
        const text = typeof item === 'string' ? item.trim().slice(0, 140) : (item?.text || '').trim().slice(0, 140);
        if (text) {
          const blankCount = (text.match(/______/g) || []).length;
          const pick = blankCount >= 2 ? Math.min(3, blankCount) : Math.max(1, Math.min(3, Number(item?.pick) || 1));
          room.customBlackCards.push({ text, pick, draw: pick === 3 ? 2 : 0 });
          addedB++;
        }
      }
    }
    if (addedW === 0 && addedB === 0) {
      return { error: 'Nenhuma carta válida encontrada no arquivo JSON.' };
    }
    this._log(room, `Baralho importado: +${addedW} brancas e +${addedB} pretas.`);
    return { room };
  }

  startGame(code, playerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== playerId) return { error: 'Apenas o anfitrião pode iniciar o jogo.' };

    const connectedPlayers = room.players.filter((p) => p.connected);
    const minPlayers = TWO_PLAYER_MODES.includes(room.settings.judgingMode) ? 2 : 3;
    if (connectedPlayers.length < minPlayers) {
      return { error: `São necessários pelo menos ${minPlayers} jogadores conectados para este modo.` };
    }

    if (
      (room.settings.judgingMode === 'FRANKENSTEIN' || room.settings.judgingMode === 'PRESENTE_DE_GREGO') &&
      connectedPlayers.length > 2
    ) {
      return { error: 'Este modo foi criado especificamente para 2 jogadores!' };
    }

    const baseWhite = this.baseDeck.white.map((text, idx) => ({ id: `w_${idx}`, text, isBlank: false, isCustom: false }));
    if (room.settings.includeBlankCards) {
      for (let i = 0; i < 3; i++) {
        baseWhite.push({ id: `w_blank_${i}`, text: '', isBlank: true, isCustom: false });
      }
    }
    const customWhite = room.customWhiteCards.map((text, idx) => ({
      id: `wc_${idx}`,
      text,
      isBlank: false,
      isCustom: true,
    }));

    let baseBlack = this.baseDeck.black.map((c, idx) => ({ id: `b_${idx}`, ...c, isCustom: false }));
    const customBlack = room.customBlackCards.map((c, idx) => ({ id: `bc_${idx}`, ...c, isCustom: true }));

    room.haikuCard = null;
    room.happyEndingPending = false;
    room.isHappyEndingRound = false;

    if (room.settings.happyEnding) {
      const haikuIdx = baseBlack.findIndex((c) => c.text.startsWith('Faça um poema de três versos'));
      if (haikuIdx !== -1) {
        room.haikuCard = baseBlack.splice(haikuIdx, 1)[0];
      } else {
        room.haikuCard = { id: 'b_haiku', text: HAIKU_TEXT, pick: 3, draw: 2, isCustom: false };
      }
    }

    room.whiteDeck = buildSmartWhiteDeck(baseWhite, customWhite, room.settings.smartCustomDeck);
    room.whiteDiscard = [];
    room.blackDeck = buildSmartBlackDeck(baseBlack, customBlack, room.settings.smartCustomDeck);
    room.blackDiscard = [];
    room.round = 0;
    room.randoScore = 0;
    room.coopScore = 0;
    room.roundHistory = [];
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

  _drawBlack(room, filterFn = null) {
    if (room.blackDeck.length === 0) {
      if (room.blackDiscard.length === 0) return null;
      room.blackDeck = shuffle(room.blackDiscard);
      room.blackDiscard = [];
    }
    if (!filterFn) return room.blackDeck.pop();

    // Search from top of deck (end of array)
    for (let i = room.blackDeck.length - 1; i >= 0; i--) {
      if (filterFn(room.blackDeck[i])) {
        return room.blackDeck.splice(i, 1)[0];
      }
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

  _rotateIndex(room) {
    const total = room.players.length;
    for (let step = 1; step <= total; step++) {
      const idx = (room.czarIndex + step) % total;
      if (room.players[idx].connected) {
        room.czarIndex = idx;
        break;
      }
    }
  }

  _startNextRound(room) {
    room.round += 1;
    room.submissions = [];
    room.votes = {};
    room.rankingPicks = [];
    room.eliminationOrder = [];
    room.eliminationTurnIndex = 0;
    room.frankensteinSlots = {};
    room.gregoPairs = [];
    room.gregoSwapped = false;
    room.focusedSubmissionId = null;
    room.lastWinner = null;

    for (const p of room.players) {
      this._refillHand(room, p, 10);
    }

    const mode = room.settings.judgingMode;

    if (room.currentBlackCard && !room.isHappyEndingRound) {
      room.blackDiscard.push(room.currentBlackCard);
    }

    // Rotate czarIndex for CLASSIC, SERIOUS_BUSINESS, MENTE_SUJA (Alvo), FRANKENSTEIN (Slot 1)
    if (this._usesCzar(room) || mode === 'MENTE_SUJA' || mode === 'FRANKENSTEIN') {
      this._rotateIndex(room);
    } else {
      room.czarIndex = -1;
    }

    if (room.happyEndingPending && room.haikuCard) {
      room.currentBlackCard = room.haikuCard;
      room.happyEndingPending = false;
      room.isHappyEndingRound = true;
    } else if (mode === 'MENTE_SUJA') {
      // Single-pick black cards work best for Mente Suja
      room.currentBlackCard = this._drawBlack(room, (c) => c.pick === 1);
      room.isHappyEndingRound = false;
    } else if (mode === 'FRANKENSTEIN') {
      // Pick 2 cards for Frankenstein! If none left with pick===2, synthesize a 2-blank twist
      let card = this._drawBlack(room, (c) => c.pick === 2);
      if (card && card.pick !== 2) {
        card = {
          ...card,
          text: card.text.includes('______')
            ? `${card.text} E o pior de tudo foi ______.`
            : `${card.text} — Resposta: ______ com ajuda de ______.`,
          pick: 2,
          draw: 0,
        };
      }
      room.currentBlackCard = card;
      room.isHappyEndingRound = false;

      const active = room.players.filter((p) => p.connected);
      if (active.length >= 2) {
        const firstIdx = room.czarIndex >= 0 ? room.czarIndex % active.length : 0;
        const p1 = active[firstIdx];
        const p2 = active[(firstIdx + 1) % active.length];
        room.frankensteinSlots = { [p1.id]: 0, [p2.id]: 1 };
      }
    } else if (mode === 'PRESENTE_DE_GREGO') {
      const active = room.players.filter((p) => p.connected);
      const b1 = this._drawBlack(room, (c) => c.pick === 1);
      const b2 = this._drawBlack(room, (c) => c.pick === 1);
      room.currentBlackCard = b1;
      room.isHappyEndingRound = false;
      if (active.length >= 2) {
        room.gregoPairs = [
          { targetPlayerId: active[0].id, blackCard: b1, senderPlayerId: active[1].id, card: null, finalOwnerId: active[0].id },
          { targetPlayerId: active[1].id, blackCard: b2, senderPlayerId: active[0].id, card: null, finalOwnerId: active[1].id },
        ];
      }
    } else {
      room.currentBlackCard = this._drawBlack(room);
      room.isHappyEndingRound = false;
    }

    const czarId = this._usesCzar(room) && room.czarIndex >= 0 ? room.players[room.czarIndex]?.id : null;
    let extraDraw = room.currentBlackCard?.draw || 0;
    if (room.settings.packingHeat && room.currentBlackCard?.pick === 2 && extraDraw === 0 && mode !== 'FRANKENSTEIN') {
      extraDraw += 1;
    }

    if (extraDraw > 0) {
      for (const p of room.players) {
        if (p.id !== czarId) {
          this._refillHand(room, p, 10 + extraDraw);
        }
      }
    }

    // Rando Cardrissian (only in standard multi-submission modes)
    if (room.settings.randoCardrissian && !['MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'].includes(mode)) {
      const pick = room.currentBlackCard?.pick || 1;
      const randoCards = [];
      for (let i = 0; i < pick; i++) {
        let c = this._drawWhite(room);
        if (c && c.isBlank) c = { ...c, text: 'Rando não sabe escrever.' };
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
    this._scheduleRoomTimer(room);
  }

  rebootUniverse(code, playerId, cardIds) {
    const room = this.rooms.get(code);
    if (!room || !room.settings.rebootUniverse) return { error: 'Regra Reiniciar o Universo não está ativa.' };
    if (room.phase !== 'CHOOSING' && room.phase !== 'ROUND_END') {
      return { error: 'Você só pode reiniciar sua mão durante a escolha ou fim de rodada.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };
    if (player.score < 1) return { error: 'Você precisa de pelo menos 1 Ponto Incrível.' };
    if (!Array.isArray(cardIds) || cardIds.length === 0) return { error: 'Selecione ao menos 1 carta para trocar.' };

    const toDiscard = player.hand.filter((c) => cardIds.includes(c.id));
    if (toDiscard.length === 0) return { error: 'Cartas inválidas.' };

    player.score -= 1;
    player.hand = player.hand.filter((c) => !cardIds.includes(c.id));
    room.whiteDiscard.push(...toDiscard);
    this._refillHand(room, player, Math.max(10, player.hand.length + toDiscard.length));
    this._log(room, `${player.name} gastou 1 ponto para Reiniciar o Universo (${toDiscard.length} cartas).`);
    return { room };
  }

  neverHaveIEver(code, playerId, cardId) {
    const room = this.rooms.get(code);
    if (!room || !room.settings.neverHaveIEver) return { error: 'Regra Eu Nunca não está ativa.' };
    if (room.phase !== 'CHOOSING') return { error: 'Disponível apenas durante a fase de escolha.' };
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };
    const card = player.hand.find((c) => c.id === cardId);
    if (!card) return { error: 'Carta não encontrada na mão.' };

    player.hand = player.hand.filter((c) => c.id !== cardId);
    room.whiteDiscard.push(card);
    const replacement = this._drawWhite(room);
    if (replacement) player.hand.push(replacement);

    this._log(room, `Eu Nunca: ${player.name} descartou "${card.text || 'Carta em Branco'}".`);
    return { room };
  }

  submitCards(code, playerId, selections, bonusSelections = null) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'CHOOSING') return { error: 'Não é o momento de enviar cartas.' };

    const mode = room.settings.judgingMode;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Jogador não encontrado.' };

    // Role checks per mode
    if (this._usesCzar(room)) {
      const czar = room.players[room.czarIndex];
      if (czar && czar.id === playerId) return { error: 'O Juiz da Rodada não joga cartas nesta rodada.' };
    } else if (mode === 'MENTE_SUJA') {
      const target = room.players[room.czarIndex];
      if (!target || target.id !== playerId) {
        return { error: 'Aguarde o Alvo escolher a carta secreta.' };
      }
    }

    if (room.submissions.some((s) => s.playerId === playerId)) {
      return { error: 'Você já enviou suas cartas nesta rodada.' };
    }

    const requiredPick =
      mode === 'FRANKENSTEIN' || mode === 'PRESENTE_DE_GREGO' || mode === 'MENTE_SUJA'
        ? 1
        : room.currentBlackCard
        ? room.currentBlackCard.pick
        : 1;

    const isGambling =
      Array.isArray(bonusSelections) &&
      bonusSelections.length > 0 &&
      !['MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'].includes(mode);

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
    if (new Set(allIds).size !== allIds.length) return { error: 'Cartas duplicadas não são permitidas.' };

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
      isDecoy: false,
      wagered: isGambling ? 1 : 0,
      slotIndex: mode === 'FRANKENSTEIN' ? room.frankensteinSlots[playerId] : undefined,
      cards: mainCards,
      revealed: false,
      eliminated: false,
    });

    if (isGambling) {
      room.submissions.push({
        id: generateId(),
        playerId,
        isRando: false,
        isDecoy: false,
        wagered: 0,
        cards: bonusCards,
        revealed: false,
        eliminated: false,
      });
    }

    // MENTE_SUJA: add 3 decoys immediately and go to JUDGING
    if (mode === 'MENTE_SUJA') {
      for (let i = 0; i < 3; i++) {
        let decoy = this._drawWhite(room);
        if (decoy && decoy.isBlank) decoy = { ...decoy, text: 'Silêncio constrangedor.' };
        if (decoy) {
          room.submissions.push({
            id: generateId(),
            playerId: `DECOY_${i}`,
            isRando: false,
            isDecoy: true,
            wagered: 0,
            cards: [decoy],
            revealed: true,
            eliminated: false,
          });
        }
      }
      room.submissions.forEach((s) => {
        s.revealed = true;
      });
      room.submissions = shuffle(room.submissions);
      room.phase = 'JUDGING';
      return { room };
    }

    // PRESENTE_DE_GREGO: store card on opponent's pair
    if (mode === 'PRESENTE_DE_GREGO') {
      const pair = room.gregoPairs.find((gp) => gp.senderPlayerId === playerId);
      if (pair) pair.card = mainCards[0];
    }

    this._checkAllSubmitted(room);
    return { room };
  }

  _checkAllSubmitted(room) {
    if (room.phase !== 'CHOOSING') return;
    const mode = room.settings.judgingMode;
    if (mode === 'MENTE_SUJA') return;

    const czarId = this._usesCzar(room) && room.czarIndex >= 0 ? room.players[room.czarIndex]?.id : null;
    const eligiblePlayers = room.players.filter((p) => p.connected && p.id !== czarId);
    if (eligiblePlayers.length === 0) return;

    const allDone = eligiblePlayers.every((p) =>
      room.submissions.some((s) => s.playerId === p.id)
    );

    if (allDone && room.submissions.length > 0) {
      if (mode === 'FRANKENSTEIN') {
        // Order by slotIndex (0 then 1) and reveal the combined sentence
        room.submissions.sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
        room.submissions.forEach((s) => {
          s.revealed = true;
        });
        room.phase = 'JUDGING';
        return;
      }

      if (mode === 'PRESENTE_DE_GREGO') {
        // 50/50 plot twist: swap black cards between the 2 players!
        room.gregoSwapped = Math.random() < 0.5;
        if (room.gregoSwapped && room.gregoPairs.length === 2) {
          const tempBlack = room.gregoPairs[0].blackCard;
          room.gregoPairs[0].blackCard = room.gregoPairs[1].blackCard;
          room.gregoPairs[1].blackCard = tempBlack;
          this._log(room, 'PLOT TWIST! As Cartas Pretas foram TROCADAS entre os jogadores!');
        } else {
          this._log(room, 'Presente entregue! As Cartas Pretas foram mantidas.');
        }

        // Convert gregoPairs into revealed submissions for voting
        room.submissions = room.gregoPairs.map((gp) => ({
          id: generateId(),
          playerId: gp.targetPlayerId,
          senderPlayerId: gp.senderPlayerId,
          blackCard: gp.blackCard,
          cards: gp.card ? [gp.card] : [],
          revealed: true,
          eliminated: false,
          wagered: 0,
        }));
        room.phase = 'JUDGING';
        return;
      }

      room.submissions = shuffle(room.submissions);
      if (!this._usesCzar(room)) {
        room.submissions.forEach((s) => {
          s.revealed = true;
        });
      }
      if (mode === 'SURVIVAL') {
        room.eliminationOrder = room.players.filter((p) => p.connected).map((p) => p.id);
        room.eliminationTurnIndex = 0;
      }
      room.phase = 'JUDGING';
      this._scheduleRoomTimer(room);
    }
  }

  revealNextSubmission(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode revelar.' };

    const next = room.submissions.find((s) => !s.revealed);
    if (next) {
      next.revealed = true;
      room.focusedSubmissionId = next.id;
    }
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
    if (!room.focusedSubmissionId && room.submissions.length > 0) {
      room.focusedSubmissionId = room.submissions[0].id;
    }
    return { room };
  }

  focusSubmission(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de julgamento.' };
    const czar = room.czarIndex >= 0 ? room.players[room.czarIndex] : null;
    if (!czar || czar.id !== playerId) return { error: 'Apenas o Juiz da Rodada pode destacar uma carta.' };

    const sub = room.submissions.find((s) => s.id === submissionId && s.revealed);
    if (!sub) return { error: 'Carta não revelada.' };

    room.focusedSubmissionId = sub.id;
    return { room };
  }

  _recordHistory(room, entry) {
    room.roundHistory.push({
      round: room.round,
      mode: room.settings.judgingMode,
      ...entry,
    });
  }

  _finalizeRoundWinner(room, winningSub, pointsAwarded = 1, customSummary = null) {
    this._clearRoomTimer(room);
    room.submissions.forEach((s) => {
      s.revealed = true;
    });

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

    const usedBlackCard = winningSub.blackCard || room.currentBlackCard;

    room.lastWinner = {
      submissionId: winningSub.id,
      playerId: winningSub.playerId,
      playerName: winnerName,
      isRando: !!winningSub.isRando,
      cards: winningSub.cards,
      blackCard: usedBlackCard,
      pointsAwarded: pointsAwarded + totalWagerPool,
      summary: customSummary,
    };

    this._recordHistory(room, {
      winnerName,
      blackCard: usedBlackCard,
      cards: winningSub.cards,
      summary: customSummary,
    });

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

  // Handles GOD_IS_DEAD, MENTE_SUJA (Detetive guess), FRANKENSTEIN (Obra-Prima vs Desastre), PRESENTE_DE_GREGO (best combo vote)
  castVote(code, playerId, voteValue) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de votação.' };

    const mode = room.settings.judgingMode;

    // 1. MENTE_SUJA: Detetive guesses which submission belongs to the Alvo
    if (mode === 'MENTE_SUJA') {
      const target = room.players[room.czarIndex];
      if (target && target.id === playerId) return { error: 'O Alvo não pode votar — aguarde o Detetive adivinhar!' };

      const guessedSub = room.submissions.find((s) => s.id === voteValue);
      if (!guessedSub) return { error: 'Opção inválida.' };

      const realSub = room.submissions.find((s) => !s.isDecoy);
      const detective = room.players.find((p) => p.id === playerId);

      if (guessedSub.id === realSub.id) {
        // Detective nailed it!
        const winnerSub = { ...realSub, playerId: detective.id };
        this._finalizeRoundWinner(
          room,
          winnerSub,
          1,
          `${detective.name} leu a mente de ${target.name} e acertou a carta secreta!`
        );
      } else {
        // Target fooled the Detective!
        this._finalizeRoundWinner(
          room,
          realSub,
          1,
          `${target.name} enganou ${detective.name} e levou o ponto da rodada!`
        );
      }
      return { room };
    }

    // 2. FRANKENSTEIN: Both vote 'GENIAL' or 'DESASTRE'
    if (mode === 'FRANKENSTEIN') {
      if (voteValue !== 'GENIAL' && voteValue !== 'DESASTRE') {
        return { error: 'Voto inválido.' };
      }
      room.votes[playerId] = voteValue;
      const connectedVoters = room.players.filter((p) => p.connected);
      if (connectedVoters.every((p) => room.votes[p.id])) {
        const allGenial = connectedVoters.every((p) => room.votes[p.id] === 'GENIAL');
        const combinedCards = room.submissions.flatMap((s) => s.cards);

        if (allGenial) {
          room.coopScore += 1;
          for (const p of connectedVoters) p.score += 1;
        }

        const summary = allGenial
          ? 'OBRA-PRIMA! A dupla concordou que o monstro ficou genial (+1 pt em dupla)!'
          : 'DESASTRE TOTAL! O experimento explodiu no laboratório (0 pts).';

        room.lastWinner = {
          submissionId: room.submissions[0]?.id,
          playerId: 'COOP',
          playerName: allGenial ? 'Dupla Frankenstein' : 'Ninguém',
          cards: combinedCards,
          blackCard: room.currentBlackCard,
          pointsAwarded: allGenial ? 1 : 0,
          summary,
        };

        this._recordHistory(room, {
          winnerName: allGenial ? 'Dupla (Obra-Prima)' : 'Desastre Total',
          blackCard: room.currentBlackCard,
          cards: combinedCards,
          summary,
        });

        for (const s of room.submissions) room.whiteDiscard.push(...s.cards);

        if (room.isHappyEndingRound || (room.settings.targetScore > 0 && room.coopScore >= room.settings.targetScore)) {
          room.phase = 'GAME_END';
        } else {
          room.phase = 'ROUND_END';
        }
      }
      return { room };
    }

    // 3. PRESENTE_DE_GREGO: Both vote on which resulting combo is funnier
    if (mode === 'PRESENTE_DE_GREGO') {
      const sub = room.submissions.find((s) => s.id === voteValue);
      if (!sub) return { error: 'Combinação inválida.' };
      room.votes[playerId] = voteValue;

      const connectedVoters = room.players.filter((p) => p.connected);
      if (connectedVoters.every((p) => room.votes[p.id])) {
        const counts = {};
        for (const s of room.submissions) counts[s.id] = 0;
        for (const v of Object.values(room.votes)) counts[v] = (counts[v] || 0) + 1;

        const sorted = [...room.submissions].sort((a, b) => counts[b.id] - counts[a.id]);
        const isTie = sorted.length >= 2 && counts[sorted[0].id] === counts[sorted[1].id];

        if (isTie) {
          for (const p of connectedVoters) p.score += 1;
          const winnerSub = sorted[0];
          const maxScore = Math.max(...connectedVoters.map((p) => p.score));
          room.lastWinner = {
            submissionId: winnerSub.id,
            playerId: 'TIE',
            playerName: 'Empate! Ambos pontuaram',
            cards: winnerSub.cards,
            blackCard: winnerSub.blackCard,
            pointsAwarded: 1,
            summary: room.gregoSwapped
              ? 'Com a TROCA DE PRETAS, os dois combos ficaram absurdos — +1 pt para cada!'
              : 'Empate na votação — +1 pt para cada jogador!',
          };
          this._recordHistory(room, {
            winnerName: 'Empate (+1 pt cada)',
            blackCard: winnerSub.blackCard,
            cards: winnerSub.cards,
          });
          for (const s of room.submissions) room.whiteDiscard.push(...s.cards);
          room.phase =
            room.isHappyEndingRound || (room.settings.targetScore > 0 && maxScore >= room.settings.targetScore)
              ? 'GAME_END'
              : 'ROUND_END';
        } else {
          this._finalizeRoundWinner(
            room,
            sorted[0],
            1,
            room.gregoSwapped ? 'A TROCA DE PRETAS virou o jogo a favor dessa combinação!' : null
          );
        }
      }
      return { room };
    }

    // 4. GOD_IS_DEAD: Standard open vote
    if (mode !== 'GOD_IS_DEAD') return { error: 'Modo de votação não ativo.' };

    const sub = room.submissions.find((s) => s.id === voteValue);
    if (!sub) return { error: 'Combinação não encontrada.' };
    if (sub.playerId === playerId) return { error: 'Você não pode votar na sua própria resposta.' };

    room.votes[playerId] = voteValue;

    const connectedVoters = room.players.filter((p) => p.connected);
    if (connectedVoters.every((p) => room.votes[p.id])) {
      const counts = {};
      for (const s of room.submissions) counts[s.id] = 0;
      for (const subId of Object.values(room.votes)) counts[subId] = (counts[subId] || 0) + 1;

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

  eliminateSubmission(code, playerId, submissionId) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'JUDGING') return { error: 'Não está na fase de eliminação.' };
    if (room.settings.judgingMode !== 'SURVIVAL') return { error: 'Modo Sobrevivência não ativo.' };

    const activeTurnId = room.eliminationOrder[room.eliminationTurnIndex % room.eliminationOrder.length];
    if (activeTurnId !== playerId) return { error: 'Aguarde sua vez de eliminar uma resposta.' };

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
    const is2P = TWO_PLAYER_MODES.includes(room.settings.judgingMode);
    if (!is2P && playerId !== room.hostId && (!czar || czar.id !== playerId)) {
      return { error: 'Apenas o Juiz ou o Anfitrião pode avançar para a próxima rodada.' };
    }

    this._startNextRound(room);
    return { room };
  }

  restartGame(code, playerId) {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };
    if (room.hostId !== playerId) return { error: 'Apenas o anfitrião pode reiniciar o jogo.' };

    this._clearRoomTimer(room);
    room.phase = 'LOBBY';
    room.round = 0;
    room.randoScore = 0;
    room.coopScore = 0;
    room.currentBlackCard = null;
    room.submissions = [];
    room.votes = {};
    room.rankingPicks = [];
    room.lastWinner = null;
    room.roundHistory = [];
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
    const mode = room.settings.judgingMode;
    const eliminationTurnPlayerId =
      mode === 'SURVIVAL' && room.phase === 'JUDGING' && room.eliminationOrder.length > 0
        ? room.eliminationOrder[room.eliminationTurnIndex % room.eliminationOrder.length]
        : null;

    // For PRESENTE_DE_GREGO during CHOOSING, find which black card this player is sabotaging
    const myGregoTargetPair =
      mode === 'PRESENTE_DE_GREGO' ? room.gregoPairs.find((gp) => gp.senderPlayerId === viewerId) : null;
    const myGregoOwnPair =
      mode === 'PRESENTE_DE_GREGO' ? room.gregoPairs.find((gp) => gp.targetPlayerId === viewerId) : null;

    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      czarId,
      round: room.round,
      roundDeadline: room.roundDeadline || null,
      settings: room.settings,
      randoScore: room.randoScore,
      coopScore: room.coopScore,
      happyEndingPending: room.happyEndingPending,
      isHappyEndingRound: room.isHappyEndingRound,
      customWhiteCount: room.customWhiteCards.length,
      customBlackCount: room.customBlackCards.length,
      customDeckExport:
        room.phase === 'LOBBY'
          ? { white: room.customWhiteCards, black: room.customBlackCards }
          : null,
      currentBlackCard: room.currentBlackCard,
      myFrankensteinSlot: mode === 'FRANKENSTEIN' ? room.frankensteinSlots[viewerId] ?? null : null,
      gregoSwapped: room.gregoSwapped,
      gregoTargetBlackCard: myGregoTargetPair?.blackCard || null,
      gregoTargetPlayerName: myGregoTargetPair
        ? room.players.find((p) => p.id === myGregoTargetPair.targetPlayerId)?.name || 'Oponente'
        : null,
      gregoOwnBlackCard: myGregoOwnPair?.blackCard || null,
      focusedSubmissionId: room.focusedSubmissionId || null,
      lastWinner: room.lastWinner,
      roundHistory: room.roundHistory,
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
        isCzar: this._usesCzar(room) && p.id === czarId,
        isTarget: mode === 'MENTE_SUJA' && p.id === czarId,
        hasSubmitted: room.submissions.some((s) => s.playerId === p.id),
      })),
      myHand: room.players.find((p) => p.id === viewerId)?.hand || [],
      mySubmitted: room.submissions.some((s) => s.playerId === viewerId),
      submissions: room.submissions.map((s) => ({
        id: s.id,
        revealed: s.revealed,
        eliminated: !!s.eliminated,
        isMine: s.playerId === viewerId,
        isDecoy: showAuthors ? !!s.isDecoy : false,
        slotIndex: s.slotIndex,
        blackCard: s.blackCard || null,
        cards: s.revealed ? s.cards : null,
        playerId: showAuthors ? s.playerId : null,
        playerName: showAuthors
          ? s.isRando
            ? 'Rando Cardrissian'
            : s.isDecoy
            ? 'Carta Isca (Baralho)'
            : room.players.find((p) => p.id === s.playerId)?.name || 'Jogador'
          : null,
      })),
    };
  }
}

module.exports = { GameManager };
