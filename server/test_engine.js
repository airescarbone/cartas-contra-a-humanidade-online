const assert = require('assert');
const { GameManager } = require('./gameEngine');

const mockDeck = {
  white: Array.from({ length: 60 }, (_, i) => `Carta Branca ${i + 1}.`),
  black: [
    { text: 'Pergunta simples ______.', pick: 1, draw: 0 },
    { text: 'Pergunta dupla ______ e ______.', pick: 2, draw: 0 },
    { text: '______ + ______ = ______.', pick: 3, draw: 2 },
  ],
};

function runTests() {
  const gm = new GameManager(mockDeck);

  // 1. Create room & join 3 players
  const host = gm.createRoom('Alice');
  const code = host.room.code;
  const p2 = gm.joinRoom(code, 'Bruno');
  const p3 = gm.joinRoom(code, 'Carla');

  assert.strictEqual(host.room.players.length, 3);
  gm.updateSettings(code, host.playerId, { targetScore: 2, includeBlankCards: true });

  // 2. Start game
  const startRes = gm.startGame(code, host.playerId);
  assert(!startRes.error, startRes.error);
  const room = startRes.room;
  assert.strictEqual(room.phase, 'CHOOSING');
  assert.strictEqual(room.round, 1);

  // Play until someone reaches targetScore = 2
  let safety = 0;
  while (room.phase !== 'GAME_END' && safety < 10) {
    safety++;
    const czar = room.players[room.czarIndex];
    const nonCzars = room.players.filter((p) => p.id !== czar.id);

    // Check DRAW 2 hand size
    if (room.currentBlackCard.draw > 0) {
      for (const p of nonCzars) {
        assert.strictEqual(p.hand.length, 10 + room.currentBlackCard.draw);
      }
    }

    const pickCount = room.currentBlackCard.pick;
    for (const p of nonCzars) {
      const selections = p.hand.slice(0, pickCount).map((c) => ({
        cardId: c.id,
        customText: c.isBlank ? 'Resposta customizada' : undefined,
      }));
      const subRes = gm.submitCards(code, p.id, selections);
      assert(!subRes.error, subRes.error);
    }

    assert.strictEqual(room.phase, 'JUDGING');
    const firstSubId = room.submissions[0].id;
    gm.revealAllSubmissions(code, czar.id);
    const winRes = gm.pickWinner(code, czar.id, firstSubId);
    assert(!winRes.error, winRes.error);

    if (room.phase === 'ROUND_END') {
      const nextRes = gm.nextRound(code, czar.id);
      assert(!nextRes.error, nextRes.error);
    }
  }

  assert.strictEqual(room.phase, 'GAME_END');
  const winner = room.players.find((p) => p.score >= 2);
  assert(winner, 'Expected a winner with score >= 2');
  console.log(`Testes da Engine passaram! Vencedor simulado: ${winner.name} (${winner.score} pts) em ${room.round} rodadas.`);
}

runTests();
