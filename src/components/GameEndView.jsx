import React, { useState } from 'react';
import { BlackCard } from './Card';

export function GameEndView({ roomState, isHost, onRestart }) {
  const [historyIdx, setHistoryIdx] = useState(
    Math.max(0, (roomState.roundHistory?.length || 1) - 1)
  );

  const sortedPlayers = [...roomState.players].sort((a, b) => b.score - a.score);
  const history = roomState.roundHistory || [];
  const currentEntry = history[historyIdx] || null;
  const isCoop = roomState.settings.judgingMode === 'FRANKENSTEIN';

  return (
    <div className="game-end-layout">
      <section className="panel-card game-end-podium">
        <div>
          <span className="tag tag--black" style={{ marginBottom: 8 }}>
            Fim de Partida
          </span>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 900, letterSpacing: '-0.03em', marginBottom: 6 }}>
            {roomState.lastWinner?.isRando
              ? 'Rando Cardrissian venceu!'
              : isCoop
              ? `Dupla Frankenstein: ${roomState.coopScore} Obras-Primas!`
              : `${sortedPlayers[0]?.name} venceu!`}
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginBottom: 14 }}>
            {roomState.lastWinner?.isRando
              ? 'Todos vão para casa em estado de vergonha eterna.'
              : `Partida concluída em ${roomState.round} rodada(s).`}
          </p>

          <div className="player-list">
            {sortedPlayers.map((p, idx) => (
              <div key={p.id} className={`player-row ${idx === 0 ? 'is-me' : ''}`}>
                <span>
                  <strong>#{idx + 1}</strong> {p.name}
                </span>
                <span className="tag tag--black">{p.score} pts</span>
              </div>
            ))}
            {roomState.settings.randoCardrissian && (
              <div className="player-row">
                <span>Rando Cardrissian (Bot)</span>
                <span className="tag tag--outline">{roomState.randoScore} pts</span>
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          {isHost ? (
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={onRestart}>
              Jogar Novamente (Lobby)
            </button>
          ) : (
            <div style={{ fontSize: '0.82rem', fontWeight: 700, textAlign: 'center', color: 'var(--ink-muted)' }}>
              Aguardando o anfitrião reiniciar a sala...
            </div>
          )}
        </div>
      </section>

      <section className="panel-card game-end-hall">
        <div className="panel-card__title" style={{ marginBottom: 10 }}>
          <span>Hall da Fama da Partida</span>
          {history.length > 0 && (
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Rodada {currentEntry?.round} ({historyIdx + 1}/{history.length})
            </span>
          )}
        </div>

        {currentEntry ? (
          <div className="hall-stage">
            <div className="hall-card-preview">
              <BlackCard
                card={currentEntry.blackCard}
                previewAnswers={(currentEntry.cards || []).map((c) => c.text)}
              />
            </div>

            <div className="hall-meta">
              <span className="tag tag--outline">Vencedor: {currentEntry.winnerName}</span>
              {history.length > 1 && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={historyIdx === 0}
                    onClick={() => setHistoryIdx((i) => Math.max(0, i - 1))}
                  >
                    ← Anterior
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={historyIdx >= history.length - 1}
                    onClick={() => setHistoryIdx((i) => Math.min(history.length - 1, i + 1))}
                  >
                    Próxima →
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', fontWeight: 600 }}>
            Nenhuma rodada registrada.
          </div>
        )}
      </section>
    </div>
  );
}
