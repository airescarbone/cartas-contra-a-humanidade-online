import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { BlackCard, CahLogoIcon, FacedownCard, WhiteCard } from './components/Card';
import { RulesModal } from './components/RulesModal';
import { AdminModal } from './components/AdminModal';

const SESSION_KEY = 'cah_ptbr_session_v1';
const THEME_KEY = 'cah_ptbr_theme_v1';

const HOUSE_RULES_META = [
  {
    key: 'gambling',
    label: 'Aposta (Gambling)',
    desc: 'Aposte 1 Ponto Incrível para jogar uma 2ª resposta na mesma rodada.',
  },
  {
    key: 'happyEnding',
    label: 'Final Feliz (Happy Ending)',
    desc: 'Reserva "Faça um poema de três versos" para o anfitrião encerrar o jogo.',
  },
  {
    key: 'rebootUniverse',
    label: 'Reiniciar o Universo',
    desc: 'Gaste 1 Ponto Incrível para trocar quantas cartas quiser da sua mão.',
  },
  {
    key: 'packingHeat',
    label: 'Munição Extra (Packing Heat)',
    desc: 'Em cartas ESCOLHA 2, todos compram 1 carta extra antes de jogar.',
  },
  {
    key: 'randoCardrissian',
    label: 'Rando Cardrissian (Bot)',
    desc: 'Um bot joga 1 resposta aleatória por rodada. Se ele vencer, vergonha eterna!',
  },
  {
    key: 'neverHaveIEver',
    label: 'Eu Nunca',
    desc: 'Descarte cartas que não entendeu e confesse sua ignorância no mural.',
  },
];

export default function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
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

  // Choosing & special modes state
  const [selectedIds, setSelectedIds] = useState([]);
  const [blankTexts, setBlankTexts] = useState({});
  const [gambleMode, setGambleMode] = useState(false);
  const [rebootMode, setRebootMode] = useState(false);
  const [rankingIds, setRankingIds] = useState([]);

  useEffect(() => {
    const s = io({ autoConnect: true });
    setSocket(s);

    s.on('connect', () => {
      setConnected(true);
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

    s.on('kicked', ({ message }) => {
      localStorage.removeItem(SESSION_KEY);
      setRoomState(null);
      setMyPlayerId(null);
      setShowAdmin(false);
      setErrorMsg(message || 'Você foi removido da sala.');
    });

    return () => {
      s.disconnect();
    };
  }, [urlRoomCode]);

  useEffect(() => {
    setSelectedIds([]);
    setGambleMode(false);
    setRebootMode(false);
    setRankingIds([]);
  }, [roomState?.round, roomState?.phase]);

  const saveSession = (code, playerId, playerToken, name) => {
    setMyPlayerId(playerId);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerToken, playerName: name }));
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
    setShowAdmin(false);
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

  const requiredPick = roomState?.currentBlackCard?.pick || 1;
  const totalNeeded = gambleMode ? requiredPick * 2 : requiredPick;
  const isCzar = roomState?.czarId === myPlayerId;
  const isHost = roomState?.hostId === myPlayerId;
  const mePlayer = roomState?.players?.find((p) => p.id === myPlayerId);
  const myScore = mePlayer?.score || 0;

  const toggleSelectCard = (cardId) => {
    if (rebootMode) {
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
      );
      return;
    }

    if (roomState?.phase !== 'CHOOSING' || isCzar || roomState?.mySubmitted) return;

    setSelectedIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= totalNeeded) {
        if (totalNeeded === 1) return [cardId];
        return prev;
      }
      return [...prev, cardId];
    });
  };

  const handleSubmitCards = () => {
    setErrorMsg('');
    const toPayload = (ids) =>
      ids.map((cardId) => ({ cardId, customText: blankTexts[cardId] || '' }));

    const selections = toPayload(selectedIds.slice(0, requiredPick));
    const bonusSelections = gambleMode ? toPayload(selectedIds.slice(requiredPick)) : null;

    socket.emit('submit_cards', { selections, bonusSelections }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Erro ao enviar cartas.');
      }
    });
  };

  const handleRebootConfirm = () => {
    setErrorMsg('');
    socket.emit('reboot_universe', { cardIds: selectedIds }, (res) => {
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Erro ao reiniciar cartas.');
        return;
      }
      setRebootMode(false);
      setSelectedIds([]);
    });
  };

  const handleNeverHaveIEver = (e, cardId) => {
    e.stopPropagation();
    setErrorMsg('');
    socket.emit('never_have_i_ever', { cardId }, (res) => {
      if (!res?.ok) setErrorMsg(res?.error || 'Erro ao descartar carta.');
      setSelectedIds((prev) => prev.filter((id) => id !== cardId));
    });
  };

  const toggleRankSubmission = (subId) => {
    const maxRank = Math.min(3, roomState.submissions.length);
    setRankingIds((prev) => {
      if (prev.includes(subId)) return prev.filter((id) => id !== subId);
      if (prev.length >= maxRank) return prev;
      return [...prev, subId];
    });
  };

  const previewAnswers = useMemo(() => {
    if (!roomState?.myHand || rebootMode) return [];
    return selectedIds.slice(0, requiredPick).map((id) => {
      const card = roomState.myHand.find((c) => c.id === id);
      if (!card) return '';
      if (card.isBlank) return blankTexts[id]?.trim() || '[Carta em Branco]';
      return card.text;
    });
  }, [selectedIds, roomState?.myHand, blankTexts, requiredPick, rebootMode]);

  // 1. HOME SCREEN
  if (!roomState) {
    return (
      <main className="home-shell">
        <div className="home-container">
          <section>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={30} />
              <span style={{ fontWeight: 800, fontSize: '0.85rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Edição Online PT-BR
              </span>
            </div>

            <h1 className="home-hero__title">Cartas Contra a Humanidade</h1>

            <p className="home-hero__subtitle">
              Um jogo de festa para pessoas horríveis. Jogue online com seus amigos usando o baralho
              completo em português — 457 cartas brancas, 92 cartas pretas e todos os modos de jogo.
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
                    Seu Apelido (Anfitrião)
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
        <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={22} />
        <span className="topbar__title">Cartas Contra a Humanidade</span>
        <span className="room-pill">SALA {roomState.code}</span>
        {roomState.phase !== 'LOBBY' && (
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
            Rodada {roomState.round}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {isHost && (
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdmin(true)}>
            Admin
          </button>
        )}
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
    const minPlayers = roomState.settings.judgingMode === 'GOD_IS_DEAD' ? 2 : 3;

    return (
      <div className="app-shell">
        {topbar}

        <main className="lobby-grid">
          <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="panel-card">
              <div className="panel-card__title">
                <span>Jogadores ({connectedCount}/12)</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                  Mínimo: {minPlayers} jogadores
                </span>
              </div>

              <div className="player-list">
                {roomState.players.map((p) => (
                  <div key={p.id} className={`player-row ${p.id === myPlayerId ? 'is-me' : ''}`}>
                    <span>
                      {p.name}{' '}
                      {!p.connected && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>(desconectado)</span>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {p.isHost && <span className="tag tag--black">Anfitrião</span>}
                      {p.id === myPlayerId && <span className="tag tag--outline">Você</span>}
                      {isHost && p.id !== myPlayerId && (
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '2px 7px', fontSize: '0.72rem', color: '#d9534f' }}
                          onClick={() => socket.emit('kick_player', { targetPlayerId: p.id })}
                          title="Expulsar jogador"
                        >
                          ✕
                        </button>
                      )}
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
                    disabled={connectedCount < minPlayers}
                    onClick={handleStartGame}
                  >
                    {connectedCount < minPlayers
                      ? `Aguardando mais ${minPlayers - connectedCount} jogador(es)...`
                      : 'Iniciar Partida'}
                  </button>
                ) : (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: 12,
                      background: 'var(--bg-table)',
                      borderRadius: 10,
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  >
                    Aguardando o anfitrião iniciar a partida...
                  </div>
                )}
              </div>
            </div>

            {/* Custom cards creator */}
            <div className="panel-card">
              <div className="panel-card__title">
                <span>Cartas Customizadas</span>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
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
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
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

          {/* Host Settings & Modes */}
          <section className="panel-card">
            <div className="panel-card__title">
              <span>Configurações da Sala</span>
              {!isHost && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>Somente Anfitrião</span>
              )}
            </div>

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

              <div>
                <label className="field-label" htmlFor="judging-mode">
                  Modo de Julgamento
                </label>
                <select
                  id="judging-mode"
                  className="input"
                  disabled={!isHost}
                  value={roomState.settings.judgingMode}
                  onChange={(e) =>
                    socket.emit('update_settings', { judgingMode: e.target.value })
                  }
                >
                  <option value="CLASSIC">Clássico (Juiz escolhe 1 vencedora)</option>
                  <option value="SERIOUS_BUSINESS">Negócio Sério (Juiz ranqueia Top 3: 3/2/1 pts)</option>
                  <option value="GOD_IS_DEAD">Deus Está Morto (Sem Juiz, votação aberta)</option>
                  <option value="SURVIVAL">Sobrevivência do Mais Forte (Eliminação em turnos)</option>
                </select>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: isHost ? 'pointer' : 'default',
                  paddingTop: 4,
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

              <div style={{ borderTop: '1.5px solid var(--border-subtle)', paddingTop: 12 }}>
                <span className="field-label" style={{ marginBottom: 10 }}>
                  Regras da Casa & Aposta
                </span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {HOUSE_RULES_META.map((rule) => (
                    <label
                      key={rule.key}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        cursor: isHost ? 'pointer' : 'default',
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--bg-table)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <input
                        type="checkbox"
                        disabled={!isHost}
                        checked={!!roomState.settings[rule.key]}
                        onChange={(e) =>
                          socket.emit('update_settings', { [rule.key]: e.target.checked })
                        }
                        style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0 }}
                      />
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{rule.label}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>
                          {rule.desc}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </main>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
        {showAdmin && isHost && (
          <AdminModal
            roomState={roomState}
            myPlayerId={myPlayerId}
            onClose={() => setShowAdmin(false)}
            onKick={(id) => socket.emit('kick_player', { targetPlayerId: id })}
            onTransferHost={(id) => socket.emit('transfer_host', { targetPlayerId: id })}
            onSkipRound={() => socket.emit('skip_round', {})}
            onTriggerHappyEnding={() => socket.emit('trigger_happy_ending', {})}
            onRestartGame={() => socket.emit('restart_game', {})}
          />
        )}
      </div>
    );
  }

  // 3. GAME TABLE
  const czarPlayer = roomState.players.find((p) => p.id === roomState.czarId);
  const allRevealed = roomState.submissions.every((s) => s.revealed);
  const mode = roomState.settings.judgingMode;
  const elimPlayer = roomState.players.find((p) => p.id === roomState.eliminationTurnPlayerId);

  const getStatusMessage = () => {
    if (roomState.phase === 'CHOOSING') {
      if (isCzar) return 'Você é o Juiz da Rodada. Aguarde os jogadores enviarem suas cartas.';
      if (roomState.mySubmitted) return 'Cartas enviadas! Aguardando os outros jogadores...';
      if (rebootMode) return 'Modo Reiniciar o Universo: selecione as cartas que deseja trocar por 1 ponto.';
      if (totalNeeded === 1) return 'Escolha 1 Carta Branca da sua mão.';
      return `Escolha ${totalNeeded} Cartas Brancas em ordem (${selectedIds.length}/${totalNeeded})${gambleMode ? ' [APOSTA ATIVA]' : ''}.`;
    }

    if (roomState.phase === 'JUDGING') {
      if (mode === 'GOD_IS_DEAD') {
        const totalVoters = roomState.players.filter((p) => p.connected).length;
        return roomState.myVote
          ? `Voto registrado! (${roomState.voteCount}/${totalVoters} votaram)`
          : `Deus Está Morto: vote na melhor resposta! (${roomState.voteCount}/${totalVoters} votos)`;
      }
      if (mode === 'SURVIVAL') {
        return roomState.eliminationTurnPlayerId === myPlayerId
          ? 'Sua vez! Clique para eliminar a resposta menos engraçada.'
          : `Sobrevivência: vez de ${elimPlayer?.name || 'outro jogador'} eliminar uma resposta...`;
      }
      if (isCzar) {
        if (!allRevealed) return 'Revele as respostas para julgar a rodada.';
        if (mode === 'SERIOUS_BUSINESS') {
          const maxR = Math.min(3, roomState.submissions.length);
          return `Negócio Sério: selecione o Top ${maxR} em ordem (${rankingIds.length}/${maxR}).`;
        }
        return 'Escolha a combinação mais engraçada como vencedora!';
      }
      return `${czarPlayer?.name || 'O Juiz'} está avaliando as respostas...`;
    }

    if (roomState.phase === 'ROUND_END') {
      return `${roomState.lastWinner?.playerName} venceu a rodada (+${roomState.lastWinner?.pointsAwarded || 1} pts)!`;
    }

    if (roomState.phase === 'GAME_END') {
      if (roomState.lastWinner?.isRando) {
        return 'Rando Cardrissian venceu o jogo! Todos vão para casa em estado de vergonha eterna!';
      }
      return `Fim de jogo! ${roomState.lastWinner?.playerName} venceu a partida!`;
    }
    return '';
  };

  const maxRankCount = Math.min(3, roomState.submissions.length);

  return (
    <div className="app-shell">
      {topbar}

      <main
        className="game-main"
        style={isCzar || roomState.phase !== 'CHOOSING' ? { paddingBottom: 40 } : undefined}
      >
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
          {roomState.settings.randoCardrissian && (
            <div className="score-chip">
              <span>Rando Cardrissian (Bot)</span>
              <span>· {roomState.randoScore} pts</span>
            </div>
          )}
        </div>

        {/* Status Banner */}
        <div className="status-banner">
          <div className="status-banner__text">{getStatusMessage()}</div>

          {roomState.phase === 'JUDGING' && isCzar && !allRevealed && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('reveal_next', {})}>
                Revelar Próxima
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('reveal_all', {})}>
                Revelar Todas
              </button>
            </div>
          )}

          {roomState.phase === 'JUDGING' &&
            isCzar &&
            allRevealed &&
            mode === 'SERIOUS_BUSINESS' && (
              <button
                className="btn btn-secondary btn-sm"
                disabled={rankingIds.length !== maxRankCount}
                onClick={() =>
                  socket.emit('submit_ranking', { orderedSubmissionIds: rankingIds })
                }
              >
                Confirmar Top {maxRankCount}
              </button>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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

            {roomState.activityLog?.length > 0 && (
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1.5px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: '0.78rem',
                  color: 'var(--ink-muted)',
                  maxHeight: 150,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <strong style={{ color: 'var(--ink-black)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  Mural da Sala
                </strong>
                {roomState.activityLog.slice(0, 6).map((item) => (
                  <div key={item.id}>{item.text}</div>
                ))}
              </div>
            )}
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
                      border: '2px dashed var(--border-subtle)',
                      borderRadius: 14,
                      textAlign: 'center',
                      color: 'var(--ink-muted)',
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
                  const rankIndex = rankingIds.indexOf(sub.id);
                  return (
                    <div
                      key={sub.id}
                      className={`submission-bundle ${isWinner ? 'is-winner' : ''}`}
                      style={sub.eliminated ? { opacity: 0.35 } : undefined}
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

                          {roomState.phase === 'JUDGING' && isCzar && mode === 'CLASSIC' && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => socket.emit('pick_winner', { submissionId: sub.id })}
                            >
                              Escolher Vencedora
                            </button>
                          )}

                          {roomState.phase === 'JUDGING' && isCzar && mode === 'SERIOUS_BUSINESS' && (
                            <button
                              className={`btn btn-sm ${rankIndex !== -1 ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => toggleRankSubmission(sub.id)}
                            >
                              {rankIndex !== -1 ? `${rankIndex + 1}º Lugar` : 'Selecionar para Top 3'}
                            </button>
                          )}

                          {roomState.phase === 'JUDGING' && mode === 'GOD_IS_DEAD' && !sub.isMine && (
                            <button
                              className={`btn btn-sm ${roomState.myVote === sub.id ? 'btn-primary' : 'btn-secondary'}`}
                              disabled={!!roomState.myVote}
                              onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                            >
                              {roomState.myVote === sub.id ? 'Seu Voto ✓' : 'Votar nesta'}
                            </button>
                          )}

                          {roomState.phase === 'JUDGING' &&
                            mode === 'SURVIVAL' &&
                            !sub.eliminated &&
                            roomState.eliminationTurnPlayerId === myPlayerId && (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  socket.emit('eliminate_submission', { submissionId: sub.id })
                                }
                              >
                                Eliminar Carta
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
                              {isWinner && <span className="tag tag--black">Vencedor</span>}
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
              {!rebootMode && totalNeeded > 1 && ` · Selecione ${totalNeeded} em ordem`}
            </span>

            {!roomState.mySubmitted && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {roomState.settings.gambling && myScore >= 1 && !rebootMode && (
                  <button
                    className={`btn btn-sm ${gambleMode ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      setGambleMode((g) => !g);
                      setSelectedIds([]);
                    }}
                  >
                    {gambleMode ? 'Apostando 1 pt ✓' : 'Apostar 1 pt (+1 resposta)'}
                  </button>
                )}

                {roomState.settings.rebootUniverse && myScore >= 1 && (
                  <button
                    className={`btn btn-sm ${rebootMode ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      setRebootMode((r) => !r);
                      setGambleMode(false);
                      setSelectedIds([]);
                    }}
                  >
                    {rebootMode ? 'Cancelar Troca' : 'Reiniciar Universo (-1 pt)'}
                  </button>
                )}

                {selectedIds.length > 0 && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setSelectedIds([])}>
                    Limpar
                  </button>
                )}

                {rebootMode ? (
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={selectedIds.length === 0}
                    onClick={handleRebootConfirm}
                  >
                    Trocar {selectedIds.length} Carta(s)
                  </button>
                ) : (
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={selectedIds.length !== totalNeeded}
                    onClick={handleSubmitCards}
                  >
                    Enviar {totalNeeded > 1 ? `${selectedIds.length}/${totalNeeded} Cartas` : 'Carta'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="hand-scroll">
            {roomState.myHand.map((card) => {
              const order = selectedIds.indexOf(card.id) + 1;
              return (
                <div key={card.id} className="hand-card-wrap" style={{ position: 'relative' }}>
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
                  {roomState.settings.neverHaveIEver && !roomState.mySubmitted && !rebootMode && (
                    <button
                      type="button"
                      onClick={(e) => handleNeverHaveIEver(e, card.id)}
                      title="Eu Nunca: descartar carta que não entendeu"
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        right: 10,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '3px 7px',
                        borderRadius: 6,
                        background: '#eaeae5',
                        color: '#333',
                        border: '1px solid #ccc',
                      }}
                    >
                      Não entendi
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      {showAdmin && isHost && (
        <AdminModal
          roomState={roomState}
          myPlayerId={myPlayerId}
          onClose={() => setShowAdmin(false)}
          onKick={(id) => socket.emit('kick_player', { targetPlayerId: id })}
          onTransferHost={(id) => socket.emit('transfer_host', { targetPlayerId: id })}
          onSkipRound={() => socket.emit('skip_round', {})}
          onTriggerHappyEnding={() => socket.emit('trigger_happy_ending', {})}
          onRestartGame={() => socket.emit('restart_game', {})}
        />
      )}
    </div>
  );
}
