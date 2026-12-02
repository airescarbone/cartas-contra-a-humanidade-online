import React from 'react';
import { Icon } from './Icons';
import { BottomSheet } from './BottomSheet';

export const ROUND_TIMER_OPTIONS = [
  { value: 30, label: '30s' },
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
  { value: 90, label: '90s' },
  { value: 120, label: '120s' },
  { value: 0, label: 'Infinito' },
];

export function AdminModal({
  roomState,
  myPlayerId,
  onClose,
  onKick,
  onTransferHost,
  onSkipRound,
  onTriggerHappyEnding,
  onRestartGame,
  onUpdateTimer,
}) {
  const currentTimer = Number(roomState.settings?.roundTimer || 0);

  return (
    <BottomSheet onClose={onClose}>
        <div className="sheet__head">
          <div>
            <span className="pill-tag">Anfitrião</span>
            <h2 className="sheet__title" style={{ marginTop: 4 }}>
              Administração da Sala
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Fechar">
            <Icon name="close" />
          </button>
        </div>

        <div className="form-stack">
          <div>
            <label className="field-label">Timer das Rodadas (Modo Clássico · alterável a qualquer momento)</label>
            <div className="score-target-row" style={{ flexWrap: 'wrap' }}>
              {ROUND_TIMER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`score-target-btn tabular ${currentTimer === opt.value ? 'is-selected' : ''}`}
                  onClick={() => onUpdateTimer?.(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {roomState.phase !== 'LOBBY' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="field-label">Controle da Partida</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {roomState.phase !== 'GAME_END' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onSkipRound}>
                    Pular Rodada Atual
                  </button>
                )}

                {roomState.settings.happyEnding &&
                  !roomState.happyEndingPending &&
                  !roomState.isHappyEndingRound &&
                  roomState.phase !== 'GAME_END' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={onTriggerHappyEnding}>
                      Acionar Final Feliz (Poema)
                    </button>
                  )}

                <button type="button" className="btn btn-subtle btn-sm" onClick={onRestartGame}>
                  Encerrar e Voltar ao Lobby
                </button>
              </div>
              {roomState.happyEndingPending && (
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                  Final Feliz agendado para a próxima rodada!
                </span>
              )}
            </div>
          )}

          <div>
            <span className="field-label">Gerenciar Jogadores ({roomState.players.length})</span>
            <div className="list-group">
              {roomState.players.map((p) => (
                <div key={p.id} className={`list-row ${p.id === myPlayerId ? 'list-row--me' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="avatar-dot">{p.name[0]?.toUpperCase()}</span>
                    <span>
                      {p.name}
                      {!p.connected && (
                        <span style={{ fontSize: '0.74rem', color: 'var(--ink-tertiary)', marginLeft: 5 }}>
                          (offline)
                        </span>
                      )}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {p.id === myPlayerId ? (
                      <span className="pill-tag pill-tag--solid">Anfitrião</span>
                    ) : (
                      <>
                        {p.connected && (
                          <button
                            type="button"
                            className="btn btn-subtle btn-sm"
                            onClick={() => onTransferHost(p.id)}
                          >
                            Passar Host
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-subtle btn-sm"
                          style={{ color: 'var(--destructive)' }}
                          onClick={() => onKick(p.id)}
                        >
                          Expulsar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </BottomSheet>
  );
}
