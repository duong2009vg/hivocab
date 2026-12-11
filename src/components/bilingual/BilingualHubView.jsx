// src/components/bilingual/BilingualHubView.jsx
// Trang Đọc Song Ngữ — Đồng bộ hệ thống Bìa Sách Topics (IELTS VOL + Editorial Poster Cards) & Crayon One UI
import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Search,
  BookOpen,
  PenTool,
  Lock,
  FileText,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Layers,
  Newspaper,
  Play,
  Sparkles,
} from 'lucide-react';
import { getVolBookMeta } from '../../data/bilingualVolMeta.js';
import { IeltsVolBookCard } from '../topics/TopicShowcaseCard.jsx';
import { EditorialTopicCard } from '../topics/EditorialTopicCard.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';

const NEWS_CATEGORY_STYLE_MAP = {
  edu: { sceneOverride: 'stopwatch-cap', paletteIdx: 2, layoutOverride: 0 },
  health: { sceneOverride: 'microscope-dna', paletteIdx: 9, layoutOverride: 3 },
  world: { sceneOverride: 'briefcase-chart', paletteIdx: 8, layoutOverride: 2 },
  life: { sceneOverride: 'notebook-mug', paletteIdx: 5, layoutOverride: 5 },
  tech: { sceneOverride: 'telescope-stars', paletteIdx: 11, layoutOverride: 4 },
};

function ScrollablePillStrip({ children, className = '', fadeBgColor = '#FAF5EB', ariaLabel = '' }) {
  const scrollRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 4;
    if (!hasOverflow) {
      setCanLeft(false);
      setCanRight(false);
      return;
    }
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    checkOverflow();
    const el = scrollRef.current;
    if (!el) return;
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(checkOverflow);
      ro.observe(el);
    }
    window.addEventListener('resize', checkOverflow);
    const t = setTimeout(checkOverflow, 150);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', checkOverflow);
      clearTimeout(t);
    };
  }, [checkOverflow, children]);

  const scrollByStep = (dir) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  return (
    <div className="relative group/strip">
      {canLeft && (
        <>
          <div
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-10"
            style={{ background: `linear-gradient(to right, ${fadeBgColor}, transparent)` }}
          />
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label="Lướt sang trái"
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white hover:bg-[#FEF3C7] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all absolute left-1 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </>
      )}

      <div
        ref={scrollRef}
        onScroll={checkOverflow}
        role="region"
        aria-label={ariaLabel}
        className={`flex items-center overflow-x-auto no-scrollbar ${className}`}
      >
        {children}
      </div>

      {canRight && (
        <>
          <div
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-10"
            style={{ background: `linear-gradient(to left, ${fadeBgColor}, transparent)` }}
          />
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label="Lướt sang phải"
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white hover:bg-[#FEF3C7] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all absolute right-1 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}

const PASSAGE_CARD_THEMES = [
  {
    badgeBg: 'bg-[#FFF3DC] text-[#7D4B05]',
    progBg: 'bg-[#EAF3E7] text-[#2C4F20] border-[#557A46]/45',
    barColor: 'bg-[#557A46]',
  },
  {
    badgeBg: 'bg-[#E6F4FE] text-[#174380]',
    progBg: 'bg-[#FEF3C7] text-[#8C5311] border-[#D98A1C]/45',
    barColor: 'bg-[#F59E0B]',
  },
  {
    badgeBg: 'bg-[#FCEAF2] text-[#821D49]',
    progBg: 'bg-[#FAF5EB] text-[#6E6259] border-[#3D352E]/25',
    barColor: 'bg-[#DE5D53]',
  },
];

function getPassagePreview(contentEn) {
  if (!contentEn || typeof contentEn !== 'string') return '';
  const cleaned = contentEn
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > 160 ? `${cleaned.slice(0, 160).trim()}...` : cleaned;
}

function ShelfGridSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="aspect-[3/4] sm:aspect-[4/5] w-full rounded-2xl sm:rounded-3xl bg-[#EFE6D4] border-2 border-[#3D352E]/20 animate-pulse"
        />
      ))}
    </div>
  );
}

export function BilingualHubView({
  activeShelf = 'home',
  onOpenVolBook,
  onOpenNewsShelf,
  onBackToShelves,
  books = [],
  booksLoading = false,
  selectedBook,
  selectedBookMeta,
  hierarchyLoading = false,
  hierarchyError = null,
  isUserPro = false,
  tests = [],
  filteredTests = [],
  selectedTestId = 'all',
  onSelectTest,
  searchQuery = '',
  onSearchChange,
  filterMode = 'all',
  onFilterModeChange,
  bookStats = {},
  lastReading = null,
  onResumeLastReading,
  onOpenPassage,
  onOpenProModal,
  // Tier 2 News
  newsCategories = [],
  newsArticles = [],
  newsLoading = false,
  selectedNewsCategory = null,
  newsSearchQuery = '',
  onNewsSearchChange,
  filteredNewsArticles = [],
  newsCategoryCounts = {},
  onOpenNewsArticle,
}) {
  const newsBooks = newsCategories.filter((c) => c && c.id && c.id !== 'all');
  const activeNewsCategoryMeta =
    newsBooks.find((c) => c.id === selectedNewsCategory) ||
    newsBooks[0] || {
      id: 'edu',
      name: 'Báo Song Ngữ',
      subtitle: 'Tuyển tập bài báo song ngữ Anh–Việt',
      cover: '#3A5A40',
      coverDark: '#233A28',
      accentColor: '#F6E2A5',
    };

  return (
    <div
      id="page-bilingual-reading"
      className="page active min-h-screen bg-[#FAF5EB] font-nunito antialiased text-[#382E2B] lg:pl-[var(--sidebar-w,244px)] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-12 pwa-safe-top"
    >
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-7 space-y-6 sm:space-y-8">
        {activeShelf === 'home' ? (
          /* ========================================================================= */
          /* MÀN HÌNH CHÍNH: BỘ SÁCH ĐỒNG BỘ CHỦ ĐỀ (2 CỘT MOBILE / 4 CỘT DESKTOP)   */
          /* ========================================================================= */
          <div className="space-y-7 sm:space-y-9 animate-fadeIn">
            {/* Compact Top Header */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#557A46] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h1 className="font-display font-black text-xl sm:text-2xl text-[#382E2B] tracking-tight leading-tight">
                    Đọc Song Ngữ
                  </h1>
                  <p className="text-xs sm:text-sm font-semibold text-[#6E6259] truncate">
                    Đọc hiểu Anh–Việt theo ngữ cảnh &amp; luyện đục lỗ
                  </p>
                </div>
              </div>

              {lastReading?.passageId && typeof onResumeLastReading === 'function' && (
                <button
                  type="button"
                  onClick={onResumeLastReading}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white hover:bg-[#FEF3C7] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer max-w-full sm:max-w-[300px] self-start sm:self-auto"
                >
                  <span className="w-5 h-5 rounded-full bg-[#557A46] text-white flex items-center justify-center shrink-0">
                    <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                  </span>
                  <span className="text-xs font-extrabold truncate">
                    Đọc tiếp: {lastReading.titleVi || lastReading.title}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#6E6259] shrink-0" />
                </button>
              )}
            </header>

            {/* SECTION 1: BỘ SÁCH IELTS ACTUAL TESTS VOL (IELTS VOL COVERS) */}
            <section aria-label="Bộ sách Đề Reading IELTS" className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0 text-[#0F766E]">
                    <Layers className="w-4 h-4" />
                  </span>
                  <h2 className="font-display font-extrabold text-sm sm:text-base text-[#382E2B] tracking-tight truncate">
                    IELTS Actual Tests (VOL{books.length > 0 ? ` · ${books.length} tập` : ''})
                  </h2>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#3D352E]/25 text-[11px] font-extrabold text-[#6E6259] shrink-0">
                  <Sparkles className="w-3 h-3 text-[#D98A1C]" />
                  <span>Kèm bài tập đục lỗ</span>
                </span>
              </div>

              {booksLoading && books.length === 0 ? (
                <ShelfGridSkeleton count={8} />
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
                  {books.map((book, idx) => {
                    const meta = getVolBookMeta(book, idx);
                    const isLocked = Boolean(book.is_pro) && !isUserPro;
                    const cardBook = {
                      ...book,
                      title: meta.titleEn,
                      shortSpine: meta.titleEn,
                      cefr: meta.testsCount ? `${meta.testsCount} đề` : 'IELTS',
                      countBadge: meta.passagesCount ? `${meta.passagesCount} bài` : 'Mở tập',
                      wordCount: 0,
                      progress: Number(book.progress || 0),
                      isLockedPro: isLocked,
                      isCustom: false,
                    };
                    return (
                      <IeltsVolBookCard
                        key={book.id}
                        book={cardBook}
                        shelf={{ id: 'actual', code: 'IELTS VOL' }}
                        index={idx}
                        onOpenBook={() => onOpenVolBook(book.id)}
                      />
                    );
                  })}
                </div>
              )}
            </section>

            {/* SECTION 2: BÁO SONG NGỮ CHỌN LỌC (EDITORIAL POSTER CARDS) */}
            <section aria-label="Tuyển tập sách Báo Song Ngữ" className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0 text-[#D95D39]">
                    <Newspaper className="w-4 h-4" />
                  </span>
                  <h2 className="font-display font-extrabold text-sm sm:text-base text-[#382E2B] tracking-tight truncate">
                    Báo Song Ngữ Chọn Lọc{newsBooks.length > 0 ? ` (${newsBooks.length})` : ''}
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#EAF3E7] text-[#2C4F20] border border-[#557A46]/40 text-[11px] font-black shrink-0">
                  Miễn phí 100%
                </span>
              </div>

              {newsLoading && newsArticles.length === 0 ? (
                <ShelfGridSkeleton count={5} />
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
                  {newsBooks.map((cat, idx) => {
                    const count = newsCategoryCounts[cat.id] || 0;
                    const visualPreset = NEWS_CATEGORY_STYLE_MAP[cat.id] || {};
                    const cardBook = {
                      id: `news-cat-${cat.id}`,
                      title: cat.name,
                      shortSpine: cat.name,
                      wordCount: count,
                      countLabel: `${count} bài báo`,
                      badgeSubLabel: 'Miễn phí',
                      progress: 0,
                      isLockedPro: false,
                      isCustom: false,
                      category: 'BÁO SONG NGỮ',
                      ...visualPreset,
                    };
                    return (
                      <EditorialTopicCard
                        key={cat.id}
                        book={cardBook}
                        shelf={{ id: 'bilingual-news', code: 'BÁO SONG NGỮ' }}
                        index={idx}
                        onOpenBook={() => onOpenNewsShelf(cat.id)}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : activeShelf === 'vol' ? (
          /* ========================================================================= */
          /* CHI TIẾT TẬP VOL ĐANG MỞ: DANH SÁCH TEST VÀ PASSAGES                     */
          /* ========================================================================= */
          <div className="space-y-5 animate-fadeIn">
            {/* Hardcover Banner Toolbar */}
            <div
              className="flex items-center justify-between gap-3 rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] px-4 sm:px-6 py-3.5 text-[#FFFDF9]"
              style={{
                background: `linear-gradient(135deg, ${selectedBookMeta?.cover || '#4D6B53'}, ${selectedBookMeta?.coverDark || '#2E4232'})`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onBackToShelves}
                  className="min-h-[40px] px-3.5 sm:px-4 rounded-full bg-[#FFFDF9] hover:bg-[#FEF3C7] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer active:translate-y-0.5 transition-all"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Thư viện</span>
                </button>

                <div className="min-w-0">
                  <div className="text-[10px] font-black tracking-widest text-[#FDE68A] uppercase truncate">
                    {selectedBookMeta?.code || 'IELTS'} · {selectedBook?.name}
                  </div>
                  <h2 className="font-display font-black text-base sm:text-lg leading-tight truncate">
                    {selectedBookMeta?.titleVi || selectedBook?.name}
                  </h2>
                  {selectedBookMeta?.subtitleVi && (
                    <p className="text-[11px] font-semibold text-white/85 truncate hidden sm:block">
                      {selectedBookMeta.subtitleVi}
                    </p>
                  )}
                </div>
              </div>

              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 border border-white/25 text-xs font-black shrink-0">
                <Layers className="w-3.5 h-3.5" style={{ color: selectedBookMeta?.accentColor || '#FEF3C7' }} />
                <span style={{ color: selectedBookMeta?.accentColor || '#FEF3C7' }}>
                  {bookStats.totalPassages || selectedBookMeta?.passagesCount || 30} bài đọc
                </span>
              </div>
            </div>

            {/* Search + Filter Bar + Test Pills */}
            <section className="bg-white rounded-3xl p-3.5 sm:p-4 border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] space-y-3">
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 sm:gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#786F66] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Tìm bài đọc theo tên tiếng Anh, tiếng Việt hoặc Test..."
                    className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-full bg-[#FAF5EB] border-2 border-[#3D352E]/40 focus:border-[#3D352E] focus:outline-none text-base sm:text-sm font-bold text-[#3D352E] placeholder:text-[#8E8377]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Xóa tìm kiếm"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white border border-[#3D352E]/40 flex items-center justify-center text-[#5C5248] hover:bg-[#EFE8D6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'all', label: 'Tất cả' },
                    { id: 'free', label: 'Miễn phí' },
                    { id: 'with-vocab', label: 'Có bộ từ vựng' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onFilterModeChange(chip.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 transition-all cursor-pointer ${
                        filterMode === chip.id
                          ? 'bg-[#3D352E] text-white border-[#3D352E] shadow-[0_2px_0px_#211A14]'
                          : 'bg-[#FAF5EB] text-[#6E6359] border-[#3D352E]/25 hover:border-[#3D352E] hover:text-[#3D352E]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {tests.length > 1 && (
                <ScrollablePillStrip
                  className="gap-1.5 pt-1 pb-0.5"
                  fadeBgColor="#FFFFFF"
                  ariaLabel="Danh sách Test trong bộ sách"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTest('all')}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 border-2 transition-all cursor-pointer ${
                      selectedTestId === 'all'
                        ? 'bg-[#FEF3C7] text-[#3D352E] border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
                        : 'bg-white text-[#6E6359] border-[#E2D8C5] hover:border-[#3D352E]'
                    }`}
                  >
                    Tất cả Test ({tests.length})
                  </button>
                  {tests.map((test) => (
                    <button
                      key={test.id}
                      type="button"
                      onClick={() => onSelectTest(test.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 border-2 transition-all cursor-pointer ${
                        selectedTestId === test.id
                          ? 'bg-[#FEF3C7] text-[#3D352E] border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
                          : 'bg-white text-[#6E6359] border-[#E2D8C5] hover:border-[#3D352E]'
                      }`}
                    >
                      {test.name}
                    </button>
                  ))}
                </ScrollablePillStrip>
              )}
            </section>

            {/* Tests & Passages Grid */}
            {hierarchyLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="h-56 rounded-3xl bg-white border-2 border-[#3D352E]/20 p-5 animate-pulse space-y-3"
                  >
                    <div className="h-5 w-28 bg-[#EFE7D6] rounded-full" />
                    <div className="h-5 w-4/5 bg-[#EFE7D6] rounded-xl" />
                    <div className="h-14 w-full bg-[#FAF5EB] rounded-2xl" />
                    <div className="h-10 w-full bg-[#EFE7D6] rounded-full mt-4" />
                  </div>
                ))}
              </div>
            ) : hierarchyError ? (
              <div className="bg-white rounded-3xl p-8 border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-center max-w-md mx-auto space-y-3">
                <AlertTriangle className="w-10 h-10 text-[#DE5D53] mx-auto" />
                <h3 className="font-display font-black text-lg text-[#3D352E]">Chưa tải được danh sách bài đọc</h3>
                <p className="text-xs font-semibold text-[#786F66]">{hierarchyError}</p>
              </div>
            ) : filteredTests.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-center space-y-2">
                <BookOpen className="w-10 h-10 text-[#9B8E80] mx-auto" />
                <h3 className="font-display font-black text-base text-[#3D352E]">
                  Không tìm thấy bài đọc phù hợp
                </h3>
                <p className="text-xs font-semibold text-[#786F66]">
                  Thử đổi từ khóa tìm kiếm hoặc chọn tập sách khác nhé.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredTests.map((test) => (
                  <section key={test.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-[#EFE8D6] border-2 border-[#3D352E] text-xs font-black text-[#3D352E]">
                          {test.name}
                        </span>
                        <span className="text-xs font-bold text-[#786F66]">
                          {test.passages.length} bài đọc
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                      {test.passages.map((passage, pIdx) => {
                        const pNum = passage.passageNumber || pIdx + 1;
                        const pTitle = passage.title || `Passage ${pNum}`;
                        const pTitleVi = passage.titleVi || '';
                        const isLocked =
                          Boolean(passage.isPro || test.isPro || selectedBook?.is_pro) &&
                          !isUserPro &&
                          !passage.contentEn;
                        const preview = getPassagePreview(passage.contentEn);
                        const totalWords = passage.totalWords || passage.wordsCount || 0;
                        const progress = passage.progress || 0;
                        const learnedWords =
                          typeof passage.learnedWords === 'number'
                            ? passage.learnedWords
                            : Math.round((progress * totalWords) / 100);
                        const colorTheme = PASSAGE_CARD_THEMES[pIdx % PASSAGE_CARD_THEMES.length];

                        return (
                          <article
                            key={passage.id || pIdx}
                            className="p-4 sm:p-5 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 group bg-white border-2 border-[#3D352E] rounded-3xl shadow-[0_4px_0px_#3D352E]"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-2.5 py-1 text-[11px] font-extrabold ${colorTheme.badgeBg} rounded-full border-[1.5px] border-[#3D352E] flex items-center gap-1`}
                                  >
                                    <FileText className="w-3.5 h-3.5 shrink-0" />
                                    <span>Passage {pNum}</span>
                                  </span>
                                  {isLocked && (
                                    <span className="px-2.5 py-0.5 text-[10.5px] font-black bg-[#FEF3C7] text-[#8C5311] border-[1.5px] border-[#3D352E] rounded-full flex items-center gap-1">
                                      <Lock className="w-3 h-3 text-[#8C5311] shrink-0" />
                                      <span>PRO</span>
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border shrink-0 tabular-nums ${colorTheme.progBg}`}
                                >
                                  {progress}%
                                </span>
                              </div>

                              <h3
                                onClick={() =>
                                  isLocked
                                    ? onOpenProModal(passage)
                                    : onOpenPassage(passage, test, 'reading')
                                }
                                className="font-display font-extrabold text-base sm:text-[17px] text-[#2B221D] tracking-tight leading-snug group-hover:text-[#557A46] transition-colors cursor-pointer line-clamp-2"
                              >
                                {pTitle}
                              </h3>
                              {pTitleVi && (
                                <p className="text-xs font-bold text-[#4D6B53] mt-1 leading-snug line-clamp-2">
                                  {pTitleVi}
                                </p>
                              )}

                              <div className="mt-3 w-full h-2 bg-[#EFE8DD] rounded-full border border-[#3D352E]/50 overflow-hidden">
                                <div
                                  className={`h-full ${colorTheme.barColor} rounded-full transition-all duration-300`}
                                  style={{ width: `${Math.min(100, progress)}%` }}
                                />
                              </div>

                              <div className="mt-3.5 p-3 bg-[#FAF5EB] rounded-2xl border border-[#E5D8CD] text-xs text-[#5C5248] leading-relaxed">
                                <p className="line-clamp-3">
                                  {isLocked
                                    ? 'Bài đọc học thuật IELTS thuộc gói PRO. Mở khóa để đọc song ngữ đối chiếu và luyện từ vựng ngữ cảnh.'
                                    : preview ||
                                      'Đọc song ngữ Anh–Việt đối chiếu theo từng đoạn văn và chạm từ vựng để tra nghĩa trực tiếp.'}
                                </p>
                              </div>

                              <div className="mt-3.5 flex items-center justify-between text-xs py-2 border-y border-dashed border-[#E3D7C5]">
                                <div className="flex items-center gap-1.5">
                                  <BookOpen className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                                  <span className="font-extrabold text-[#3D352E] tabular-nums">
                                    {totalWords} từ vựng
                                  </span>
                                </div>
                                <div className="text-[11px] font-semibold text-[#786F66] tabular-nums">
                                  Đã thuộc:{' '}
                                  <span className="font-extrabold text-[#4D6B53]">
                                    {learnedWords}/{totalWords}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="mt-4">
                              {isLocked ? (
                                <CrayonButton
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => onOpenProModal(passage)}
                                  className="w-full min-h-[42px]"
                                >
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Mở khóa PRO</span>
                                </CrayonButton>
                              ) : (
                                <div className="grid grid-cols-2 gap-2">
                                  <CrayonButton
                                    variant="primary"
                                    size="sm"
                                    onClick={() => onOpenPassage(passage, test, 'reading')}
                                    className="w-full min-h-[42px]"
                                  >
                                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                                    <span>Đọc song ngữ</span>
                                  </CrayonButton>
                                  <CrayonButton
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onOpenPassage(passage, test, 'gap-fill')}
                                    className="w-full min-h-[42px]"
                                  >
                                    <PenTool className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                                    <span>Đục lỗ</span>
                                  </CrayonButton>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ========================================================================= */
          /* THƯ MỤC CUỐN SÁCH BÁO SONG NGỮ ĐANG MỞ                                   */
          /* ========================================================================= */
          <div className="space-y-5 animate-fadeIn">
            <div
              className="flex items-center justify-between gap-3 rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] px-4 sm:px-6 py-3.5 text-[#FFFDF9]"
              style={{
                background: `linear-gradient(135deg, ${activeNewsCategoryMeta.cover}, ${activeNewsCategoryMeta.coverDark})`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onBackToShelves}
                  className="min-h-[40px] px-3.5 sm:px-4 rounded-full bg-[#FFFDF9] hover:bg-[#FEF3C7] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer active:translate-y-0.5 transition-all"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Thư viện</span>
                </button>

                <div className="min-w-0">
                  <div className="text-[10px] font-black tracking-widest text-[#FDE68A] uppercase truncate">
                    BÁO SONG NGỮ · THƯ MỤC SÁCH
                  </div>
                  <h2 className="font-display font-black text-base sm:text-lg leading-tight truncate">
                    {activeNewsCategoryMeta.name}
                  </h2>
                  <p className="text-[11px] font-semibold text-white/85 truncate hidden sm:block">
                    {activeNewsCategoryMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 border border-white/25 text-xs font-black shrink-0">
                <Newspaper className="w-3.5 h-3.5" style={{ color: activeNewsCategoryMeta.accentColor }} />
                <span style={{ color: activeNewsCategoryMeta.accentColor }}>
                  {filteredNewsArticles.length} bài báo
                </span>
              </div>
            </div>

            {/* Search scoped to this book folder */}
            <section className="bg-white rounded-3xl p-3.5 sm:p-4 border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E]">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-[#786F66] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={newsSearchQuery}
                  onChange={(e) => onNewsSearchChange(e.target.value)}
                  placeholder={`Tìm bài báo trong "${activeNewsCategoryMeta.name}"...`}
                  className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-full bg-[#FAF5EB] border-2 border-[#3D352E]/40 focus:border-[#3D352E] focus:outline-none text-base sm:text-sm font-bold text-[#3D352E] placeholder:text-[#8E8377]"
                />
                {newsSearchQuery && (
                  <button
                    type="button"
                    onClick={() => onNewsSearchChange('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white border border-[#3D352E]/40 flex items-center justify-center text-[#5C5248] hover:bg-[#EFE8D6] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </section>

            {/* Articles Grid */}
            {filteredNewsArticles.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-center space-y-2">
                <Newspaper className="w-10 h-10 text-[#9B8E80] mx-auto" />
                <h3 className="font-display font-black text-base text-[#3D352E]">
                  Không tìm thấy bài báo phù hợp
                </h3>
                <p className="text-xs font-semibold text-[#786F66]">
                  Thử đổi từ khóa tìm kiếm hoặc quay lại thư viện để chọn cuốn khác nhé.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {filteredNewsArticles.map((article, idx) => {
                  const colorTheme = PASSAGE_CARD_THEMES[idx % PASSAGE_CARD_THEMES.length];
                  const preview = article.previewEn || getPassagePreview(article.contentEn);
                  return (
                    <article
                      key={article.id}
                      className="p-4 sm:p-5 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 group bg-white border-2 border-[#3D352E] rounded-3xl shadow-[0_4px_0px_#3D352E]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`px-2.5 py-1 text-[11px] font-extrabold ${colorTheme.badgeBg} rounded-full border-[1.5px] border-[#3D352E] flex items-center gap-1.5`}
                          >
                            <Newspaper className="w-3.5 h-3.5 shrink-0" />
                            <span>Bài #{idx + 1}</span>
                          </span>
                          <span className="px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border bg-[#EAF3E7] text-[#2C4F20] border-[#557A46]/40 shrink-0">
                            {article.topicLabel}
                          </span>
                        </div>

                        <h3
                          onClick={() => onOpenNewsArticle(article)}
                          className="font-display font-extrabold text-base sm:text-[17px] text-[#2B221D] tracking-tight leading-snug group-hover:text-[#557A46] transition-colors cursor-pointer line-clamp-2"
                        >
                          {article.titleVi}
                        </h3>
                        <p className="text-xs font-bold text-[#6E6259] mt-1 leading-snug line-clamp-2">
                          {article.title}
                        </p>

                        <div className="mt-3.5 p-3 bg-[#FAF5EB] rounded-2xl border border-[#E5D8CD] text-xs text-[#5C5248] leading-relaxed">
                          <p className="line-clamp-3">{preview}</p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs py-1.5 border-y border-dashed border-[#E3D7C5] text-[#6E6259]">
                          <span className="font-extrabold text-[#3D352E]">{article.parasCount} đoạn song ngữ</span>
                          <span className="font-bold text-[#557A46]">Miễn phí</span>
                        </div>
                        <CrayonButton
                          variant="primary"
                          size="sm"
                          onClick={() => onOpenNewsArticle(article)}
                          className="w-full min-h-[42px]"
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>Đọc song ngữ</span>
                        </CrayonButton>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default BilingualHubView;
