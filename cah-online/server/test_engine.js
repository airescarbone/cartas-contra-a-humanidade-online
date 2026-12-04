const assert = require('assert');
const { GameManager } = require('./gameEngine');

const mockDeck = {
  white: Array.from({ length: 120 }, (_, i) => `Carta Branca ${i + 1}.`),
  black: [
    ...Array.from({ length: 40 }, (_, i) => ({ text: `Pergunta simples ${i + 1} ______.`, pick: 1, draw: 0 })),
    { text: 'Pergunta dupla ______ e ______.', pick: 2, draw: 0 },
    { text: 'Passo 1: ______. Passo 2: ______.', pick: 2, draw: 0 },
    { text: '______ + ______ = ______.', pick: 3, draw: 2 },
    { text: 'Faça um poema de três versos.', pick: 3, draw: 2 },
  ],
};

function testClassicAndAdmin() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Bruno');
  gm.joinRoom(code, 'Carla');
  const p4 = gm.joinRoom(code, 'Diego');

  gm.updateSettings(code, host.playerId, {
    targetScore: 5,
    gambling: true,
    happyEnding: true,
    rebootUniverse: true,
    packingHeat: true,
    randoCardrissian: true,
    neverHaveIEver: true,
  });

  const startRes = gm.startGame(code, host.playerId);
  assert(!startRes.error, startRes.error);
  const room = startRes.room;

  const nhie = gm.neverHaveIEver(code, p2.playerId, room.players[1].hand[0].id);
  assert(!nhie.error, nhie.error);

  const kickRes = gm.kickPlayer(code, host.playerId, p4.playerId);
  assert(!kickRes.error, kickRes.error);
  assert.strictEqual(room.players.length, 3);

  const trRes = gm.transferHost(code, host.playerId, p2.playerId);
  assert(!trRes.error, trRes.error);
  assert.strictEqual(room.hostId, p2.playerId);

  gm.triggerHappyEnding(code, p2.playerId);
  gm.skipRound(code, p2.playerId);
  assert.strictEqual(room.isHappyEndingRound, true);
  assert.strictEqual(room.currentBlackCard.text, 'Faça um poema de três versos.');

  console.log('✓ Clássico + Admin + Happy Ending + Rando + Eu Nunca OK');
}

function testMenteSuja() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  gm.joinRoom(code, 'Bruno');

  gm.updateSettings(code, host.playerId, { judgingMode: 'MENTE_SUJA', targetScore: 3 });
  const { room, error } = gm.startGame(code, host.playerId);
  assert(!error, error);

  const target = room.players[room.czarIndex];
  const detective = room.players.find((p) => p.id !== target.id);

  const subRes = gm.submitCards(code, target.id, [{ cardId: target.hand[0].id, customText: 'x' }]);
  assert(!subRes.error, subRes.error);
  assert.strictEqual(room.phase, 'JUDGING');
  assert.strictEqual(room.submissions.length, 4); // 1 real + 3 decoys

  const realSub = room.submissions.find((s) => !s.isDecoy);
  const guessRes = gm.castVote(code, detective.id, realSub.id);
  assert(!guessRes.error, guessRes.error);
  assert.strictEqual(room.phase, 'ROUND_END');
  assert.strictEqual(detective.score, 1);
  assert.strictEqual(room.roundHistory.length, 1);
  console.log('✓ Mente Suja (2P Competitivo: Blefe & Adivinhação) OK');
}

function testFrankenstein() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  gm.joinRoom(code, 'Bruno');

  gm.updateSettings(code, host.playerId, { judgingMode: 'FRANKENSTEIN', targetScore: 3 });
  const { room, error } = gm.startGame(code, host.playerId);
  assert(!error, error);
  assert.strictEqual(room.currentBlackCard.pick, 2);

  for (const p of room.players) {
    const res = gm.submitCards(code, p.id, [{ cardId: p.hand[0].id, customText: 'x' }]);
    assert(!res.error, res.error);
  }
  assert.strictEqual(room.phase, 'JUDGING');
  assert.strictEqual(room.submissions.length, 2);

  for (const p of room.players) {
    const vRes = gm.castVote(code, p.id, 'GENIAL');
    assert(!vRes.error, vRes.error);
  }
  assert.strictEqual(room.phase, 'ROUND_END');
  assert.strictEqual(room.coopScore, 1);
  assert.strictEqual(room.players[0].score, 1);
  assert.strictEqual(room.players[1].score, 1);
  console.log('✓ Frankenstein (2P Cooperativo: Construção às Cegas) OK');
}

function testPresenteDeGrego() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  gm.joinRoom(code, 'Bruno');

  gm.updateSettings(code, host.playerId, { judgingMode: 'PRESENTE_DE_GREGO', targetScore: 3 });
  const { room, error } = gm.startGame(code, host.playerId);
  assert(!error, error);
  assert.strictEqual(room.gregoPairs.length, 2);

  for (const p of room.players) {
    const res = gm.submitCards(code, p.id, [{ cardId: p.hand[0].id, customText: 'x' }]);
    assert(!res.error, res.error);
  }
  assert.strictEqual(room.phase, 'JUDGING');
  assert.strictEqual(room.submissions.length, 2);

  const chosenSubId = room.submissions[0].id;
  for (const p of room.players) {
    const vRes = gm.castVote(code, p.id, chosenSubId);
    assert(!vRes.error, vRes.error);
  }
  assert.strictEqual(room.phase, 'ROUND_END');
  assert.strictEqual(room.roundHistory.length, 1);
  console.log('✓ Presente de Grego (2P Competitivo: Sabotagem + Plot Twist 50%) OK');
}

function testSmartCustomDistributionAndImport() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  gm.joinRoom(code, 'Bruno');
  gm.joinRoom(code, 'Carla');

  const imp = gm.importCustomCards(code, host.playerId, {
    white: ['Piada Interna 1.', 'Piada Interna 2.', 'Piada Interna 3.'],
    black: [{ text: 'Custom Preta 1 ______.' }, { text: 'Custom Preta 2 ______.' }],
  });
  assert(!imp.error, imp.error);

  const { room } = gm.startGame(code, host.playerId);
  // Check custom white cards appear in initial hands or next 15 draws
  const drawnAndHands = [
    ...room.players.flatMap((p) => p.hand),
    ...room.whiteDeck.slice(-20),
  ];
  const customWhiteFound = drawnAndHands.filter((c) => c.isCustom).length;
  assert.strictEqual(customWhiteFound, 3, 'Todas as 3 cartas brancas customizadas devem estar no lote inicial!');

  // Check custom black cards appear within the first 15 draws and are NOT back-to-back
  const first15Black = [room.currentBlackCard, ...room.blackDeck.slice(-14).reverse()];
  const customBlackIndices = first15Black
    .map((c, idx) => (c?.isCustom ? idx : -1))
    .filter((idx) => idx !== -1);
  assert.strictEqual(customBlackIndices.length, 2, 'Ambas as cartas pretas customizadas devem sair nas primeiras 15 rodadas!');
  assert(
    customBlackIndices[1] - customBlackIndices[0] >= 2,
    'Cartas pretas customizadas não devem sair seguidas!'
  );
  console.log('✓ Balanceamento Inteligente de Cartas Customizadas + Import JSON OK');
}

function testClassicRoundTimer() {
  let updates = 0;
  const gm = new GameManager(mockDeck, () => {
    updates += 1;
  });
  const host = gm.createRoom('Aires');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Maria');
  const p3 = gm.joinRoom(code, 'Lucas');

  // Set 45s in lobby
  const r1 = gm.updateSettings(code, host.playerId, { roundTimer: 45 });
  assert(!r1.error && r1.room.settings.roundTimer === 45);

  const started = gm.startGame(code, host.playerId);
  assert(!started.error);
  assert(started.room.roundDeadline > Date.now(), 'Deve agendar roundDeadline ao iniciar modo Clássico');

  // Non-host cannot update timer mid-game
  const bad = gm.updateSettings(code, p2.playerId, { roundTimer: 30 });
  assert(bad.error, 'Apenas o anfitrião pode mudar o timer');

  // Host CAN update timer mid-game!
  const mid = gm.updateSettings(code, host.playerId, { roundTimer: 30 });
  assert(!mid.error && mid.room.settings.roundTimer === 30);
  assert(mid.room.roundDeadline > Date.now());

  // Simulate CHOOSING timeout -> auto-submits for non-czar players and transitions to JUDGING
  gm._handleRoomTimeout(code);
  assert.strictEqual(started.room.phase, 'JUDGING', 'Timeout de CHOOSING deve avançar para JUDGING');
  assert(updates >= 1, 'Deve disparar callback onRoomUpdate');

  // Simulate JUDGING timeout -> auto-picks winner and moves to ROUND_END
  gm._handleRoomTimeout(code);
  assert.strictEqual(started.room.phase, 'ROUND_END', 'Timeout de JUDGING deve finalizar a rodada');

  // Host can switch to Infinito (0) mid-game
  const inf = gm.updateSettings(code, host.playerId, { roundTimer: 0 });
  assert(!inf.error && inf.room.settings.roundTimer === 0 && inf.room.roundDeadline === null);
  console.log('✓ Timer do Modo Clássico (Lobby, Admin ao vivo e Auto-Avanço) OK');
}

testClassicAndAdmin();
testMenteSuja();
testFrankenstein();
testPresenteDeGrego();
testSmartCustomDistributionAndImport();
testClassicRoundTimer();
