// src/components/arena/ArenaLobbyView.jsx
// Full-Screen HiVocab Crayon One UI Battle Arena Main Menu:
// - Full-bleed live 3D Cel-Shaded Diorama covering 100% viewport
// - Compact Frosted Warm-Cream Glass Menu Buttons tucked neatly to the RIGHT side (sm:640px+)
// - Mobile (<640px): Compact 2-Column Frosted Glass Bottom Dock leaving full upper stage for Hero
// - All 5 Pop-up Modals built with official HiVocab Crayon One UI (CrayonCard, CrayonButton, CrayonChip, CrayonTabs, CrayonInput)
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Trophy,
  Settings,
  X,
  KeyRound,
  RefreshCw,
  Sparkles,
  Volume2,
  Image as ImageIcon,
} from 'lucide-react';
import {
  ALL_SINGLE_MODES,
  BATTLE_MODES,
  getRankTier,
} from '../../utils/battleEngine.js';
import { ARENA_STAGES } from './CharacterRoster.js';
import { playBattleSfx } from '../../services/sound.js';
import { PixelModeIcon, PixelRankCrest, PixelIcon } from './PixelSprites.jsx';
import ArenaStageCanvas from '../arena3d/ArenaStageCanvas.jsx';
import {
  CrayonButton,
  CrayonCard,
  CrayonChip,
  CrayonInput,
  CrayonTabs,
} from '../ui/crayon/index.jsx';

const LEVEL_PRESETS = [
  {
    id: 'mixed',
    label: 'Mixed',
    badge: 'MIX',
    desc: 'Ngẫu nhiên 1 chủ đề bất kỳ trong thư viện',
  },
  {
    id: 'a1_a2',
    label: 'A1 – A2',
    badge: 'A1–A2',
    desc: '60 Common Words · Ngẫu nhiên chủ đề',
  },
  {
    id: 'b1_b2',
    label: 'B1 – B2',
    badge: 'B1–B2',
    desc: 'Cam, Vol & THPT · Ngẫu nhiên bài học',
  },
  {
    id: 'c1_c2',
    label: 'C1 – C2',
    badge: 'C1–C2',
    desc: 'Thư mục SAT · Ngẫu nhiên chủ đề',
  },
];

const FROSTED_CREAM_STYLE = {
  backgroundColor: 'rgba(255, 253, 246, 0.72)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
};

const FROSTED_PRIMARY_STYLE = {
  backgroundColor: 'rgba(85, 122, 70, 0.88)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
};

function matchesTopicLevel(topic, levelId) {
  if (!topic) return false;
  if (!levelId || levelId === 'mixed') return true;
  const cat = String(topic.category || '').trim().toLowerCase();
  const name = String(topic.name || '').trim().toLowerCase();
  if (levelId === 'a1_a2') {
    return cat === 'common words' || cat.includes('common word') || name.includes('common word');
  }
  if (levelId === 'b1_b2') {
    return (
      cat === 'cam' ||
      cat.includes('cambridge') ||
      cat === 'ielts actual tests' ||
      cat.includes('actual') ||
      cat.includes('vol') ||
      cat.includes('thpt') ||
      cat.includes('đgnl') ||
      cat.includes('dgnl') ||
      /^cam\s*\d+/i.test(name) ||
      /\bvol\s*\d+/i.test(name) ||
      name.includes('thpt') ||
      name.includes('đgnl')
    );
  }
  if (levelId === 'c1_c2') {
    return cat === 'sat' || cat.includes('sat') || /\bsat\b/i.test(name);
  }
  return true;
}

function formatFolderLabel(category) {
  if (category === 'Common Words') return '60 Common Words';
  if (category === 'IELTS Actual Tests') return 'IELTS Actual Tests (Vol)';
  return category || 'Khác';
}

function resolveTopicIdForSelection(selectedValue, levelId, topics) {
  const list = Array.isArray(topics) ? topics : [];
  if (!list.length) return '';

  if (typeof selectedValue === 'string' && selectedValue.startsWith('folder:')) {
    const folderName = selectedValue.slice('folder:'.length);
    const inFolder = list.filter((t) => (t.category || 'Khác') === folderName);
    if (!inFolder.length) return '';
    return inFolder[Math.floor(Math.random() * inFolder.length)]?.id || '';
  }

  if (selectedValue) return selectedValue;

  const matches = list.filter((t) => matchesTopicLevel(t, levelId));
  const pool = matches.length ? matches : list;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return pick?.id || '';
}

export default function ArenaLobbyView({
  arena,
  user,
  feel,
  selectedCharacter,
  lobbyBg,
  onSelectLobbyBg,
  onRollRandomStage,
  onOpenCharacter,
  onExitGame,
  onRequireLogin,
}) {
  const [activeModal, setActiveModal] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState('mixed');
  const [pvpSubTab, setPvpSubTab] = useState('create');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [previewTrigger, setPreviewTrigger] = useState(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const myExp = Math.max(0, Number(arena.selfProfile?.xp) || 0);
  const myTier = getRankTier(myExp);
  const myName =
    arena.selfProfile?.displayName ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : 'Học viên HiVocab');

  const activePvpMode = BATTLE_MODES.some((m) => m.id === arena.selectedMode)
    ? arena.selectedMode
    : BATTLE_MODES[0].id;

  const filteredTopicsForLevel = useMemo(() => {
    const list = arena.topics || [];
    if (selectedLevel === 'mixed') return list;
    const filtered = list.filter((t) => matchesTopicLevel(t, selectedLevel));
    return filtered.length ? filtered : list;
  }, [arena.topics, selectedLevel]);

  const topicFolders = useMemo(() => {
    const map = new Map();
    for (const t of arena.topics || []) {
      const cat = t.category || 'Khác';
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({
        category,
        label: formatFolderLabel(category),
        count,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [arena.topics]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && activeModal) {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  const openMenuModal = (modalKey) => {
    if (!arena.soundMuted) playBattleSfx('ui_select');
    setActiveModal(modalKey);
  };

  const launchMode = (launchFn) => {
    if (!arena.soundMuted) playBattleSfx('ui_select');
    onRollRandomStage?.();
    setActiveModal(null);
    launchFn();
  };

  const handlePlayNowStart = () => {
    if (!user) {
      setActiveModal(null);
      onRequireLogin?.('Đăng nhập để ghép cặp PvP và lưu điểm xếp hạng ELO!');
      return;
    }
    const chosenTopic = resolveTopicIdForSelection(arena.selectedTopicId, selectedLevel, arena.topics);
    launchMode(() => arena.startQuickMatch(activePvpMode, chosenTopic || ''));
  };

  const handleCreatePrivateRoom = () => {
    if (!user) {
      setActiveModal(null);
      onRequireLogin?.('Đăng nhập để tạo phòng mời bạn bè thi đấu!');
      return;
    }
    const chosenTopic = resolveTopicIdForSelection(arena.selectedTopicId, selectedLevel, arena.topics);
    launchMode(() => arena.startPrivateRoom(activePvpMode, chosenTopic || ''));
  };

  const handleJoinCode = async (e) => {
    e.preventDefault();
    if (!user) {
      setActiveModal(null);
      onRequireLogin?.('Đăng nhập để tham gia phòng đấu cùng bạn bè!');
      return;
    }
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) return;
    if (!arena.soundMuted) playBattleSfx('ui_select');
    onRollRandomStage?.();
    setIsJoining(true);
    const ok = await arena.joinRoomByCode(clean);
    setIsJoining(false);
    if (ok) setActiveModal(null);
  };

  const handleStartSingle = (modeId) => {
    const chosenTopic = resolveTopicIdForSelection(arena.selectedTopicId, selectedLevel, arena.topics);
    launchMode(() => arena.startSoloPractice(modeId, chosenTopic || ''));
  };

  const handleTapHero = () => {
    if (!arena.soundMuted) playBattleSfx('hit');
    setPreviewTrigger({ id: `tap-${Date.now()}`, clip: 'attack1' });
  };

  const is3DMode = (feel?.graphicsMode || '3d') !== '2d';

  const frostedBtnCls =
    'w-full px-3 py-2 text-left cursor-pointer flex items-center justify-between gap-2 rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all text-[#3D352E]';

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex flex-col justify-between font-['Quicksand',sans-serif]">
      {/* FULL-SCREEN LIVE 3D DIORAMA OR 2D STAGE */}
      {is3DMode ? (
        <div className="absolute inset-0 w-full h-full">
          <ArenaStageCanvas
            graphicsMode="3d"
            lobbyMode
            p1Id={selectedCharacter.id}
            stageId={lobbyBg.id}
            previewTrigger={previewTrigger}
            previewLabel={selectedCharacter.name}
            onHeroClick={handleTapHero}
            reduceShake={feel?.reduceShake}
            reduceFlash={feel?.reduceFlash}
          />
        </div>
      ) : (
        lobbyBg?.bgUrl && (
          <img
            src={lobbyBg.bgUrl}
            alt=""
            aria-hidden="true"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            style={{ imageRendering: 'pixelated' }}
          />
        )
      )}

      {/* TOP UTILITY STRIP — Official HiVocab Crayon Frosted Pills */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-2.5 sm:pt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExitGame}
          style={FROSTED_CREAM_STYLE}
          className="px-3.5 py-1.5 text-xs font-extrabold rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 text-[#3D352E] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#DE5D53]" />
          <span>Về HiVocab</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div
            style={FROSTED_CREAM_STYLE}
            className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] text-xs"
          >
            <PixelRankCrest
              tierId={myTier.tierId}
              division={myTier.division}
              color={myTier.color}
              bg={myTier.bg}
              size={22}
            />
            <span className="font-extrabold text-[#3D352E] truncate max-w-[110px]">{myName}</span>
            <span className="font-black" style={{ color: myTier.color }}>
              {myTier.name}
            </span>
            <span className="font-bold text-[#5E5147]">{myExp.toLocaleString('vi-VN')} EXP</span>
          </div>

          <button
            type="button"
            onClick={() => openMenuModal('leaderboard')}
            style={{
              backgroundColor: 'rgba(236, 164, 59, 0.88)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
            }}
            className="px-3.5 py-1.5 text-xs font-extrabold rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 text-[#3D352E] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-all"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bảng Xếp Hạng</span>
            <span className="sm:hidden">BXH</span>
          </button>
        </div>
      </header>

      {/* MAIN CONTENT: Compact Frosted Glass Menu Tucked Neatly on RIGHT (sm:640px+) | Bottom 2-Col Dock on Phones */}
      <div className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-2 pb-[calc(0.65rem+env(safe-area-inset-bottom))] flex flex-col justify-end sm:flex-row sm:items-center sm:justify-end min-h-0 pointer-events-none">
        {!is3DMode && (
          <div className="flex-1 flex items-end justify-center">
            <div
              role="button"
              tabIndex={0}
              onClick={handleTapHero}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleTapHero();
              }}
              title="Nhấn vào nhân vật để thử chiêu!"
              className="pointer-events-auto w-full h-[220px] sm:h-[340px] max-w-[380px] cursor-pointer relative"
            >
              <ArenaStageCanvas
                graphicsMode="2d"
                previewMode
                transparentBg
                p1Id={selectedCharacter.id}
                stageId={lobbyBg.id}
                previewTrigger={previewTrigger}
                previewLabel={selectedCharacter.name}
              />
            </div>
          </div>
        )}

        {arena.errorMsg && (
          <div
            role="alert"
            className="pointer-events-auto mb-2 sm:mb-0 sm:mr-4 max-w-sm bg-[#FFF0EE] border-2 border-[#DE5D53] rounded-2xl shadow-[0_3px_0_#3D352E] px-3.5 py-2 text-xs font-extrabold text-[#A93630] flex items-center justify-between gap-2"
          >
            <span className="truncate">{arena.errorMsg}</span>
            <button
              type="button"
              onClick={() => arena.setErrorMsg('')}
              className="underline font-black text-[#3D352E] cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        )}

        {/* RIGHT-ALIGNED COMPACT FROSTED GLASS CRAYON MENU (guaranteed 250px right stack on desktop, 2-col bottom dock on phone!) */}
        <nav
          aria-label="Menu chính Đấu trường"
          style={
            isMobileViewport
              ? {
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '6px',
                  width: '100%',
                  maxWidth: '420px',
                  marginLeft: 'auto',
                  marginRight: 'auto',
                }
              : {
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  width: '250px',
                  maxWidth: '250px',
                  marginLeft: 'auto',
                  flexShrink: 0,
                }
          }
          className="pointer-events-auto"
        >
          {/* 1. PLAY NOW — Frosted HiVocab Primary Sage Glass */}
          <button
            type="button"
            data-active={activeModal === 'play_now'}
            onClick={() => openMenuModal('play_now')}
            style={{
              ...FROSTED_PRIMARY_STYLE,
              ...(isMobileViewport ? { gridColumn: 'span 2 / span 2' } : {}),
            }}
            className={`${frostedBtnCls} text-white py-2.5`}
          >
            <div className="min-w-0">
              <div className="font-crayon text-sm sm:text-[15px] font-extrabold text-white leading-tight">
                PLAY NOW
              </div>
              <div className="text-[10px] font-bold text-white/90 truncate">
                Ghép nhanh 1v1 · Quay map
              </div>
            </div>
            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/40 shrink-0">
              ▸
            </span>
          </button>

          {/* 2. 1VS1 */}
          <button
            type="button"
            data-active={activeModal === 'one_vs_one'}
            onClick={() => openMenuModal('one_vs_one')}
            style={FROSTED_CREAM_STYLE}
            className={frostedBtnCls}
          >
            <div className="min-w-0">
              <div className="font-crayon text-xs sm:text-sm font-extrabold text-[#3D352E] leading-tight">
                1VS1
              </div>
              <div className="text-[9.5px] sm:text-[10px] font-bold text-[#5E5147] truncate">
                Đấu cùng bạn bè
              </div>
            </div>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#FAF5EB] text-[#3D352E] border border-[#3D352E]/40 shrink-0">
              ▸
            </span>
          </button>

          {/* 3. SINGLE */}
          <button
            type="button"
            data-active={activeModal === 'single'}
            onClick={() => openMenuModal('single')}
            style={FROSTED_CREAM_STYLE}
            className={frostedBtnCls}
          >
            <div className="min-w-0">
              <div className="font-crayon text-xs sm:text-sm font-extrabold text-[#3D352E] leading-tight">
                SINGLE
              </div>
              <div className="text-[9.5px] sm:text-[10px] font-bold text-[#5E5147] truncate">
                Tự luyện ({ALL_SINGLE_MODES.length} chế độ)
              </div>
            </div>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#FDF4DC] text-[#A86214] border border-[#3D352E]/40 shrink-0">
              {ALL_SINGLE_MODES.length}
            </span>
          </button>

          {/* 4. CHARACTER */}
          <button
            type="button"
            onClick={() => {
              if (!arena.soundMuted) playBattleSfx('ui_select');
              onOpenCharacter();
            }}
            style={FROSTED_CREAM_STYLE}
            className={frostedBtnCls}
          >
            <div className="min-w-0">
              <div className="font-crayon text-xs sm:text-sm font-extrabold text-[#3D352E] leading-tight">
                CHARACTER
              </div>
              <div className="text-[9.5px] sm:text-[10px] font-bold text-[#5E5147] truncate">
                {selectedCharacter.shortName}
              </div>
            </div>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#EAF3E7] text-[#2C4F20] border border-[#557A46]/50 shrink-0">
              16
            </span>
          </button>

          {/* 5. SETTING — pairs cleanly beside CHARACTER in mobile 2x2 grid */}
          <button
            type="button"
            data-active={activeModal === 'settings'}
            onClick={() => openMenuModal('settings')}
            style={FROSTED_CREAM_STYLE}
            className={`${frostedBtnCls} py-2`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Settings className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
              <div className="min-w-0">
                <div className="font-crayon text-xs sm:text-sm font-extrabold text-[#3D352E] leading-tight">
                  SETTING
                </div>
                <div className="text-[9.5px] sm:text-[10px] font-bold text-[#5E5147] truncate">
                  {lobbyBg.name}
                </div>
              </div>
            </div>
            <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded-full bg-[#FAF5EB] text-[#5E5147] border border-[#3D352E]/40 shrink-0">
              BG
            </span>
          </button>
        </nav>
      </div>

      {/* =====================================================================
          OFFICIAL HIVOCAB CRAYON ONE UI POP-UP MODALS
         ===================================================================== */}

      {/* 1. PLAY NOW POP-UP */}
      {activeModal === 'play_now' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chơi ngay - Chọn Level và Chế độ"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-xl bg-[#FAF5EB] space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#E5D8CD] pb-3">
              <div>
                <h3 className="font-crayon text-lg sm:text-xl font-extrabold text-[#3D352E]">
                  Play Now · Chọn Level
                </h3>
                <p className="text-xs font-bold text-[#6E6259]">
                  Chọn cấp độ từ vựng &amp; chế độ thi đấu 1v1
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Đóng pop-up Chơi ngay"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                1. Chọn Cấp Độ Từ Vựng (Level)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {LEVEL_PRESETS.map((lv) => {
                  const active = selectedLevel === lv.id;
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => {
                        setSelectedLevel(lv.id);
                        arena.setSelectedTopicId('');
                      }}
                      className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                          : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-[#3D352E] truncate">{lv.label}</span>
                        <CrayonChip tone={active ? 'coral' : 'neutral'} className="text-[9.5px] px-2 py-0">
                          {lv.badge}
                        </CrayonChip>
                      </div>
                      <div className="text-[10.5px] font-bold text-[#6E6259] mt-0.5 line-clamp-1">
                        {lv.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1">
                <select
                  aria-label="Chọn thư mục hoặc bộ từ cụ thể theo cấp độ"
                  value={arena.selectedTopicId}
                  onChange={(e) => arena.setSelectedTopicId(e.target.value)}
                  className="w-full bg-white text-[#3D352E] border-2 border-[#3D352E] rounded-2xl px-3.5 py-2.5 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-[#557A46]/30"
                >
                  <option value="">🎲 Tự động bốc ngẫu nhiên theo Level đã chọn</option>
                  {filteredTopicsForLevel.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.isMine ? '⭐ ' : '📚 '}
                      {t.name} ({t.wordCount || '?'} từ)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                2. Chọn Chế Độ Thi Đấu 1v1
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BATTLE_MODES.map((m) => {
                  const selected = activePvpMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => arena.setSelectedMode(m.id)}
                      className={`p-2.5 rounded-2xl border-2 text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#EAF3E7] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                          : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/35 flex items-center justify-center shrink-0">
                        <PixelModeIcon modeId={m.id} size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#3D352E] truncate">{m.label}</div>
                        <div className="text-[10px] font-bold text-[#6E6259] truncate">{m.detailDesc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t-2 border-[#E5D8CD]">
              <CrayonButton variant="primary" size="md" onClick={handlePlayNowStart} className="w-full sm:w-auto">
                ⚔️ Tìm Đối Thủ Ngay
              </CrayonButton>
            </div>
          </CrayonCard>
        </div>
      )}

      {/* 2. 1VS1 POP-UP */}
      {activeModal === 'one_vs_one' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phòng đấu 1vs1 cùng bạn bè"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-lg bg-[#FAF5EB] space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#E5D8CD] pb-3">
              <div>
                <h3 className="font-crayon text-lg sm:text-xl font-extrabold text-[#3D352E]">
                  1vs1 · Đấu cùng bạn bè
                </h3>
                <p className="text-xs font-bold text-[#6E6259]">
                  Tạo phòng nhận mã 6 ký tự hoặc nhập mã bạn bè gửi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Đóng pop-up 1vs1"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <CrayonTabs
              value={pvpSubTab}
              onChange={setPvpSubTab}
              ariaLabel="Chế độ phòng 1vs1"
              tabs={[
                { id: 'create', label: 'Tạo phòng mới' },
                { id: 'join', label: 'Nhập mã phòng' },
              ]}
            />

            {pvpSubTab === 'create' ? (
              <div className="space-y-3.5">
                <div className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                    1. Chọn Cấp Độ Từ Vựng (Level)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {LEVEL_PRESETS.map((lv) => {
                      const active = selectedLevel === lv.id;
                      return (
                        <button
                          key={lv.id}
                          type="button"
                          onClick={() => {
                            setSelectedLevel(lv.id);
                            arena.setSelectedTopicId('');
                          }}
                          className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                              : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-black text-[#3D352E] truncate">{lv.label}</span>
                            <CrayonChip tone={active ? 'coral' : 'neutral'} className="text-[9.5px] px-2 py-0">
                              {lv.badge}
                            </CrayonChip>
                          </div>
                          <div className="text-[10.5px] font-bold text-[#6E6259] mt-0.5 line-clamp-1">
                            {lv.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-[#557A46] uppercase tracking-wider block">
                    2. Chọn Thư Mục Hoặc Chủ Đề Mong Muốn
                  </label>
                  <select
                    aria-label="Chọn thư mục hoặc bộ từ cho phòng riêng"
                    value={arena.selectedTopicId}
                    onChange={(e) => arena.setSelectedTopicId(e.target.value)}
                    className="w-full bg-white text-[#3D352E] border-2 border-[#3D352E] rounded-2xl px-3.5 py-2.5 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-[#557A46]/30"
                  >
                    <option value="">🎲 Tự động bốc ngẫu nhiên theo Level đã chọn</option>
                    {topicFolders.length > 0 && (
                      <optgroup label="📁 Chọn cả thư mục (bốc ngẫu nhiên chủ đề / bài)">
                        {topicFolders.map((f) => (
                          <option key={`folder:${f.category}`} value={`folder:${f.category}`}>
                            📁 {f.label} ({f.count} chủ đề)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="📚 Hoặc chọn 1 chủ đề cụ thể">
                      {filteredTopicsForLevel.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.isMine ? '⭐ ' : '📚 '}
                          {t.name} ({t.wordCount || '?'} từ)
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-black text-[#557A46] uppercase tracking-wider">
                    3. Chọn Chế Độ Thi Đấu 1v1
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {BATTLE_MODES.map((m) => {
                      const selected = activePvpMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => arena.setSelectedMode(m.id)}
                          className={`p-2.5 rounded-2xl border-2 text-left flex items-center gap-2 transition-all cursor-pointer ${
                            selected
                              ? 'bg-[#EAF3E7] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                              : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                          }`}
                        >
                          <div className="w-7 h-7 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/35 flex items-center justify-center shrink-0">
                            <PixelModeIcon modeId={m.id} size={18} />
                          </div>
                          <span className="text-xs font-black text-[#3D352E] truncate">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t-2 border-[#E5D8CD]">
                  <CrayonButton variant="primary" size="md" onClick={handleCreatePrivateRoom} className="w-full sm:w-auto">
                    Mở Phòng 1vs1
                  </CrayonButton>
                </div>
              </div>
            ) : (
              <form onSubmit={handleJoinCode} className="space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#5E5147]">
                  <KeyRound className="w-4 h-4 text-[#DE5D53] shrink-0" />
                  <span>Nhập mã phòng 6 ký tự từ bạn bè để vào ngay sàn đấu</span>
                </div>
                <div className="flex min-w-0 gap-2">
                  <CrayonInput
                    type="text"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="VD: HV8K2M"
                    aria-label="Mã phòng bạn bè"
                    className="flex-1 px-4 py-2 text-sm font-black uppercase tracking-[0.2em]"
                  />
                  <CrayonButton
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={!joinCodeInput.trim() || isJoining}
                  >
                    {isJoining ? 'Đang vào...' : 'Tham gia'}
                  </CrayonButton>
                </div>
              </form>
            )}
          </CrayonCard>
        </div>
      )}

      {/* 3. SINGLE PRACTICE POP-UP */}
      {activeModal === 'single' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chọn chế độ Tự luyện từ vựng"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-2xl bg-[#FAF5EB] space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#E5D8CD] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#ECA43B] shrink-0" />
                <div>
                  <h3 className="font-crayon text-lg sm:text-xl font-extrabold text-[#3D352E]">
                    Single · Tự luyện từ vựng
                  </h3>
                  <p className="text-xs font-bold text-[#6E6259]">
                    Chọn bộ từ vựng &amp; chế độ — Map thi đấu quay ngẫu nhiên mở hòm!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Đóng pop-up Tự luyện"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                1. Chọn Cấp Độ Từ Vựng (Level)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {LEVEL_PRESETS.map((lv) => {
                  const active = selectedLevel === lv.id;
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => {
                        setSelectedLevel(lv.id);
                        arena.setSelectedTopicId('');
                      }}
                      className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                          : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-[#3D352E] truncate">{lv.label}</span>
                        <CrayonChip tone={active ? 'coral' : 'neutral'} className="text-[9.5px] px-2 py-0">
                          {lv.badge}
                        </CrayonChip>
                      </div>
                      <div className="text-[10.5px] font-bold text-[#6E6259] mt-0.5 line-clamp-1">
                        {lv.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <select
                aria-label="Chọn thư mục hoặc bộ từ tự luyện"
                value={arena.selectedTopicId}
                onChange={(e) => arena.setSelectedTopicId(e.target.value)}
                className="w-full bg-white text-[#3D352E] border-2 border-[#3D352E] rounded-2xl px-3.5 py-2.5 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-[#557A46]/30"
              >
                <option value="">🎲 Tự động bốc ngẫu nhiên theo Level đã chọn</option>
                {topicFolders.length > 0 && (
                  <optgroup label="📁 Chọn cả thư mục (bốc ngẫu nhiên chủ đề / bài)">
                    {topicFolders.map((f) => (
                      <option key={`folder:${f.category}`} value={`folder:${f.category}`}>
                        📁 {f.label} ({f.count} chủ đề)
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="📚 Hoặc chọn 1 chủ đề cụ thể">
                  {filteredTopicsForLevel.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.isMine ? '⭐ ' : '📚 '}
                      {t.name} ({t.wordCount || '?'} từ)
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ALL_SINGLE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleStartSingle(m.id)}
                  className="bg-white hover:bg-[#FDF4DC] border-2 border-[#3D352E] rounded-2xl shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 p-3 text-left flex items-start gap-2.5 transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/35 flex items-center justify-center shrink-0">
                    <PixelModeIcon modeId={m.id} size={22} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-[#3D352E] truncate">{m.label}</span>
                      <CrayonChip tone="primary" className="text-[9.5px] px-2 py-0 shrink-0">
                        {m.badge}
                      </CrayonChip>
                    </div>
                    <div className="text-[11px] font-bold text-[#6E6259] mt-0.5 line-clamp-2">
                      {m.shortDesc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </CrayonCard>
        </div>
      )}

      {/* 4. SETTING POP-UP */}
      {activeModal === 'settings' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cài đặt Đấu trường và Background"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-lg bg-[#FAF5EB] space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between border-b-2 border-[#E5D8CD] pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#DE5D53]" />
                <h3 className="font-crayon text-lg font-extrabold text-[#3D352E]">
                  Cài đặt Đấu trường
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Đóng cài đặt"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {feel && (
              <CrayonCard variant="compact" padding="sm" className="space-y-3 text-xs font-extrabold text-[#3D352E]">
                <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Âm thanh &amp; Hiệu ứng chiến đấu</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>Âm lượng SFX ({Math.round(feel.sfxVolume * 100)}%)</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(feel.sfxVolume * 100)}
                    onChange={(e) => feel.setSfxVolume(Number(e.target.value) / 100)}
                    aria-label="Âm lượng hiệu ứng SFX"
                    className="w-28 sm:w-32 accent-[#557A46] cursor-pointer"
                  />
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Giảm rung màn hình</span>
                  <input
                    type="checkbox"
                    checked={feel.reduceShake}
                    onChange={(e) => feel.setReduceShake(e.target.checked)}
                    className="w-4 h-4 accent-[#557A46]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Giảm chớp sáng &amp; Cut-In</span>
                  <input
                    type="checkbox"
                    checked={feel.reduceFlash}
                    onChange={(e) => feel.setReduceFlash(e.target.checked)}
                    className="w-4 h-4 accent-[#557A46]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5D8CD]">
                  <div>
                    <div>Chế độ đồ họa Đấu trường</div>
                    <div className="text-[10px] font-bold text-[#6E6259]">
                      3D Cel-Shaded mới hoặc 2D BVN cổ điển
                    </div>
                  </div>
                  <div className="inline-flex rounded-full overflow-hidden border-2 border-[#3D352E] shrink-0">
                    <button
                      type="button"
                      onClick={() => feel.setGraphicsMode?.('3d')}
                      className={`px-3 py-1 text-[11px] font-black cursor-pointer ${
                        is3DMode ? 'bg-[#557A46] text-white' : 'bg-white text-[#6E6259]'
                      }`}
                    >
                      3D Toon
                    </button>
                    <button
                      type="button"
                      onClick={() => feel.setGraphicsMode?.('2d')}
                      className={`px-3 py-1 text-[11px] font-black cursor-pointer ${
                        !is3DMode ? 'bg-[#3D352E] text-white' : 'bg-white text-[#6E6259]'
                      }`}
                    >
                      2D BVN
                    </button>
                  </div>
                </div>
              </CrayonCard>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#557A46]">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Đổi Background Sảnh Chính ({ARENA_STAGES.length})</span>
                </div>
                <CrayonChip tone="coral" className="text-[10px] px-2.5 py-0.5">
                  {lobbyBg.name}
                </CrayonChip>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ARENA_STAGES.map((bg) => {
                  const active = bg.id === lobbyBg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => {
                        if (!arena.soundMuted) playBattleSfx('ui_select');
                        onSelectLobbyBg?.(bg.id);
                      }}
                      className={`p-1.5 rounded-2xl border-2 text-left cursor-pointer flex flex-col gap-1.5 transition-all ${
                        active
                          ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                          : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E]'
                      }`}
                    >
                      <div
                        className="w-full h-14 rounded-xl overflow-hidden border border-[#3D352E]/35"
                        style={{ background: bg.swatchBg }}
                      >
                        <img
                          src={bg.previewUrl}
                          alt={bg.name}
                          crossOrigin="anonymous"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-[11px] font-black text-[#3D352E] truncate px-0.5">{bg.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <CrayonButton variant="primary" size="md" onClick={() => setActiveModal(null)} className="w-full">
              Lưu &amp; Đóng
            </CrayonButton>
          </CrayonCard>
        </div>
      )}

      {/* 5. LEADERBOARD POP-UP */}
      {activeModal === 'leaderboard' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bảng Xếp Hạng Đấu Trường"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-md bg-[#FAF5EB] space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between border-b-2 border-[#E5D8CD] pb-3">
              <div className="flex items-center gap-2">
                <PixelIcon name="trophy" size={22} />
                <div>
                  <h3 className="font-crayon text-base font-extrabold text-[#3D352E]">Bảng Xếp Hạng Rank</h3>
                  <div className="text-[11px] font-bold text-[#6E6259]">Đồng → Bạc → Vàng → Kim Cương → Tinh Anh → Cao Thủ</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={arena.loadLobbyMeta}
                  title="Làm mới"
                  className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${arena.isLoadingMeta ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Đóng BXH"
                  className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!user ? (
              <CrayonCard variant="compact" padding="md" className="text-center space-y-3">
                <p className="text-xs font-bold text-[#5E5147]">
                  Đăng nhập để lưu điểm ELO, mở khóa huy hiệu xếp hạng và tranh Top 1v1!
                </p>
                <CrayonButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setActiveModal(null);
                    onRequireLogin?.('Đăng nhập để tham gia PvP & xem Bảng xếp hạng!');
                  }}
                >
                  Đăng nhập ngay
                </CrayonButton>
              </CrayonCard>
            ) : arena.leaderboard.length === 0 ? (
              <CrayonCard variant="compact" padding="md" className="text-center text-xs font-bold text-[#6E6259]">
                Chưa có trận PvP nào được ghi nhận hôm nay.
              </CrayonCard>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {arena.leaderboard.map((row) => {
                  const isMe = row.userId === user.id;
                  const rowExp = Math.max(0, Number(row.xp) || 0);
                  const rowTier = getRankTier(rowExp);
                  return (
                    <div
                      key={row.userId}
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border-2 ${
                        isMe
                          ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_2px_0_#3D352E]'
                          : 'bg-white border-[#3D352E]/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#ECA43B] text-[#3D352E] border border-[#3D352E] text-xs font-black flex items-center justify-center shrink-0">
                          {row.rank === 1 ? <PixelIcon name="crown" size={14} /> : row.rank}
                        </span>
                        <PixelRankCrest
                          tierId={rowTier.tierId}
                          division={rowTier.division}
                          color={rowTier.color}
                          bg={rowTier.bg}
                          size={28}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-[#3D352E] truncate">{row.displayName}</div>
                          <div className="text-[10.5px] font-bold text-[#6E6259]">
                            <span style={{ color: rowTier.color }} className="font-black">{rowTier.name}</span> · {row.wins}W-{row.losses}L
                          </div>
                        </div>
                      </div>
                      <span className="font-crayon text-sm font-extrabold text-[#557A46] shrink-0">
                        {rowExp.toLocaleString('vi-VN')} EXP
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CrayonCard>
        </div>
      )}
    </div>
  );
}
