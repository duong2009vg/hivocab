// src/components/pages/PageArena.jsx
// Full-screen Bleach vs Naruto (BVN) Learning Arena (#arena) with user-customizable Lobby BG & random Battle Stage.
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { useBattleArena } from '../../hooks/useBattleArena.js';
import { useBattleFeel } from '../../hooks/useBattleFeel.js';
import { useCommunityChat } from '../../hooks/useCommunityChat.js';
import { registerReportContext } from '../../utils/browserLogger.js';
import { getModeMeta, getRankTier } from '../../utils/battleEngine.js';
import { getCharacterById, getOpponentCharacter, getStageById, pickRandomStage } from '../arena/CharacterRoster.js';
import { loadBvnManifest, loadFighterPack } from '../../services/bvnAssetLoader.js';
import { preloadBvnSfx, playBattleSfx, stopLobbyBgm } from '../../services/sound.js';
import { preloadStage3D } from '../arena3d/Stage3DBuilder.js';
import ArenaStageCanvas from '../arena3d/ArenaStageCanvas.jsx';
import ArenaLobbyView from '../arena/ArenaLobbyView.jsx';
import { BattleWaitingView, BattleVsScreen, MapDiceRollerModal } from '../arena/BattleWaitingAndVsView.jsx';
import CommunityChatWidget from '../library/CommunityChatWidget.jsx';

const CharacterSelectView = lazy(() => import('../arena/CharacterSelectView.jsx'));
const BattleMatchArena = lazy(() => import('../arena/BattleMatchArena.jsx'));
const BattleResultView = lazy(() => import('../arena/BattleResultView.jsx'));

const ARENA_VIEW_FALLBACK = (
  <div className="min-h-[100dvh] w-full flex items-center justify-center bg-[#FAF5EB] text-[#3D352E] font-bold text-sm">
    Đang tải đấu trường...
  </div>
);

const CHAR_STORAGE_KEY = 'hi_arena_char_v1';
const LOBBY_BG_STORAGE_KEY = 'hi_arena_bg_v1';
const LEGACY_STAGE_STORAGE_KEY = 'hi_arena_stage_v1';

function readStoredId(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    return window.localStorage?.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function parseInitialRoomCode() {
  if (typeof window === 'undefined') return '';
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  const searchStr = qIndex !== -1 ? hash.slice(qIndex) : window.location.search;
  if (searchStr) {
    try {
      const params = new URLSearchParams(searchStr);
      const fromUrl = String(params.get('room') || '').trim().toUpperCase();
      if (fromUrl) return fromUrl;
    } catch (_) {}
  }
  try {
    const pending = String(sessionStorage.getItem('hi_arena_pending_room') || '').trim().toUpperCase();
    if (pending) {
      sessionStorage.removeItem('hi_arena_pending_room');
      return pending;
    }
  } catch (_) {}
  return '';
}

const TRUSTED_ARENA_AVATAR_SUFFIXES = [
  '.googleusercontent.com',
  '.supabase.co',
  '.r2.dev',
  '.r2.cloudflarestorage.com',
  'avatars.githubusercontent.com',
  'hivocab.site',
  '.hivocab.site',
];

function getSafeArenaAvatarUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const ok = TRUSTED_ARENA_AVATAR_SUFFIXES.some((s) =>
      s.startsWith('.') ? host.endsWith(s) : host === s
    );
    return ok ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function PageArena({ onMatchStateChange } = {}) {
  const { user } = useAuth();
  const { navigateTo } = useRoute();
  const { openModal } = useModal();
  const initialRoomCode = parseInitialRoomCode();

  const [lobbyScreen, setLobbyScreen] = useState('main'); // 'main' | 'character'
  const [selectedCharacterId, setSelectedCharacterId] = useState(() =>
    getCharacterById(readStoredId(CHAR_STORAGE_KEY, 'ichigo')).id
  );
  // Main Menu background (customizable in Settings)
  const [lobbyBgId, setLobbyBgId] = useState(() =>
    getStageById(
      readStoredId(LOBBY_BG_STORAGE_KEY, readStoredId(LEGACY_STAGE_STORAGE_KEY, 'muyecun'))
    ).id
  );
  // Active Battle Stage (rolled randomly for every match!)
  const [matchStageId, setMatchStageId] = useState(() => pickRandomStage().id);
  const [lobbyPreviewTrigger, setLobbyPreviewTrigger] = useState(null);
  const [isArenaChatOpen, setIsArenaChatOpen] = useState(false);
  const [creatingChatInvite, setCreatingChatInvite] = useState(false);

  const arena = useBattleArena({ user, initialRoomCode, selectedCharacterId });
  const feel = useBattleFeel();

  useEffect(() => {
    return registerReportContext('arena', () => ({
      phase: arena?.phase || lobbyScreen || 'lobby',
      roomCode: arena?.room?.code || arena?.roomCode || null,
      mode: arena?.room?.mode || arena?.selectedMode || null,
      character: selectedCharacterId,
      stage: matchStageId,
      roundIndex: arena?.currentRound?.index ?? null,
      wsConnected: arena?.wsConnected ?? null,
    }));
  }, [arena?.phase, arena?.room?.code, arena?.roomCode, arena?.room?.mode, arena?.selectedMode, arena?.currentRound?.index, arena?.wsConnected, lobbyScreen, selectedCharacterId, matchStageId]);
  const arenaChat = useCommunityChat({
    currentUserId: user?.id || null,
    enabled: true,
    initialChannel: 'arena',
    isOpen: isArenaChatOpen,
  });
  const { triggerCombatEvent, resetCombatVisuals, sfxVolume, triggerHaptic } = feel;
  const { combatEvent, phase, soundMuted, setSoundMuted } = arena;

  useEffect(() => {
    loadBvnManifest();
    preloadBvnSfx();
    // Idle-warm BattleMatchArena chunk so entering a match never stalls on JS download
    const idleCb = typeof window !== 'undefined' && window.requestIdleCallback
      ? window.requestIdleCallback(() => {
          import('../arena/BattleMatchArena.jsx').catch(() => {});
        })
      : setTimeout(() => {
          import('../arena/BattleMatchArena.jsx').catch(() => {});
        }, 1200);
    return () => {
      if (typeof window !== 'undefined' && window.cancelIdleCallback && typeof idleCb === 'number') {
        try { window.cancelIdleCallback(idleCb); } catch (_) {}
      } else {
        clearTimeout(idleCb);
      }
      stopLobbyBgm();
    };
  }, []);

  useEffect(() => {
    stopLobbyBgm();
  }, [phase]);

  const selectedCharacter = getCharacterById(selectedCharacterId);
  const lobbyBg = getStageById(lobbyBgId);
  // Always prioritize authoritative server roomStageId in PvP so both players render the exact same map!
  const matchStage = getStageById(arena.roomStageId || matchStageId);

  const selfPlayer = arena.selfPlayer;
  const oppPlayer = arena.oppPlayer;
  const isBotOpp =
    !oppPlayer ||
    arena.matchType === 'bot' ||
    String(oppPlayer?.userId || '').startsWith('bot:') ||
    /churbito|bot/i.test(oppPlayer?.displayName || '');
  const activeP1Char = getCharacterById(selfPlayer?.characterId || selectedCharacter.id);
  const activeP2Char = oppPlayer?.characterId
    ? getCharacterById(oppPlayer.characterId)
    : getOpponentCharacter(activeP1Char.id, isBotOpp, oppPlayer?.userId || oppPlayer?.displayName);

  const handleTapLobbyHero = useCallback(() => {
    if (!soundMuted) playBattleSfx('hit');
    triggerHaptic?.(12);
    setLobbyPreviewTrigger({ id: `tap-${Date.now()}`, clip: 'attack1' });
  }, [soundMuted, triggerHaptic]);

  // Preload target 3D map chunk + both fighters' R2 sprite sheets during Roulette/VS screen (0ms match start!)
  useEffect(() => {
    loadFighterPack(activeP1Char.id);
    if (phase === 'vs_intro' || phase === 'map_roll' || phase === 'playing') {
      preloadStage3D(matchStage.id);
      loadFighterPack(activeP2Char.id);
    } else if (phase === 'lobby') {
      preloadStage3D(lobbyBg.id);
    }
  }, [phase, matchStage.id, lobbyBg.id, activeP1Char.id, activeP2Char.id]);

  const handleEquipCharacter = (charId) => {
    setSelectedCharacterId(charId);
    try {
      window.localStorage?.setItem(CHAR_STORAGE_KEY, charId);
    } catch (_) {}
  };

  const handleSelectLobbyBg = (bgId) => {
    const next = getStageById(bgId).id;
    setLobbyBgId(next);
    try {
      window.localStorage?.setItem(LOBBY_BG_STORAGE_KEY, next);
    } catch (_) {}
  };

  const handleRollRandomMatchStage = useCallback(() => {
    setMatchStageId((prev) => pickRandomStage(prev).id);
  }, []);

  useEffect(() => {
    onMatchStateChange?.(arena.isMatchActive);
    return () => onMatchStateChange?.(false);
  }, [arena.isMatchActive, onMatchStateChange]);

  useEffect(() => {
    if (combatEvent) {
      triggerCombatEvent(combatEvent);
      if (combatEvent.type === 'p1_ulti') triggerHaptic?.([22, 30, 32, 30, 42]);
      else if (combatEvent.type === 'p1_crit' || combatEvent.type === 'ko_win') triggerHaptic?.([16, 22, 24]);
      else if (combatEvent.type === 'p1_hit') triggerHaptic?.(14);
      else if (combatEvent.type === 'self_damage' || combatEvent.type === 'p2_hit') triggerHaptic?.(18);
    }
  }, [combatEvent, triggerCombatEvent, triggerHaptic]);

  useEffect(() => {
    if (arena.roomStageId) {
      setMatchStageId(getStageById(arena.roomStageId).id);
    }
  }, [arena.roomStageId]);

  useEffect(() => {
    if (phase === 'lobby' || phase === 'waiting') {
      resetCombatVisuals();
    }
    if (phase !== 'lobby') {
      setLobbyScreen('main');
    }
    if (phase === 'waiting' || phase === 'vs_intro' || phase === 'map_roll') {
      import('../arena/BattleMatchArena.jsx').catch(() => {});
    }
    if (phase === 'vs_intro' || phase === 'map_roll' || phase === 'playing') {
      setIsArenaChatOpen(false);
    }
  }, [phase, resetCombatVisuals]);

  useEffect(() => {
    const muted = sfxVolume <= 0;
    if (soundMuted !== muted) {
      setSoundMuted(muted);
    }
  }, [sfxVolume, soundMuted, setSoundMuted]);

  const handleRequireLogin = (message) => {
    openModal('requireLogin', {
      title: 'Đăng nhập để thi đấu 1v1',
      message: message || 'Đăng nhập tài khoản HiVocab để ghép trận PvP và lưu điểm xếp hạng ELO.',
      actionName: 'Đấu trường Từ vựng',
    });
  };

  const handleExitToApp = () => {
    navigateTo('dashboard');
  };

  const handleJoinRoomFromChat = useCallback(
    async (roomCode) => {
      const cleanCode = String(roomCode || '').trim().toUpperCase();
      if (!cleanCode) return;
      if (!user) {
        setIsArenaChatOpen(false);
        handleRequireLogin('Đăng nhập để vào phòng solo 1v1 cùng bạn bè!');
        return;
      }
      setIsArenaChatOpen(false);
      if (arena.phase === 'waiting' || arena.phase === 'finished') {
        arena.leaveMatch();
      }
      const ok = await arena.joinRoomByCode(cleanCode);
      if (!ok) {
        window.showHiToast?.('Phòng này đã đóng hoặc đã đủ người chơi.', 'error');
      }
    },
    [user, arena]
  );

  const handleCreateAndInviteFromChat = useCallback(async () => {
    if (creatingChatInvite) return;
    if (!user) {
      setIsArenaChatOpen(false);
      handleRequireLogin('Đăng nhập để mở phòng riêng và rủ bạn bè solo!');
      return;
    }
    setCreatingChatInvite(true);
    try {
      let code = arena.phase === 'waiting' && arena.roomCode ? arena.roomCode : '';
      let resolvedTopic = arena.topicName || 'Kho Từ Vựng Chung HiVocab';
      if (!code) {
        const res = await arena.startPrivateRoom();
        if (!res?.roomCode) return;
        code = res.roomCode;
        resolvedTopic = res.topicName || resolvedTopic;
      }
      const modeMeta = getModeMeta(arena.selectedMode);
      await arenaChat.sendBattleInvite({
        roomCode: code,
        mode: arena.selectedMode,
        modeLabel: modeMeta.label,
        topicName: resolvedTopic,
        channelId: arenaChat.activeChannel === 'arena' ? 'arena' : 'arena',
      });
      arenaChat.setActiveChannel('arena');
      window.showHiToast?.(`Đã mở phòng [${code}] và thả thẻ rủ vào #Đấu-trường!`, 'success');
    } finally {
      setCreatingChatInvite(false);
    }
  }, [creatingChatInvite, user, arena, arenaChat]);

  const handleShareStreakToChat = useCallback(async () => {
    if (!user) {
      setIsArenaChatOpen(false);
      handleRequireLogin('Đăng nhập để khoe hạng và chuỗi thắng trong chat!');
      return;
    }
    const prof = arena.selfProfile || {};
    const expVal = Math.max(0, Number(prof.xp) || 0);
    const tier = getRankTier(expVal);
    const ok = await arenaChat.sendStreakCard({
      winStreak: Number(prof.winStreak ?? prof.win_streak ?? 0),
      wins: Number(prof.wins ?? 0),
      rankName: tier.name,
      exp: expVal,
      elo: Number(prof.elo ?? 1000),
    });
    if (ok) {
      window.showHiToast?.('Đã chia sẻ thành tích Đấu trường vào phòng chat!', 'success');
    }
  }, [user, arena.selfProfile, arenaChat]);

  const showFloatingArenaChat =
    (arena.phase === 'lobby' && lobbyScreen === 'main') ||
    arena.phase === 'waiting' ||
    arena.phase === 'finished';

  const is3DMode = (feel?.graphicsMode || '3d') !== '2d';
  const showPersistent3D = is3DMode && !(arena.phase === 'lobby' && lobbyScreen === 'character');
  const persistentIsLobby = arena.phase === 'lobby' || arena.phase === 'waiting';
  const persistentStageId = persistentIsLobby ? lobbyBg.id : matchStage.id;

  return (
    <main className="relative min-h-[100dvh] w-full bvn-shell font-nunito text-[#3D352E]">
      {/* PERSISTENT SINGLE WEBGL 3D STAGE HOST — stays warm across Lobby -> Roulette -> Battle for 0ms match start! */}
      {showPersistent3D && (
        <div
          aria-hidden={arena.phase === 'waiting' || arena.phase === 'vs_intro' || arena.phase === 'map_roll'}
          className="fixed inset-0 z-0 w-full h-[100dvh] overflow-hidden select-none"
        >
          <ArenaStageCanvas
            graphicsMode={feel.graphicsMode}
            graphicsQuality={feel.graphicsQuality}
            lobbyMode={persistentIsLobby}
            paused={arena.phase === 'waiting'}
            targetFps={persistentIsLobby ? 30 : 60}
            p1Id={persistentIsLobby ? selectedCharacter.id : activeP1Char.id}
            p2Id={activeP2Char.id}
            stageId={persistentStageId}
            previewTrigger={persistentIsLobby ? lobbyPreviewTrigger : null}
            previewLabel={persistentIsLobby ? selectedCharacter.name : ''}
            onHeroClick={persistentIsLobby ? handleTapLobbyHero : null}
            combatEvent={arena.phase === 'playing' || arena.phase === 'finished' ? arena.combatEvent : null}
            comboCount={selfPlayer?.combo || 0}
            p1Mana={selfPlayer?.mana ?? 0}
            p2Mana={oppPlayer?.mana ?? 0}
            doubleStrikeActive={arena.doubleStrikeActive}
            reduceShake={feel.reduceShake}
            reduceFlash={feel.reduceFlash}
          />
        </div>
      )}

      {arena.phase === 'lobby' && lobbyScreen === 'character' && (
        <Suspense fallback={ARENA_VIEW_FALLBACK}>
          <CharacterSelectView
            selectedCharacterId={selectedCharacter.id}
            lobbyBg={lobbyBg}
            graphicsMode={feel.graphicsMode}
            onSelectCharacter={handleEquipCharacter}
            onBack={() => setLobbyScreen('main')}
            soundMuted={arena.soundMuted}
          />
        </Suspense>
      )}

      {arena.phase === 'lobby' && lobbyScreen === 'main' && (
        <ArenaLobbyView
          arena={arena}
          user={user}
          feel={feel}
          selectedCharacter={selectedCharacter}
          lobbyBg={lobbyBg}
          usePersistentStage={showPersistent3D}
          onTapHero={handleTapLobbyHero}
          onSelectLobbyBg={handleSelectLobbyBg}
          onRollRandomStage={handleRollRandomMatchStage}
          onOpenCharacter={() => setLobbyScreen('character')}
          onExitGame={handleExitToApp}
          onRequireLogin={handleRequireLogin}
        />
      )}

      {arena.phase === 'waiting' && (
        <div className="relative z-10 bg-[#FAF5EB]">
          <BattleWaitingView
            arena={arena}
            user={user}
            selectedCharacter={selectedCharacter}
            selectedStage={matchStage}
            onOpenArenaChat={() => {
              arenaChat.setActiveChannel('arena');
              setIsArenaChatOpen(true);
            }}
          />
        </div>
      )}
      {arena.phase === 'vs_intro' && (
        <div className="relative z-10">
          <BattleVsScreen
            arena={arena}
            selectedCharacter={selectedCharacter}
            selectedStage={matchStage}
          />
        </div>
      )}
      {arena.phase === 'map_roll' && (
        <div className="relative z-10">
          <MapDiceRollerModal
            targetStageId={matchStage.id}
            soundMuted={arena.soundMuted}
            subtitle="Tự luyện đấu trường — Đang quay chọn sàn đấu ngẫu nhiên..."
          />
        </div>
      )}
      {(arena.phase === 'playing' || arena.phase === 'finished') && (
        <Suspense fallback={ARENA_VIEW_FALLBACK}>
          <BattleMatchArena
            arena={arena}
            feel={feel}
            selectedCharacter={selectedCharacter}
            selectedStage={matchStage}
            usePersistentStage={showPersistent3D}
            resultOverlay={
              arena.phase === 'finished' ? (
                <Suspense fallback={null}>
                  <BattleResultView
                    arena={arena}
                    feel={feel}
                    selectedCharacter={selectedCharacter}
                    lobbyBg={lobbyBg}
                    onRollRandomStage={handleRollRandomMatchStage}
                    onShareWinToChat={
                      user
                        ? async () => {
                            await handleShareStreakToChat();
                            arenaChat.setActiveChannel('arena');
                            setIsArenaChatOpen(true);
                          }
                        : undefined
                    }
                  />
                </Suspense>
              ) : null
            }
          />
        </Suspense>
      )}
      {/* Floating In-Arena Community & #Đấu-trường Chat Trigger (Lobby, Waiting Room & Result) */}
      {showFloatingArenaChat && !isArenaChatOpen && (
        <button
          type="button"
          onClick={() => setIsArenaChatOpen(true)}
          aria-label="Mở Chat Đấu trường"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[55] inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#FFFDF7] hover:bg-[#FDF4DC] text-[#2D2824] border-2 border-[#3D352E] shadow-[0_4px_0_#3D352E,0_10px_24px_rgba(30,22,18,0.22)] active:translate-y-0.5 active:shadow-[0_2px_0_#3D352E] transition-all cursor-pointer font-['Quicksand',sans-serif]"
        >
          <span className="relative flex items-center justify-center">
            <MessageSquare className="w-4 h-4 text-[#557A46]" />
            <span
              className={`absolute -top-1 -right-1 w-2 h-2 rounded-full border border-white ${
                arenaChat.isRealtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
              }`}
            />
          </span>
          <span className="text-xs font-black whitespace-nowrap">
            Chat {arenaChat.onlineCount > 1 ? `(${arenaChat.onlineCount})` : '#Đấu-trường'}
          </span>
          {arenaChat.unreadCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#DE5D53] text-white text-[10px] font-black border border-[#3D352E] inline-flex items-center justify-center tabular-nums">
              {arenaChat.unreadCount}
            </span>
          )}
        </button>
      )}

      {/* In-Arena Pop-up Chat Drawer (Keeps Waiting Room / Match State Alive!) */}
      {isArenaChatOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phòng chat Đấu trường"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsArenaChatOpen(false);
          }}
          className="fixed inset-0 z-[70] bg-[#2E2823]/25 flex items-end justify-end p-3 sm:p-4"
        >
          <CommunityChatWidget
            chat={arenaChat}
            currentUserId={user?.id || null}
            getSafeAvatarUrl={getSafeArenaAvatarUrl}
            onJoinBattleRoom={handleJoinRoomFromChat}
            onCreateAndInviteBattle={handleCreateAndInviteFromChat}
            onShareArenaStreak={handleShareStreakToChat}
            creatingInvite={creatingChatInvite}
            onOpenTopicDetail={(topicId) => {
              setIsArenaChatOpen(false);
              if (typeof window !== 'undefined') {
                window.location.hash = `#d=${encodeURIComponent(topicId)}`;
              }
              navigateTo('library', true);
            }}
            variant="drawer"
            onCloseModal={() => setIsArenaChatOpen(false)}
          />
        </div>
      )}
    </main>
  );
}

export default PageArena;
