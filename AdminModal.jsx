import React from 'react';

export function AdminModal({
  roomState,
  myPlayerId,
  onClose,
  onKick,
  onTransferHost,
  onSkipRound,
  onTriggerHappyEnding,
  onRestartGame,
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 900, letterSpacing: '-0.03em' }}>
            Administração da Sala (Anfitrião)
          </h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {roomState.phase !== 'LOBBY' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="field-label">Controle da Partida</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {roomState.phase !== 'GAME_END' && (
                  <button className="btn btn-secondary btn-sm" onClick={onSkipRound}>
                    Pular Rodada Atual
                  </button>
                )}

                {roomState.settings.happyEnding &&
                  !roomState.happyEndingPending &&
                  !roomState.isHappyEndingRound &&
                  roomState.phase !== 'GAME_END' && (
                    <button className="btn btn-primary btn-sm" onClick={onTriggerHappyEnding}>
                      Acionar Final Feliz (Poema)
                    </button>
                  )}

                <button className="btn btn-ghost btn-sm" onClick={onRestartGame}>
                  Encerrar e Voltar ao Lobby
                </button>
              </div>
              {roomState.happyEndingPending && (
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  Final Feliz agendado para a próxima rodada!
                </span>
              )}
            </div>
          )}

          <div>
            <span className="field-label">Gerenciar Jogadores ({roomState.players.length})</span>
            <div className="player-list">
              {roomState.players.map((p) => (
                <div key={p.id} className={`player-row ${p.id === myPlayerId ? 'is-me' : ''}`}>
                  <div>
                    <span>{p.name}</span>
                    {!p.connected && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginLeft: 6 }}>
                        (desconectado)
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {p.id === myPlayerId ? (
                      <span className="tag tag--black">Anfitrião</span>
                    ) : (
                      <>
                        {p.connected && (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                            onClick={() => onTransferHost(p.id)}
                          >
                            Passar Anfitrião
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '4px 8px', fontSize: '0.75rem', borderColor: '#d9534f', color: '#d9534f' }}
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
      </div>
    </div>
  );
}
