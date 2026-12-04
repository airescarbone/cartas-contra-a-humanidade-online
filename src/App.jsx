import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { BlackCard, CahLogoIcon, FacedownCard, WhiteCard } from './components/Card';
import { RulesModal } from './components/RulesModal';
import { AdminModal, ROUND_TIMER_OPTIONS } from './components/AdminModal';
import { MODE_GUIDE, ModeHelperPopover } from './components/ModeHelperPopover';
import { GameEndView } from './components/GameEndView';
import { Icon } from './components/Icons';
import { BottomSheet } from './components/BottomSheet';
import {
  playCardFlip,
  playCardSend,
  playCardTap,
  playSwapTwist,
  playTimerTick,
  playWinChime,
} from './utils/sound';
import { generateRoomQrDataUrl, haptic } from './utils/qrAndShare';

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
const SCORE_TARGETS = [
  { value: 5, label: '5 pts' },
  { value: 8, label: '8 pts' },
  { value: 10, label: '10 pts' },
  { value: 12, label: '12 pts' },
  { value: 0, label: '∞' },
];

const HERO_SAMPLE_BLACK = {
  text: 'Em 1000 anos, quando o dinheiro de papel acabar, ______ será a nossa moeda.',
  pick: 1,
  draw: 0,
};
const HERO_SAMPLE_WHITE = { id: 'hero_w', text: 'O jeitinho brasileiro.' };

function formatTimer(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return saved?.playerId || null;
    } catch {
      return null;
    }
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showModeHelper, setShowModeHelper] = useState(false);
  const [isFirstRoundIntro, setIsFirstRoundIntro] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [gregoActiveIdx, setGregoActiveIdx] = useState(0);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastText, setToastText] = useState('');
  const [timerRemaining, setTimerRemaining] = useState(null);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 600
  );

  // V2 interactive states
  const [draggingCardId, setDraggingCardId] = useState(null);
  const [isDragOverPot, setIsDragOverPot] = useState(false);
  const [isTossing, setIsTossing] = useState(false);
  const [editingBlankId, setEditingBlankId] = useState(null);
  const [czarBannerRound, setCzarBannerRound] = useState(0);
  const [reconnectedFlash, setReconnectedFlash] = useState(false);
  const [touchDrag, setTouchDrag] = useState(null); // { card, x, y, overTarget }
  const wasDisconnectedInRoomRef = useRef(false);
  const lastTimerTickSecRef = useRef(null);
  const toastTimerRef = useRef(null);
  const blackTargetRef = useRef(null);
  const potTargetRef = useRef(null);
  const gregoStripRef = useRef(null);
  const touchStartRef = useRef(null);
  const suppressNextClickRef = useRef(0);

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

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth <= 600);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Reconnection pill feedback while inside a room
  useEffect(() => {
    if (!roomState) {
      wasDisconnectedInRoomRef.current = false;
      setReconnectedFlash(false);
      return;
    }
    if (!connected) {
      wasDisconnectedInRoomRef.current = true;
      setReconnectedFlash(false);
    } else if (wasDisconnectedInRoomRef.current) {
      wasDisconnectedInRoomRef.current = false;
      setReconnectedFlash(true);
      const t = setTimeout(() => setReconnectedFlash(false), 2200);
      return () => clearTimeout(t);
    }
  }, [connected, roomState]);

  // Global subtle 3D card pointer tilt + specular glare (desktop only)
  useEffect(() => {
    let activeCard = null;
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest?.('[data-tilt="true"]');
      if (activeCard && activeCard !== card) {
        activeCard.classList.remove('is-tilting');
        activeCard.style.removeProperty('--rx');
        activeCard.style.removeProperty('--ry');
        activeCard = null;
      }
      if (!card) return;
      activeCard = card;
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      card.classList.add('is-tilting');
      card.style.setProperty('--rx', `${((0.5 - py) * 10).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${((px - 0.5) * 10).toFixed(2)}deg`);
      card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    };
    const onOut = (e) => {
      if (!activeCard) return;
      if (!e.relatedTarget || !activeCard.contains(e.relatedTarget)) {
        activeCard.classList.remove('is-tilting');
        activeCard.style.removeProperty('--rx');
        activeCard.style.removeProperty('--ry');
        activeCard = null;
      }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerout', onOut);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onOut);
    };
  }, []);

  // Live Classic Round Timer synced to server roundDeadline + subtle tick on last 5s
  useEffect(() => {
    const deadline = roomState?.roundDeadline;
    if (!deadline || roomState?.settings?.judgingMode !== 'CLASSIC') {
      setTimerRemaining(null);
      lastTimerTickSecRef.current = null;
      return;
    }
    const tick = () => {
      const rem = Math.max(0, (deadline - Date.now()) / 1000);
      setTimerRemaining(rem);
      const sec = Math.ceil(rem);
      if (sec > 0 && sec <= 5 && lastTimerTickSecRef.current !== sec) {
        lastTimerTickSecRef.current = sec;
        playTimerTick(soundEnabled);
      }
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [roomState?.roundDeadline, roomState?.settings?.judgingMode, soundEnabled]);

  // Generate QR code whenever Invite sheet opens
  useEffect(() => {
    if (!showInviteModal || !roomState?.code) return;
    const url = `${window.location.origin}/?sala=${roomState.code}`;
    generateRoomQrDataUrl(url).then((dataUrl) => {
      if (dataUrl) setQrDataUrl(dataUrl);
    });
  }, [showInviteModal, roomState?.code]);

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
  const [lobbyTab, setLobbyTab] = useState('rules');
  const [playerName, setPlayerName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}');
      return saved.playerName || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState(urlRoomCode);

  const [customType, setCustomType] = useState('white');
  const [customText, setCustomText] = useState('');
  const [customPick, setCustomPick] = useState(1);
  const fileInputRef = useRef(null);
  const submissionsStripRef = useRef(null);

  const [selectedIds, setSelectedIds] = useState([]);
  const [blankTexts, setBlankTexts] = useState({});
  const [gambleMode, setGambleMode] = useState(false);
  const [rebootMode, setRebootMode] = useState(false);
  const [rankingIds, setRankingIds] = useState([]);
  const [localFocusedSubId, setLocalFocusedSubId] = useState(null);

  const lastLogIdRef = useRef(null);
  const lastPhaseRef = useRef(null);
  const lastRevealedCountRef = useRef(0);
  const introShownForModeRef = useRef({});
  const czarAnnouncedRoundRef = useRef(0);
  const pendingSettingsCountRef = useRef(0);
  const optimisticSettingsRef = useRef({});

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

    s.on('disconnect', () => {
      setConnected(false);
      pendingSettingsCountRef.current = 0;
      optimisticSettingsRef.current = {};
    });
    s.on('room_state', (incoming) => {
      if (pendingSettingsCountRef.current > 0 && incoming?.settings) {
        setRoomState({
          ...incoming,
          settings: { ...incoming.settings, ...optimisticSettingsRef.current },
        });
      } else {
        setRoomState(incoming);
      }
    });
    s.on('kicked', ({ message }) => {
      localStorage.removeItem(SESSION_KEY);
      setRoomState(null);
      setMyPlayerId(null);
      setShowAdmin(false);
      setErrorMsg(message || 'Você foi removido da sala.');
    });

    return () => s.disconnect();
  }, [urlRoomCode]);

  useEffect(() => {
    setSelectedIds([]);
    setGambleMode(false);
    setRebootMode(false);
    setRankingIds([]);
    setLocalFocusedSubId(null);
    setIsTossing(false);
    setDraggingCardId(null);
    setIsDragOverPot(false);
    setEditingBlankId(null);
  }, [roomState?.round, roomState?.phase]);

  const ignoreScrollSyncUntilRef = useRef(0);

  useEffect(() => {
    const fid = roomState?.focusedSubmissionId;
    setLocalFocusedSubId(null);
    if (!fid || roomState?.phase !== 'JUDGING') return;
    ignoreScrollSyncUntilRef.current = Date.now() + 600;
    const timer = setTimeout(() => {
      const strip = submissionsStripRef.current;
      const target = strip?.querySelector(`[data-sub-id="${fid}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }, 45);
    return () => clearTimeout(timer);
  }, [roomState?.focusedSubmissionId, roomState?.phase]);

  // Auto-open "?" guide on Round 1 of a mode
  useEffect(() => {
    if (!roomState || roomState.phase === 'LOBBY') return;
    const m = roomState.settings.judgingMode;
    const key = `${roomState.code}_${m}`;
    if (roomState.round === 1 && roomState.phase === 'CHOOSING' && !introShownForModeRef.current[key]) {
      introShownForModeRef.current[key] = true;
      setIsFirstRoundIntro(true);
      setShowModeHelper(true);
    }
  }, [roomState?.code, roomState?.round, roomState?.phase, roomState?.settings?.judgingMode]);

  // Cinematic Czar Turn Banner
  const isCzar = roomState?.players?.find((p) => p.id === myPlayerId)?.isCzar || false;
  useEffect(() => {
    if (!roomState || roomState.phase !== 'CHOOSING') return;
    if (isCzar && roomState.round > 0 && czarAnnouncedRoundRef.current !== roomState.round) {
      czarAnnouncedRoundRef.current = roomState.round;
      setCzarBannerRound(roomState.round);
      const t = setTimeout(() => setCzarBannerRound(0), 2150);
      return () => clearTimeout(t);
    }
  }, [roomState?.round, roomState?.phase, isCzar]);

  // Mobile Center-Distance Scroll Sync on Judging Carousel (guarantees center card is ALWAYS active on swipe!)
  useEffect(() => {
    if (!isMobileViewport || roomState?.phase !== 'JUDGING') return;
    const strip = submissionsStripRef.current;
    if (!strip) return;

    let rafId = null;
    const syncCenterCard = () => {
      rafId = null;
      if (Date.now() < ignoreScrollSyncUntilRef.current) return;
      const stripRect = strip.getBoundingClientRect();
      const centerX = stripRect.left + stripRect.width / 2;
      let closestId = null;
      let minDist = Infinity;

      const nodes = strip.querySelectorAll('[data-sub-id]');
      for (const node of nodes) {
        if (node.getAttribute('data-revealed') !== 'true') continue;
        const r = node.getBoundingClientRect();
        const cardCenterX = r.left + r.width / 2;
        const dist = Math.abs(cardCenterX - centerX);
        if (dist < minDist) {
          minDist = dist;
          closestId = node.getAttribute('data-sub-id');
        }
      }
      if (closestId) {
        setLocalFocusedSubId((prev) => (prev === closestId ? prev : closestId));
      }
    };

    const onScroll = () => {
      if (Date.now() < ignoreScrollSyncUntilRef.current) return;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(syncCenterCard);
    };

    strip.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      strip.removeEventListener('scroll', onScroll);
    };
  }, [isMobileViewport, roomState?.phase]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Toast notifications for activity log (never cancelled by subsequent room_state updates)
  useEffect(() => {
    if (!roomState) return;
    const latestLog = roomState.activityLog?.[0];
    if (latestLog && latestLog.id !== lastLogIdRef.current) {
      if (lastLogIdRef.current !== null && roomState.phase !== 'LOBBY') {
        setToastText(latestLog.text);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => {
          setToastText('');
          toastTimerRef.current = null;
        }, 3400);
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
      haptic([12, 35, 18]);
    }

    lastPhaseRef.current = roomState.phase;
    lastRevealedCountRef.current = revealedCount;
  }, [roomState?.phase, roomState?.submissions, roomState?.gregoSwapped, soundEnabled]);

  const saveSession = (code, playerId, playerToken, name) => {
    setMyPlayerId(playerId);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerId, playerToken, playerName: name }));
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
    setShowInviteModal(false);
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
    if (!roomState?.code) return;
    const url = `${window.location.origin}/?sala=${roomState.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleNativeShare = async () => {
    if (!roomState?.code) return;
    const url = `${window.location.origin}/?sala=${roomState.code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Cartas Contra a Humanidade Online',
          text: `Entra na minha sala (${roomState.code}) de Cartas Contra a Humanidade!`,
          url,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    copyInviteLink();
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

  const updateSettingsOptimistic = (patch) => {
    if (!isHost || !socket) return;
    haptic(6);
    optimisticSettingsRef.current = { ...optimisticSettingsRef.current, ...patch };
    pendingSettingsCountRef.current += 1;
    setRoomState((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev
    );
    socket.emit('update_settings', patch, (res) => {
      pendingSettingsCountRef.current = Math.max(0, pendingSettingsCountRef.current - 1);
      if (pendingSettingsCountRef.current === 0) {
        optimisticSettingsRef.current = {};
      }
      if (res && !res.ok && res.error) {
        setErrorMsg(res.error);
      }
    });
  };

  const mode = roomState?.settings?.judgingMode || 'CLASSIC';
  const requiredPick =
    mode === 'FRANKENSTEIN' || mode === 'PRESENTE_DE_GREGO' || mode === 'MENTE_SUJA'
      ? 1
      : roomState?.currentBlackCard?.pick || 1;
  const totalNeeded = gambleMode ? requiredPick * 2 : requiredPick;
  const isTarget = roomState?.players?.find((p) => p.id === myPlayerId)?.isTarget || false;
  const isHost = roomState?.hostId === myPlayerId;
  const mePlayer = roomState?.players?.find((p) => p.id === myPlayerId);
  const myScore = mePlayer?.score || 0;

  const canChooseNow =
    roomState?.phase === 'CHOOSING' &&
    !roomState?.mySubmitted &&
    (mode === 'MENTE_SUJA' ? isTarget : !isCzar);

  const selectCardForPlay = (cardId, forceAdd = false) => {
    if (!forceAdd && Date.now() < suppressNextClickRef.current) return;
    const card = roomState?.myHand?.find((c) => c.id === cardId);
    haptic(8);
    playCardTap(soundEnabled);
    if (rebootMode) {
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
      );
      return;
    }
    if (!canChooseNow) return;

    if (isMobileViewport && card?.isBlank && !blankTexts[cardId]?.trim()) {
      setEditingBlankId(cardId);
      setSelectedIds((prev) =>
        prev.includes(cardId)
          ? prev
          : totalNeeded === 1
          ? [cardId]
          : prev.length < totalNeeded
          ? [...prev, cardId]
          : prev
      );
      return;
    }

    setSelectedIds((prev) => {
      if (prev.includes(cardId)) return forceAdd ? prev : prev.filter((id) => id !== cardId);
      if (prev.length >= totalNeeded) return totalNeeded === 1 ? [cardId] : prev;
      return [...prev, cardId];
    });
  };

  // Silent Desktop Keyboard Shortcuts (1-0 hand cards, Enter confirm/next, Space reveal, Arrows Spotlight, Esc close)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (editingBlankId) setEditingBlankId(null);
        else if (showInviteModal) setShowInviteModal(false);
        else if (showAdmin) setShowAdmin(false);
        else if (showLogModal) setShowLogModal(false);
        else if (showMobileMenu) setShowMobileMenu(false);
        else if (showModeHelper) {
          setShowModeHelper(false);
          setIsFirstRoundIntro(false);
        } else if (showRules) setShowRules(false);
        return;
      }

      if (e.target.closest?.('input, textarea, select')) return;
      if (!roomState || roomState.phase === 'LOBBY') return;
      if (showAdmin || showRules || showModeHelper || showInviteModal || showLogModal || editingBlankId) return;

      // 1..9 and 0 select hand cards during CHOOSING
      if (roomState.phase === 'CHOOSING' && canChooseNow && /^[0-9]$/.test(e.key)) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const card = roomState.myHand?.[idx];
        if (card) {
          e.preventDefault();
          selectCardForPlay(card.id);
        }
        return;
      }

      // Enter confirms play or advances round
      if (e.key === 'Enter') {
        if (roomState.phase === 'CHOOSING' && canChooseNow && !rebootMode && selectedIds.length === totalNeeded && !isTossing) {
          e.preventDefault();
          handleSubmitCards();
        } else if (
          roomState.phase === 'ROUND_END' &&
          (isCzar || isHost || TWO_P_MODES.includes(mode))
        ) {
          e.preventDefault();
          socket?.emit('next_round', {});
        }
        return;
      }

      // Space reveals next card when Czar during JUDGING
      if (e.key === ' ' && roomState.phase === 'JUDGING' && isCzar) {
        const hasUnrevealed = roomState.submissions?.some((s) => !s.revealed);
        if (hasUnrevealed) {
          e.preventDefault();
          socket?.emit('reveal_next', {});
        }
        return;
      }

      // ArrowLeft / ArrowRight cycle revealed submissions in Spotlight during JUDGING
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && roomState.phase === 'JUDGING') {
        const revealed = (roomState.submissions || []).filter((s) => s.revealed);
        if (revealed.length > 1) {
          e.preventDefault();
          const curId = localFocusedSubId || roomState.focusedSubmissionId;
          const curIdx = revealed.findIndex((s) => s.id === curId);
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const nextIdx = curIdx === -1 ? 0 : (curIdx + dir + revealed.length) % revealed.length;
          const targetId = revealed[nextIdx].id;
          if (isCzar) {
            setLocalFocusedSubId(null);
            socket?.emit('focus_submission', { submissionId: targetId });
          } else {
            setLocalFocusedSubId(targetId);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleDropOnPot = (e) => {
    e.preventDefault();
    setIsDragOverPot(false);
    const cardId = e.dataTransfer?.getData('text/plain') || draggingCardId;
    setDraggingCardId(null);
    if (!cardId || !canChooseNow || rebootMode) return;
    selectCardForPlay(cardId, true);
    playCardFlip(soundEnabled);
  };

  const handleSubmitCards = () => {
    if (isTossing) return;
    setErrorMsg('');
    haptic(15);
    setIsTossing(true);

    const toPayload = (ids) =>
      ids.map((cardId) => ({ cardId, customText: blankTexts[cardId] || '' }));
    const selections = toPayload(selectedIds.slice(0, requiredPick));
    const bonusSelections = gambleMode ? toPayload(selectedIds.slice(requiredPick)) : null;

    setTimeout(() => {
      socket.emit('submit_cards', { selections, bonusSelections }, (res) => {
        if (!res?.ok) {
          setIsTossing(false);
          setErrorMsg(res?.error || 'Erro ao enviar cartas.');
        } else {
          playCardSend(soundEnabled);
        }
      });
    }, 220);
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
    e?.stopPropagation?.();
    setErrorMsg('');
    haptic(12);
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

  // =========================================================================
  // 1. HOME SCREEN
  // =========================================================================
  if (!roomState) {
    return (
      <main className="home-shell anim-view">
        <header className="home-topbar">
          <div className="home-topbar__brand">
            <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={20} />
            <span className="home-topbar__title">Cartas Contra a Humanidade</span>
          </div>
          <div className="home-topbar__actions">
            <span className="pill-tag home-topbar__status">
              <span className="home-status-full">{connected ? '● Online' : '○ Conectando...'}</span>
              <span className="home-status-compact">{connected ? '● Online' : '○ ...'}</span>
            </span>
            <button type="button" className="btn btn-subtle btn-sm" onClick={() => setShowRules(true)}>
              <Icon name="book" /> Regras
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              title="Tema Claro/Escuro"
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </header>

        <div className="home-main">
          <section>
            <div className="hero-fan" aria-hidden="true">
              <div className="hero-fan__black">
                <BlackCard card={HERO_SAMPLE_BLACK} sizeClass="cah-card--size-hero" />
              </div>
              <div className="hero-fan__white">
                <WhiteCard card={HERO_SAMPLE_WHITE} sizeClass="cah-card--size-hero" />
              </div>
            </div>
            <div className="home-eyebrow">
              <span className="pill-tag pill-tag--solid" style={{ whiteSpace: 'nowrap' }}>Edição Online PT-BR</span>
              <span className="tabular">670 cartas · 2 a 12 jogadores</span>
            </div>
            <h1 className="home-title">Um jogo de festa para pessoas horríveis.</h1>
            <p className="home-subtitle">
              7 modos de jogo — incluindo 3 exclusivos para 2 jogadores — timer configurável, baralho customizável e
              mesa em tempo real no celular ou computador.
            </p>
          </section>

          <section className="home-card-panel">
            <div
              className="segmented"
              style={{ '--seg-idx': homeTab === 'join' ? 1 : 0, marginBottom: 18 }}
              role="tablist"
            >
              <button
                type="button"
                className={`segmented__btn ${homeTab === 'create' ? 'is-active' : ''}`}
                onClick={() => {
                  setHomeTab('create');
                  setErrorMsg('');
                }}
              >
                Criar Sala
              </button>
              <button
                type="button"
                className={`segmented__btn ${homeTab === 'join' ? 'is-active' : ''}`}
                onClick={() => {
                  setHomeTab('join');
                  setErrorMsg('');
                }}
              >
                Entrar em Sala
              </button>
            </div>

            {errorMsg && (
              <div className="error-banner" style={{ marginBottom: 12 }}>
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
                <button className="btn btn-primary" type="submit" disabled={!connected} style={{ width: '100%' }}>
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
                <button className="btn btn-primary" type="submit" disabled={!connected} style={{ width: '100%' }}>
                  Entrar na Partida
                </button>
              </form>
            )}

            <div className="home-meta-note">
              Convide amigos via QR Code, WhatsApp ou código da sala — funciona direto no navegador sem instalar nada.
            </div>
          </section>
        </div>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </main>
    );
  }

  const modeInfo = MODE_GUIDE[mode] || MODE_GUIDE.CLASSIC;

  // =========================================================================
  // SHARED FROSTED TOPBAR, QR INVITE SHEET & MOBILE MENU
  // =========================================================================
  const topbar = (
    <header className="topbar">
      <div className="topbar__left">
        <CahLogoIcon variant={theme === 'dark' ? 'black' : 'white'} size={19} />
        <span className="topbar__brand">CAH</span>
        <button
          type="button"
          className="room-chip tabular"
          onClick={() => setShowInviteModal(true)}
          title="Convidar amigos (QR Code e link)"
        >
          {roomState.code}
        </button>
        {roomState.phase !== 'LOBBY' && <span className="pill-tag tabular">R{roomState.round}</span>}
        <button
          type="button"
          className="mode-pill"
          onClick={() => {
            setIsFirstRoundIntro(false);
            setShowModeHelper(true);
          }}
          title="Como jogar este modo"
        >
          <span className="mode-pill__text">{modeInfo.name}</span>
          <span className="mode-pill__q">?</span>
        </button>
      </div>

      <div className="topbar__right">
        {isHost && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAdmin(true)}
            aria-label="Administração da sala"
          >
            <Icon name="sliders" /> <span className="topbar__admin-label">Admin</span>
          </button>
        )}

        <div className="topbar__desktop">
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() => setShowInviteModal(true)}
            title="Convidar com QR Code ou link"
          >
            <Icon name="qr" small /> Convidar
          </button>
          {roomState.phase !== 'LOBBY' && (
            <button
              type="button"
              className="btn-icon"
              onClick={() => setShowLogModal(true)}
              aria-label="Mural"
              title="Mural da Sala"
            >
              <Icon name="clock" />
            </button>
          )}
          <button
            type="button"
            className="btn-icon"
            onClick={toggleSound}
            aria-label="Som"
            title={soundEnabled ? 'Silenciar sons' : 'Ativar sons'}
          >
            <Icon name={soundEnabled ? 'volumeOn' : 'volumeOff'} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={toggleTheme}
            aria-label="Tema"
            title="Tema Claro/Escuro"
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button type="button" className="btn btn-subtle btn-sm" onClick={leaveRoom}>
            <Icon name="logout" /> Sair
          </button>
        </div>

        <button
          type="button"
          className="btn-icon topbar__mobile-trigger"
          onClick={() => setShowMobileMenu(true)}
          aria-label="Menu"
        >
          <Icon name="menu" />
        </button>
      </div>
    </header>
  );

  const reconnectPill = !connected ? (
    <div className="reconnect-pill" role="status">
      <span className="reconnect-dot" />
      <span>Reconectando à sala...</span>
    </div>
  ) : reconnectedFlash ? (
    <div className="reconnect-pill is-ok" role="status">
      <Icon name="check" small />
      <span>Reconectado!</span>
    </div>
  ) : null;

  const inviteModal = showInviteModal && (
    <BottomSheet onClose={() => setShowInviteModal(false)}>
      <div className="sheet__head">
        <div>
          <span className="pill-tag pill-tag--solid">Convidar Amigos</span>
          <h2 className="sheet__title" style={{ marginTop: 4 }}>
            Entrar na Sala {roomState.code}
          </h2>
        </div>
        <button type="button" className="btn-icon" onClick={() => setShowInviteModal(false)} aria-label="Fechar">
          <Icon name="close" />
        </button>
      </div>

      <div className="form-stack">
        <div className="qr-box">
          {qrDataUrl && <img src={qrDataUrl} alt={`QR Code da sala ${roomState.code}`} />}
          <span className="qr-box__code tabular">{roomState.code}</span>
          <span style={{ fontSize: '0.76rem', color: '#56565e', textAlign: 'center' }}>
            Aponte a câmera do celular para entrar direto na sala
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleNativeShare}>
            <Icon name="share" /> Compartilhar
          </button>
          <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={copyInviteLink}>
            <Icon name="link" /> {copiedLink ? 'Copiado!' : 'Copiar Link'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );

  const mobileMenuModal = showMobileMenu && (
    <BottomSheet onClose={() => setShowMobileMenu(false)}>
      <div className="sheet__head">
        <div>
          <span className="pill-tag pill-tag--solid tabular">Sala {roomState.code}</span>
          <h2 className="sheet__title" style={{ marginTop: 4 }}>
            Menu
          </h2>
        </div>
        <button type="button" className="btn-icon" onClick={() => setShowMobileMenu(false)} aria-label="Fechar">
          <Icon name="close" />
        </button>
      </div>

      <div className="form-stack">
        <button
          type="button"
          className="btn btn-secondary"
          style={{ justifyContent: 'flex-start' }}
          onClick={() => {
            setShowMobileMenu(false);
            setShowInviteModal(true);
          }}
        >
          <Icon name="qr" /> Convidar (QR Code / Link)
        </button>
        {roomState.phase !== 'LOBBY' && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setShowMobileMenu(false);
              setShowLogModal(true);
            }}
          >
            <Icon name="clock" /> Mural da Sala
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          style={{ justifyContent: 'flex-start' }}
          onClick={toggleSound}
        >
          <Icon name={soundEnabled ? 'volumeOn' : 'volumeOff'} />{' '}
          {soundEnabled ? 'Sons: Ligados' : 'Sons: Silenciados'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ justifyContent: 'flex-start' }}
          onClick={toggleTheme}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />{' '}
          {theme === 'dark' ? 'Mudar para Claro' : 'Mudar para Escuro'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ justifyContent: 'flex-start' }}
          onClick={() => {
            setShowMobileMenu(false);
            setShowRules(true);
          }}
        >
          <Icon name="book" /> Regras Completas
        </button>
        <button
          type="button"
          className="btn btn-subtle"
          style={{ justifyContent: 'flex-start', color: 'var(--destructive)' }}
          onClick={() => {
            setShowMobileMenu(false);
            leaveRoom();
          }}
        >
          <Icon name="logout" /> Sair da Sala
        </button>
      </div>
    </BottomSheet>
  );

  // =========================================================================
  // 2. LOBBY SCREEN
  // =========================================================================
  if (roomState.phase === 'LOBBY') {
    const connectedCount = roomState.players.filter((p) => p.connected).length;
    const minPlayers = TWO_P_MODES.includes(mode) ? 2 : 3;
    const isStrict2P = mode === 'FRANKENSTEIN' || mode === 'PRESENTE_DE_GREGO';
    const tooManyFor2P = isStrict2P && connectedCount > 2;
    const currentTimer = Number(roomState.settings?.roundTimer || 0);

    return (
      <div className="app-shell">
        {topbar}
        {reconnectPill}
        <main className="lobby-shell anim-view">
          <section className="panel">
            <div className="panel__head">
              <h2 className="panel__title">
                Jogadores (<span className="tabular">{connectedCount}/12</span>)
              </h2>
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={() => setShowInviteModal(true)}
              >
                <Icon name="qr" small /> Convidar
              </button>
            </div>

            <div className="panel__body">
              <div className="list-group">
                {roomState.players.map((p) => (
                  <div key={p.id} className={`list-row ${p.id === myPlayerId ? 'list-row--me' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="avatar-dot">{p.name[0]?.toUpperCase()}</span>
                      <span>
                        {p.name}{' '}
                        {!p.connected && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--ink-tertiary)' }}>(offline)</span>
                        )}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      {p.isHost && <span className="pill-tag pill-tag--solid">Anfitrião</span>}
                      {p.id === myPlayerId && !p.isHost && <span className="pill-tag">Você</span>}
                      {isHost && p.id !== myPlayerId && (
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 28, height: 28, minHeight: 28, color: 'var(--destructive)' }}
                          onClick={() => socket.emit('kick_player', { targetPlayerId: p.id })}
                          title="Expulsar jogador"
                        >
                          <Icon name="close" small />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 16 }}>
                <label className="field-label">Meta de Pontos para Vencer</label>
                <div className="score-target-row">
                  {SCORE_TARGETS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!isHost}
                      className={`score-target-btn tabular ${roomState.settings.targetScore === opt.value ? 'is-selected' : ''}`}
                      onClick={() => updateSettingsOptimistic({ targetScore: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'CLASSIC' && (
                <div style={{ marginTop: 16 }}>
                  <label className="field-label">Timer da Rodada (Clássico · alterável no Admin)</label>
                  <div className="score-target-row timer-target-row">
                    {ROUND_TIMER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!isHost}
                        className={`score-target-btn tabular ${currentTimer === opt.value ? 'is-selected' : ''}`}
                        onClick={() => updateSettingsOptimistic({ roundTimer: opt.value })}
                      >
                        {opt.value === 0 && isMobileViewport ? '∞' : opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="error-banner" style={{ marginTop: 10 }}>
                {errorMsg}
              </div>
            )}

            <div className="lobby-desktop-cta" style={{ marginTop: 14, flexShrink: 0 }}>
              {isHost ? (
                <button
                  type="button"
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
                    background: 'var(--surface-grouped)',
                    borderRadius: 12,
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Aguardando o anfitrião iniciar...
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div
              className="segmented"
              style={{ '--seg-idx': lobbyTab === 'custom' ? 1 : 0, marginBottom: 14, flexShrink: 0 }}
            >
              <button
                type="button"
                className={`segmented__btn ${lobbyTab === 'rules' ? 'is-active' : ''}`}
                onClick={() => setLobbyTab('rules')}
              >
                Modos & Regras
              </button>
              <button
                type="button"
                className={`segmented__btn ${lobbyTab === 'custom' ? 'is-active' : ''}`}
                onClick={() => setLobbyTab('custom')}
              >
                Customizadas (<span className="tabular">{roomState.customWhiteCount + roomState.customBlackCount}</span>)
              </button>
            </div>

            <div className="panel__body">
              {lobbyTab === 'rules' ? (
                <div className="form-stack anim-view">
                  <div>
                    <span className="field-label">Escolha o Modo de Jogo</span>
                    <div className="mode-cards-grid">
                      {Object.entries(MODE_GUIDE).map(([key, m]) => {
                        const sel = mode === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={!isHost}
                            className={`mode-card ${sel ? 'is-selected' : ''}`}
                            onClick={() => updateSettingsOptimistic({ judgingMode: key })}
                          >
                            <div className="mode-card__top">
                              <span className="mode-card__name">
                                <Icon name={m.icon} small /> {m.name}
                              </span>
                              <span className="mode-card__badge">{m.badge}</span>
                            </div>
                            <div className="mode-card__desc">{m.shortDesc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="field-label">Cartas & Regras da Casa</span>
                    <div className="list-group">
                      <div
                        className="rule-row"
                        style={isHost ? { cursor: 'pointer' } : undefined}
                        onClick={() =>
                          isHost &&
                          updateSettingsOptimistic({
                            includeBlankCards: !roomState.settings.includeBlankCards,
                          })
                        }
                      >
                        <div>
                          <div className="rule-row__title">Cartas em Branco editáveis</div>
                          <div className="rule-row__desc">Inclui 3 cartas brancas livres para escrever na hora.</div>
                        </div>
                        <button
                          type="button"
                          className="switch"
                          role="switch"
                          disabled={!isHost}
                          aria-checked={!!roomState.settings.includeBlankCards}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateSettingsOptimistic({
                              includeBlankCards: !roomState.settings.includeBlankCards,
                            });
                          }}
                        />
                      </div>

                      {HOUSE_RULES_META.map((rule) => (
                        <div
                          key={rule.key}
                          className="rule-row"
                          style={isHost ? { cursor: 'pointer' } : undefined}
                          onClick={() =>
                            isHost &&
                            updateSettingsOptimistic({ [rule.key]: !roomState.settings[rule.key] })
                          }
                        >
                          <div>
                            <div className="rule-row__title">{rule.label}</div>
                            <div className="rule-row__desc">{rule.desc}</div>
                          </div>
                          <button
                            type="button"
                            className="switch"
                            role="switch"
                            disabled={!isHost}
                            aria-checked={!!roomState.settings[rule.key]}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateSettingsOptimistic({ [rule.key]: !roomState.settings[rule.key] });
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="form-stack anim-view">
                  <div className="segmented" style={{ '--seg-idx': customType === 'black' ? 1 : 0 }}>
                    <button
                      type="button"
                      className={`segmented__btn ${customType === 'white' ? 'is-active' : ''}`}
                      onClick={() => setCustomType('white')}
                    >
                      Branca (+{roomState.customWhiteCount})
                    </button>
                    <button
                      type="button"
                      className={`segmented__btn ${customType === 'black' ? 'is-active' : ''}`}
                      onClick={() => setCustomType('black')}
                    >
                      Preta (+{roomState.customBlackCount})
                    </button>
                  </div>

                  <form className="form-stack" onSubmit={handleAddCustomCard}>
                    {isHost && customText.trim() && (
                      <div className="custom-preview-stage anim-view">
                        {customType === 'white' ? (
                          <WhiteCard
                            card={{ id: 'preview_w', text: customText.trim() }}
                            sizeClass="cah-card--size-hand"
                          />
                        ) : (
                          <BlackCard
                            card={{
                              text: customText.trim(),
                              pick: Math.max(
                                1,
                                (customText.match(/______/g) || []).length || customPick
                              ),
                              draw: customPick === 3 ? 2 : 0,
                            }}
                            sizeClass="cah-card--size-hand"
                          />
                        )}
                      </div>
                    )}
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
                        <span style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                          Use <code>______</code> para lacunas
                        </span>
                        <select
                          className="input"
                          style={{ width: 'auto', minHeight: 34, fontSize: '0.8rem' }}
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

                  {isHost && roomState.customDeckExport && (roomState.customWhiteCount + roomState.customBlackCount > 0) && (
                    <div>
                      <span className="field-label">
                        Cartas na Sala ({customType === 'white' ? roomState.customWhiteCount : roomState.customBlackCount})
                      </span>
                      <div className="custom-list-scroll">
                        {(customType === 'white'
                          ? roomState.customDeckExport.white
                          : roomState.customDeckExport.black
                        ).map((item, idx) => {
                          const txt = typeof item === 'string' ? item : item.text;
                          return (
                            <div key={`${customType}_${idx}`} className="list-row" style={{ padding: '6px 10px', fontSize: '0.78rem' }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: 1 }}>
                                {txt}
                              </span>
                              <button
                                type="button"
                                className="btn-icon"
                                style={{ width: 24, height: 24, minHeight: 24, color: 'var(--destructive)' }}
                                onClick={() => socket.emit('remove_custom_card', { type: customType, index: idx })}
                                title="Remover carta"
                                aria-label="Remover carta"
                              >
                                <Icon name="close" small />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div
                    className="rule-row"
                    style={isHost ? { cursor: 'pointer' } : undefined}
                    onClick={() =>
                      isHost &&
                      updateSettingsOptimistic({ smartCustomDeck: !roomState.settings.smartCustomDeck })
                    }
                  >
                    <div>
                      <div className="rule-row__title">Distribuição orgânica</div>
                      <div className="rule-row__desc">Prioriza cartas customizadas no início sem parecer forçado.</div>
                    </div>
                    <button
                      type="button"
                      className="switch"
                      role="switch"
                      disabled={!isHost}
                      aria-checked={!!roomState.settings.smartCustomDeck}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateSettingsOptimistic({ smartCustomDeck: !roomState.settings.smartCustomDeck });
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.76rem',
                      color: 'var(--ink-secondary)',
                      paddingTop: 10,
                      borderTop: '1px solid var(--hairline)',
                    }}
                  >
                    <span>Salvar ou reutilizar baralho:</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-subtle btn-sm"
                        onClick={handleExportCustomDeck}
                        disabled={roomState.customWhiteCount + roomState.customBlackCount === 0}
                      >
                        Exportar .json
                      </button>
                      <button
                        type="button"
                        className="btn btn-subtle btn-sm"
                        onClick={() => fileInputRef.current?.click()}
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

        {/* Mobile Sticky Start Game CTA in Lobby */}
        <div className="lobby-mobile-cta">
          {isHost ? (
            <button
              type="button"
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
            <div className="lobby-mobile-cta__wait">Aguardando o anfitrião iniciar...</div>
          )}
        </div>

        {inviteModal}
        {mobileMenuModal}
        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
        {showModeHelper && (
          <ModeHelperPopover
            mode={mode}
            currentTip="No lobby, escolha o modo e clique em Iniciar Partida."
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
            onUpdateTimer={(val) => updateSettingsOptimistic({ roundTimer: val })}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. GAME TABLE
  // =========================================================================
  const czarPlayer = roomState.players.find((p) => p.id === roomState.czarId);
  const allRevealed = roomState.submissions.every((s) => s.revealed);
  const revealedCount = roomState.submissions.filter((s) => s.revealed).length;
  const elimPlayer = roomState.players.find((p) => p.id === roomState.eliminationTurnPlayerId);
  const maxRankCount = Math.min(3, roomState.submissions.length);
  const targetScore = Number(roomState.settings?.targetScore || 0);
  const roundTimerTotal = Number(roomState.settings?.roundTimer || 0);
  const timerPct =
    timerRemaining !== null && roundTimerTotal > 0
      ? Math.max(0, Math.min(100, (timerRemaining / roundTimerTotal) * 100))
      : null;

  const getStatusMessage = () => {
    if (roomState.phase === 'CHOOSING') {
      if (mode === 'MENTE_SUJA') {
        return isTarget
          ? 'Alvo: escolha 1 carta secreta.'
          : `Aguardando ${czarPlayer?.name || 'o Alvo'} escolher...`;
      }
      if (mode === 'FRANKENSTEIN') {
        if (roomState.mySubmitted) return 'Metade enviada! Aguardando o outro jogador...';
        return `Preencha a ${(roomState.myFrankensteinSlot ?? 0) + 1}ª lacuna em segredo.`;
      }
      if (mode === 'PRESENTE_DE_GREGO') {
        if (roomState.mySubmitted) return 'Sabotagem enviada! Aguardando o oponente...';
        return `Sabote ${roomState.gregoTargetPlayerName} (50% de troca).`;
      }
      if (isCzar) return 'Você é o Juiz. Aguarde as respostas.';
      if (roomState.mySubmitted) return 'Cartas na mesa! Aguardando os outros...';
      if (rebootMode) return 'Selecione cartas para trocar (-1 pt).';
      if (totalNeeded === 1) return 'Escolha sua carta.';
      return `Escolha ${totalNeeded} cartas em ordem (${selectedIds.length}/${totalNeeded})${gambleMode ? ' · Aposta' : ''}.`;
    }

    if (roomState.phase === 'JUDGING') {
      if (mode === 'MENTE_SUJA') {
        return isTarget ? 'Aguardando o Detetive...' : `Detetive: qual carta ${czarPlayer?.name || 'o Alvo'} jogou?`;
      }
      if (mode === 'FRANKENSTEIN') {
        return roomState.myVote ? 'Veredito registrado!' : 'Obra-Prima ou Desastre Total?';
      }
      if (mode === 'PRESENTE_DE_GREGO') {
        const prefix = roomState.gregoSwapped ? 'PLOT TWIST! Pretas trocadas. ' : 'Pretas mantidas! ';
        return roomState.myVote ? `${prefix}Aguardando voto...` : `${prefix}Vote na melhor.`;
      }
      if (mode === 'GOD_IS_DEAD') {
        const totalVoters = roomState.players.filter((p) => p.connected).length;
        return roomState.myVote
          ? `Voto registrado (${roomState.voteCount}/${totalVoters}).`
          : `Vote na melhor (${roomState.voteCount}/${totalVoters}).`;
      }
      if (mode === 'SURVIVAL') {
        return roomState.eliminationTurnPlayerId === myPlayerId
          ? 'Sua vez! Elimine a menos engraçada.'
          : `Vez de ${elimPlayer?.name || 'outro jogador'} eliminar...`;
      }
      if (isCzar) {
        if (!allRevealed) return `Revele as cartas (${revealedCount}/${roomState.submissions.length}).`;
        if (mode === 'SERIOUS_BUSINESS') {
          return `Monte o Top ${maxRankCount} (${rankingIds.length}/${maxRankCount}).`;
        }
        return 'Escolha a carta vencedora.';
      }
      return `${czarPlayer?.name || 'O Juiz'} está escolhendo...`;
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

  const activeFocusedSubId =
    roomState.phase === 'JUDGING' ? localFocusedSubId || roomState.focusedSubmissionId || null : null;

  const activeFocusedSub =
    activeFocusedSubId && roomState.submissions
      ? roomState.submissions.find((s) => s.id === activeFocusedSubId && s.revealed)
      : null;

  const handleFocusSubmission = (subId) => {
    if (isMobileViewport) {
      const node = submissionsStripRef.current?.querySelector(`[data-sub-id="${subId}"]`);
      node?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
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

  const potRespondents =
    mode === 'MENTE_SUJA'
      ? roomState.players.filter((p) => p.isTarget)
      : roomState.players.filter((p) => p.connected && !p.isCzar);
  const potReadyCount = potRespondents.filter((p) => p.hasSubmitted).length;

  const totalHand = roomState.myHand?.length || 0;
  const handMid = (totalHand - 1) / 2;
  const hasSpotlight = Boolean(activeFocusedSubId && revealedCount > 0);
  const lastSelId = selectedIds[selectedIds.length - 1];
  const peekCard = lastSelId ? roomState.myHand?.find((c) => c.id === lastSelId) : null;

  const hasBottomBarActions =
    (roomState.phase === 'JUDGING' && isCzar && (!allRevealed || mode === 'SERIOUS_BUSINESS')) ||
    canAdvanceRound;

  return (
    <div className="app-shell">
      {topbar}
      {reconnectPill}
      {toastText && <div className="toast">{toastText}</div>}
      {czarBannerRound > 0 && (
        <div key={czarBannerRound} className="czar-banner" role="status">
          <Icon name="crown" small /> Sua vez de ser o Juiz!
        </div>
      )}

      <main className={`game-viewport ${roomState.phase === 'CHOOSING' && canChooseNow && peekCard ? 'has-peek-open' : ''}`}>
        {/* Live Social Presence & No-Scroll Mobile Scoreboard */}
        {(() => {
          const totalScoreItems =
            roomState.players.length +
            (roomState.settings.randoCardrissian ? 1 : 0) +
            (mode === 'FRANKENSTEIN' ? 1 : 0);

          if (isMobileViewport && totalScoreItems > 3) {
            const ranked = [...roomState.players].sort((a, b) => b.score - a.score);
            const leader = ranked[0];
            const myRankIdx = ranked.findIndex((p) => p.id === myPlayerId);
            const me = myRankIdx >= 0 ? ranked[myRankIdx] : null;
            const rolePlayer = roomState.players.find((p) => p.isCzar || p.isTarget);
            const readyCount = roomState.players.filter((p) => !p.isCzar && !p.isTarget && p.hasSubmitted).length;
            const totalResp = roomState.players.filter((p) => !p.isCzar && !p.isTarget && p.connected).length;

            return (
              <button
                type="button"
                className="score-summary-bar tabular"
                onClick={() => setShowScoreboard(true)}
                aria-label="Abrir placar completo"
              >
                <span className="score-summary-bar__items">
                  {me && (
                    <span className="score-summary-chip is-me">
                      #{myRankIdx + 1} Você · <strong>{me.score}</strong>
                    </span>
                  )}
                  {leader && leader.id !== myPlayerId && (
                    <span className="score-summary-chip">
                      1º {leader.name} · <strong>{leader.score}</strong>
                    </span>
                  )}
                  {rolePlayer && (
                    <span className="score-summary-chip is-role">
                      <Icon name="crown" small /> {rolePlayer.id === myPlayerId ? 'Você' : rolePlayer.name}
                    </span>
                  )}
                  {roomState.phase === 'CHOOSING' && totalResp > 0 && (
                    <span className="score-summary-chip">
                      {readyCount}/{totalResp} ✓
                    </span>
                  )}
                </span>
                <span className="score-summary-bar__cta">
                  Placar ({roomState.players.length}) ▾
                </span>
              </button>
            );
          }

          return (
            <div
              className={`score-strip ${isMobileViewport ? 'score-strip--fit' : ''}`}
              onClick={isMobileViewport ? () => setShowScoreboard(true) : undefined}
              role={isMobileViewport ? 'button' : undefined}
              tabIndex={isMobileViewport ? 0 : undefined}
              title={isMobileViewport ? 'Toque para ver o placar detalhado' : undefined}
            >
              {roomState.players.map((p) => {
                const isRole = p.isCzar || p.isTarget;
                const isWinnerNow = roomState.phase === 'ROUND_END' && roomState.lastWinner?.playerId === p.id;
                const isMatchPoint = targetScore > 0 && p.score === targetScore - 1;
                return (
                  <div
                    key={p.id}
                    className={`presence-pill tabular ${isRole ? 'is-czar' : ''} ${
                      isWinnerNow ? 'is-celebrating' : ''
                    } ${isMatchPoint ? 'is-match-point' : ''}`}
                    style={!p.connected ? { opacity: 0.45 } : undefined}
                  >
                    <span className="presence-avatar">{p.name[0]?.toUpperCase()}</span>
                    <span className="presence-name">{p.name}</span>
                    <span className="presence-score">· {p.score}</span>
                    {isMatchPoint && (
                      <span className="mp-badge" title="Match Point — a 1 ponto de vencer!">
                        MP
                      </span>
                    )}
                    <span className="presence-status">
                      {isRole ? (
                        <span title={p.isTarget ? 'Alvo' : 'Juiz'}>
                          <Icon name="crown" small />
                        </span>
                      ) : roomState.phase === 'CHOOSING' && p.connected ? (
                        p.hasSubmitted ? (
                          <span className="presence-check" title="Pronto">
                            <Icon name="check" small />
                          </span>
                        ) : (
                          <span className="think-dots" title="Escolhendo">
                            <i />
                            <i />
                            <i />
                          </span>
                        )
                      ) : null}
                    </span>
                  </div>
                );
              })}

              {roomState.settings.randoCardrissian && (
                <div className="presence-pill tabular">
                  <span className="presence-avatar">R</span>
                  <span className="presence-name">Rando</span>
                  <span className="presence-score">· {roomState.randoScore}</span>
                </div>
              )}

              {mode === 'FRANKENSTEIN' && (
                <div className="presence-pill is-czar tabular">
                  <span className="presence-name">{isMobileViewport ? 'Coop' : 'Obras-Primas'}</span>
                  <span className="presence-score">· {roomState.coopScore}</span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Status Bar + Live Classic Timer + 2px Progress Hairline */}
        {roomState.phase !== 'GAME_END' && (
          <div
            className={`status-bar ${
              mode === 'PRESENTE_DE_GREGO' && roomState.phase === 'JUDGING' && roomState.gregoSwapped
                ? 'anim-twist'
                : ''
            }`}
          >
            <div className="status-bar__left">
              {mode === 'CLASSIC' &&
                timerRemaining !== null &&
                (roomState.phase === 'CHOOSING' || roomState.phase === 'JUDGING') && (
                  <span
                    id="live-round-timer"
                    className={`timer-pill tabular ${timerRemaining <= 10 ? 'is-urgent' : ''}`}
                    title="Tempo restante da rodada"
                  >
                    <Icon name="clock" small />
                    <span className="timer-pill__val">{formatTimer(timerRemaining)}</span>
                  </span>
                )}

              {roomState.phase === 'JUDGING' && roomState.submissions.length > 0 && (
                <span className="pill-tag pill-tag--solid tabular">
                  {revealedCount}/{roomState.submissions.length}
                </span>
              )}
              <div className="status-bar__msg">{getStatusMessage()}</div>
            </div>

            <div className="status-bar__actions">
              {roomState.phase === 'JUDGING' && isCzar && !allRevealed && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => socket.emit('reveal_next', {})}
                  >
                    Revelar +1
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => socket.emit('reveal_all', {})}
                  >
                    Todas
                  </button>
                </>
              )}

              {roomState.phase === 'JUDGING' && isCzar && allRevealed && mode === 'SERIOUS_BUSINESS' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={rankingIds.length !== maxRankCount}
                  onClick={() => socket.emit('submit_ranking', { orderedSubmissionIds: rankingIds })}
                >
                  Confirmar Top {maxRankCount}
                </button>
              )}

              {canAdvanceRound && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => socket.emit('next_round', {})}
                >
                  Próxima Rodada →
                </button>
              )}
            </div>

            {mode === 'CLASSIC' &&
              timerPct !== null &&
              (roomState.phase === 'CHOOSING' || roomState.phase === 'JUDGING') && (
                <div className="timer-progress" aria-hidden="true">
                  <div
                    className={`timer-progress__fill ${timerRemaining <= 10 ? 'is-urgent' : ''}`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              )}
          </div>
        )}

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* CENTER STAGE */}
        {roomState.phase === 'GAME_END' ? (
          <GameEndView
            roomState={roomState}
            isHost={isHost}
            onRestart={() => socket.emit('restart_game', {})}
          />
        ) : roomState.phase === 'CHOOSING' ? (
          /* Centered Spatial Centerpiece + PC Drag-and-Drop Table Pot */
          <div className="choosing-centerpiece">
            <div
              ref={blackTargetRef}
              className={`centerpiece-black-wrap ${
                draggingCardId || touchDrag ? 'is-drop-ready' : ''
              } ${isDragOverPot || touchDrag?.overTarget ? 'is-drop-hover' : ''}`}
              onDragOver={(e) => {
                if (!canChooseNow || rebootMode) return;
                e.preventDefault();
                if (!isDragOverPot) setIsDragOverPot(true);
              }}
              onDragLeave={() => setIsDragOverPot(false)}
              onDrop={handleDropOnPot}
            >
              <div className="deck-stack-shadow" />
              <BlackCard
                card={activeBlackCard}
                previewAnswers={blackCardPreview}
                dealAnim
                highlightSlot={mode === 'FRANKENSTEIN' ? roomState.myFrankensteinSlot : null}
                badgeLabel={
                  mode === 'PRESENTE_DE_GREGO'
                    ? `Sabote ${roomState.gregoTargetPlayerName}`
                    : mode === 'FRANKENSTEIN'
                    ? `Sua lacuna: ${(roomState.myFrankensteinSlot ?? 0) + 1}ª`
                    : null
                }
              />
            </div>

            <div
              ref={potTargetRef}
              className={`table-pot ${draggingCardId || touchDrag ? 'is-drag-ready' : ''} ${
                isDragOverPot || touchDrag?.overTarget ? 'is-drag-over' : ''
              }`}
              onDragOver={(e) => {
                if (!canChooseNow || rebootMode) return;
                e.preventDefault();
                if (!isDragOverPot) setIsDragOverPot(true);
              }}
              onDragLeave={() => setIsDragOverPot(false)}
              onDrop={handleDropOnPot}
            >
              <div className="table-pot__slots">
                {potRespondents.slice(0, 6).map((p, idx) => {
                  const rot = ((idx % 3) - 1) * 2.2;
                  const isMeReadyToConfirm = p.id === myPlayerId && selectedIds.length === totalNeeded && !p.hasSubmitted;
                  if (p.hasSubmitted) {
                    return (
                      <FacedownCard
                        key={p.id}
                        sizeClass="pot-card-landed"
                        style={{ '--toss-rot': `${rot}deg`, transform: `rotate(${rot}deg)` }}
                        badge="Pronto"
                      />
                    );
                  }
                  if (isMeReadyToConfirm) {
                    return (
                      <FacedownCard
                        key={p.id}
                        sizeClass="pot-card-landed"
                        style={{ '--toss-rot': `${rot}deg`, transform: `rotate(${rot}deg)`, opacity: 0.92 }}
                        badge="Confirmar"
                      />
                    );
                  }
                  return (
                    <div key={p.id} className="pot-slot">
                      <span
                        className="avatar-dot"
                        style={{ width: 24, height: 24, fontSize: '0.68rem', opacity: 0.7 }}
                      >
                        {p.name[0]?.toUpperCase()}
                      </span>
                      <span>
                        {p.id === myPlayerId
                          ? isDragOverPot
                            ? 'Solte aqui!'
                            : 'Sua vez'
                          : 'Pensando'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="table-pot__caption tabular">
                {mode === 'PRESENTE_DE_GREGO' && roomState.gregoOwnBlackCard
                  ? `Sua Carta Preta: "${roomState.gregoOwnBlackCard.text}"`
                  : isDragOverPot
                  ? 'Solte para posicionar sua carta no pote'
                  : `${potReadyCount} de ${potRespondents.length} prontos na mesa`}
              </div>
            </div>
          </div>
        ) : mode === 'PRESENTE_DE_GREGO' && (roomState.phase === 'JUDGING' || roomState.phase === 'ROUND_END') ? (
          <div className="grego-stage">
            <div
              ref={gregoStripRef}
              className="submissions-strip grego-strip"
              onScroll={(e) => {
                const strip = e.currentTarget;
                const center = strip.scrollLeft + strip.clientWidth / 2;
                let closest = 0;
                let bestDist = Infinity;
                Array.from(strip.children).forEach((child, idx) => {
                  const dist = Math.abs(child.offsetLeft + child.offsetWidth / 2 - center);
                  if (dist < bestDist) {
                    bestDist = dist;
                    closest = idx;
                  }
                });
                setGregoActiveIdx(closest);
              }}
            >
              {roomState.submissions.map((sub) => {
                const isWinner = roomState.lastWinner?.submissionId === sub.id;
                return (
                  <div key={sub.id} className={`sub-bundle anim-flip ${isWinner ? 'is-winner' : ''}`}>
                    <div className="sub-cards-row">
                      <BlackCard
                        card={sub.blackCard}
                        previewAnswers={(sub.cards || []).map((c) => c.text)}
                        badgeLabel={roomState.gregoSwapped ? 'TROCADA!' : 'MANTIDA'}
                      />
                    </div>
                    {roomState.phase === 'JUDGING' && (
                      <button
                        type="button"
                        className={`btn btn-sm ${roomState.myVote === sub.id ? 'btn-primary' : 'btn-secondary'}`}
                        disabled={!!roomState.myVote}
                        onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                      >
                        {roomState.myVote === sub.id ? 'Seu Voto ✓' : 'Mais absurda!'}
                      </button>
                    )}
                    {roomState.phase === 'ROUND_END' && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          width: '100%',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          padding: '2px 4px',
                        }}
                      >
                        <span>{sub.playerName}</span>
                        {isWinner && <span className="pill-tag pill-tag--solid">Vencedora</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {roomState.submissions.length > 1 && (
              <div className="carousel-dots" aria-hidden="true">
                {roomState.submissions.map((sub, idx) => (
                  <button
                    key={sub.id}
                    type="button"
                    className={`carousel-dot ${gregoActiveIdx === idx ? 'is-active' : ''}`}
                    onClick={() => {
                      const el = gregoStripRef.current?.children[idx];
                      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          /* JUDGING / ROUND_END: Desktop Split Stage / Mobile Vertical Stack + Snap Carousel + Dots */
          <div className="table-stage">
            <div className="black-col">
              <BlackCard card={activeBlackCard} previewAnswers={blackCardPreview} />
            </div>

            <section style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              {mode === 'FRANKENSTEIN' ? (
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10, width: '100%' }}>
                  <div className="frankenstein-pair">
                    {roomState.submissions.map((sub, idx) => (
                      <div key={sub.id} className="sub-bundle anim-flip">
                        <div className="sub-cards-row">
                          {sub.cards?.map((c, cIdx) => (
                            <WhiteCard key={`${sub.id}_${cIdx}`} card={c} sizeClass="cah-card--size-table" animateFlip />
                          ))}
                        </div>
                        <span className="focus-caption">
                          {idx + 1}ª Lacuna {sub.playerName ? `· ${sub.playerName}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                  {roomState.phase === 'JUDGING' && (
                    <div className="vote-row">
                      <button
                        type="button"
                        className={`btn ${roomState.myVote === 'GENIAL' ? 'btn-primary' : 'btn-secondary'}`}
                        disabled={!!roomState.myVote}
                        onClick={() => socket.emit('cast_vote', { submissionId: 'GENIAL' })}
                      >
                        {isMobileViewport ? 'Obra-Prima (+1)' : 'Obra-Prima! (+1 pt)'}
                      </button>
                      <button
                        type="button"
                        className={`btn ${roomState.myVote === 'DESASTRE' ? 'btn-primary' : 'btn-subtle'}`}
                        disabled={!!roomState.myVote}
                        onClick={() => socket.emit('cast_vote', { submissionId: 'DESASTRE' })}
                      >
                        {isMobileViewport ? 'Desastre (0)' : 'Desastre (0 pts)'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div
                    ref={submissionsStripRef}
                    className={`submissions-strip ${hasSpotlight ? 'has-spotlight' : ''} ${
                      roomState.submissions.some((s) => (s.cards?.length || 0) > 1) ? 'is-multi-card' : ''
                    }`}
                  >
                    {roomState.submissions.map((sub, idx) => {
                      const isWinner = roomState.lastWinner?.submissionId === sub.id;
                      const isFocused = roomState.phase === 'JUDGING' && activeFocusedSubId === sub.id;
                      const rankIndex = rankingIds.indexOf(sub.id);
                      const isMulti = (sub.cards?.length || 0) > 1;

                      return (
                        <div
                          key={sub.id}
                          data-sub-id={sub.id}
                          data-revealed={String(!!sub.revealed)}
                          className={`sub-bundle ${isMulti ? 'is-multi-card' : ''} ${isWinner ? 'is-winner' : ''} ${isFocused ? 'is-focused' : ''}`}
                          style={sub.eliminated ? { opacity: 0.28 } : undefined}
                        >
                          {sub.revealed ? (
                            <>
                              <div
                                className="sub-cards-row"
                                onClick={() => roomState.phase === 'JUDGING' && handleFocusSubmission(sub.id)}
                                style={{ cursor: roomState.phase === 'JUDGING' ? 'pointer' : 'default' }}
                              >
                                {sub.cards.map((c, cIdx) => (
                                  <WhiteCard
                                    key={`${sub.id}_${cIdx}`}
                                    card={c}
                                    sizeClass="cah-card--size-table"
                                    isWinner={isWinner && cIdx === sub.cards.length - 1}
                                    winnerPoints={roomState.lastWinner?.pointsAwarded || 1}
                                    animateFlip
                                  />
                                ))}
                              </div>

                              {isFocused && (
                                <div className="focus-caption">
                                  <Icon name="eye" small /> Em leitura
                                </div>
                              )}

                              {roomState.phase === 'JUDGING' && isCzar && mode === 'CLASSIC' && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => socket.emit('pick_winner', { submissionId: sub.id })}
                                >
                                  Escolher Vencedora
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && isCzar && mode === 'SERIOUS_BUSINESS' && (
                                <button
                                  type="button"
                                  className={`btn btn-sm ${rankIndex !== -1 ? 'btn-primary' : 'btn-secondary'}`}
                                  onClick={() => toggleRankSubmission(sub.id)}
                                >
                                  {rankIndex !== -1 ? `${rankIndex + 1}º Lugar` : 'Top 3'}
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && mode === 'MENTE_SUJA' && !isTarget && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => socket.emit('cast_vote', { submissionId: sub.id })}
                                >
                                  Foi esta!
                                </button>
                              )}

                              {roomState.phase === 'JUDGING' && mode === 'GOD_IS_DEAD' && !sub.isMine && (
                                <button
                                  type="button"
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
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => socket.emit('eliminate_submission', { submissionId: sub.id })}
                                  >
                                    Eliminar
                                  </button>
                                )}

                              {roomState.phase === 'ROUND_END' && (
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    width: '100%',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  <span>{sub.playerName}</span>
                                </div>
                              )}
                            </>
                          ) : (
                            <FacedownCard
                              badge={isCzar ? `Revelar #${idx + 1}` : `Carta #${idx + 1}`}
                              onClick={isCzar ? () => socket.emit('reveal_next', {}) : undefined}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {roomState.submissions.length > 1 && (
                    <div className="carousel-dots" aria-hidden="true">
                      {roomState.submissions.map((sub, i) => {
                        const active =
                          (roomState.phase === 'ROUND_END' && roomState.lastWinner?.submissionId === sub.id) ||
                          activeFocusedSubId === sub.id ||
                          (!activeFocusedSubId && roomState.phase === 'JUDGING' && i === 0);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            className={`carousel-dot ${active ? 'is-active' : ''}`}
                            tabIndex={-1}
                            onClick={() => {
                              const node = submissionsStripRef.current?.children[i];
                              node?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                              if (sub.revealed && roomState.phase === 'JUDGING') {
                                handleFocusSubmission(sub.id);
                              }
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* SCREEN-ADAPTIVE 10-CARD FAN HAND + MOBILE QUICK PEEK + PC DRAG-AND-DROP */}
      {roomState.phase === 'CHOOSING' && canChooseNow && (
        <section className="hand-dock">
          {peekCard && (
            <div className="mobile-peek-bar">
              <div className="mobile-peek-bar__text">
                {peekCard.isBlank
                  ? blankTexts[peekCard.id]?.trim() || 'Carta em Branco — toque em Editar'
                  : peekCard.text}
              </div>
              {peekCard.isBlank && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingBlankId(peekCard.id)}
                >
                  Editar
                </button>
              )}
              {roomState.settings.neverHaveIEver && !rebootMode && !peekCard.isBlank && (
                <button
                  type="button"
                  className="btn btn-subtle btn-sm"
                  onClick={(e) => handleNeverHaveIEver(e, peekCard.id)}
                >
                  Não entendi
                </button>
              )}
            </div>
          )}

          <div className="hand-dock__head">
            <span className="hand-dock__title tabular">
              {isMobileViewport ? `Mão (${totalHand})` : `Sua Mão (${totalHand})`}
              {!rebootMode && totalNeeded > 1 && (isMobileViewport ? ` · ${totalNeeded}x` : ` · Escolha ${totalNeeded} em ordem`)}
            </span>

            <div className="hand-dock__actions">
              {roomState.settings.gambling &&
                myScore >= 1 &&
                !rebootMode &&
                !['MENTE_SUJA', 'FRANKENSTEIN', 'PRESENTE_DE_GREGO'].includes(mode) && (
                  <button
                    type="button"
                    className={`btn btn-sm ${gambleMode ? 'btn-primary' : 'btn-subtle'}`}
                    onClick={() => {
                      setGambleMode((g) => !g);
                      setSelectedIds([]);
                    }}
                  >
                    {gambleMode ? (isMobileViewport ? 'Aposta ✓' : 'Apostando 1pt ✓') : isMobileViewport ? 'Apostar' : 'Apostar 1pt'}
                  </button>
                )}

              {roomState.settings.rebootUniverse && myScore >= 1 && (
                <button
                  type="button"
                  className={`btn btn-sm ${rebootMode ? 'btn-primary' : 'btn-subtle'}`}
                  onClick={() => {
                    setRebootMode((r) => !r);
                    setGambleMode(false);
                    setSelectedIds([]);
                  }}
                >
                  {rebootMode ? 'Cancelar' : isMobileViewport ? 'Trocar' : 'Trocar (-1pt)'}
                </button>
              )}

              {selectedIds.length > 0 && (
                <button type="button" className="btn btn-subtle btn-sm" onClick={() => setSelectedIds([])}>
                  Limpar
                </button>
              )}

              {rebootMode ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={selectedIds.length === 0}
                  onClick={handleRebootConfirm}
                >
                  Trocar ({selectedIds.length})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={selectedIds.length !== totalNeeded || isTossing}
                  onClick={handleSubmitCards}
                >
                  Jogar {totalNeeded > 1 ? `${selectedIds.length}/${totalNeeded}` : 'na Mesa'}
                </button>
              )}
            </div>
          </div>

          <div className="hand-carousel-wrap">
            <div
              className="hand-scroll"
              style={{
                '--hand-count': totalHand,
                '--hand-gaps': Math.max(1, totalHand - 1),
              }}
            >
              {roomState.myHand.map((card, idx) => {
                const order = selectedIds.indexOf(card.id) + 1;
                const norm = handMid > 0 ? (idx - handMid) / handMid : 0;
                const fanRot = Number((norm * 2.2).toFixed(2));
                const fanY = Math.round(Math.abs(norm) * Math.abs(norm) * 6);
                const tossingThis = isTossing && order > 0;

                const isTouchDraggingThis = touchDrag?.card?.id === card.id;

                const isPointOverDrop = (cx, cy) => {
                  const pad = 28;
                  for (const el of [blackTargetRef.current, potTargetRef.current]) {
                    if (!el) continue;
                    const r = el.getBoundingClientRect();
                    if (
                      cx >= r.left - pad &&
                      cx <= r.right + pad &&
                      cy >= r.top - pad &&
                      cy <= r.bottom + pad
                    ) {
                      return true;
                    }
                  }
                  return false;
                };

                return (
                  <div
                    key={card.id}
                    className={`hand-slot ${order > 0 ? 'is-selected-slot' : ''} ${
                      tossingThis ? 'is-tossing' : ''
                    } ${isTouchDraggingThis ? 'is-touch-dragging' : ''}`}
                    style={{ '--fan-y': `${fanY}px` }}
                    onTouchStart={(e) => {
                      if (!isMobileViewport || !canChooseNow || rebootMode || card.isBlank || e.touches.length !== 1) return;
                      const t = e.touches[0];
                      touchStartRef.current = {
                        card,
                        startX: t.clientX,
                        startY: t.clientY,
                        active: false,
                      };
                    }}
                    onTouchMove={(e) => {
                      const ts = touchStartRef.current;
                      if (!ts || ts.card.id !== card.id || e.touches.length !== 1) return;
                      const t = e.touches[0];
                      const dx = t.clientX - ts.startX;
                      const dy = t.clientY - ts.startY;
                      if (!ts.active) {
                        if (dy < -12 || Math.hypot(dx, dy) > 18) {
                          ts.active = true;
                          haptic(6);
                        } else {
                          return;
                        }
                      }
                      setTouchDrag({
                        card,
                        x: t.clientX,
                        y: t.clientY,
                        overTarget: isPointOverDrop(t.clientX, t.clientY),
                      });
                    }}
                    onTouchEnd={(e) => {
                      const ts = touchStartRef.current;
                      touchStartRef.current = null;
                      if (!ts || !ts.active) return;
                      suppressNextClickRef.current = Date.now() + 300;
                      const t = e.changedTouches[0];
                      const dropped = t ? isPointOverDrop(t.clientX, t.clientY) : false;
                      setTouchDrag(null);
                      if (dropped) {
                        haptic(14);
                        playCardFlip(soundEnabled);
                        selectCardForPlay(card.id, true);
                      }
                    }}
                    onTouchCancel={() => {
                      touchStartRef.current = null;
                      setTouchDrag(null);
                    }}
                  >
                    <WhiteCard
                      card={card}
                      sizeClass="cah-card--size-hand"
                      interactive
                      draggable={!isMobileViewport && canChooseNow && !rebootMode && !card.isBlank}
                      isDragging={draggingCardId === card.id}
                      onDragStart={(e) => {
                        setDraggingCardId(card.id);
                        e.dataTransfer?.setData('text/plain', card.id);
                        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingCardId(null);
                        setIsDragOverPot(false);
                      }}
                      selectedOrder={order}
                      fanRot={fanRot}
                      stagger={idx}
                      mobileBlankDisplay={isMobileViewport}
                      onClick={() => selectCardForPlay(card.id)}
                      blankValue={blankTexts[card.id] || ''}
                      onBlankChange={(val) => setBlankTexts((prev) => ({ ...prev, [card.id]: val }))}
                    />
                    {roomState.settings.neverHaveIEver && !rebootMode && (
                      <button
                        type="button"
                        className="nhie-btn"
                        onClick={(e) => handleNeverHaveIEver(e, card.id)}
                        title="Eu Nunca: descartar carta que não entendeu"
                      >
                        Não entendi
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {touchDrag && (
            <div
              className="touch-drag-ghost"
              style={{ left: `${touchDrag.x}px`, top: `${touchDrag.y}px` }}
              aria-hidden="true"
            >
              <WhiteCard card={touchDrag.card} sizeClass="cah-card--size-hand" />
            </div>
          )}
        </section>
      )}

      {/* MOBILE THUMB ZONE BOTTOM ACTION BAR (JUDGING / ROUND_END) */}
      {hasBottomBarActions && (
        <div className="mobile-bottom-bar">
          {roomState.phase === 'JUDGING' && isCzar && !allRevealed && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => socket.emit('reveal_next', {})}
              >
                Revelar +1
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => socket.emit('reveal_all', {})}
              >
                Todas
              </button>
            </>
          )}

          {roomState.phase === 'JUDGING' && isCzar && allRevealed && mode === 'SERIOUS_BUSINESS' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={rankingIds.length !== maxRankCount}
              onClick={() => socket.emit('submit_ranking', { orderedSubmissionIds: rankingIds })}
            >
              Confirmar Top {maxRankCount}
            </button>
          )}

          {canAdvanceRound && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => socket.emit('next_round', {})}
            >
              Próxima Rodada →
            </button>
          )}
        </div>
      )}

      {/* MOBILE BLANK CARD BOTTOM SHEET EDITOR */}
      {editingBlankId && (
        <BottomSheet onClose={() => setEditingBlankId(null)}>
          <div className="sheet__head">
            <div>
              <span className="pill-tag pill-tag--solid">Carta em Branco</span>
              <h2 className="sheet__title" style={{ marginTop: 4 }}>
                Escreva sua resposta
              </h2>
            </div>
            <button type="button" className="btn-icon" onClick={() => setEditingBlankId(null)} aria-label="Fechar">
              <Icon name="close" />
            </button>
          </div>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              haptic(12);
              setEditingBlankId(null);
            }}
          >
            <textarea
              className="input"
              rows={3}
              maxLength={120}
              autoFocus
              style={{ padding: '12px 14px', resize: 'none' }}
              placeholder="Digite algo absurdo..."
              value={blankTexts[editingBlankId] || ''}
              onChange={(e) =>
                setBlankTexts((prev) => ({ ...prev, [editingBlankId]: e.target.value }))
              }
            />
            <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>
              Salvar na Carta
            </button>
          </form>
        </BottomSheet>
      )}

      {inviteModal}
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

      {showScoreboard && (
        <BottomSheet onClose={() => setShowScoreboard(false)}>
          <div className="sheet__head">
            <div>
              <h2 className="sheet__title">Placar da Partida</h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: 2 }} className="tabular">
                Rodada {roomState.round} · {targetScore > 0 ? `Meta: ${targetScore} pts` : 'Modo Infinito'}
              </div>
            </div>
            <button type="button" className="btn-icon" onClick={() => setShowScoreboard(false)} aria-label="Fechar">
              <Icon name="close" />
            </button>
          </div>
          <div className="list-group">
            {[...roomState.players]
              .sort((a, b) => b.score - a.score)
              .map((p, idx) => {
                const isRole = p.isCzar || p.isTarget;
                const isMatchPoint = targetScore > 0 && p.score === targetScore - 1;
                return (
                  <div
                    key={p.id}
                    className={`list-row ${p.id === myPlayerId ? 'list-row--me' : ''}`}
                    style={!p.connected ? { opacity: 0.45 } : undefined}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <strong className="tabular" style={{ minWidth: 22, color: 'var(--ink-secondary)' }}>
                        #{idx + 1}
                      </strong>
                      <span className="avatar-dot">{p.name[0]?.toUpperCase()}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700 }}>{p.name}</span>
                          {p.id === myPlayerId && <span className="pill-tag">Você</span>}
                          {isRole && (
                            <span className="pill-tag pill-tag--solid">
                              <Icon name="crown" small /> {p.isTarget ? 'Alvo' : 'Juiz'}
                            </span>
                          )}
                          {isMatchPoint && <span className="mp-badge">MP</span>}
                        </div>
                        {!p.connected ? (
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-tertiary)' }}>Offline</div>
                        ) : roomState.phase === 'CHOOSING' && !isRole ? (
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)' }}>
                            {p.hasSubmitted ? 'Carta enviada ✓' : 'Escolhendo...'}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <span className="pill-tag pill-tag--solid tabular" style={{ flexShrink: 0 }}>
                      {p.score} {p.score === 1 ? 'pt' : 'pts'}
                    </span>
                  </div>
                );
              })}

            {roomState.settings.randoCardrissian && (
              <div className="list-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <strong style={{ minWidth: 22, color: 'var(--ink-secondary)' }}>—</strong>
                  <span className="avatar-dot">R</span>
                  <span style={{ fontWeight: 700 }}>Rando Cardrissian (Bot)</span>
                </div>
                <span className="pill-tag tabular">{roomState.randoScore} pts</span>
              </div>
            )}

            {mode === 'FRANKENSTEIN' && (
              <div className="list-row list-row--me">
                <span style={{ fontWeight: 700 }}>Obras-Primas (Coop)</span>
                <span className="pill-tag pill-tag--solid tabular">{roomState.coopScore} pts</span>
              </div>
            )}
          </div>
        </BottomSheet>
      )}

      {showLogModal && (
        <BottomSheet onClose={() => setShowLogModal(false)}>
          <div className="sheet__head">
            <h2 className="sheet__title">Mural da Sala</h2>
            <button type="button" className="btn-icon" onClick={() => setShowLogModal(false)} aria-label="Fechar">
              <Icon name="close" />
            </button>
          </div>
          <div className="list-group">
            {roomState.activityLog?.map((item) => (
              <div key={item.id} className="list-row" style={{ fontWeight: 500 }}>
                {item.text}
              </div>
            ))}
          </div>
        </BottomSheet>
      )}

      {mobileMenuModal}

      {showAdmin && isHost && (
        <AdminModal
          roomState={roomState}
          myPlayerId={myPlayerId}
          onClose={() => setShowAdmin(false)}
          onKick={(id) => socket.emit('kick_player', { targetPlayerId: id })}
          onTransferHost={(id) => socket.emit('transfer_host', { targetPlayerId: id })}
          onSkipRound={() => socket.emit('skip_round', {})}
          onTriggerHappyEnding={() => socket.emit('trigger_happy_ending', {})}
          onRestartGame={() => {
            socket.emit('restart_game', {});
            setShowAdmin(false);
          }}
          onUpdateTimer={(val) => updateSettingsOptimistic({ roundTimer: val })}
        />
      )}
    </div>
  );
}
