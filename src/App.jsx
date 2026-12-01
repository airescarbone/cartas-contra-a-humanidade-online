import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { BlackCard, CahLogoIcon, FacedownCard, WhiteCard } from './components/Card';
import { RulesModal } from './components/RulesModal';

const SESSION_KEY = 'cah_ptbr_session_v1';
const THEME_KEY = 'cah_ptbr_theme_v1';

export default function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  // Home form state
  const urlRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('sala') || '').toUpperCase();
  }, []);

  const [homeTab, setHomeTab] = useState(urlRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}');
      return saved.playerName || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState(urlRoomCode);

  // Lobby custom card state
  const [customType, setCustomType] = useState('white');
  const [customText, setCustomText] = useState('');
  const [customPick, setCustomPick] = useState(1);

  // Choosing state
  const [selectedIds, setSelectedIds] = useState([]);
  const [blankTexts, setBlankTexts] = useState({});

  useEffect(() => {
    const s = io({ autoConnect: true });
    setSocket(s);

    s.on('connect', () => {
      setConnected(true);
      // Attempt automatic reconnection if session exists
      try {
        const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        if (saved && saved.code && saved.playerToken && (!urlRoomCode || urlRoomCode === saved.code)) {
          s.emit(
            'join_room',
            {
              code: saved.code,
              playerName: saved.playerName,
              playerToken: saved.playerToken,
            },
            (res) => {
              if (res?.ok) {
                setMyPlayerId(res.playerId);
              } else {
                localStorage.removeItem(SESSION_KEY);
              }
            }
          );
        }
      } catch {
        // ignore
      }
    });

    s.on('disconnect', () => {
      setConnected(false);
    });

    s.on('room_state', (state) => {
      setRoomState(state);
    });

    return () => {
      s.disconnect();
    };
  }, [urlRoomCode]);

  // Reset local card selection when round or phase changes
  useEffect(() => {
    setSelectedIds([]);
  }, [roomState?.round, roomState?.phase]);

  const saveSession = (code, playerId, playerToken, name) => {
    setMyPlayerId(playerId);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ code, playerToken, playerName: name })
    );
    const url = new URL(window.location.href);
    url.searchParams.set('sala', code);
    window.history.replaceState({}, '', url.toString());
  };

  const leaveRoom = () => {
    localStorage.removeItem(SESSION_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete('sala');
    window.history.replaceState({}, '', url.toString());
    setRoomState(null);
    setMyPlayerId(null);
    setErrorMsg('');
    if (socket) {
      socket.disconnect();
      socket.connect();
    }
  };

  const handleCreateRoom = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!playerName.trim()) {
      setErrorMsg('Digite seu apelido antes de criar uma sala.');
      return;
    }
    socket.emit('create_room', { playerName }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Erro ao criar sala.');
        return;
      }
      saveSession(res.code, res.playerId, res.playerToken, playerName.trim());
    });
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!playerName.trim()) {
      setErrorMsg('Digite seu apelido para entrar.');
      return;
    }
    if (!joinCode.trim()) {
      setErrorMsg('Digite o código da sala.');
      return;
    }
    socket.emit('join_room', { code: joinCode, playerName }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Não foi possível entrar na sala.');
        return;
      }
      saveSession(res.code, res.playerId, res.playerToken, playerName.trim());
    });
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/?sala=${roomState.code}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Lobby actions
  const handleAddCustomCard = (e) => {
    e.preventDefault();
    setErrorMsg('');
    socket.emit('add_custom_card', { type: customType, text: customText, pick: customPick }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Erro ao adicionar carta.');
        return;
      }
      setCustomText('');
    });
  };

  const handleStartGame = () => {
    setErrorMsg('');
    socket.emit('start_game', {}, (res) => {
      if (!res?.ok) setErrorMsg(res?.error || 'Erro ao iniciar.');
    });
  };

  // Game actions
  const requiredPick = roomState?.currentBlackCard?.pick || 1;
  const isCzar = roomState?.czarId === myPlayerId;
  const isHost = roomState?.hostId === myPlayerId;

  const toggleSelectCard = (cardId) => {
    if (roomState?.phase !== 'CHOOSING' || isCzar || roomState?.mySubmitted) return;

    setSelectedIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= requiredPick) {
        if (requiredPick === 1) return [cardId];
        return prev;
      }
      return [...prev, cardId];
    });
  };

  const handleSubmitCards = () => {
    setErrorMsg('');
    const selections = selectedIds.map((cardId) => ({
      cardId,
      customText: blankTexts[cardId] || '',
    }));
    socket.emit('submit_cards', { selections }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Erro ao enviar cartas.');
      }
    });
  };

  const previewAnswers = useMemo(() => {
    if (!roomState?.myHand) return [];
    return selectedIds.map((id) => {
      const card = roomState.myHand.find((c) => c.id === id);
      if (!card) return '';
      if (card.isBlank) return blankTexts[id]?.trim() || '[Carta em Branco]';
      return card.text;
    });
  }, [selectedIds, roomState?.myHand, blankTexts]);

  // 1. HOME SCREEN
  if (!roomState) {
    return (
      <main className="home-shell">
        <div className="home-container">
          <section>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <CahLogoIcon variant="white" size={30} />
              <span style={{ fontWeight: 800, fontSize: '0.85rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Edição Online PT-BR
              </span>
            </div>

            <h1 className="home-hero__title">
              Cartas Contra a Humanidade
            </h1>

            <p className="home-hero__subtitle">
              Um jogo de festa para pessoas horríveis. Jogue online com seus amigos usando o baralho
              completo em português — 457 cartas brancas e 92 cartas pretas.
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowRules(true)}>
                Ler Regras do Jogo
              </button>
              <button className="btn btn-ghost btn-sm" onClick={toggleTheme}>
                {theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
              </button>
              <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                {connected ? '● Servidor online' : '○ Conectando...'}
              </span>
            </div>
          </section>

          <section className="home-panel">
            <div className="tab-row">
              <button
                type="button"
                className={`tab-btn ${homeTab === 'create' ? 'is-active' : ''}`}
                onClick={() => {
                  setHomeTab('create');
                  setErrorMsg('');
                }}
              >
                Criar Sala
              </button>
              <button
                type="button"
                className={`tab-btn ${homeTab === 'join' ? 'is-active' : ''}`}
                onClick={() => {
                  setHomeTab('join');
                  setErrorMsg('');
                }}
              >
                Entrar em Sala
              </button>
            </div>

            {errorMsg && (
              <div className="error-banner" style={{ marginBottom: 14 }}>
                {errorMsg}
              </div>
            )}

            {homeTab === 'create' ? (
              <form className="form-stack" onSubmit={handleCreateRoom}>
                <div>
                  <label className="field-label" htmlFor="create-name">
                    Seu Apelido
                  </label>
                  <input
                    id="create-name"
                    className="input"
                    type="text"
                    placeholder="Ex.: Maria"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                  />
                </div>
                <button className="btn btn-primary" type="submit" disabled={!connected}>
                  Criar Nova Sala
                </button>
              </form>
            ) : (
              <form className="form-stack" onSubmit={handleJoinRoom}>
                <div>
                  <label className="field-label" htmlFor="join-name">
                    Seu Apelido
                  </label>
                  <input
                    id="join-name"
                    className="input"
                    type="text"
                    placeholder="Ex.: João"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="join-code">
                    Código da Sala
                  </label>
                  <input
                    id="join-code"
                    className="input"
                    type="text"
                    placeholder="Ex.: AB12"
                    maxLength={6}
                    style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  />
                </div>
                <button className="btn btn-primary" type="submit" disabled={!connected}>
                  Entrar na Partida
                </button>
              </form>
            )}
          </section>
        </div>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </main>
    );
  }

  // SHARED TOPBAR
  const topbar = (
    <header className="topbar">
      <div className="topbar__left">
        <CahLogoIcon variant="white" size={22} />
        <span className="topbar__title">Cartas Contra a Humanidade</span>
        <span className="room-pill">SALA {roomState.code}</span>
        {roomState.phase !== 'LOBBY' && (
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#555' }}>
            Rodada {roomState.round}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost btn-sm" onClick={toggleTheme}>
          {theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={copyInviteLink}>
          {copiedLink ? 'Link copiado!' : 'Copiar Convite'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setShowRules(true)}>
          Regras
        </button>
        <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>
          Sair
        </button>
      </div>
    </header>
  );

  // 2. LOBBY SCREEN
  if (roomState.phase === 'LOBBY') {
    const connectedCount = roomState.players.filter((p) => p.connected).length;

    return (
      <div className="app-shell">
        {topbar}

        <main className="lobby-grid">
          <section className="panel-card">
            <div className="panel-card__title">
              <span>Jogadores ({connectedCount}/12)</span>
              <span style={{ fontSize: '0.8rem', color: '#666', fontWeight: 600 }}>
                Mínimo: 3 jogadores
              </span>
            </div>

            <div className="player-list">
              {roomState.players.map((p) => (
                <div key={p.id} className={`player-row ${p.id === myPlayerId ? 'is-me' : ''}`}>
                  <span>
                    {p.name}{' '}
                    {!p.connected && (
                      <span style={{ fontSize: '0.75rem', color: '#888' }}>(desconectado)</span>
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {p.isHost && <span className="tag tag--black">Anfitrião</span>}
                    {p.id === myPlayerId && <span className="tag tag--outline">Você</span>}
                  </div>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="error-banner" style={{ marginTop: 14 }}>
                {errorMsg}
              </div>
            )}

            <div style={{ marginTop: 20 }}>
              {isHost ? (
                <button
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={connectedCount < 3}
                  onClick={handleStartGame}
                >
                  {connectedCount < 3
                    ? `Aguardando mais ${3 - connectedCount} jogador(es)...`
                    : 'Iniciar Partida'}
                </button>
              ) : (
                <div
                  style={{
                    textAlign: 'center',
                    padding: 12,
                    background: '#f3f3f0',
                    borderRadius: 10,
                    fontWeight: 700,
                    fontSize: '0.9rem',
                  }}
                >
                  Aguardando o anfitrião iniciar a partida...
                </div>
              )}
            </div>
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="panel-card">
              <div className="panel-card__title">Configurações da Sala</div>
              <div className="form-stack">
                <div>
                  <label className="field-label" htmlFor="target-score">
                    Pontos Incríveis para Vencer
                  </label>
                  <select
                    id="target-score"
                    className="input"
                    disabled={!isHost}
                    value={roomState.settings.targetScore}
                    onChange={(e) =>
                      socket.emit('update_settings', { targetScore: Number(e.target.value) })
                    }
                  >
                    <option value={5}>5 pontos (Partida rápida)</option>
                    <option value={8}>8 pontos (Padrão)</option>
                    <option value={10}>10 pontos</option>
                    <option value={12}>12 pontos (Longa)</option>
                    <option value={0}>Sem limite (Jogo livre)</option>
                  </select>
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    cursor: isHost ? 'pointer' : 'default',
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={roomState.settings.includeBlankCards}
                    onChange={(e) =>
                      socket.emit('update_settings', { includeBlankCards: e.target.checked })
                    }
                    style={{ width: 18, height: 18 }}
                  />
                  Incluir 3 Cartas em Branco (editáveis na mão)
                </label>
              </div>
            </div>

            <div className="panel-card">
              <div className="panel-card__title">
                <span>Cartas Customizadas</span>
                <span style={{ fontSize: '0.78rem', color: '#666' }}>
                  +{roomState.customWhiteCount} brancas · +{roomState.customBlackCount} pretas
                </span>
              </div>

              <form className="form-stack" onSubmit={handleAddCustomCard}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${customType === 'white' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1 }}
                    onClick={() => setCustomType('white')}
                  >
                    Carta Branca
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${customType === 'black' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1 }}
                    onClick={() => setCustomType('black')}
                  >
                    Carta Preta
                  </button>
                </div>

                <input
                  className="input"
                  type="text"
                  maxLength={140}
                  placeholder={
                    customType === 'white'
                      ? 'Ex.: Esquecer o microfone aberto na reunião.'
                      : 'Ex.: O segredo do sucesso é ______.'
                  }
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                />

                {customType === 'black' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#555' }}>
                      Use <code>______</code> para lacunas
                    </span>
                    <select
                      className="input"
                      style={{ width: 'auto', padding: '6px 10px', fontSize: '0.85rem' }}
                      value={customPick}
                      onChange={(e) => setCustomPick(Number(e.target.value))}
                    >
                      <option value={1}>Escolha 1</option>
                      <option value={2}>Escolha 2</option>
                      <option value={3}>Compre 2 / Escolha 3</option>
                    </select>
                  </div>
                )}

                <button className="btn btn-secondary btn-sm" type="submit">
                  Adicionar ao Baralho
                </button>
              </form>
            </div>
          </section>
        </main>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </div>
    );
  }

  // 3. GAME TABLE
  const czarPlayer = roomState.players.find((p) => p.id === roomState.czarId);
  const allRevealed = roomState.submissions.every((s) => s.revealed);

  const getStatusMessage = () => {
    if (roomState.phase === 'CHOOSING') {
      if (isCzar) {
        return 'Você é o Juiz da Rodada. Aguarde os jogadores enviarem suas cartas.';
      }
      if (roomState.mySubmitted) {
        return 'Cartas enviadas! Aguardando os outros jogadores...';
      }
      if (requiredPick === 1) {
        return 'Escolha 1 Carta Branca da sua mão.';
      }
      return `Escolha ${requiredPick} Cartas Brancas em ordem (${selectedIds.length}/${requiredPick}).`;
    }
    if (roomState.phase === 'JUDGING') {
      if (isCzar) {
        return allRevealed
          ? 'Escolha a combinação mais engraçada como vencedora!'
          : 'Revele as respostas e escolha a melhor combinação.';
      }
      return `${czarPlayer?.name || 'O Juiz'} está avaliando as respostas...`;
    }
    if (roomState.phase === 'ROUND_END') {
      return `${roomState.lastWinner?.playerName} venceu a rodada e ganhou 1 Ponto Incrível!`;
    }
    if (roomState.phase === 'GAME_END') {
      return `Fim de jogo! ${roomState.lastWinner?.playerName} venceu a partida!`;
    }
    return '';
  };

  return (
    <div className="app-shell">
      {topbar}

      <main className="game-main" style={isCzar || roomState.phase !== 'CHOOSING' ? { paddingBottom: 40 } : undefined}>
        {/* Scoreboard */}
        <div className="scoreboard-strip">
          {roomState.players.map((p) => (
            <div
              key={p.id}
              className={`score-chip ${p.isCzar ? 'is-czar' : ''} ${p.hasSubmitted ? 'is-submitted' : ''}`}
            >
              <span>{p.name}</span>
              <span>· {p.score} pts</span>
              {p.isCzar && <span>(Juiz)</span>}
              {!p.isCzar && roomState.phase === 'CHOOSING' && p.hasSubmitted && <span>✓</span>}
            </div>
          ))}
        </div>

        {/* Status Banner */}
        <div className="status-banner">
          <div className="status-banner__text">{getStatusMessage()}</div>

          {roomState.phase === 'JUDGING' && isCzar && !allRevealed && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => socket.emit('reveal_next', {})}
              >
                Revelar Próxima
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => socket.emit('reveal_all', {})}
              >
                Revelar Todas
              </button>
            </div>
          )}

          {roomState.phase === 'ROUND_END' && (isCzar || isHost) && (
            <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('next_round', {})}>
              Próxima Rodada →
            </button>
          )}

          {roomState.phase === 'GAME_END' && isHost && (
            <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('restart_game', {})}>
              Voltar ao Lobby
            </button>
          )}
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* Table Stage */}
        <div className="table-stage">
          <div className="black-card-slot">
            <BlackCard
              card={roomState.currentBlackCard}
              previewAnswers={
                roomState.phase === 'CHOOSING' && !isCzar
                  ? previewAnswers
                  : roomState.phase === 'ROUND_END' || roomState.phase === 'GAME_END'
                  ? roomState.lastWinner?.cards?.map((c) => c.text) || []
                  : []
              }
            />
          </div>

          <section>
            {roomState.phase === 'CHOOSING' && (
              <div className="submissions-grid">
                {roomState.submissions.map((sub, idx) => (
                  <div key={sub.id} className="submission-bundle">
                    <FacedownCard label={`Resposta #${idx + 1}`} />
                  </div>
                ))}
                {roomState.submissions.length === 0 && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      padding: 36,
                      border: '2px dashed #ccc',
                      borderRadius: 14,
                      textAlign: 'center',
                      color: '#666',
                      fontWeight: 700,
                    }}
                  >
                    As cartas enviadas aparecerão aqui viradas para baixo...
                  </div>
                )}
              </div>
            )}

            {(roomState.phase === 'JUDGING' ||
              roomState.phase === 'ROUND_END' ||
              roomState.phase === 'GAME_END') && (
              <div className="submissions-grid">
                {roomState.submissions.map((sub, idx) => {
                  const isWinner = roomState.lastWinner?.submissionId === sub.id;
                  return (
                    <div
                      key={sub.id}
                      className={`submission-bundle ${isWinner ? 'is-winner' : ''}`}
                    >
                      {sub.revealed ? (
                        <>
                          <div className="submission-cards-stack">
                            {sub.cards.map((c, cIdx) => (
                              <WhiteCard
                                key={`${sub.id}_${cIdx}`}
                                card={c}
                                isWinner={isWinner}
                              />
                            ))}
                          </div>

                          {roomState.phase === 'JUDGING' && isCzar && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                socket.emit('pick_winner', { submissionId: sub.id })
                              }
                            >
                              Escolher Vencedora
                            </button>
                          )}

                          {(roomState.phase === 'ROUND_END' || roomState.phase === 'GAME_END') && (
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '4px 6px',
                                fontSize: '0.82rem',
                                fontWeight: 800,
                              }}
                            >
                              <span>{sub.playerName}</span>
                              {isWinner && <span className="tag tag--black">Vencedor +1</span>}
                            </div>
                          )}
                        </>
                      ) : (
                        <FacedownCard
                          label={isCzar ? `Clique para revelar #${idx + 1}` : `Resposta #${idx + 1}`}
                          onClick={isCzar ? () => socket.emit('reveal_next', {}) : undefined}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Player Hand Dock */}
      {roomState.phase === 'CHOOSING' && !isCzar && (
        <section className="hand-dock">
          <div className="hand-dock__header">
            <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>
              Sua Mão ({roomState.myHand.length} cartas)
              {requiredPick > 1 && ` · Selecione ${requiredPick} em ordem`}
            </span>

            {!roomState.mySubmitted && (
              <div style={{ display: 'flex', gap: 8 }}>
                {selectedIds.length > 0 && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setSelectedIds([])}>
                    Limpar Seleção
                  </button>
                )}
                <button
                  className="btn btn-primary btn-sm"
                  disabled={selectedIds.length !== requiredPick}
                  onClick={handleSubmitCards}
                >
                  Enviar {requiredPick > 1 ? `${selectedIds.length}/${requiredPick} Cartas` : 'Carta'}
                </button>
              </div>
            )}
          </div>

          <div className="hand-scroll">
            {roomState.myHand.map((card) => {
              const order = selectedIds.indexOf(card.id) + 1;
              return (
                <div key={card.id} className="hand-card-wrap">
                  <WhiteCard
                    card={card}
                    interactive={!roomState.mySubmitted}
                    selectedOrder={order}
                    onClick={() => toggleSelectCard(card.id)}
                    blankValue={blankTexts[card.id] || ''}
                    onBlankChange={(val) =>
                      setBlankTexts((prev) => ({ ...prev, [card.id]: val }))
                    }
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
}
