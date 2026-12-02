import React, { useEffect, useState } from 'react';
import { BlackCard } from './Card';
import { Icon } from './Icons';
import { exportHallCardAsPng } from '../utils/qrAndShare';

export function GameEndView({ roomState, isHost, onRestart }) {
  const [historyIdx, setHistoryIdx] = useState(
    Math.max(0, (roomState.roundHistory?.length || 1) - 1)
  );
  const [savingPng, setSavingPng] = useState(false);

  const sortedPlayers = [...roomState.players].sort((a, b) => b.score - a.score);
  const history = roomState.roundHistory || [];
  const currentEntry = history[historyIdx] || null;
  const isCoop = roomState.settings.judgingMode === 'FRANKENSTEIN';

  useEffect(() => {
    if (history.length <= 1) return;
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') setHistoryIdx((i) => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight') setHistoryIdx((i) => Math.min(history.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history.length]);

  const handleExportCard = async () => {
    if (!currentEntry || savingPng) return;
    setSavingPng(true);
    try {
      await exportHallCardAsPng({
        blackCard: currentEntry.blackCard,
        answers: (currentEntry.cards || []).map((c) => c.text),
        winnerName: currentEntry.winnerName,
        round: currentEntry.round,
      });
    } finally {
      setSavingPng(false);
    }
  };

  return (
    <div className="end-grid anim-view">
      <section className="panel" style={{ justifyContent: 'space-between' }}>
        <div className="panel__body">
          <span className="pill-tag pill-tag--solid" style={{ marginBottom: 10 }}>
            Fim de Partida
          </span>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6 }}>
            {roomState.lastWinner?.isRando
              ? 'Rando Cardrissian venceu!'
              : isCoop
              ? `Dupla Frankenstein: ${roomState.coopScore} Obras-Primas!`
              : `${sortedPlayers[0]?.name} venceu!`}
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 16 }}>
            {roomState.lastWinner?.isRando
              ? 'Todos vão para casa em estado de vergonha eterna.'
              : `Partida concluída em ${roomState.round} rodada(s).`}
          </p>

          <div className="list-group">
            {sortedPlayers.map((p, idx) => (
              <div key={p.id} className={`list-row ${idx === 0 ? 'list-row--me' : ''}`}>
                <span>
                  <strong className="tabular">#{idx + 1}</strong> {p.name}
                </span>
                <span className="pill-tag pill-tag--solid tabular">{p.score} pts</span>
              </div>
            ))}
            {roomState.settings.randoCardrissian && (
              <div className="list-row">
                <span>Rando Cardrissian (Bot)</span>
                <span className="pill-tag tabular">{roomState.randoScore} pts</span>
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 14, flexShrink: 0 }}>
          {isHost ? (
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={onRestart}>
              Jogar Novamente (Lobby)
            </button>
          ) : (
            <div style={{ fontSize: '0.82rem', fontWeight: 600, textAlign: 'center', color: 'var(--ink-secondary)' }}>
              Aguardando o anfitrião reiniciar a sala...
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Hall da Fama</h2>
          {history.length > 0 && (
            <span className="pill-tag tabular">
              Rodada {currentEntry?.round} ({historyIdx + 1}/{history.length})
            </span>
          )}
        </div>

        {currentEntry ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12, minHeight: 0 }}>
            <div className="hall-stage-center">
              <BlackCard
                card={currentEntry.blackCard}
                previewAnswers={(currentEntry.cards || []).map((c) => c.text)}
                dealAnim
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="pill-tag">Vencedor: {currentEntry.winnerName}</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={savingPng}
                  onClick={handleExportCard}
                >
                  <Icon name="download" small /> {savingPng ? 'Gerando...' : 'Salvar Carta'}
                </button>
                {history.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-subtle btn-sm"
                      disabled={historyIdx === 0}
                      onClick={() => setHistoryIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Anterior
                    </button>
                    <button
                      type="button"
                      className="btn btn-subtle btn-sm"
                      disabled={historyIdx >= history.length - 1}
                      onClick={() => setHistoryIdx((i) => Math.min(history.length - 1, i + 1))}
                    >
                      Próxima →
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ color: 'var(--ink-secondary)', fontSize: '0.86rem' }}>Nenhuma rodada registrada.</div>
        )}
      </section>
    </div>
  );
}
