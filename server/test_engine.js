const assert = require('assert');
const { GameManager } = require('./gameEngine');

const mockDeck = {
  white: Array.from({ length: 100 }, (_, i) => `Carta Branca ${i + 1}.`),
  black: [
    { text: 'Pergunta simples ______.', pick: 1, draw: 0 },
    { text: 'Pergunta dupla ______ e ______.', pick: 2, draw: 0 },
    { text: '______ + ______ = ______.', pick: 3, draw: 2 },
    { text: 'Faça um poema de três versos.', pick: 3, draw: 2 },
  ],
};

function testClassicAndAdmin() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Bruno');
  const p3 = gm.joinRoom(code, 'Carla');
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

  // Test Never Have I Ever
  const nhie = gm.neverHaveIEver(code, p2.playerId, p2.room.players[1].hand[0].id);
  assert(!nhie.error, nhie.error);
  assert.strictEqual(p2.room.players[1].hand.length >= 10, true);

  // Test Kick Player
  const kickRes = gm.kickPlayer(code, host.playerId, p4.playerId);
  assert(!kickRes.error, kickRes.error);
  assert.strictEqual(room.players.length, 3);

  // Test Transfer Host
  const trRes = gm.transferHost(code, host.playerId, p2.playerId);
  assert(!trRes.error, trRes.error);
  assert.strictEqual(room.hostId, p2.playerId);

  // Test Happy Ending trigger
  const heRes = gm.triggerHappyEnding(code, p2.playerId);
  assert(!heRes.error, heRes.error);
  gm.skipRound(code, p2.playerId);
  assert.strictEqual(room.isHappyEndingRound, true);
  assert.strictEqual(room.currentBlackCard.text, 'Faça um poema de três versos.');

  console.log('✓ Teste Clássico + Admin + Happy Ending + Rando + Never Have I Ever OK');
}

function testGodIsDead() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Bruno');
  const p3 = gm.joinRoom(code, 'Carla');

  gm.updateSettings(code, host.playerId, { judgingMode: 'GOD_IS_DEAD', targetScore: 3 });
  const { room } = gm.startGame(code, host.playerId);
  assert.strictEqual(room.czarIndex, -1);

  for (const p of room.players) {
    const pick = room.currentBlackCard.pick;
    gm.submitCards(code, p.id, p.hand.slice(0, pick).map((c) => ({ cardId: c.id, customText: 'x' })));
  }
  assert.strictEqual(room.phase, 'JUDGING');

  // Each player votes for a submission that isn't theirs
  for (const p of room.players) {
    const otherSub = room.submissions.find((s) => s.playerId !== p.id);
    gm.castVote(code, p.id, otherSub.id);
  }
  assert.strictEqual(room.phase, 'ROUND_END');
  console.log('✓ Teste Deus Está Morto (Votação aberta) OK');
}

function testSurvival() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  gm.joinRoom(code, 'Bruno');
  gm.joinRoom(code, 'Carla');

  gm.updateSettings(code, host.playerId, { judgingMode: 'SURVIVAL', targetScore: 3 });
  const { room } = gm.startGame(code, host.playerId);

  for (const p of room.players) {
    const pick = room.currentBlackCard.pick;
    gm.submitCards(code, p.id, p.hand.slice(0, pick).map((c) => ({ cardId: c.id, customText: 'x' })));
  }
  assert.strictEqual(room.phase, 'JUDGING');

  while (room.phase === 'JUDGING') {
    const turnId = room.eliminationOrder[room.eliminationTurnIndex % room.eliminationOrder.length];
    const targetSub = room.submissions.find((s) => !s.eliminated);
    gm.eliminateSubmission(code, turnId, targetSub.id);
  }
  assert.strictEqual(room.phase, 'ROUND_END');
  console.log('✓ Teste Sobrevivência do Mais Forte (Eliminação em turnos) OK');
}

function testSeriousBusinessAndGambling() {
  const gm = new GameManager(mockDeck);
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Bruno');
  const p3 = gm.joinRoom(code, 'Carla');
  const p4 = gm.joinRoom(code, 'Diego');

  gm.updateSettings(code, host.playerId, { judgingMode: 'SERIOUS_BUSINESS', gambling: true, targetScore: 10 });
  const { room } = gm.startGame(code, host.playerId);

  // Give p2 a point to test gambling
  room.players[1].score = 2;

  const czar = room.players[room.czarIndex];
  const nonCzars = room.players.filter((p) => p.id !== czar.id);
  const pick = room.currentBlackCard.pick;

  for (const p of nonCzars) {
    const sel = p.hand.slice(0, pick).map((c) => ({ cardId: c.id, customText: 'x' }));
    const bonus = p.id === room.players[1].id && p.id !== czar.id
      ? p.hand.slice(pick, pick * 2).map((c) => ({ cardId: c.id, customText: 'y' }))
      : null;
    gm.submitCards(code, p.id, sel, bonus);
  }

  assert.strictEqual(room.phase, 'JUDGING');
  gm.revealAllSubmissions(code, czar.id);
  const top3 = room.submissions.slice(0, 3).map((s) => s.id);
  const res = gm.submitRanking(code, czar.id, top3);
  assert(!res.error, res.error);
  assert.strictEqual(room.phase, 'ROUND_END');
  console.log('✓ Teste Negócio Sério (Top 3) + Aposta (Gambling) OK');
}

testClassicAndAdmin();
testGodIsDead();
testSurvival();
testSeriousBusinessAndGambling();
