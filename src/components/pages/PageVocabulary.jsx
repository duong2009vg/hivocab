// src/components/pages/PageVocabulary.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RotateCcw,
  Volume2,
  Trash2,
  Search,
  Folder,
  BookOpen,
  Plus,
  Clock,
  X,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  SlidersHorizontal,
  MoreHorizontal,
  Eye,
} from 'lucide-react';
import { useVocabulary } from '../../hooks/useVocabulary.js';
import { useModal } from '../../context/ModalContext.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { getFSRSDesiredRetention } from '../../services/db.js';
import { getFSRSLevelIntervals } from '../../utils/fsrs.js';
import {
  CrayonCard,
  CrayonButton,
  CrayonInput,
  CrayonSheet,
  CrayonRollNumber,
  CrayonQuickPopover,
  useLongPress,
} from '../ui/crayon/index.jsx';

function MobileVocabWordRow({
  word,
  lvlTheme,
  lvl,
  countdownLabel,
  onOpenDetail,
  onPlayWord,
  onOpenQuickActions,
}) {
  const longPress = useLongPress(() => onOpenQuickActions(word));

  return (
    <div
      onClick={() => {
        if (longPress.wasLongPressed()) return;
        onOpenDetail(word);
      }}
      onTouchStart={longPress.onTouchStart}
      onTouchMove={longPress.onTouchMove}
      onTouchEnd={longPress.onTouchEnd}
      onTouchCancel={longPress.onTouchCancel}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetail(word);
        }
      }}
      className="px-3.5 py-3 flex items-center justify-between gap-2 active:bg-[#F5EFE3] transition-colors cursor-pointer select-none"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 border border-[#382E2B]/50 ${lvlTheme.fill}`}
            title={`Level ${lvl}`}
          />
          <h3 className="text-[16px] font-black text-[#382E2B] truncate leading-tight">
            {word.word}
          </h3>
          {word.phonetic && (
            <span className="text-[11px] font-mono text-[#6E6259] truncate hidden xs:inline">
              {word.phonetic}
            </span>
          )}
        </div>
        <p className="text-[13.5px] font-semibold text-[#6E6259] truncate mt-0.5 pl-4.5">
          {word.meaning}
        </p>
        <div className="flex items-center gap-1.5 mt-1 pl-4.5">
          <span className={`px-1.5 py-0.5 text-[10px] font-extrabold rounded-md tabular-nums ${lvlTheme.badgeBg}`}>
            L{lvl} · {countdownLabel}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayWord(word.word);
          }}
          aria-label={`Phát âm từ ${word.word}`}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#FAF5EB] active:bg-[#EFE5D5] text-[#382E2B] flex items-center justify-center transition-colors cursor-pointer"
        >
          <Volume2 className="w-4.5 h-4.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenQuickActions(word);
          }}
          aria-label={`Thao tác nhanh cho ${word.word}`}
          className="w-9 h-11 min-h-[44px] rounded-full text-[#8E8176] active:bg-[#EFE5D5] active:text-[#382E2B] flex items-center justify-center transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-4.5 h-4.5" />
        </button>
      </div>
    </div>
  );
}

const LEVEL_COLORS = {
  0: { bg: 'bg-[#f5ede2]', text: 'text-[#7a7267]', border: 'border-[#d8c8b4]', fill: 'bg-[#8fa4b8]', badgeBg: 'bg-gray-100 text-gray-700' },
  1: { bg: 'bg-[#ffece4]', text: 'text-[#ea7349]', border: 'border-[#ea7349]', fill: 'bg-[#ea7349]', badgeBg: 'bg-[#ffece4] text-[#cf4f23] border border-[#ea7349]/40' },
  2: { bg: 'bg-[#fff6e6]', text: 'text-[#e5a13c]', border: 'border-[#e5a13c]', fill: 'bg-[#e5a13c]', badgeBg: 'bg-[#fff6e6] text-[#b87c24] border border-[#e5a13c]/40' },
  3: { bg: 'bg-[#eef6fc]', text: 'text-[#5b8fb9]', border: 'border-[#5b8fb9]', fill: 'bg-[#5b8fb9]', badgeBg: 'bg-[#eef6fc] text-[#3d759e] border border-[#5b8fb9]/40' },
  4: { bg: 'bg-[#f4efff]', text: 'text-[#8f7fb2]', border: 'border-[#8f7fb2]', fill: 'bg-[#8f7fb2]', badgeBg: 'bg-[#f4efff] text-[#715f94] border border-[#8f7fb2]/40' },
  5: { bg: 'bg-[#eaf4e8]', text: 'text-[#6e9b6a]', border: 'border-[#6e9b6a]', fill: 'bg-[#6e9b6a]', badgeBg: 'bg-[#eaf4e8] text-[#4f7d4b] border border-[#6e9b6a]/40' },
};

function formatReviewCountdown(word, nowMs) {
  const raw = word?.nextReviewAt || word?.next_review_at;
  if (!raw) {
    const hasLevel = (word?.level || 0) > 0;
    return {
      label: hasLevel ? 'Đến hạn ôn' : 'Chưa ôn',
      isDue: hasLevel,
      title: hasLevel ? 'Đã đến hạn ôn tập' : 'Chưa lên lịch ôn tập',
    };
  }
  const targetMs = new Date(raw).getTime();
  if (Number.isNaN(targetMs)) {
    return { label: 'Đến hạn ôn', isDue: true, title: 'Đã đến hạn ôn tập' };
  }
  const formattedTarget = new Date(targetMs).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      label: 'Đến hạn ôn',
      isDue: true,
      title: `Đã đến hạn từ ${formattedTarget}`,
    };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');

  let label;
  if (days > 0) {
    label = `${days}n ${pad(hours)}g ${pad(mins)}p`;
  } else if (hours > 0) {
    label = `${hours}g ${pad(mins)}p ${pad(secs)}s`;
  } else if (mins > 0) {
    label = `${mins}p ${pad(secs)}s`;
  } else {
    label = `${secs}s`;
  }
  return {
    label,
    isDue: false,
    title: `Ôn tập tiếp theo lúc ${formattedTarget}`,
  };
}

export function PageVocabulary() {
  const { openModal } = useModal();
  const { navigateTo } = useRoute();
  const { user } = useAuth();
  const {
    words,
    total,
    page,
    setPage,
    pageSize,
    search,
    handleSearchChange,
    clearSearch,
    levelFilter,
    handleLevelFilterChange,
    topicId,
    handleTopicFilterChange,
    topics,
    srsStats,
    loading,
    error,
    deleteWord,
    playWord,
    refresh,
  } = useVocabulary();

  const handleOpenAddWord = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để thêm từ vựng',
        message: 'Bạn cần đăng nhập tài khoản để thêm và lưu từ vựng vào sổ từ cá nhân nhé!',
        actionName: 'thêm từ vựng',
      });
      return;
    }
    openModal('addWord');
  };

  const handleOpenBulkAdd = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để thêm từ hàng loạt',
        message: 'Bạn cần đăng nhập tài khoản để nhập danh sách nhiều từ vựng cùng lúc nhé!',
        actionName: 'thêm từ hàng loạt',
      });
      return;
    }
    openModal('bulkAdd');
  };

  const handleStartReview = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để ôn tập SRS',
        message: 'Bạn cần đăng nhập tài khoản để ôn tập từ vựng theo chu kỳ ngắt quãng và ghi nhận điểm số nhé!',
        actionName: 'ôn tập SRS',
      });
      return;
    }
    if (typeof window !== 'undefined') {
      window._currentLessonWords = null;
      window._currentSessionWords = null;
      window._currentTopicId = null;
      window._currentPassageId = null;
      window._currentLessonIndex = null;
      window._practiceMode = null;
      try {
        sessionStorage.removeItem('hivocab_study_session_config');
      } catch (_) {}
    }
    openModal('reviewLauncher', { wordsDueCount: srsStats?.due || 0 });
  };

  const [selectedWordId, setSelectedWordId] = useState(null);
  const [showSrsStrip, setShowSrsStrip] = useState(true);
  const [isMobileAddMenuOpen, setIsMobileAddMenuOpen] = useState(false);
  const [isMobileTopicSheetOpen, setIsMobileTopicSheetOpen] = useState(false);
  const [mobileDetailWord, setMobileDetailWord] = useState(null);
  const [mobileQuickWord, setMobileQuickWord] = useState(null);
  const [desiredRetention, setDesiredRetention] = useState(() => getFSRSDesiredRetention());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const desktopSearchRef = useRef(null);
  const mobileAddMenuRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncRetention = () => setDesiredRetention(getFSRSDesiredRetention());
    window.addEventListener('hivocab:fsrs-retention-changed', syncRetention);
    return () => window.removeEventListener('hivocab:fsrs-retention-changed', syncRetention);
  }, []);

  const LEVEL_INTERVALS = useMemo(
    () => getFSRSLevelIntervals(desiredRetention),
    [desiredRetention]
  );

  useEffect(() => {
    if (!isMobileAddMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (mobileAddMenuRef.current && !mobileAddMenuRef.current.contains(e.target)) {
        setIsMobileAddMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileAddMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileAddMenuOpen]);

  // Sync selected word
  useEffect(() => {
    if (words && words.length > 0) {
      if (!selectedWordId || !words.some((w) => w.id === selectedWordId)) {
        setSelectedWordId(words[0].id);
      }
    } else {
      setSelectedWordId(null);
    }
  }, [words, selectedWordId]);

  const selectedWord = useMemo(() => {
    return words.find((w) => w.id === selectedWordId) || words[0] || null;
  }, [words, selectedWordId]);

  // Operate-mode keyboard shortcuts: ↑/↓ to browse words, P to pronounce, / to focus search
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/' && desktopSearchRef.current) {
        e.preventDefault();
        desktopSearchRef.current.focus();
        return;
      }

      if (!words || words.length === 0) return;
      const currentIdx = words.findIndex((w) => w.id === selectedWord?.id);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextWord = words[Math.min(words.length - 1, currentIdx + 1)];
        if (nextWord) setSelectedWordId(nextWord.id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevWord = words[Math.max(0, currentIdx - 1)];
        if (prevWord) setSelectedWordId(prevWord.id);
      } else if ((e.key === 'p' || e.key === 'P') && selectedWord?.word) {
        e.preventDefault();
        playWord(selectedWord.word);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [words, selectedWord, playWord]);

  const memoryLevels = srsStats?.memoryLevels || { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 };
  const totalPages = Math.ceil(total / pageSize) || 1;
  const startIndex = (page - 1) * pageSize;
  const hasActiveFilters = Boolean(search || levelFilter !== null || topicId);

  const maxLevelCount = Math.max(
    memoryLevels.lv1 || 0,
    memoryLevels.lv2 || 0,
    memoryLevels.lv3 || 0,
    memoryLevels.lv4 || 0,
    memoryLevels.lv5 || 0,
    1
  );

  const getBarHeight = (count) => {
    if (!count || count === 0) return '8px';
    const percent = Math.min(100, Math.max(16, Math.round((count / maxLevelCount) * 100)));
    return `${percent}%`;
  };

  const handleResetFilters = () => {
    if (search) clearSearch();
    if (levelFilter !== null) handleLevelFilterChange(null);
    if (topicId) handleTopicFilterChange('');
  };

  const getPagesToShow = () => {
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || (p >= page - 2 && p <= page + 2)) {
        pages.push(p);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }
    return pages;
  };

  const formatExample = (sentence, targetWord) => {
    if (!sentence) return null;
    const rawTarget = String(targetWord || '').trim();
    if (!rawTarget) return sentence;
    const escaped = rawTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = String(sentence).split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === rawTarget.toLowerCase() ? (
        <strong key={i} className="text-[#ea7349] font-black underline decoration-wavy decoration-[#ea7349] not-italic">
          {part}
        </strong>
      ) : (
        part
      )
    );
  };

  return (
    <div id="page-vocabulary" className="page active min-h-screen text-[#37322f] bg-[#FAF5EB] font-['Quicksand',sans-serif]">

      {/* ========================================================================= */}
      {/* MOBILE LAYOUT (block lg:hidden) — Native Minimalist Crayon Grouped Rows   */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full max-w-[540px] mx-auto min-h-screen hi-mobile-pb px-4 pt-2 pwa-safe-top">
        {/* Compact Native Header */}
        <section className="pt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-[22px] font-black tracking-tight text-[#382E2B] font-heading truncate">
              Sổ từ
            </h1>
            <span className="inline-block px-2 py-0.5 text-[11px] font-extrabold text-[#4D6B53] bg-[#E8F1E8] rounded-full tabular-nums shrink-0">
              <CrayonRollNumber value={total} />
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CrayonButton
              variant="primary"
              size="sm"
              onClick={handleStartReview}
              className="min-h-[42px] px-3.5 tabular-nums"
            >
              Ôn ({srsStats.due || 0})
            </CrayonButton>

            <button
              type="button"
              onClick={() => setIsMobileAddMenuOpen(true)}
              aria-label="Thêm từ vựng"
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[#D95D39] hover:bg-[#BF4D2C] text-white border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.6]" />
            </button>
          </div>
        </section>

        {/* Compact Interactive FSRS-6 Mini-Bar (Tier 1 Crayon anchor) */}
        <CrayonCard as="section" padding="sm" className="relative overflow-hidden mt-3">
          <div className="flex items-center justify-between pb-2 border-b border-dashed border-[#E3D7C5]">
            <div className="flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-[#4D6B53] shrink-0" />
              <h2 className="text-xs font-extrabold text-[#382E2B] uppercase tracking-[0.04em]">
                FSRS-6 · chạm để lọc
              </h2>
              <button
                type="button"
                onClick={() => openModal('srsExplainer')}
                aria-label="Tìm hiểu thuật toán FSRS-6"
                className="w-9 h-9 -my-2.5 flex items-center justify-center cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full border border-[#6E6259] text-[#6E6259] text-[10px] flex items-center justify-center font-bold">
                  ?
                </span>
              </button>
            </div>
            <button
              aria-label="Làm mới trạng thái"
              onClick={refresh}
              className="w-9 h-9 -my-2 flex items-center justify-center rounded-full text-[#6E6259] hover:text-[#382E2B] active:bg-[#F5EFE3] transition-colors cursor-pointer"
              type="button"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-2.5 pb-0.5 flex items-end justify-between px-1 text-center">
            {[1, 2, 3, 4, 5].map((lvl) => {
              const count = memoryLevels[`lv${lvl}`] || 0;
              const isSelected = levelFilter === lvl;
              const theme = LEVEL_COLORS[lvl];

              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleLevelFilterChange(isSelected ? null : lvl)}
                  className={`flex flex-col items-center flex-1 py-1 rounded-xl cursor-pointer transition-all active:scale-95 ${
                    isSelected ? 'bg-[#F5EFE3]' : ''
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      isSelected ? 'text-[#D95D39]' : 'text-[#382E2B]'
                    }`}
                  >
                    {count}
                  </span>
                  <div className="h-11 flex items-end justify-center w-full py-0.5">
                    <div
                      className={`w-4 rounded-full border-[1.5px] border-[#382E2B] ${theme.fill} transition-all`}
                      style={{ height: getBarHeight(count) }}
                    />
                  </div>
                  <span
                    className={`text-[10.5px] font-bold mt-0.5 ${
                      isSelected ? 'text-[#D95D39] font-black' : 'text-[#6E6259]'
                    }`}
                  >
                    L{lvl}
                  </span>
                </button>
              );
            })}
          </div>
        </CrayonCard>

        {/* Minimalist Search Bar + Borderless Filter Pills */}
        <section className="space-y-2.5 pt-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#6E6259] absolute left-3.5 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-2xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] focus:border-[#4D6B53] focus:outline-none text-base font-semibold text-[#382E2B] placeholder:text-[#8E8176]"
              placeholder="Tìm từ vựng, nghĩa tiếng Việt..."
              type="text"
            />
            {search && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Xóa tìm kiếm"
                className="absolute right-0 w-11 h-11 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs font-extrabold no-scrollbar">
            <button
              type="button"
              onClick={() => handleLevelFilterChange(null)}
              className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full transition-all cursor-pointer tabular-nums ${
                levelFilter === null
                  ? 'bg-[#382E2B] text-[#FAF5EB] border-[1.5px] border-[#382E2B]'
                  : 'bg-[#F5EFE3] text-[#382E2B]'
              }`}
            >
              Tất cả ({total})
            </button>
            <button
              type="button"
              onClick={() => handleLevelFilterChange(levelFilter === -1 ? null : -1)}
              className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-all cursor-pointer tabular-nums ${
                levelFilter === -1
                  ? 'bg-[#D95D39] text-white border-[1.5px] border-[#382E2B]'
                  : 'bg-[#FBECE7] text-[#A93630]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Cần ôn ({srsStats.due || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsMobileTopicSheetOpen(true)}
              className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-all cursor-pointer max-w-[170px] ${
                topicId
                  ? 'bg-[#4D6B53] text-white border-[1.5px] border-[#382E2B]'
                  : 'bg-[#F5EFE3] text-[#382E2B]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {topicId ? (topics.find((t) => String(t.id) === String(topicId))?.name || 'Chủ đề') : 'Chủ đề'}
              </span>
            </button>
            {levelFilter !== null && levelFilter >= 0 && (
              <button
                type="button"
                onClick={() => handleLevelFilterChange(null)}
                className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-full bg-[#FEF3C7] text-[#382E2B] border-[1.5px] border-[#382E2B] flex items-center gap-1 cursor-pointer tabular-nums"
              >
                <span>L{levelFilter}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* iOS Inset Grouped Word Rows */}
        <section className="mt-3">
          {loading ? (
            <div className="py-12 text-center text-[#6E6259]">
              <RotateCcw className="w-7 h-7 text-[#4D6B53] animate-spin mb-2 mx-auto" />
              <p className="text-sm font-bold">Đang tải sổ từ...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-[#FBECE7] border-[1.5px] border-[#D95D39] rounded-2xl text-center text-[#A93630] text-xs font-bold">
              {error}
            </div>
          ) : !user && words.length === 0 ? (
            <div className="bg-[#FFFDF9] rounded-2xl border-[1.5px] border-[#E3D7C5] p-6 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-[#4D6B53] mx-auto" />
              <h3 className="font-black text-base text-[#382E2B]">Chào mừng đến Sổ từ cá nhân</h3>
              <p className="text-xs text-[#6E6259] leading-relaxed font-semibold">
                Đăng nhập miễn phí để lưu từ vựng và theo dõi trí nhớ FSRS-6 trên mọi thiết bị.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <CrayonButton variant="primary" size="md" onClick={() => navigateTo('login')} className="w-full">
                  Đăng nhập ngay
                </CrayonButton>
                <CrayonButton
                  variant="outline"
                  size="md"
                  onClick={() => {
                    if (typeof window !== 'undefined') window._initialAuthMode = 'signup';
                    navigateTo('login');
                  }}
                  className="w-full"
                >
                  Đăng ký miễn phí
                </CrayonButton>
              </div>
            </div>
          ) : words.length === 0 ? (
            <div className="bg-[#FFFDF9] rounded-2xl border-[1.5px] border-[#E3D7C5] p-7 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-[#A5988C] mx-auto" />
              <h3 className="font-black text-base text-[#382E2B]">Chưa có từ vựng nào</h3>
              <p className="text-xs text-[#6E6259] font-semibold">
                {hasActiveFilters ? 'Thử xoá bộ lọc hoặc tìm từ khoá khác.' : 'Thêm từ đầu tiên hoặc học từ Kho Chủ Đề nhé.'}
              </p>
              {hasActiveFilters ? (
                <CrayonButton variant="outline" size="sm" onClick={handleResetFilters}>
                  Xoá bộ lọc
                </CrayonButton>
              ) : (
                <CrayonButton variant="secondary" size="sm" onClick={handleOpenAddWord}>
                  + Thêm từ mới ngay
                </CrayonButton>
              )}
            </div>
          ) : (
            <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-dashed divide-[#E3D7C5]">
              {words.map((w, index) => {
                const lvl = w.level || 0;
                const lvlTheme = LEVEL_COLORS[lvl] || LEVEL_COLORS[0];
                const countdown = formatReviewCountdown(w, nowMs);

                return (
                  <MobileVocabWordRow
                    key={w.id || index}
                    word={w}
                    lvl={lvl}
                    lvlTheme={lvlTheme}
                    countdownLabel={countdown.label}
                    onOpenDetail={setMobileDetailWord}
                    onPlayWord={playWord}
                    onOpenQuickActions={setMobileQuickWord}
                  />
                );
              })}
            </div>
          )}

          {/* Mobile Pagination */}
          {totalPages > 1 && (
            <div className="pt-4 pb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#382E2B] font-extrabold text-xs text-[#382E2B] disabled:opacity-40 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              >
                ← Trước
              </button>
              <span className="text-xs font-extrabold text-[#6E6259] tabular-nums">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#D95D39] text-white border-[1.5px] border-[#382E2B] font-extrabold text-xs disabled:opacity-40 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              >
                Sau →
              </button>
            </div>
          )}
        </section>

        {/* Mobile Add Action Sheet */}
        <CrayonSheet
          open={isMobileAddMenuOpen}
          onClose={() => setIsMobileAddMenuOpen(false)}
          labelledBy="vocab-add-sheet-title"
          className="max-w-sm px-4 pt-1 pb-5"
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
            <h2 id="vocab-add-sheet-title" className="text-base font-black text-[#382E2B]">
              Thêm từ vào sổ
            </h2>
            <CrayonButton variant="outline" size="icon" onClick={() => setIsMobileAddMenuOpen(false)} aria-label="Đóng">
              <X className="w-4 h-4" />
            </CrayonButton>
          </div>
          <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75">
            <button
              type="button"
              onClick={() => {
                setIsMobileAddMenuOpen(false);
                handleOpenAddWord();
              }}
              className="w-full min-h-[60px] flex items-center gap-3 px-4 py-3 active:bg-[#F5EFE3] text-left cursor-pointer"
            >
              <span className="w-10 h-10 rounded-xl bg-[#D95D39] text-white flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-[#382E2B]">Thêm từ mới</div>
                <div className="text-xs font-semibold text-[#6E6259]">Nhập từng từ &amp; tra nghĩa tự động AI</div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#A5988C] shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileAddMenuOpen(false);
                handleOpenBulkAdd();
              }}
              className="w-full min-h-[60px] flex items-center gap-3 px-4 py-3 active:bg-[#F5EFE3] text-left cursor-pointer"
            >
              <span className="w-10 h-10 rounded-xl bg-[#E8F1E8] text-[#4D6B53] flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-[#382E2B]">Thêm hàng loạt</div>
                <div className="text-xs font-semibold text-[#6E6259]">Dán danh sách nhiều từ cùng lúc</div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#A5988C] shrink-0" />
            </button>
          </div>
        </CrayonSheet>

        {/* Mobile Topic Filter Sheet (Multi-Detent Spring Sheet) */}
        <CrayonSheet
          open={isMobileTopicSheetOpen}
          onClose={() => setIsMobileTopicSheetOpen(false)}
          labelledBy="vocab-topic-sheet-title"
          detents={['half', 'full']}
          initialDetent="half"
          className="max-w-sm px-4 pt-1 pb-5"
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
            <h2 id="vocab-topic-sheet-title" className="text-base font-black text-[#382E2B]">
              Lọc theo chủ đề
            </h2>
            <CrayonButton variant="outline" size="icon" onClick={() => setIsMobileTopicSheetOpen(false)} aria-label="Đóng">
              <X className="w-4 h-4" />
            </CrayonButton>
          </div>
          <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75 max-h-[55dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                handleTopicFilterChange('');
                setIsMobileTopicSheetOpen(false);
              }}
              className={`w-full min-h-[48px] px-4 py-3 text-left text-sm font-extrabold flex items-center justify-between cursor-pointer ${
                !topicId ? 'bg-[#E8F1E8] text-[#4D6B53]' : 'text-[#382E2B]'
              }`}
            >
              <span>Tất cả chủ đề</span>
              <span className="text-xs tabular-nums">{total} từ</span>
            </button>
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  handleTopicFilterChange(t.id);
                  setIsMobileTopicSheetOpen(false);
                }}
                className={`w-full min-h-[48px] px-4 py-3 text-left text-sm font-bold flex items-center justify-between gap-2 cursor-pointer ${
                  String(topicId) === String(t.id) ? 'bg-[#E8F1E8] text-[#4D6B53] font-extrabold' : 'text-[#382E2B]'
                }`}
              >
                <span className="truncate">{t.name}</span>
                {String(topicId) === String(t.id) && <span className="text-xs shrink-0">✓</span>}
              </button>
            ))}
          </div>
        </CrayonSheet>

        {/* Mobile Word Detail Sheet */}
        <CrayonSheet
          open={Boolean(mobileDetailWord)}
          onClose={() => setMobileDetailWord(null)}
          labelledBy="vocab-word-detail-title"
          className="max-w-md px-4 pt-1 pb-5"
        >
          {mobileDetailWord && (() => {
            const w = mobileDetailWord;
            const lvl = w.level || 0;
            const lvlTheme = LEVEL_COLORS[lvl] || LEVEL_COLORS[0];
            const countdown = formatReviewCountdown(w, nowMs);
            return (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E3D7C5]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 id="vocab-word-detail-title" className="text-2xl font-black text-[#382E2B] break-words">
                        {w.word}
                      </h2>
                      <span className={`px-2 py-0.5 text-[11px] font-extrabold rounded-full tabular-nums ${lvlTheme.badgeBg}`}>
                        Lvl {lvl} · {countdown.label}
                      </span>
                    </div>
                    {w.phonetic && (
                      <p className="text-sm font-mono text-[#6E6259] mt-0.5">{w.phonetic}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CrayonButton
                      variant="primary"
                      size="icon"
                      onClick={() => playWord(w.word)}
                      aria-label={`Phát âm ${w.word}`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </CrayonButton>
                    <CrayonButton
                      variant="outline"
                      size="icon"
                      onClick={() => setMobileDetailWord(null)}
                      aria-label="Đóng"
                    >
                      <X className="w-4 h-4" />
                    </CrayonButton>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] space-y-2">
                    <p className="text-base font-extrabold text-[#382E2B] leading-snug">{w.meaning}</p>
                    {(w.englishMeaning || w.english_meaning) && (
                      <div className="flex items-start gap-2 text-sm text-[#6E6259] font-medium leading-relaxed pt-1 border-t border-[#E3D7C5]/60">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#E8F1E8] text-[#4D6B53] font-black text-[10px] shrink-0 mt-0.5">
                          EN
                        </span>
                        <span>{w.englishMeaning || w.english_meaning}</span>
                      </div>
                    )}
                  </div>

                  {w.exampleSentence && (
                    <div className="p-3.5 bg-[#FFFDF9] border border-dashed border-[#D6C8B4] rounded-2xl text-sm">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#B87C24] block mb-1">
                        Ví dụ ngữ cảnh
                      </span>
                      <p className="italic text-[#382E2B] leading-relaxed">
                        "{formatExample(w.exampleSentence, w.word)}"
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = w.id;
                      const targetWord = w.word;
                      setMobileDetailWord(null);
                      deleteWord(targetId, targetWord);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#FBECE7] text-[#D95D39] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xoá khỏi sổ</span>
                  </button>
                  <CrayonButton variant="outline" size="md" onClick={() => setMobileDetailWord(null)}>
                    Đóng
                  </CrayonButton>
                </div>
              </div>
            );
          })()}
        </CrayonSheet>
        {/* Mobile Long-Press / "..." Contextual Quick-Action Popover */}
        <CrayonQuickPopover
          open={Boolean(mobileQuickWord)}
          title={mobileQuickWord?.word || ''}
          subtitle={mobileQuickWord?.meaning || ''}
          onClose={() => setMobileQuickWord(null)}
          actions={
            mobileQuickWord
              ? [
                  {
                    id: 'play',
                    label: 'Nghe phát âm',
                    icon: Volume2,
                    onSelect: () => playWord(mobileQuickWord.word),
                  },
                  {
                    id: 'detail',
                    label: 'Xem chi tiết & ví dụ',
                    icon: Eye,
                    onSelect: () => setMobileDetailWord(mobileQuickWord),
                  },
                  {
                    id: 'delete',
                    label: 'Xoá khỏi sổ từ',
                    icon: Trash2,
                    danger: true,
                    onSelect: () => deleteWord(mobileQuickWord.id, mobileQuickWord.word),
                  },
                ]
              : []
          }
        />
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP LAYOUT (hidden lg:flex) — Compact Above-the-Fold Operate Workspace */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-col min-w-0 flex-1 lg:pl-[var(--sidebar-w,244px)]">
        {/* Content Container */}
        <div className="p-5 xl:p-6 space-y-4 max-w-[1440px] w-full mx-auto">
          {/* Unified Top Command Bar */}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-xl xl:text-2xl font-black text-[#382E2B] tracking-tight">
                Sổ từ cá nhân
              </h1>
              <span className="text-xs font-extrabold px-2.5 py-0.5 bg-[#EAF3EB] text-[#35523B] rounded-full border border-[#4D6B53]/50 tabular-nums">
                FSRS-6 · {total.toLocaleString('vi-VN')} từ
              </span>
              <button
                type="button"
                onClick={() => setShowSrsStrip((prev) => !prev)}
                className="text-xs font-bold text-[#6E6259] hover:text-[#382E2B] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl hover:bg-[#F2E9DA] transition-colors cursor-pointer"
              >
                <span>{showSrsStrip ? 'Thu gọn biểu đồ' : 'Hiện biểu đồ FSRS-6'}</span>
                {showSrsStrip ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <CrayonButton variant="outline" size="sm" onClick={() => navigateTo('topics')}>
                <Folder className="w-3.5 h-3.5" />
                <span>Chủ đề</span>
              </CrayonButton>
              <CrayonButton variant="outline" size="sm" onClick={handleOpenBulkAdd}>
                <Layers className="w-3.5 h-3.5" />
                <span>Thêm hàng loạt</span>
              </CrayonButton>
              <CrayonButton variant="secondary" size="sm" onClick={handleOpenAddWord}>
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm từ mới</span>
              </CrayonButton>
            </div>
          </header>

          {/* Compact Collapsible FSRS-6 Strip — Crayon One Card */}
          {showSrsStrip && (
            <CrayonCard as="section">
              <div className="flex flex-col xl:flex-row items-stretch justify-between gap-5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-dashed border-[#E3D7C5]">
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-5 h-5 text-[#5b8fb9] shrink-0" />
                      <div>
                        <h2 className="text-base font-black text-[#382E2B]">
                          Tổng quan phân bổ trí nhớ FSRS-6
                        </h2>
                        <p className="text-xs text-[#6E6259] font-semibold">
                          Nhấn vào từng cột để lọc nhanh theo cấp độ ghi nhớ
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={refresh}
                        className="p-1.5 rounded-lg text-[#6E6259] hover:bg-[#FAF5EB] hover:text-[#382E2B] transition-colors cursor-pointer"
                        title="Làm mới dữ liệu"
                        aria-label="Làm mới dữ liệu"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal('srsExplainer')}
                        className="w-6 h-6 rounded-full border border-[#6E6259] text-[#6E6259] hover:bg-[#FAF5EB] hover:text-[#382E2B] text-xs font-bold flex items-center justify-center cursor-pointer"
                        title="Giải thích thuật toán FSRS-6"
                        aria-label="Giải thích thuật toán FSRS-6"
                      >
                        ?
                      </button>
                    </div>
                  </div>

                  {/* 5 Classic Crayon Bars Grid (Level 1 - Level 5) */}
                  <div className="grid grid-cols-5 gap-3 items-end pt-1 text-center select-none">
                    {[1, 2, 3, 4, 5].map((lvl) => {
                      const count = memoryLevels[`lv${lvl}`] || 0;
                      const isSelected = levelFilter === lvl;
                      const theme = LEVEL_COLORS[lvl];

                      return (
                        <div
                          key={lvl}
                          onClick={() => handleLevelFilterChange(isSelected ? null : lvl)}
                          className={`flex flex-col items-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                            isSelected ? 'scale-105' : 'hover:scale-102'
                          }`}
                          title={`Lọc từ vựng cấp độ ${lvl}`}
                        >
                          <span
                            className={`text-sm font-black tabular-nums ${
                              isSelected ? 'text-[#D95D39]' : 'text-[#6E6259]'
                            }`}
                          >
                            {count}
                          </span>
                          <div
                            className={`w-full max-w-[54px] h-24 rounded-2xl border-2 p-1.5 flex flex-col justify-end ${
                              isSelected
                                ? 'bg-[#FCECE7] border-[#382E2B] shadow-[2px_2px_0px_#382E2B]'
                                : 'bg-[#F5EDE2] border-dashed border-[#D8C8B4]'
                            }`}
                          >
                            <div
                              className={`w-full rounded-xl transition-all duration-300 ${theme.fill}`}
                              style={{ height: getBarHeight(count) }}
                            />
                          </div>
                          <div className="text-xs font-black text-[#382E2B]">
                            <span
                              className={`block ${
                                isSelected ? 'text-[#D95D39] font-black underline' : ''
                              }`}
                            >
                              Lvl {lvl}
                            </span>
                            <span className="text-[10px] text-[#6E6259] font-semibold">
                              {LEVEL_INTERVALS[lvl]}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Mascot Review Card */}
                <div className="xl:w-[320px] bg-[#FAF5EB] border border-[#E3D7C5] rounded-xl p-3.5 flex items-center gap-3 shrink-0">
                  <img
                    alt="Bé Hổ Churbito"
                    src="/mascot/mascot_cozy.png"
                    width={64}
                    height={64}
                    decoding="async"
                    className="w-16 h-16 object-contain shrink-0 mix-blend-multiply"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="font-extrabold text-sm text-[#382E2B] leading-snug tabular-nums">
                      {srsStats.due > 0
                        ? `Có ${srsStats.due} từ đến hạn ôn`
                        : 'Bạn đã ôn hết từ hôm nay!'}
                    </h3>
                    <p className="text-[11px] text-[#6E6259] font-semibold leading-snug">
                      Ôn ngắn 5 phút mỗi ngày giúp ổn định trí nhớ dài hạn.
                    </p>
                    <CrayonButton variant="primary" size="sm" onClick={handleStartReview}>
                      Bắt đầu ôn tập
                    </CrayonButton>
                  </div>
                </div>
              </div>
            </CrayonCard>
          )}

          {/* Filter & Search Bar */}
          <section className="space-y-2.5">
            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              {/* Search Box */}
              <div className="relative flex-1 w-full">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                  <Search className="w-4 h-4 text-[#6E6259]" />
                </span>
                <input
                  ref={desktopSearchRef}
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Tìm từ vựng, IPA, nghĩa tiếng Việt... (nhấn / để tìm nhanh)"
                  className="w-full pl-10 pr-10 py-2.5 bg-[#FFFDF9] rounded-xl border-2 border-[#382E2B] text-sm font-bold text-[#382E2B] placeholder-[#8E8176] focus:outline-none focus:ring-2 focus:ring-[#4D6B53] shadow-[1.5px_2px_0px_#382E2B]"
                  type="text"
                />
                {search && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Xóa từ khóa"
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#6E6259] hover:text-[#382E2B] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Topic Filter Dropdown */}
              <div className="relative w-full sm:w-auto min-w-[240px]">
                <select
                  value={topicId}
                  onChange={(e) => handleTopicFilterChange(e.target.value)}
                  className="w-full appearance-none bg-none bg-[#FFFDF9] border-2 border-[#382E2B] rounded-xl px-3.5 py-2.5 pr-9 text-sm font-extrabold text-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#4D6B53]"
                >
                  <option value="">Tất cả chủ đề ({total} từ)</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-[#382E2B]">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Filter Badges Row */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs select-none tabular-nums">
              <button
                type="button"
                onClick={() => handleLevelFilterChange(null)}
                className={`px-3 py-1.5 rounded-xl font-extrabold border-2 cursor-pointer transition-all whitespace-nowrap ${
                  levelFilter === null
                    ? 'border-[#382E2B] bg-[#382E2B] text-white shadow-[1.5px_2px_0px_#382E2B]'
                    : 'border-[#E3D7C5] bg-[#FFFDF9] text-[#382E2B] hover:border-[#382E2B]'
                }`}
              >
                Tất cả ({total})
              </button>
              <button
                type="button"
                onClick={() => handleLevelFilterChange(levelFilter === -1 ? null : -1)}
                className={`px-3 py-1.5 rounded-xl font-extrabold border-2 flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                  levelFilter === -1
                    ? 'border-[#382E2B] bg-[#D95D39] text-white shadow-[1.5px_2px_0px_#382E2B]'
                    : 'border-[#E5B49A] bg-[#FCECE7] text-[#B8452A] hover:border-[#D95D39]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Cần ôn gấp</span>
                <span className="bg-[#D95D39] text-white px-1.5 py-0.2 rounded-full text-[10px]">
                  {srsStats.due || 0}
                </span>
              </button>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleLevelFilterChange(levelFilter === lvl ? null : lvl)}
                  className={`px-3 py-1.5 rounded-xl font-extrabold border-2 cursor-pointer transition-all whitespace-nowrap ${
                    levelFilter === lvl
                      ? 'border-[#382E2B] bg-[#382E2B] text-white shadow-[1.5px_2px_0px_#382E2B]'
                      : 'border-[#E3D7C5] bg-[#FFFDF9] text-[#5C524B] hover:border-[#382E2B]'
                  }`}
                >
                  L{lvl} ({memoryLevels[`lv${lvl}`] || 0})
                </button>
              ))}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="ml-auto px-2.5 py-1.5 rounded-xl text-xs font-extrabold text-[#D95D39] hover:bg-[#FCECE7] transition-colors cursor-pointer"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          </section>

          {/* Master-Detail 12-Column Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-12">
            {/* Left Column: Words List (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between px-1 gap-2">
                <h2 className="text-sm font-black text-[#382E2B] flex items-center gap-2">
                  <span>Danh sách từ đang học</span>
                  <span className="text-[11px] font-bold text-[#6E6259] hidden xl:inline">
                    · ↑↓ chọn · P nghe
                  </span>
                </h2>
                <span className="text-xs text-[#6E6259] font-bold tabular-nums">
                  {words.length > 0 ? startIndex + 1 : 0}–{Math.min(total, startIndex + pageSize)} / {total} từ
                </span>
              </div>

              {loading ? (
                <div className="py-16 text-center text-[#7a7267] bg-white rounded-3xl border-2 border-[#443c35]">
                  <RotateCcw className="w-8 h-8 text-[#5b8fb9] animate-spin mb-2 mx-auto" />
                  <p className="text-sm font-bold">Đang tải danh sách từ vựng...</p>
                </div>
              ) : !user && words.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-3xl border-2 border-[#443c35] shadow-[3px_4px_0px_#443c35] max-w-lg mx-auto space-y-4">
                  <BookOpen className="w-12 h-12 text-[#443c35] mx-auto mb-2" />
                  <h4 className="text-xl font-black text-[#37322f]">Sổ từ vựng thông minh cho riêng bạn</h4>
                  <p className="text-xs text-[#766c5f] leading-relaxed">
                    Bạn đang trải nghiệm HiVocab ở chế độ Khách. Đăng nhập hoặc tạo tài khoản miễn phí để lưu trữ không giới hạn từ vựng, kích hoạt thuật toán lặp lại ngắt quãng SRS và theo dõi chuỗi ngày giữ lửa!
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigateTo('login')}
                      className="px-5 py-2.5 bg-[#382E2B] text-white font-bold text-xs rounded-xl border-2 border-[#443c35] shadow-[2px_2px_0px_#443c35] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      Đăng nhập ngay
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') window._initialAuthMode = 'signup';
                        navigateTo('login');
                      }}
                      className="px-5 py-2.5 bg-[#D36135] text-white font-bold text-xs rounded-xl border-2 border-[#443c35] shadow-[2px_2px_0px_#443c35] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      Tạo tài khoản miễn phí
                    </button>
                  </div>
                </div>
              ) : words.length === 0 ? (
                <div className="p-10 text-center bg-[#FFFDF9] rounded-3xl border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B]">
                  <BookOpen className="w-10 h-10 text-[#A89C92] mx-auto mb-3" />
                  <h4 className="text-lg font-black text-[#382E2B]">Không tìm thấy từ vựng nào</h4>
                  <p className="text-xs text-[#6E6259] mt-1 mb-4">
                    Thử thay đổi từ khóa tìm kiếm hoặc lọc theo cấp độ khác nhé.
                  </p>
                  <div className="flex items-center justify-center gap-2.5">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="px-4 py-2.5 bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#382E2B] font-extrabold text-xs rounded-xl border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] cursor-pointer"
                      >
                        Xóa bộ lọc
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenAddWord}
                      className="px-5 py-2.5 bg-[#D95D39] hover:bg-[#BF4D2C] text-white font-extrabold text-xs rounded-xl border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] cursor-pointer"
                    >
                      + Thêm từ mới ngay
                    </button>
                  </div>
                </div>
              ) : (
                words.map((w, index) => {
                  const itemNum = startIndex + index + 1;
                  const isSelected = selectedWord?.id === w.id;
                  const lvl = w.level || 0;
                  const lvlTheme = LEVEL_COLORS[lvl] || LEVEL_COLORS[0];
                  const countdown = formatReviewCountdown(w, nowMs);

                  return (
                    <article
                      key={w.id || index}
                      onClick={() => setSelectedWordId(w.id)}
                      className={`p-5 rounded-3xl border-2 border-[#443c35] relative transition-all cursor-pointer ${
                        index >= 6 ? 'hi-cv-card ' : ''
                      }${
                        isSelected
                          ? 'bg-[#fffdfa] shadow-[4px_6px_0px_#443c35] ring-2 ring-[#ea7349]'
                          : 'bg-[#fffdfa] hover:bg-[#fff9f1] shadow-[2px_2px_0px_#443c35] hover:shadow-[3px_4px_0px_#443c35]'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute -top-3 right-6 bg-[#ea7349] text-white text-[11px] font-black px-3 py-0.5 rounded-full border-2 border-[#443c35] shadow-xs">
                          Đang chọn xem
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5">
                          <div className={`w-9 h-9 rounded-2xl border-2 border-dashed flex items-center justify-center font-black text-sm shrink-0 mt-0.5 ${
                            isSelected ? 'bg-[#fff4eb] border-[#ea7349] text-[#ea7349]' : 'bg-[#f8f1e7] border-[#b8ab9a] text-[#665b4f]'
                          }`}>
                            {itemNum}
                          </div>
                          <div>
                            <div className="flex items-baseline gap-2.5 flex-wrap">
                              <h4 className="text-2xl font-black text-[#37322f] tracking-tight">{w.word}</h4>
                              {w.phonetic && (
                                <span className="text-sm font-bold text-[#71695d] font-mono">{w.phonetic}</span>
                              )}
                              {w.pos && (
                                <span className="text-xs font-black text-[#6e9b6a] bg-[#eaf4e8] px-2 py-0.5 rounded-md">
                                  {w.pos}
                                </span>
                              )}
                            </div>
                            <div className="text-base font-extrabold text-[#3a342c] mt-1">
                              {w.meaning}
                            </div>
                            {(w.englishMeaning || w.english_meaning) && (
                              <div className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-[#64594d] leading-snug">
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-[#eaf4e8] border border-[#6e9b6a]/50 text-[#558451] font-black text-[10px] shrink-0 mt-0.5">
                                  EN
                                </span>
                                <span>{w.englishMeaning || w.english_meaning}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            title={countdown.title}
                            className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 tabular-nums ${lvlTheme.badgeBg}`}
                          >
                            <Clock className="w-3 h-3 shrink-0" /> {countdown.label}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              playWord(w.word);
                            }}
                            className="p-2 rounded-xl bg-[#f7efe3] hover:bg-[#eee2d1] border border-[#443c35] text-[#37322f] transition-colors cursor-pointer"
                            title="Phát âm"
                          >
                            <Volume2 className="w-4 h-4 text-[#37322f]" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteWord(w.id, w.word);
                            }}
                            className="p-2 rounded-xl text-[#a89b8c] hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Xóa từ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {w.exampleSentence && (
                        <div className="mt-4 p-3.5 bg-[#fbf5ec] rounded-2xl border-2 border-dashed border-[#d8c8b4] relative">
                          <span className="absolute -top-2.5 left-4 bg-[#edd8be] text-[#695642] text-[10px] font-black px-2 py-0.2 rounded border border-[#cbbb9f]">
                            Ví dụ
                          </span>
                          <p className="text-sm font-semibold text-[#4f473c] italic leading-relaxed pt-0.5">
                            "{formatExample(w.exampleSentence, w.word)}"
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })
              )}

              {/* Desktop Pagination */}
              {totalPages > 1 && (
                <div className="pt-4 flex items-center justify-between">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-xl bg-[#f8f2e7] hover:bg-[#efe5d5] border-2 border-[#443c35] font-black text-xs shadow-[2px_2px_0px_#443c35] disabled:opacity-40 cursor-pointer"
                  >
                    ← Trang trước
                  </button>
                  <div className="flex items-center gap-1 text-xs font-black">
                    {getPagesToShow().map((pNum, idx) =>
                      pNum === '...' ? (
                        <span key={idx} className="px-2 text-[#766c5f]">...</span>
                      ) : (
                        <button
                          key={idx}
                          onClick={() => setPage(pNum)}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-all ${
                            page === pNum
                              ? 'bg-[#443c35] text-white shadow-xs'
                              : 'bg-[#fffdfa] hover:bg-[#f6ede0] border border-[#443c35]'
                          }`}
                        >
                          {pNum}
                        </button>
                      )
                    )}
                  </div>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-xl bg-[#ea7349] hover:bg-[#d96237] text-white border-2 border-[#443c35] font-black text-xs shadow-[2px_2px_0px_#443c35] disabled:opacity-40 cursor-pointer"
                  >
                    Trang tiếp theo →
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Detailed Flashcard Inspector (5 cols) */}
            <aside className="lg:col-span-5 sticky top-24 space-y-5">
              {selectedWord ? (
                <div className="bg-[#fffdf9] rounded-3xl border-2 border-[#443c35] p-6 shadow-[3px_4px_0px_#443c35] relative overflow-hidden">
                  <div className="flex items-center justify-between pb-4 border-b-2 border-dashed border-[#e6decb]">
                    <div className="flex items-center gap-2">
                      <Search className="w-4 h-4 text-[#73685a]" />
                      <span className="text-xs font-black uppercase text-[#73685a] tracking-wider">
                        Chi Tiết Từ Vựng &amp; Flashcard
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#fdecd2] text-[#b35e00] text-xs font-extrabold border border-[#d97706]/30">
                      Cấp độ SRS: Lvl {selectedWord.level || 0}
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-4xl font-black text-[#37322f] tracking-tight">
                          {selectedWord.word}
                        </h3>
                        <div className="text-sm font-bold text-[#6d6458] mt-1 flex items-center gap-2 font-mono">
                          {selectedWord.phonetic && <span>{selectedWord.phonetic}</span>}
                          {selectedWord.pos && (
                            <span className="text-xs font-black font-sans px-2 py-0.5 rounded bg-[#eaf4e8] text-[#558451]">
                              {selectedWord.pos}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => playWord(selectedWord.word)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#ea7349] hover:text-white border-2 border-[#443c35] text-xs font-black transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Phát âm</span>
                      </button>
                    </div>

                    {/* Vietnamese Definition */}
                    <div className="mt-4 p-4 bg-[#fff8ef] rounded-2xl border-2 border-[#eedac3]">
                      <div className="text-xs font-black uppercase text-[#ea7349] tracking-wider mb-1">
                        Nghĩa tiếng Việt
                      </div>
                      <p className="text-lg font-black text-[#37322f] leading-snug">
                        {selectedWord.meaning}
                      </p>
                    </div>

                    {/* English Definition */}
                    {(selectedWord.englishMeaning || selectedWord.english_meaning) && (
                      <div className="mt-3 p-4 bg-[#f3f8f1] rounded-2xl border-2 border-[#cbe0c5]">
                        <div className="text-xs font-black uppercase text-[#558451] tracking-wider mb-1">
                          Định nghĩa tiếng Anh (English Meaning)
                        </div>
                        <p className="text-sm font-bold text-[#37322f] leading-relaxed">
                          {selectedWord.englishMeaning || selectedWord.english_meaning}
                        </p>
                      </div>
                    )}

                    {/* Example Sentence */}
                    {selectedWord.exampleSentence && (
                      <div className="mt-4 p-4 bg-[#fbf5ec] rounded-2xl border-2 border-dashed border-[#d8c8b4]">
                        <div className="text-xs font-black uppercase text-[#73685a] tracking-wider mb-1">
                          Ví dụ ngữ cảnh
                        </div>
                        <p className="text-sm font-semibold text-[#4f473c] italic leading-relaxed">
                          "{formatExample(selectedWord.exampleSentence, selectedWord.word)}"
                        </p>
                      </div>
                    )}

                    {/* Topic metadata */}
                    {selectedWord.topicName && (
                      <div className="mt-4 flex items-center justify-between text-xs text-[#766c5f] font-bold">
                        <span>Chủ đề thuộc về:</span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#EFE9DA] border border-[#7A6B63]/40 text-[#4A3E39]">
                          {selectedWord.topicName}
                        </span>
                      </div>
                    )}

                    {/* FSRS-6 DSR Memory Metrics */}
                    {selectedWord.level > 0 && (
                      <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="p-2.5 rounded-xl bg-[#f8f1e7] border border-[#d8c8b4] text-center">
                          <div className="text-[10px] font-black uppercase text-[#807669]">Độ bền (S)</div>
                          <div className="text-sm font-black text-[#37322f] font-mono mt-0.5">
                            {Number(selectedWord.stability || 0).toFixed(1)}d
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#f8f1e7] border border-[#d8c8b4] text-center">
                          <div className="text-[10px] font-black uppercase text-[#807669]">Độ khó (D)</div>
                          <div className="text-sm font-black text-[#37322f] font-mono mt-0.5">
                            {Number(selectedWord.difficulty || 0).toFixed(1)}/10
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#eaf4e8] border border-[#6e9b6a]/40 text-center">
                          <div className="text-[10px] font-black uppercase text-[#4f7d4b]">Khả năng nhớ</div>
                          <div className="text-sm font-black text-[#4f7d4b] font-mono mt-0.5">
                            {Math.round((Number(selectedWord.retrievability) || 0.9) * 100)}%
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-6 pt-4 border-t border-[#E3D7C5] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => deleteWord(selectedWord.id, selectedWord.word)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 border border-transparent hover:border-red-300 transition-all cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa từ này</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleStartReview}
                        className="px-5 py-2.5 bg-[#D95D39] hover:bg-[#BF4D2C] text-white font-extrabold text-xs rounded-xl border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] active:translate-y-0.5 cursor-pointer"
                      >
                        Ôn tập FSRS-6 ngay
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-[#fffdf9] rounded-3xl border-2 border-[#443c35] p-6 shadow-[3px_4px_0px_#443c35] text-center text-[#766c5f]">
                  <p className="text-sm font-bold">Chọn một từ bên danh sách để xem chi tiết.</p>
                </div>
              )}
            </aside>
          </section>
        </div>
      </div>
    </div>
  );
}
export default PageVocabulary;
