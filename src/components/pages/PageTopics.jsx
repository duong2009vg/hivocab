// src/components/pages/PageTopics.jsx
// Kho Chủ Đề — Lưới 2×2 Hiện Đại với Bìa Sách IELTS Cambridge, IELTS VOL & Thẻ Học Thuật Hoạt Hình
// Connected to live production Supabase data via useTopics()
import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  ChevronRight,
  ChevronLeft,
  X,
  ArrowLeft,
  Trash2,
  Pencil,
  FolderOpen,
} from 'lucide-react';
import { useTopics } from '../../hooks/useTopics.js';
import { useModal } from '../../context/ModalContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { prefetchTopicDetail } from '../../services/db.js';
import TopicShowcaseCard from '../topics/TopicShowcaseCard.jsx';
import { CrayonDialog, MobileConfirmSheet } from '../ui/crayon/index.jsx';

const ACCENT_DOT_COLORS = [
  '#D95D39',
  '#4D6B53',
  '#2A7BA0',
  '#7C3AED',
  '#D98A1C',
  '#BE185D',
  '#0F766E',
  '#3730A3',
];

function formatShelfDisplayName(folderId, folderLabel, count) {
  const key = String(folderId || '').trim().toLowerCase();
  const suffix = count > 0 ? ` (${count})` : '';
  if (key.includes('học sinh giỏi') || key.includes('hoc sinh gioi') || key === 'hsg') {
    return `Học sinh giỏi${suffix}`;
  }
  if (key.includes('9+') || (key.includes('thpt') && key.includes('2027'))) {
    return `9+ THPT Quốc Gia 2027${suffix}`;
  }
  if (key.includes('thpt') || key.includes('đgnl') || key.includes('dgnl')) {
    return 'THPT / ĐGNL 2026 (Cô MP)';
  }
  if (key === 'cam' || key.includes('cambridge')) {
    return `CAM — Cambridge IELTS${suffix}`;
  }
  if (key.includes('actual')) {
    return `IELTS Actual Tests (VOL)${suffix}`;
  }
  if (key.includes('dest')) {
    return `Destination C1–C2${suffix}`;
  }
  if (key === 'ielts') {
    return `IELTS Trọng Điểm${suffix}`;
  }
  if (key.includes('cefr') || key.includes('oxford')) {
    return `CEFR — Oxford 3000™ & 5000™${suffix}`;
  }
  if (key.includes('sat')) {
    return `SAT — Digital SAT Barron 3500${suffix}`;
  }
  if (key.includes('toeic')) {
    return `TOEIC — Từ Vựng Thương Mại${suffix}`;
  }
  if (key.includes('common')) {
    return `Common Words — Từ Vựng Đời Sống${suffix}`;
  }
  if (key === 'personal') {
    return `Từ Vựng Đã Lưu (Cá Nhân)${suffix}`;
  }
  return `${folderLabel || folderId}${suffix}`;
}

function getShortTopicTitle(rawName, category) {
  const title = String(rawName || '').trim();
  if (!title) return 'Chủ đề';

  const camMatch = title.match(/\b(?:cambridge(?:\s+ielts)?|cam)\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
  if (camMatch && String(category || '').toLowerCase().includes('cam')) {
    return `CAM ${camMatch[1].replace(/\s+/g, '')}`;
  }

  const volMatch = title.match(/\b(?:vol(?:ume)?\.?)\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
  if (volMatch && String(category || '').toLowerCase().includes('actual')) {
    return `IELTS Vol ${volMatch[1].replace(/\s+/g, '')}`;
  }

  if (title.toLowerCase().includes('300+') && title.toLowerCase().includes('trọng điểm')) {
    return '300+ Từ Trọng Điểm THPT 2026';
  }
  if (title.toLowerCase().includes('cấu trúc tiếng anh')) {
    return 'Cấu Trúc Tiếng Anh THPT 2026';
  }
  if (title.toLowerCase().includes('collocation')) {
    return 'Collocation Trọng Điểm 2026';
  }
  if (title.toLowerCase().includes('c1-c2') && title.toLowerCase().includes('thpt')) {
    return 'Từ Vựng Nâng Cao C1–C2 2026';
  }
  if (
    title.toLowerCase().includes('mở rộng') &&
    (title.toLowerCase().includes('26-27') ||
      title.toLowerCase().includes('2026') ||
      title.toLowerCase().includes('trọng điểm'))
  ) {
    return 'Mở Rộng Từ Trọng Điểm 26–27';
  }
  if (title.toLowerCase().includes('unit 26') && title.toLowerCase().includes('preference')) {
    return 'Unit 26: Preference & Leisure';
  }

  return title
    .replace(/^\(Cô MP\)\s*/i, '')
    .replace(/^Chủ đề:\s*/i, '')
    .replace(/^Ôn thi TN THPT:\s*/i, '')
    .replace(/\s*[-—–]\s*Destination\s*C1[-–]C2$/i, '')
    .replace(/\s*[-—–]\s*Dễ xuất hiện.*$/i, '')
    .trim();
}

function inferBookCefr(rawName, category) {
  const text = `${rawName || ''} ${category || ''}`.toLowerCase();
  if (
    text.includes('c1-c2') ||
    text.includes('c1–c2') ||
    text.includes('dest') ||
    text.includes('sat') ||
    text.includes('học sinh giỏi') ||
    text.includes('hoc sinh gioi') ||
    text.includes('hsg')
  ) {
    return 'C1–C2';
  }
  if (text.includes('5000') || text.includes('7.5') || text.includes('cam') || text.includes('actual')) {
    return 'B2–C1';
  }
  if (text.includes('3000') || text.includes('cefr')) {
    return 'A1–B2';
  }
  if (text.includes('thpt') || text.includes('dgnl') || text.includes('đgnl') || text.includes('ielts')) {
    return 'B1–B2';
  }
  if (text.includes('toeic')) {
    return 'A2–B2';
  }
  return 'A2–B1';
}

function getTopicContextLabel(book, shelf) {
  if (book.description && book.description.trim()) {
    return book.description.trim();
  }
  const key = String(shelf?.id || book.category || '').trim().toLowerCase();
  if (key === 'cam' || key.includes('cambridge')) return 'Bộ đề Cambridge IELTS · Học từ theo Passage';
  if (key.includes('actual')) return 'Bộ đề IELTS Actual Tests · Từ vựng đọc hiểu';
  if (key.includes('dest')) return 'Giáo trình Destination C1–C2 chuyên sâu';
  if (key.includes('học sinh giỏi') || key.includes('hoc sinh gioi') || key === 'hsg') return 'Từ vựng C1–C2, Collocation & Idiom tuyển chọn từ đề HSG';
  if (key.includes('thpt') || key.includes('dgnl') || key.includes('đgnl')) return 'Từ vựng & cấu trúc trọng điểm ôn thi THPT';
  if (key.includes('sat')) return 'Digital SAT · Từ vựng học thuật cấp cao';
  if (key.includes('cefr') || key.includes('oxford')) return 'Từ vựng cốt lõi chuẩn Oxford CEFR';
  if (key.includes('toeic')) return 'Từ vựng tiếng Anh giao tiếp & thương mại';
  if (key.includes('common')) return 'Chủ đề giao tiếp đời sống thông dụng';
  if (key === 'personal') return 'Bộ từ vựng cá nhân bạn đã tạo';
  return 'Chủ đề từ vựng 5 chế độ luyện tập FSRS-6';
}

function TopicGridSection({
  shelf,
  isSearchView,
  onSelectFolder,
  onOpenBook,
  onAddBookToShelf,
  onDeleteFolder,
  onRenameTopic,
  onDeleteTopic,
}) {
  return (
    <section className="space-y-3 sm:space-y-4">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 min-w-0 max-w-full text-left">
          <span className="w-8 h-8 rounded-xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0 text-[#4D6B53]">
            <FolderOpen className="w-4 h-4" />
          </span>
          <h2 className="font-display font-extrabold text-sm sm:text-base text-[#382E2B] tracking-tight truncate">
            {shelf.name}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isSearchView ? (
            <button
              type="button"
              onClick={() => onSelectFolder(shelf.id)}
              className="min-h-[36px] px-3 py-1 rounded-full bg-white hover:bg-[#FEF3C7]/70 text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[11px] sm:text-xs font-extrabold cursor-pointer flex items-center gap-1 transition-all shrink-0 active:translate-y-0.5"
            >
              <span>Mở thư mục</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : shelf.canDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDeleteFolder(shelf.id, shelf.code)}
                title={`Xóa thư mục "${shelf.code}"`}
                aria-label={`Xóa thư mục ${shelf.code}`}
                className="min-h-[38px] min-w-[38px] p-2 rounded-full bg-white hover:bg-rose-50 text-[#DE5D53] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer transition-all flex items-center justify-center shrink-0 active:translate-y-0.5"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 2 Col Mobile Grid -> 4 Col Desktop Grid */}
      {shelf.books.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white border-2 border-dashed border-[#3D352E]/35 text-[#6E6259] text-xs font-bold">
          <span>Thư mục này chưa có chủ đề nào.</span>
          <button
            type="button"
            onClick={() => onAddBookToShelf(shelf.id)}
            className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white font-extrabold border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer active:translate-y-0.5 transition-all"
          >
            + Thêm chủ đề đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
          {shelf.books.map((book, idx) => (
            <TopicShowcaseCard
              key={book.id}
              book={book}
              shelf={shelf}
              index={idx}
              contextText={getTopicContextLabel(book, shelf)}
              onOpenBook={onOpenBook}
              onPrefetch={prefetchTopicDetail}
              onRenameTopic={onRenameTopic}
              onDeleteTopic={onDeleteTopic}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function PageTopics() {
  const {
    loading,
    activeCategory,
    setActiveCategory,
    folderList,
    isUserPro,
    searchQuery,
    setSearchQuery,
    openTopic,
    handleRenameTopic,
    handleDeleteTopic,
    handleDeleteFolder,
  } = useTopics();

  const { openModal } = useModal();
  const { user, isPro: isAuthPro } = useAuth();
  const effectiveIsPro = Boolean(isUserPro || isAuthPro);

  const [renamingBook, setRenamingBook] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isSubmittingRename, setIsSubmittingRename] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'topic' | 'folder', id, name }
  const [isDeleting, setIsDeleting] = useState(false);

  const openRenameDialog = useCallback((book) => {
    if (!book?.id) return;
    setRenamingBook(book);
    setRenameDraft(book.title || '');
  }, []);

  const closeRenameDialog = useCallback(() => {
    if (isSubmittingRename) return;
    setRenamingBook(null);
    setRenameDraft('');
  }, [isSubmittingRename]);

  const submitRenameDialog = useCallback(
    async (e) => {
      if (e) e.preventDefault();
      if (!renamingBook?.id || isSubmittingRename) return;
      const trimmed = renameDraft.trim();
      if (!trimmed) return;
      if (trimmed === String(renamingBook.title || '').trim()) {
        setRenamingBook(null);
        setRenameDraft('');
        return;
      }
      setIsSubmittingRename(true);
      try {
        const ok = await handleRenameTopic(renamingBook.id, trimmed);
        if (ok) {
          setRenamingBook(null);
          setRenameDraft('');
        }
      } finally {
        setIsSubmittingRename(false);
      }
    },
    [renamingBook, renameDraft, isSubmittingRename, handleRenameTopic]
  );

  const [recentBookIds, setRecentBookIds] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      const parsed = JSON.parse(localStorage.getItem('hivocab_recent_topic_ids') || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    } catch {
      return [];
    }
  });

  // Category horizontal scroll & drag state
  const categoryScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const isDraggingPills = useRef(false);
  const dragStartX = useRef(0);
  const dragScrollLeft = useRef(0);
  const hasDragged = useRef(false);

  const checkScrollState = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 4;
    setHasOverflow(overflow);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const scrollCategoryPills = useCallback((direction) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -240 : 240,
      behavior: 'smooth',
    });
  }, []);

  const handleCategoryWheel = useCallback((e) => {
    const el = categoryScrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  }, []);

  const handleMouseDownPills = useCallback((e) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    isDraggingPills.current = true;
    hasDragged.current = false;
    dragStartX.current = e.pageX - el.offsetLeft;
    dragScrollLeft.current = el.scrollLeft;
  }, []);

  const handleMouseMovePills = useCallback((e) => {
    if (!isDraggingPills.current || !categoryScrollRef.current) return;
    const x = e.pageX - categoryScrollRef.current.offsetLeft;
    const walk = x - dragStartX.current;
    if (Math.abs(walk) > 6) hasDragged.current = true;
    categoryScrollRef.current.scrollLeft = dragScrollLeft.current - walk;
  }, []);

  const handleMouseUpOrLeavePills = useCallback(() => {
    isDraggingPills.current = false;
  }, []);

  const handleOpenCreateTopic = useCallback(
    (defaultCategory) => {
      if (!user) {
        openModal('requireLogin', {
          title: 'Đăng nhập để tạo chủ đề',
          message:
            'Bạn cần đăng nhập tài khoản để tự tạo và thêm chủ đề từ vựng mới nhé!',
          actionName: 'tạo chủ đề',
        });
        return;
      }
      if (defaultCategory && defaultCategory !== 'all') {
        openModal('createTopic', {
          initialStep: 'topic',
          defaultCategory,
        });
      } else {
        openModal('createTopic');
      }
    },
    [user, openModal]
  );

  // Transform live folderList & topics into clean sections
  const shelves = useMemo(() => {
    return folderList.map((folder, shelfIdx) => {
      const folderCode = folder.label || folder.name || folder.id;
      const books = (folder.topics || []).map((topic, bookIdx) => {
        const actualWords = Number(topic.totalWords || topic.word_count || 0);
        const progress = Math.min(100, Math.max(0, Math.round(topic.progress || 0)));
        const learnedCount =
          actualWords > 0 ? Math.round((actualWords * progress) / 100) : 0;

        return {
          id: topic.id,
          title: topic.name || 'Chủ đề từ vựng',
          shortSpine: getShortTopicTitle(topic.name, folder.id),
          description: topic.description || '',
          coverColor:
            ACCENT_DOT_COLORS[(shelfIdx * 3 + bookIdx) % ACCENT_DOT_COLORS.length],
          wordCount: actualWords,
          learnedCount,
          progress,
          cefr: inferBookCefr(topic.name, folder.id),
          isLockedPro: Boolean(topic.is_pro && !effectiveIsPro),
          isCustom: Boolean(
            user?.id &&
            topic.user_id &&
            String(topic.user_id) === String(user.id) &&
            topic.is_public !== true
          ),
          category: topic.category || folder.id,
        };
      });

      return {
        id: folder.id,
        code: folderCode,
        name: formatShelfDisplayName(folder.id, folderCode, books.length),
        totalTopicsCount: books.length,
        avgProgress: folder.avgProgress || 0,
        canDelete: Boolean(folder.canDelete),
        books,
      };
    });
  }, [folderList, effectiveIsPro, user?.id]);

  // Resolve active folder (no "all" view — always defaults to first available folder)
  const effectiveCategory = useMemo(() => {
    if (shelves.length === 0) return '';
    const currentKey = String(activeCategory || '').trim().toLowerCase();
    const matched = shelves.find((s) => s.id.trim().toLowerCase() === currentKey);
    return matched ? matched.id : shelves[0].id;
  }, [shelves, activeCategory]);

  useEffect(() => {
    if (effectiveCategory && effectiveCategory !== activeCategory) {
      setActiveCategory(effectiveCategory);
    }
  }, [effectiveCategory, activeCategory, setActiveCategory]);

  // Filter folders & topics: cross-folder when searching, selected folder otherwise
  const filteredShelves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sourceShelves = q
      ? shelves
      : shelves.filter(
          (shelf) =>
            shelf.id.trim().toLowerCase() === effectiveCategory.trim().toLowerCase()
        );

    return sourceShelves
      .map((shelf) => {
        if (!q) return shelf;
        const matchingBooks = shelf.books.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.shortSpine.toLowerCase().includes(q) ||
            shelf.code.toLowerCase().includes(q)
        );
        if (
          shelf.name.toLowerCase().includes(q) ||
          shelf.code.toLowerCase().includes(q) ||
          matchingBooks.length > 0
        ) {
          return {
            ...shelf,
            books: matchingBooks.length > 0 ? matchingBooks : shelf.books,
          };
        }
        return null;
      })
      .filter(Boolean);
  }, [shelves, effectiveCategory, searchQuery]);

  // Aggregate stats
  const stats = useMemo(() => {
    let totalBooks = 0;
    let totalWords = 0;
    let learnedWords = 0;
    shelves.forEach((s) => {
      totalBooks += s.books.length;
      s.books.forEach((b) => {
        totalWords += b.wordCount;
        learnedWords += b.learnedCount;
      });
    });
    return {
      totalShelves: shelves.length,
      totalBooks,
      totalWords,
      learnedWords,
    };
  }, [shelves]);

  // Dynamic category filter pills (only real folders — "Tất cả chủ đề" removed)
  const categoryPills = useMemo(() => {
    return shelves.map((shelf) => ({
      id: shelf.id,
      label: shelf.code,
      count: shelf.books.length,
    }));
  }, [shelves]);

  useEffect(() => {
    checkScrollState();
    const el = categoryScrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScrollState, { passive: true });
    window.addEventListener('resize', checkScrollState);
    return () => {
      el.removeEventListener('scroll', checkScrollState);
      window.removeEventListener('resize', checkScrollState);
    };
  }, [checkScrollState, categoryPills]);

  useEffect(() => {
    if (!categoryScrollRef.current) return;
    const activeEl = categoryScrollRef.current.querySelector('[data-active-pill="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeCategory]);

  // Recently opened topics for Quick Resume Strip
  const recentBooks = useMemo(() => {
    if (!recentBookIds.length || !shelves.length) return [];
    const lookup = new Map();
    shelves.forEach((shelf) => {
      shelf.books.forEach((book) => {
        lookup.set(String(book.id), { book, shelf });
      });
    });
    return recentBookIds.map((id) => lookup.get(String(id))).filter(Boolean);
  }, [recentBookIds, shelves]);

  const handleOpenBook = useCallback(
    (book, shelf) => {
      setRecentBookIds((prev) => {
        const next = [book.id, ...prev.filter((id) => String(id) !== String(book.id))].slice(0, 3);
        try {
          localStorage.setItem('hivocab_recent_topic_ids', JSON.stringify(next));
        } catch (_) {}
        return next;
      });
      const go = () => openTopic(book.id, book.title, book.category || shelf?.id);
      if (
        typeof document !== 'undefined' &&
        typeof document.startViewTransition === 'function' &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ) {
        document.startViewTransition(go);
      } else {
        go();
      }
    },
    [openTopic]
  );

  return (
    <div
      id="page-topics"
      className="page active min-h-screen text-[#382E2B] selection:bg-[#FEF3C7] selection:text-[#382E2B] lg:pl-[var(--sidebar-w,244px)] hi-mobile-pb lg:pb-12 pwa-safe-top"
      style={{
        backgroundColor: '#FAF5EB',
        fontFamily: "'Quicksand', 'Nunito', sans-serif",
      }}
    >
      <main className="flex-1 min-w-0 px-4 py-4 sm:p-6 lg:p-7 max-w-[1400px] mx-auto w-full">
        {/* TOP SEARCH + CREATE BAR */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 sm:pb-4 border-b-2 border-dashed border-[#DECDBB]">
          <div className="hidden lg:block">
            <p className="text-xs sm:text-sm font-semibold text-[#6E6259] tabular-nums">
              {stats.totalWords > 0 ? (
                <>
                  Đã thuộc{' '}
                  <strong className="text-[#557A46]">
                    {stats.learnedWords.toLocaleString()}
                  </strong>{' '}
                  / {stats.totalWords.toLocaleString()} từ vựng trên{' '}
                  <strong className="text-[#3D352E]">{stats.totalBooks} chủ đề</strong>
                </>
              ) : (
                <>
                  Khám phá <strong className="text-[#3D352E]">{stats.totalBooks} chủ đề</strong> trong{' '}
                  <strong className="text-[#3D352E]">{stats.totalShelves} thư mục học tập</strong>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-nowrap items-center gap-2 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0 max-w-full lg:max-w-xs lg:w-72 lg:flex-initial">
              <Search className="w-4 h-4 text-[#6E6259] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm chủ đề (CAM 19, Vol 10, THPT...)"
                className="w-full h-11 pl-10 pr-10 py-1 rounded-2xl sm:rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] sm:border-2 sm:border-[#382E2B] sm:shadow-[0_2px_0px_#382E2B] text-base sm:text-sm font-bold text-[#382E2B] placeholder-[#8E8176] focus:outline-none focus:border-[#4D6B53] focus:ring-2 focus:ring-[#4D6B53]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-0 top-0 bottom-0 min-w-[44px] flex items-center justify-center text-[#6E6259] hover:text-[#3D352E] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Create New Topic / Folder Button */}
            <button
              type="button"
              onClick={() => handleOpenCreateTopic(effectiveCategory)}
              aria-label="Tạo chủ đề hoặc thư mục mới"
              title="Tạo chủ đề mới"
              className="flex h-11 w-11 sm:w-auto px-0 sm:px-3.5 lg:px-4 rounded-full bg-[#D95D39] hover:bg-[#BF4D2C] text-white font-extrabold text-xs border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#382E2B] transition-all items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Tạo chủ đề mới</span>
            </button>
          </div>
        </header>

        {/* QUICK RESUME STRIP */}
        {recentBooks.length > 0 && !searchQuery && (
          <section className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-[11px] font-extrabold text-[#6E6259] whitespace-nowrap shrink-0">
              Tiếp tục học:
            </span>
            {recentBooks.map(({ book, shelf }) => (
              <button
                key={book.id}
                type="button"
                onClick={() => handleOpenBook(book, shelf)}
                className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[40px] rounded-full bg-[#FFFDF9] hover:bg-[#FEF3C7]/60 border-[1.5px] border-[#E3D7C5] sm:border-2 sm:border-[#382E2B] sm:shadow-[0_2px_0px_#382E2B] active:scale-95 transition-all cursor-pointer shrink-0 max-w-[230px]"
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full border border-[#382E2B] shrink-0"
                  style={{ backgroundColor: book.coverColor }}
                />
                <span className="text-xs font-extrabold text-[#382E2B] truncate">
                  {book.shortSpine || book.title}
                </span>
                {book.progress > 0 && (
                  <span className="text-[10.5px] font-black tabular-nums text-[#4D6B53] bg-[#EAF3EB] px-1.5 py-0.5 rounded-full shrink-0">
                    {book.progress}%
                  </span>
                )}
              </button>
            ))}
          </section>
        )}

        {/* FOLDER / CATEGORY PILLS */}
        <section className="mt-3.5">
          <div className="flex items-center gap-1.5 mb-2 w-full min-w-0">
            {hasOverflow && (
              <button
                type="button"
                onClick={() => scrollCategoryPills('left')}
                disabled={!canScrollLeft}
                aria-label="Cuộn sang trái"
                className={`hidden sm:flex w-8 h-8 rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] items-center justify-center shrink-0 transition-all ${
                  canScrollLeft
                    ? 'bg-white hover:bg-[#FEF3C7] text-[#302A24] cursor-pointer active:scale-95'
                    : 'opacity-25 cursor-not-allowed bg-[#EFE8D6] text-[#786F66]'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <div
              ref={categoryScrollRef}
              onWheel={handleCategoryWheel}
              onMouseDown={handleMouseDownPills}
              onMouseMove={handleMouseMovePills}
              onMouseUp={handleMouseUpOrLeavePills}
              onMouseLeave={handleMouseUpOrLeavePills}
              className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar scroll-smooth cursor-grab active:cursor-grabbing select-none"
            >
              {categoryPills.map((pill) => {
                const active =
                  !searchQuery.trim() &&
                  effectiveCategory.toLowerCase() === pill.id.toLowerCase();
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-active-pill={active ? 'true' : undefined}
                    onClick={() => {
                      if (hasDragged.current) return;
                      setSearchQuery('');
                      setActiveCategory(pill.id);
                    }}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-full font-extrabold text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 select-none shrink-0 ${
                      active
                        ? 'bg-[#4D6B53] text-white border-[1.5px] sm:border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B]'
                        : 'bg-[#F5EFE3] sm:bg-[#FFFDF9] hover:bg-[#FEF3C7] text-[#382E2B] border border-transparent sm:border-2 sm:border-[#382E2B]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        active
                          ? 'bg-white/20 text-white sm:bg-[#FEF3C7] sm:text-[#382E2B]'
                          : 'bg-[#FFFDF9] text-[#6E6259] sm:bg-[#F4EDE2]'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasOverflow && (
              <button
                type="button"
                onClick={() => scrollCategoryPills('right')}
                disabled={!canScrollRight}
                aria-label="Cuộn sang phải"
                className={`hidden sm:flex w-8 h-8 rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] items-center justify-center shrink-0 transition-all ${
                  canScrollRight
                    ? 'bg-white hover:bg-[#FEF3C7] text-[#302A24] cursor-pointer active:scale-95'
                    : 'opacity-25 cursor-not-allowed bg-[#EFE8D6] text-[#786F66]'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* MAIN ILLUSTRATED TOPICS GRID (2 cols mobile / 4 cols desktop) */}
        {loading && shelves.length === 0 ? (
          <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] sm:aspect-[4/5] rounded-2xl sm:rounded-3xl bg-[#EFE6D6] border-2 border-[#3D352E]/20 animate-pulse"
              />
            ))}
          </div>
        ) : filteredShelves.length === 0 ? (
          <div className="mt-6 text-center py-12 px-5 rounded-3xl bg-white border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E]">
            <p className="font-display font-extrabold text-base text-[#3D352E]">
              Không tìm thấy chủ đề nào phù hợp
            </p>
            <p className="text-xs font-semibold text-[#6E6259] mt-1">
              Bạn có thể thử từ khóa khác hoặc tự tạo thêm chủ đề từ vựng mới nhé!
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[42px] py-2 px-4 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#3D352E] font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer"
                >
                  Xóa từ khóa tìm kiếm
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenCreateTopic(effectiveCategory)}
                className="min-h-[42px] py-2 px-5 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo chủ đề mới</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-7 sm:space-y-9">
            {filteredShelves.map((shelf) => (
              <TopicGridSection
                key={shelf.id}
                shelf={shelf}
                isSearchView={Boolean(searchQuery.trim())}
                onSelectFolder={(folderId) => {
                  setSearchQuery('');
                  setActiveCategory(folderId);
                }}
                onOpenBook={handleOpenBook}
                onAddBookToShelf={(shelfId) => handleOpenCreateTopic(shelfId)}
                onDeleteFolder={(folderId, folderName) =>
                  setDeleteTarget({ type: 'folder', id: folderId, name: folderName || folderId })
                }
                onRenameTopic={openRenameDialog}
                onDeleteTopic={(topicId, topicName) =>
                  setDeleteTarget({ type: 'topic', id: topicId, name: topicName || 'chủ đề này' })
                }
              />
            ))}
          </div>
        )}
      </main>

      {/* RENAME CUSTOM TOPIC MODAL (Bottom Sheet on mobile, Dialog on desktop) */}
      <CrayonDialog
        open={Boolean(renamingBook)}
        onClose={closeRenameDialog}
        labelledBy="rename-topic-dialog-title"
        className="max-w-md p-4 sm:p-6"
      >
        <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#E3D7C5]">
          <h3
            id="rename-topic-dialog-title"
            className="font-display font-extrabold text-base sm:text-lg text-[#382E2B] flex items-center gap-2"
          >
            <Pencil className="w-4 h-4 text-[#4D6B53] shrink-0" />
            <span>Đổi tên chủ đề</span>
          </h3>
          <button
            type="button"
            onClick={closeRenameDialog}
            disabled={isSubmittingRename}
            aria-label="Đóng"
            className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#FFFDF9] hover:bg-[#EFE5D5] text-[#382E2B] border-[1.5px] border-[#E3D7C5] flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={submitRenameDialog} className="space-y-4">
          <div>
            <label
              htmlFor="rename-topic-input"
              className="block text-xs font-bold text-[#6E6259] mb-1.5"
            >
              Tên chủ đề mới
            </label>
            <input
              id="rename-topic-input"
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') closeRenameDialog();
              }}
              maxLength={120}
              autoFocus
              disabled={isSubmittingRename}
              placeholder="Nhập tên chủ đề..."
              className="w-full px-3.5 py-2.5 text-base sm:text-sm font-bold text-[#382E2B] bg-[#FFFDF9] border-[1.5px] sm:border-2 border-[#382E2B] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#4D6B53]"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeRenameDialog}
              disabled={isSubmittingRename}
              className="min-h-[44px] px-4 py-2 rounded-full bg-[#FFFDF9] hover:bg-[#EFE5D5] text-[#382E2B] text-xs font-extrabold border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmittingRename || !renameDraft.trim()}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#4D6B53] hover:bg-[#3F5944] text-white text-xs font-extrabold border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] cursor-pointer disabled:opacity-50"
            >
              {isSubmittingRename ? 'Đang lưu...' : 'Lưu tên mới'}
            </button>
          </div>
        </form>
      </CrayonDialog>

      {/* Native Crayon Confirmation for Deleting Custom Folder / Topic */}
      <MobileConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || isDeleting) return;
          setIsDeleting(true);
          try {
            if (deleteTarget.type === 'folder') {
              await handleDeleteFolder(deleteTarget.id, deleteTarget.name, { skipConfirm: true });
            } else {
              await handleDeleteTopic(deleteTarget.id, deleteTarget.name, { skipConfirm: true });
            }
            setDeleteTarget(null);
          } finally {
            setIsDeleting(false);
          }
        }}
        title={
          deleteTarget?.type === 'folder'
            ? `Xóa thư mục "${deleteTarget?.name || ''}"?`
            : `Xóa chủ đề "${deleteTarget?.name || ''}"?`
        }
        description={
          deleteTarget?.type === 'folder'
            ? 'Tất cả chủ đề bạn tạo bên trong thư mục này sẽ bị xóa vĩnh viễn.'
            : 'Chủ đề và toàn bộ từ vựng tự tạo bên trong sẽ bị xóa khỏi tài khoản.'
        }
        confirmLabel="Xóa"
        cancelLabel="Giữ lại"
        tone="danger"
        loading={isDeleting}
      />
    </div>
  );
}

export default PageTopics;
