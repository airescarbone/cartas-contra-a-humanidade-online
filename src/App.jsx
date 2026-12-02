import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { BlackCard, CahLogoIcon, FacedownCard, WhiteCard } from './components/Card';
import { RulesModal } from './components/RulesModal';
import { AdminModal } from './components/AdminModal';
import { MODE_GUIDE, ModeHelperPopover } from './components/ModeHelperPopover';
import { GameEndView } from './components/GameEndView';
import { playCardFlip, playCardSend, playSwapTwist, playWinChime } from './utils/sound';

const SESSION_KEY = 'cah_ptbr_session_v1';
const THEME_KEY = 'cah_ptbr_theme_v1';
const SOUND_KEY = 'cah_ptbr_sound_v1';

const HOUSE_RULES_META = [
  {
    key: 'gambling',
    label: 'Aposta (Gambling)',
    desc: 'Aposte 1 ponto para jogar uma 2ª resposta na mesma rodada.',
  },
  {
    key: 'happyEnding',
    label: 'Final Feliz (Happy Ending)',
    desc: 'Reserva "Faça um poema de três versos" para o encerramento.',
  },
  {
    key: 'rebootUniverse',
    label: 'Reiniciar o Universo',
    desc: 'Gaste 1 ponto para trocar quantas cartas quiser da sua mão.',
  },
  {
    key: 'packingHeat',
    label: 'Munição Extra (Packing Heat)',
    desc: 'Em cartas ESCOLHA 2, todos compram 1 carta extra.',
  },
  {
    key: 'randoCardrissian',
    label: 'Rando Cardrissian (Bot)',
    desc: 'Um bot joga 1 resposta aleatória por rodada.',
  },
  {
    key: 'neverHaveIEver',
    label: 'Eu Nunca',
    desc: 'Descarte cartas que não entendeu confessando no mural.',
  },
];

const TWO_P_MODES = ['GOD_IS_DEAD', 'MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'];

export default function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showModeHelper, setShowModeHelper] = useState(false);
  const [isFirstRoundIntro, setIsFirstRoundIntro] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastText, setToastText] = useState('');

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'light';
    } catch {
      return 'light';
    }
  });

  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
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
  const toggleSound = () =>
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });

  const urlRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('sala') || '').toUpperCase();
  }, []);

  const [homeTab, setHomeTab] = useState(urlRoomCode ? 'join' : 'create');
  const [lobbyTab, setLobbyTab] = useState('rules'); // 'rules' | 'custom'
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
  const fileInputRef = useRef(null);

  // Choosing & special modes state
  const [selectedIds, setSelectedIds] = useState([]);
  const [blankTexts, setBlankTexts] = useState({});
  const [gambleMode, setGambleMode] = useState(false);
  const [rebootMode, setRebootMode] = useState(false);
  const [rankingIds, setRankingIds] = useState([]);
  const [localFocusedSubId, setLocalFocusedSubId] = useState(null);

  // Refs for sound & toast triggers
  const lastLogIdRef = useRef(null);
  const lastPhaseRef = useRef(null);
  const lastRevealedCountRef = useRef(0);
  const introShownForModeRef = useRef({});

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
            { code: saved.code, playerName: saved.playerName, playerToken: saved.playerToken },
            (res) => {
              if (res?.ok) setMyPlayerId(res.playerId);
              else localStorage.removeItem(SESSION_KEY);
            }
          );
        }
      } catch {
        // ignore
      }
    });

    s.on('disconnect', () => setConnected(false));
    s.on('room_state', (state) => setRoomState(state));
    s.on('kicked', ({ message }) => {
      localStorage.removeItem(SESSION_KEY);
      setRoomState(null);
      setMyPlayerId(null);
      setShowAdmin(false);
      setErrorMsg(message || 'Você foi removido da sala.');
    });

    return () => s.disconnect();
  }, [urlRoomCode]);

  // Reset local selections on round/phase change
  useEffect(() => {
    setSelectedIds([]);
    setGambleMode(false);
    setRebootMode(false);
    setRankingIds([]);
    setLocalFocusedSubId(null);
  }, [roomState?.round, roomState?.phase]);

  // Sync with Czar's newly revealed / focused card
  useEffect(() => {
    setLocalFocusedSubId(null);
  }, [roomState?.focusedSubmissionId]);

  // Auto-open "?" Learn-by-Playing guide once on Round 1 of a mode
  useEffect(() => {
    if (!roomState || roomState.phase === 'LOBBY') return;
    const mode = roomState.settings.judgingMode;
    const key = `${roomState.code}_${mode}`;
    if (roomState.round === 1 && roomState.phase === 'CHOOSING' && !introShownForModeRef.current[key]) {
      introShownForModeRef.current[key] = true;
      setIsFirstRoundIntro(true);
      setShowModeHelper(true);
    }
  }, [roomState?.code, roomState?.round, roomState?.phase, roomState?.settings?.judgingMode]);

  // Toast notifications for activity log & subtle sounds on phase transitions
  useEffect(() => {
    if (!roomState) return;

    const latestLog = roomState.activityLog?.[0];
    if (latestLog && latestLog.id !== lastLogIdRef.current) {
      if (lastLogIdRef.current !== null && roomState.phase !== 'LOBBY') {
        setToastText(latestLog.text);
        const timer = setTimeout(() => setToastText(''), 3800);
        lastLogIdRef.current = latestLog.id;
        return () => clearTimeout(timer);
      }
      lastLogIdRef.current = latestLog.id;
    }
  }, [roomState?.activityLog, roomState?.phase]);

  useEffect(() => {
    if (!roomState) return;
    const revealedCount = roomState.submissions?.filter((s) => s.revealed).length || 0;

    if (roomState.phase === 'JUDGING' && lastPhaseRef.current !== 'JUDGING') {
      if (roomState.settings.judgingMode === 'PRESENTE_DE_GREGO' && roomState.gregoSwapped) {
        playSwapTwist(soundEnabled);
      } else {
        playCardFlip(soundEnabled);
      }
    } else if (revealedCount > lastRevealedCountRef.current) {
      playCardFlip(soundEnabled);
    }

    if (
      (roomState.phase === 'ROUND_END' || roomState.phase === 'GAME_END') &&
      lastPhaseRef.current !== roomState.phase
    ) {
      playWinChime(soundEnabled);
    }

    lastPhaseRef.current = roomState.phase;
    lastRevealedCountRef.current = revealedCount;
  }, [roomState?.phase, roomState?.submissions, roomState?.gregoSwapped, soundEnabled]);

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
    setShowModeHelper(false);
    setErrorMsg('');
    if (socket) {
      socket.disconnect();
      socket.connect();
    }
  };

  const handleCreateRoom = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!playerName.trim()) return setErrorMsg('Digite seu apelido antes de criar uma sala.');
    socket.emit('create_room', { playerName }, (res) => {
      if (!res?.ok) return setErrorMsg(res?.error || 'Erro ao criar sala.');
      saveSession(res.code, res.playerId, res.playerToken, playerName.trim());
    });
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!playerName.trim()) return setErrorMsg('Digite seu apelido para entrar.');
    if (!joinCode.trim()) return setErrorMsg('Digite o código da sala.');
    socket.emit('join_room', { code: joinCode, playerName }, (res) => {
      if (!res?.ok) return setErrorMsg(res?.error || 'Não foi possível entrar na sala.');
      saveSession(res.code, res.playerId, res.playerToken, playerName.trim());
    });
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/?sala=${roomState.code}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleAddCustomCard = (e) => {
    e.preventDefault();
    setErrorMsg('');
    socket.emit('add_custom_card', { type: customType, text: customText, pick: customPick }, (res) => {
      if (!res?.ok) return setErrorMsg(res?.error || 'Erro ao adicionar carta.');
      setCustomText('');
    });
  };

  const handleExportCustomDeck = () => {
    if (!roomState?.customDeckExport) return;
    const blob = new Blob([JSON.stringify(roomState.customDeckExport, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `baralho-customizado-${roomState.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCustomDeck = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        socket.emit('import_custom_cards', parsed, (res) => {
          if (!res?.ok) setErrorMsg(res?.error || 'Erro ao importar arquivo.');
          else setErrorMsg('');
        });
      } catch {
        setErrorMsg('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStartGame = () => {
    setErrorMsg('');
    socket.emit('start_game', {}, (res) => {
      if (!res?.ok) setErrorMsg(res?.error || 'Erro ao iniciar.');
    });
  };

  const mode = roomState?.settings?.judgingMode || 'CLASSIC';
  const requiredPick =
    mode === 'FRANKENSTEIN' || mode === 'PRESENTE_DE_GREGO' || mode === 'MENTE_SUJA'
      ? 1
      : roomState?.currentBlackCard?.pick || 1;
  const totalNeeded = gambleMode ? requiredPick * 2 : requiredPick;
  const isCzar = roomState?.players?.find((p) => p.id === myPlayerId)?.isCzar || false;
  const isTarget = roomState?.players?.find((p) => p.id === myPlayerId)?.isTarget || false;
  const isHost = roomState?.hostId === myPlayerId;
  const mePlayer = roomState?.players?.find((p) => p.id === myPlayerId);
  const myScore = mePlayer?.score || 0;

  // Can this player choose a card in CHOOSING phase?
  const canChooseNow =
    roomState?.phase === 'CHOOSING' &&
    !roomState?.mySubmitted &&
    (mode === 'MENTE_SUJA' ? isTarget : !isCzar);

  const toggleSelectCard = (cardId) => {
    if (rebootMode) {
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
      );
      return;
    }
    if (!canChooseNow) return;

    setSelectedIds((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (prev.length >= totalNeeded) return totalNeeded === 1 ? [cardId] : prev;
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
      if (!res?.ok) setErrorMsg(res?.error || 'Erro ao enviar cartas.');
      else playCardSend(soundEnabled);
    });
  };

  const handleRebootConfirm = () => {
    setErrorMsg('');
    socket.emit('reboot_universe', { cardIds: selectedIds }, (res) => {
      if (!res?.ok) return setErrorMsg(res?.error || 'Erro ao reiniciar cartas.');
      setRebootMode(false);
      setSelectedIds([]);
      playCardFlip(soundEnabled);
    });
  };

  const handleNeverHaveIEver = (e, cardId) => {
    e.stopPropagation();
    setErrorMsg('');
    socket.emit('never_have_i_ever', { cardId }, (res) => {
      if (!res?.ok) setErrorMsg(res?.error || 'Erro ao descartar carta.');
      setSelectedIds((prev) => prev.filter((id) => id !== cardId));
      playCardSend(soundEnabled);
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
    const picked = selectedIds.slice(0, requiredPick).map((id) => {
      const card = roomState.myHand.find((c) => c.id === id);
      if (!card) return '';
      if (card.isBlank) return blankTexts[id]?.trim() || '[Carta em Branco]';
      return card.text;
    });

    if (mode === 'FRANKENSTEIN' && roomState.myFrankensteinSlot !== null) {
      const slots = ['', ''];
      slots[roomState.myFrankensteinSlot] = picked[0] || '';
      return slots;
    }
    return picked;
  }, [selectedIds, roomState?.myHand, blankTexts, requiredPick, rebootMode, mode, roomState?.myFrankensteinSlot]);

  // 1. HOME SCREEN
  if (!roomState) {
    return (
      <main className="home-shell">
        <div className="home-container">
          <section>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={28} />
              <span style={{ fontWeight: 800, fontSize: '0.8rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Edição Online PT-BR
              </span>
            </div>

            <h1 className="home-hero__title">Cartas Contra a Humanidade</h1>

            <p className="home-hero__subtitle">
              Um jogo de festa para pessoas horríveis. Jogue online de 2 a 12 jogadores com 670 cartas em português e 7 modos de jogo.
            </p>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowRules(true)}>
                Regras
              </button>
              <button className="btn btn-ghost btn-sm" onClick={toggleTheme}>
                {theme === 'dark' ? '☀️ Claro' : '🌙 Escuro'}
              </button>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                {connected ? '● Online' : '○ Conectando...'}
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

            {errorMsg && <div className="error-banner" style={{ marginBottom: 12 }}>{errorMsg}</div>}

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
                  <label className="field-label" htmlFor="join-name">Seu Apelido</label>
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
                  <label className="field-label" htmlFor="join-code">Código da Sala</label>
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

  const modeInfo = MODE_GUIDE[mode] || MODE_GUIDE.CLASSIC;

  // COMPACT SINGLE-LINE TOPBAR
  const topbar = (
    <header className="topbar">
      <div className="topbar__left">
        <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={20} />
        <span className="topbar__title">CAH</span>
        <span className="room-pill">{roomState.code}</span>
        {roomState.phase !== 'LOBBY' && (
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
            R{roomState.round}
          </span>
        )}
        <button
          className="btn-help-pill"
          onClick={() => {
            setIsFirstRoundIntro(false);
            setShowModeHelper(true);
          }}
          title="Como jogar este modo"
        >
          <span>{modeInfo.name}</span>
          <span className="help-q">?</span>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {isHost && (
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdmin(true)} title="Administração da Sala">
            Admin
          </button>
        )}
        {roomState.phase !== 'LOBBY' && (
          <button
            className="btn-icon"
            onClick={() => setShowLogModal(true)}
            title="Mural da Sala"
          >
            📜
          </button>
        )}
        <button className="btn-icon" onClick={toggleSound} title={soundEnabled ? 'Silenciar sons' : 'Ativar sons'}>
          {soundEnabled ? '🔊' : '🔇'}
        </button>
        <button className="btn-icon" onClick={toggleTheme} title="Alternar tema Claro/Escuro">
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={copyInviteLink}>
          {copiedLink ? 'Copiado!' : 'Convite'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>
          Sair
        </button>
      </div>
    </header>
  );

  // 2. LOBBY SCREEN (Zero-scroll desktop + tabbed settings)
  if (roomState.phase === 'LOBBY') {
    const connectedCount = roomState.players.filter((p) => p.connected).length;
    const minPlayers = TWO_P_MODES.includes(mode) ? 2 : 3;
    const isStrict2P = mode === 'FRANKENSTEIN' || mode === 'PRESENTE_DE_GREGO';
    const tooManyFor2P = isStrict2P && connectedCount > 2;

    return (
      <div className="app-shell">
        {topbar}

        <main className="lobby-shell">
          <section className="panel-card">
            <div className="panel-card__title">
              <span>Jogadores ({connectedCount}/12)</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                {isStrict2P ? 'Exato: 2 jogadores' : `Mínimo: ${minPlayers}`}
              </span>
            </div>

            <div className="panel-scroll">
              <div className="player-list">
                {roomState.players.map((p) => (
                  <div key={p.id} className={`player-row ${p.id === myPlayerId ? 'is-me' : ''}`}>
                    <span>
                      {p.name}{' '}
                      {!p.connected && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>(offline)</span>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      {p.isHost && <span className="tag tag--black">Anfitrião</span>}
                      {p.id === myPlayerId && <span className="tag tag--outline">Você</span>}
                      {isHost && p.id !== myPlayerId && (
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '2px 6px', fontSize: '0.7rem', color: '#d9534f' }}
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
            </div>

            {errorMsg && <div className="error-banner" style={{ marginTop: 10 }}>{errorMsg}</div>}

            <div style={{ marginTop: 12, flexShrink: 0 }}>
              {isHost ? (
                <button
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={connectedCount < minPlayers || tooManyFor2P}
                  onClick={handleStartGame}
                >
                  {tooManyFor2P
                    ? 'Este modo suporta apenas 2 jogadores'
                    : connectedCount < minPlayers
                    ? `Aguardando mais ${minPlayers - connectedCount} jogador(es)...`
                    : 'Iniciar Partida'}
                </button>
              ) : (
                <div
                  style={{
                    textAlign: 'center',
                    padding: 10,
                    background: 'var(--bg-table)',
                    borderRadius: 10,
                    fontWeight: 700,
                    fontSize: '0.85rem',
                  }}
                >
                  Aguardando o anfitrião iniciar...
                </div>
              )}
            </div>
          </section>

          {/* Right Panel with Tabs */}
          <section className="panel-card">
            <div className="tab-row" style={{ marginBottom: 12, flexShrink: 0 }}>
              <button
                type="button"
                className={`tab-btn ${lobbyTab === 'rules' ? 'is-active' : ''}`}
                onClick={() => setLobbyTab('rules')}
              >
                Modo & Regras
              </button>
              <button
                type="button"
                className={`tab-btn ${lobbyTab === 'custom' ? 'is-active' : ''}`}
                onClick={() => setLobbyTab('custom')}
              >
                Customizadas ({roomState.customWhiteCount + roomState.customBlackCount})
              </button>
            </div>

            <div className="panel-scroll">
              {lobbyTab === 'rules' ? (
                <div className="form-stack">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label className="field-label" htmlFor="judging-mode">Modo de Jogo</label>
                      <select
                        id="judging-mode"
                        className="input"
                        disabled={!isHost}
                        value={mode}
                        onChange={(e) => socket.emit('update_settings', { judgingMode: e.target.value })}
                      >
                        <optgroup label="Grupo (3+ jogadores)">
                          <option value="CLASSIC">Clássico (Juiz)</option>
                          <option value="SERIOUS_BUSINESS">Negócio Sério (Top 3)</option>
                          <option value="SURVIVAL">Sobrevivência (Eliminação)</option>
                        </optgroup>
                        <optgroup label="2 Jogadores / Grupo">
                          <option value="MENTE_SUJA">Mente Suja (2P · Blefe)</option>
                          <option value="FRANKENSTEIN">Frankenstein (2P · Coop)</option>
                          <option value="PRESENTE_DE_GREGO">Presente de Grego (2P · Twist)</option>
                          <option value="GOD_IS_DEAD">Deus Está Morto (Votação)</option>
                        </optgroup>
                      </select>
                    </div>

                    <div>
                      <label className="field-label" htmlFor="target-score">Meta de Pontos</label>
                      <select
                        id="target-score"
                        className="input"
                        disabled={!isHost}
                        value={roomState.settings.targetScore}
                        onChange={(e) =>
                          socket.emit('update_settings', { targetScore: Number(e.target.value) })
                        }
                      >
                        <option value={5}>5 pontos (Rápida)</option>
                        <option value={8}>8 pontos (Padrão)</option>
                        <option value={10}>10 pontos</option>
                        <option value={12}>12 pontos (Longa)</option>
                        <option value={0}>Sem limite</option>
                      </select>
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.84rem', cursor: isHost ? 'pointer' : 'default' }}>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={roomState.settings.includeBlankCards}
                      onChange={(e) => socket.emit('update_settings', { includeBlankCards: e.target.checked })}
                      style={{ width: 16, height: 16 }}
                    />
                    Incluir 3 Cartas em Branco editáveis
                  </label>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
                    <span className="field-label">Regras da Casa</span>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {HOUSE_RULES_META.map((rule) => (
                        <label
                          key={rule.key}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 7,
                            cursor: isHost ? 'pointer' : 'default',
                            padding: '7px 8px',
                            borderRadius: 9,
                            background: 'var(--bg-table)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={!isHost}
                            checked={!!roomState.settings[rule.key]}
                            onChange={(e) => socket.emit('update_settings', { [rule.key]: e.target.checked })}
                            style={{ width: 15, height: 15, marginTop: 2, flexShrink: 0 }}
                          />
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '0.78rem' }}>{rule.label}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', lineHeight: 1.25 }}>
                              {rule.desc}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="form-stack">
                  <form className="form-stack" onSubmit={handleAddCustomCard}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${customType === 'white' ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ flex: 1 }}
                        onClick={() => setCustomType('white')}
                      >
                        Carta Branca (+{roomState.customWhiteCount})
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${customType === 'black' ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ flex: 1 }}
                        onClick={() => setCustomType('black')}
                      >
                        Carta Preta (+{roomState.customBlackCount})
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
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                          Use <code>______</code> para lacunas
                        </span>
                        <select
                          className="input"
                          style={{ width: 'auto', padding: '5px 8px', fontSize: '0.8rem' }}
                          value={customPick}
                          onChange={(e) => setCustomPick(Number(e.target.value))}
                        >
                          <option value={1}>Escolha 1</option>
                          <option value={2}>Escolha 2</option>
                          <option value={3}>Compre 2 / Escolha 3</option>
                        </select>
                      </div>
                    )}

                    <button className="btn btn-primary btn-sm" type="submit">
                      Adicionar ao Baralho
                    </button>
                  </form>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.82rem', paddingTop: 6, cursor: isHost ? 'pointer' : 'default' }}>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={roomState.settings.smartCustomDeck}
                      onChange={(e) => socket.emit('update_settings', { smartCustomDeck: e.target.checked })}
                      style={{ width: 16, height: 16 }}
                    />
                    Priorizar cartas customizadas de forma orgânica na partida
                  </label>

                  {/* Discreet Export / Import deck links */}
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.74rem',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    <span>Salvar ou reutilizar cartas:</span>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button
                        type="button"
                        onClick={handleExportCustomDeck}
                        disabled={roomState.customWhiteCount + roomState.customBlackCount === 0}
                        style={{ textDecoration: 'underline', fontWeight: 700, opacity: roomState.customWhiteCount + roomState.customBlackCount === 0 ? 0.4 : 1 }}
                      >
                        Exportar .json
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        style={{ textDecoration: 'underline', fontWeight: 700 }}
                      >
                        Importar .json
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json"
                        style={{ display: 'none' }}
                        onChange={handleImportCustomDeck}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </main>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
        {showModeHelper && (
          <ModeHelperPopover
            mode={mode}
            currentTip="No lobby, ajuste o modo e clique em Iniciar Partida."
            isFirstRoundIntro={false}
            onClose={() => setShowModeHelper(false)}
          />
        )}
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

  // 3. ZERO-SCROLL GAME TABLE
  const czarPlayer = roomState.players.find((p) => p.id === roomState.czarId);
  const allRevealed = roomState.submissions.every((s) => s.revealed);
  const elimPlayer = roomState.players.find((p) => p.id === roomState.eliminationTurnPlayerId);
  const maxRankCount = Math.min(3, roomState.submissions.length);

  const getStatusMessage = () => {
    if (roomState.phase === 'CHOOSING') {
      if (mode === 'MENTE_SUJA') {
        return isTarget
          ? 'Você é o ALVO! Escolha 1 carta secreta (o jogo vai misturar 3 iscas).'
          : `Você é o DETETIVE! Aguardando ${czarPlayer?.name || 'o Alvo'} escolher a carta secreta...`;
      }
      if (mode === 'FRANKENSTEIN') {
        if (roomState.mySubmitted) return 'Sua metade foi enviada! Aguardando o outro jogador...';
        return `Frankenstein: preencha a ${(roomState.myFrankensteinSlot ?? 0) + 1}ª lacuna em segredo!`;
      }
      if (mode === 'PRESENTE_DE_GREGO') {
        if (roomState.mySubmitted) return 'Sabotagem enviada! Aguardando o oponente...';
        return `Sabote a Carta Preta de ${roomState.gregoTargetPlayerName} (50% de chance de trocar as pretas!).`;
      }
      if (isCzar) return 'Você é o Juiz da Rodada. Aguarde as respostas.';
      if (roomState.mySubmitted) return 'Cartas enviadas! Aguardando os outros jogadores...';
      if (rebootMode) return 'Selecione as cartas que deseja trocar por 1 Ponto Incrível.';
      if (totalNeeded === 1) return 'Escolha 1 Carta Branca da sua mão.';
      return `Escolha ${totalNeeded} Cartas em ordem (${selectedIds.length}/${totalNeeded})${gambleMode ? ' [APOSTA]' : ''}.`;
    }

    if (roomState.phase === 'JUDGING') {
      if (mode === 'MENTE_SUJA') {
        return isTarget
          ? 'Aguardando o Detetive tentar adivinhar qual carta você escolheu...'
          : `DETETIVE: qual dessas 4 cartas ${czarPlayer?.name || 'o Alvo'} escolheu?`;
      }
      if (mode === 'FRANKENSTEIN') {
        return roomState.myVote
          ? 'Seu veredito foi registrado! Aguardando o outro jogador...'
          : 'O monstro ganhou vida! Essa combinação ficou Obra-Prima ou Desastre Total?';
      }
      if (mode === 'PRESENTE_DE_GREGO') {
        const prefix = roomState.gregoSwapped ? 'PLOT TWIST — AS PRETAS TROCARAM! ' : 'PRETAS MANTIDAS! ';
        return roomState.myVote
          ? `${prefix}Voto registrado, aguardando oponente...`
          : `${prefix}Vote em qual combinação ficou mais absurda!`;
      }
      if (mode === 'GOD_IS_DEAD') {
        const totalVoters = roomState.players.filter((p) => p.connected).length;
        return roomState.myVote
          ? `Voto registrado! (${roomState.voteCount}/${totalVoters})`
          : `Vote na melhor resposta! (${roomState.voteCount}/${totalVoters})`;
      }
      if (mode === 'SURVIVAL') {
        return roomState.eliminationTurnPlayerId === myPlayerId
          ? 'Sua vez! Elimine a resposta menos engraçada.'
          : `Vez de ${elimPlayer?.name || 'outro jogador'} eliminar uma carta...`;
      }
      if (isCzar) {
        if (!allRevealed) return 'Revele as cartas na mesa para julgar.';
        if (mode === 'SERIOUS_BUSINESS') {
          return `Selecione o Top ${maxRankCount} em ordem (${rankingIds.length}/${maxRankCount}).`;
        }
        return 'Escolha a combinação mais engraçada!';
      }
      return `${czarPlayer?.name || 'O Juiz'} está escolhendo a vencedora...`;
    }

    if (roomState.phase === 'ROUND_END') {
      return (
        roomState.lastWinner?.summary ||
        `${roomState.lastWinner?.playerName} venceu a rodada (+${roomState.lastWinner?.pointsAwarded || 1} pt)!`
      );
    }

    return '';
  };

  const canAdvanceRound =
    roomState.phase === 'ROUND_END' && (isCzar || isHost || TWO_P_MODES.includes(mode));

  const activeBlackCard =
    mode === 'PRESENTE_DE_GREGO' && roomState.phase === 'CHOOSING'
      ? roomState.gregoTargetBlackCard
      : roomState.currentBlackCard;

  // Determine which revealed submission is currently slotted into the Black Card during JUDGING
  const activeFocusedSubId =
    roomState.phase === 'JUDGING'
      ? localFocusedSubId || roomState.focusedSubmissionId || null
      : null;

  const activeFocusedSub =
    activeFocusedSubId && roomState.submissions
      ? roomState.submissions.find((s) => s.id === activeFocusedSubId && s.revealed)
      : null;

  const handleFocusSubmission = (subId) => {
    if (isCzar && roomState.phase === 'JUDGING') {
      setLocalFocusedSubId(null);
      socket.emit('focus_submission', { submissionId: subId });
    } else {
      setLocalFocusedSubId(subId);
    }
  };

  const blackCardPreview =
    roomState.phase === 'CHOOSING' && canChooseNow
      ? previewAnswers
      : mode === 'FRANKENSTEIN' && (roomState.phase === 'JUDGING' || roomState.phase === 'ROUND_END')
      ? roomState.submissions.flatMap((s) => (s.cards || []).map((c) => c.text))
      : roomState.phase === 'JUDGING' && activeFocusedSub
      ? (activeFocusedSub.cards || []).map((c) => c.text)
      : roomState.phase === 'ROUND_END'
      ? roomState.lastWinner?.cards?.map((c) => c.text) || []
      : [];

  return (
    <div className="app-shell">
      {topbar}

      {toastText && <div className="toast-banner">{toastText}</div>}

      <main className="game-viewport">
        {/* Compact Scoreboard Strip */}
        <div className="game-header-strip">
          <div className="scoreboard-strip">
            {roomState.players.map((p) => (
              <div
                key={p.id}
                className={`score-chip ${p.isCzar || p.isTarget ? 'is-czar' : ''} ${p.hasSubmitted ? 'is-submitted' : ''}`}
              >
                <span>{p.name}</span>
                <span>· {p.score}</span>
                {p.isCzar && <span>(Juiz)</span>}
                {p.isTarget && <span>(Alvo)</span>}
                {!p.isCzar && roomState.phase === 'CHOOSING' && p.hasSubmitted && <span>✓</span>}
              </div>
            ))}
            {roomState.settings.randoCardrissian && (
              <div className="score-chip">
                <span>Rando (Bot) · {roomState.randoScore}</span>
              </div>
            )}
            {mode === 'FRANKENSTEIN' && (
              <div className="score-chip is-czar">
                <span>Obras-Primas: {roomState.coopScore}</span>
              </div>
            )}
          </div>
        </div>

        {/* Status Banner */}
        {roomState.phase !== 'GAME_END' && (
          <div className={`status-banner ${mode === 'PRESENTE_DE_GREGO' && roomState.phase === 'JUDGING' && roomState.gregoSwapped ? 'anim-twist' : ''}`}>
            <div className="status-banner__text">{getStatusMessage()}</div>

            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {roomState.phase === 'JUDGING' && isCzar && !allRevealed && (
                <>
                  <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('reveal_next', {})}>
                    Revelar +1
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('reveal_all', {})}>
                    Todas
                  </button>
                </>
              )}

              {roomState.phase === 'JUDGING' && isCzar && allRevealed && mode === 'SERIOUS_BUSINESS' && (
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={rankingIds.length !== maxRankCount}
                  onClick={() => socket.emit('submit_ranking', { orderedSubmissionIds: rankingIds })}
                >
                  Confirmar Top {maxRankCount}
                </button>
              )}

              {canAdvanceRound && (
                <button className="btn btn-secondary btn-sm" onClick={() => socket.emit('next_round', {})}>
                  Próxima →
                </button>
              )}
            </div>
          </div>
        )}

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* GAME END — PODIUM + HALL OF FAME */}
        {roomState.phase === 'GAME_END' ? (
          <GameEndView
            roomState={roomState}
            isHost={isHost}
            onRestart={() => socket.emit('restart_game', {})}
          />
        ) : mode === 'PRESENTE_DE_GREGO' && (roomState.phase === 'JUDGING' || roomState.phase === 'ROUND_END') ? (
          /* PRESENTE DE GREGO: 2 Side-by-Side Black+White Combo Cards */
          <div className="submissions-strip" style={{ justifyContent: 'center' }}>
            {roomState.submissions.map((sub) => {
              const isWinner = roomState.lastWinner?.submissionId === sub.id;
              return (
                <div
                  key={sub.id}
                  className={`submission-bundle anim-flip-in ${isWinner ? 'is-winner' : ''}`}
                  style={{ flex: '0 0 clamp(250px, 42vw, 380px)' }}
                >
                  <div className="submission-cards-stack">
                    <BlackCard
                      card={sub.blackCard}
                      previewAnswers={(sub.cards || []).map((c) => c.text)}
                      badgeLabel={roomState.gregoSwapped ? 'CARTA PRETA TROCADA!' : 'CARTA PRETA MANTIDA'}
                    />
                  </div>
                  {roomState.phase === 'JUDGING' && (
                    <button
                      className={`btn btn-sm ${roomState.myVote === sub.id ? 'btn-primary' : 'btn-secondary'}`}
                      disabled={!!roomState.myVote}
                      onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                    >
                      {roomState.myVote === sub.id ? 'Seu Voto ✓' : 'Esta ficou mais absurda!'}
                    </button>
                  )}
                  {roomState.phase === 'ROUND_END' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 800, padding: '2px 4px' }}>
                      <span>Carta de: {sub.playerName}</span>
                      {isWinner && <span className="tag tag--black">Vencedora</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* STANDARD + MENTE SUJA + FRANKENSTEIN STAGE */
          <div className="table-stage">
            <div className="black-card-col">
              <BlackCard
                card={activeBlackCard}
                previewAnswers={blackCardPreview}
                highlightSlot={
                  mode === 'FRANKENSTEIN' && roomState.phase === 'CHOOSING'
                    ? roomState.myFrankensteinSlot
                    : null
                }
                badgeLabel={
                  mode === 'PRESENTE_DE_GREGO' && roomState.phase === 'CHOOSING'
                    ? `Sabote a carta de ${roomState.gregoTargetPlayerName}`
                    : mode === 'FRANKENSTEIN'
                    ? `Frankenstein · Sua lacuna: ${(roomState.myFrankensteinSlot ?? 0) + 1}ª`
                    : null
                }
              />
            </div>

            <section style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {roomState.phase === 'CHOOSING' && (
                <div className="submissions-strip">
                  {roomState.submissions.map((sub, idx) => (
                    <div key={sub.id} className="submission-bundle">
                      <FacedownCard label={`Resposta #${idx + 1}`} />
                    </div>
                  ))}
                  {roomState.submissions.length === 0 && (
                    <div
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                        border: '2px dashed var(--border-subtle)',
                        borderRadius: 14,
                        textAlign: 'center',
                        color: 'var(--ink-muted)',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                      }}
                    >
                      {mode === 'PRESENTE_DE_GREGO' && roomState.gregoOwnBlackCard
                        ? `Sua Carta Preta: "${roomState.gregoOwnBlackCard.text}" — cuidado com o Plot Twist!`
                        : 'As cartas enviadas aparecerão aqui viradas para baixo...'}
                    </div>
                  )}
                </div>
              )}

              {/* FRANKENSTEIN JUDGING: Vote Obra-Prima vs Desastre */}
              {mode === 'FRANKENSTEIN' && (roomState.phase === 'JUDGING' || roomState.phase === 'ROUND_END') && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12 }}>
                  <div className="submissions-strip" style={{ height: 'auto' }}>
                    {roomState.submissions.map((sub, idx) => (
                      <div key={sub.id} className="submission-bundle anim-flip-in">
                        <div className="submission-cards-stack">
                          {sub.cards?.map((c, cIdx) => (
                            <WhiteCard key={`${sub.id}_${cIdx}`} card={c} animateFlip />
                          ))}
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--ink-muted)' }}>
                          {idx + 1}ª Lacuna {sub.playerName ? `· ${sub.playerName}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>

                  {roomState.phase === 'JUDGING' && (
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button
                        className={`btn ${roomState.myVote === 'GENIAL' ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ flex: 1 }}
                        disabled={!!roomState.myVote}
                        onClick={() => socket.emit('cast_vote', { submissionId: 'GENIAL' })}
                      >
                        Obra-Prima! (+1 pt em dupla)
                      </button>
                      <button
                        className={`btn ${roomState.myVote === 'DESASTRE' ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ flex: 1 }}
                        disabled={!!roomState.myVote}
                        onClick={() => socket.emit('cast_vote', { submissionId: 'DESASTRE' })}
                      >
                        Desastre Total (0 pts)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STANDARD / MENTE SUJA / GOD IS DEAD / SURVIVAL / SERIOUS BUSINESS JUDGING */}
              {mode !== 'FRANKENSTEIN' &&
                (roomState.phase === 'JUDGING' || roomState.phase === 'ROUND_END') && (
                  <div className="submissions-strip">
                    {roomState.submissions.map((sub, idx) => {
                      const isWinner = roomState.lastWinner?.submissionId === sub.id;
                      const isFocused = roomState.phase === 'JUDGING' && activeFocusedSubId === sub.id;
                      const rankIndex = rankingIds.indexOf(sub.id);
                      return (
                        <div
                          key={sub.id}
                          className={`submission-bundle ${isWinner ? 'is-winner' : ''} ${isFocused ? 'is-focused' : ''}`}
                          style={sub.eliminated ? { opacity: 0.3 } : undefined}
                        >
                          {sub.revealed ? (
                            <>
                              <div
                                className="submission-cards-stack"
                                onClick={() => roomState.phase === 'JUDGING' && handleFocusSubmission(sub.id)}
                                style={{ cursor: roomState.phase === 'JUDGING' ? 'pointer' : 'default' }}
                                title={roomState.phase === 'JUDGING' ? 'Clique para ler esta resposta na Carta Preta' : undefined}
                              >
                                {sub.cards.map((c, cIdx) => (
                                  <WhiteCard
                                    key={`${sub.id}_${cIdx}`}
                                    card={c}
                                    isWinner={isWinner}
                                    animateFlip
                                  />
                                ))}
                              </div>

                              {isFocused && (
                                <div style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.75 }}>
                                  ● Lendo na Carta Preta
                                </div>
                              )}

                              {roomState.phase === 'JUDGING' && isCzar && mode === 'CLASSIC' && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => socket.emit('pick_winner', { submissionId: sub.id })}
                                >
                                  Escolher
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && isCzar && mode === 'SERIOUS_BUSINESS' && (
                                <button
                                  className={`btn btn-sm ${rankIndex !== -1 ? 'btn-primary' : 'btn-secondary'}`}
                                  onClick={() => toggleRankSubmission(sub.id)}
                                >
                                  {rankIndex !== -1 ? `${rankIndex + 1}º Lugar` : 'Top 3'}
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && mode === 'MENTE_SUJA' && !isTarget && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                                >
                                  Foi esta!
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && mode === 'GOD_IS_DEAD' && !sub.isMine && (
                                <button
                                  className={`btn btn-sm ${roomState.myVote === sub.id ? 'btn-primary' : 'btn-secondary'}`}
                                  disabled={!!roomState.myVote}
                                  onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                                >
                                  {roomState.myVote === sub.id ? 'Votado ✓' : 'Votar'}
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
                                    Eliminar
                                  </button>
                                )}

                              {roomState.phase === 'ROUND_END' && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', fontWeight: 800 }}>
                                  <span>{sub.playerName}</span>
                                  {isWinner && <span className="tag tag--black">Vencedor</span>}
                                </div>
                              )}
                            </>
                          ) : (
                            <FacedownCard
                              label={isCzar ? `Revelar #${idx + 1}` : `Resposta #${idx + 1}`}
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
        )}
      </main>

      {/* Player Hand Dock (integrated inside 100dvh, zero overlap!) */}
      {roomState.phase === 'CHOOSING' && canChooseNow && (
        <section className="hand-dock">
          <div className="hand-dock__header">
            <span style={{ fontWeight: 800, fontSize: '0.84rem' }}>
              Sua Mão ({roomState.myHand.length})
              {!rebootMode && totalNeeded > 1 && ` · Escolha ${totalNeeded} em ordem`}
            </span>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {roomState.settings.gambling &&
                myScore >= 1 &&
                !rebootMode &&
                !['MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'].includes(mode) && (
                  <button
                    className={`btn btn-sm ${gambleMode ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      setGambleMode((g) => !g);
                      setSelectedIds([]);
                    }}
                  >
                    {gambleMode ? 'Apostando 1pt ✓' : 'Apostar 1pt'}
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
                  {rebootMode ? 'Cancelar' : 'Trocar mão (-1pt)'}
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
                  Trocar ({selectedIds.length})
                </button>
              ) : (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={selectedIds.length !== totalNeeded}
                  onClick={handleSubmitCards}
                >
                  Enviar {totalNeeded > 1 ? `${selectedIds.length}/${totalNeeded}` : 'Carta'}
                </button>
              )}
            </div>
          </div>

          <div className="hand-scroll">
            {roomState.myHand.map((card) => {
              const order = selectedIds.indexOf(card.id) + 1;
              return (
                <div key={card.id} className="hand-card-wrap" style={{ position: 'relative' }}>
                  <WhiteCard
                    card={card}
                    interactive
                    selectedOrder={order}
                    onClick={() => toggleSelectCard(card.id)}
                    blankValue={blankTexts[card.id] || ''}
                    onBlankChange={(val) => setBlankTexts((prev) => ({ ...prev, [card.id]: val }))}
                  />
                  {roomState.settings.neverHaveIEver && !rebootMode && (
                    <button
                      type="button"
                      onClick={(e) => handleNeverHaveIEver(e, card.id)}
                      title="Eu Nunca: descartar carta que não entendeu"
                      style={{
                        position: 'absolute',
                        bottom: 8,
                        right: 8,
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 5,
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

      {showModeHelper && (
        <ModeHelperPopover
          mode={mode}
          currentTip={getStatusMessage()}
          isFirstRoundIntro={isFirstRoundIntro}
          onClose={() => {
            setShowModeHelper(false);
            setIsFirstRoundIntro(false);
          }}
        />
      )}

      {showLogModal && (
        <div className="modal-backdrop" onClick={() => setShowLogModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 900 }}>Mural da Sala</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowLogModal(false)}>
                Fechar
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.86rem' }}>
              {roomState.activityLog?.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-table)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {item.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
