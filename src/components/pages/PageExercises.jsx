// src/components/pages/PageExercises.jsx
// Lộ trình ôn thi THPT Quốc Gia - 3 Quyển sách trên Kệ sách
// Quyển 1: 38 đề THPT trường, sở
// Quyển 2: Chinh phục 9+ THPT Quốc Gia (29 chuyên đề: lý thuyết + bài tập)
// Quyển 3: Bộ 10 đề dự đoán THPT
// Thiết kế: 3 cuốn sách thật trên kệ sách gỗ, nhấp vào sách mới mở nội dung chi tiết bên trong.

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useThptExams } from '../../hooks/useThptExams';
import { ExamCard } from '../thpt/ExamCard';
import { ExamCustomTimeModal, ExamHistoryModal } from '../thpt/ExamModals';
import { useRoute } from '../../router/RouteContext.jsx';
import {
  BookOpen,
  School,
  Landmark,
  Search,
  X,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  ChevronRight,
  Layers,
} from 'lucide-react';
import RoadmapChuyenDeView from '../exercises/RoadmapChuyenDeView.jsx';
import { CrayonCard, CrayonButton, CrayonChip, CrayonInput } from '../ui/crayon/index.jsx';

const RESUME_KEY = 'hv_roadmap_open_book';

const BOOKS = [
  {
    id: 'book1',
    number: 'QUYỂN 1',
    title: '38 đề THPT trường, sở',
    subtitle: 'Đề thi thử chính thức & khảo sát từ các trường chuyên và Sở GD&ĐT cả nước',
    stat: '38 ĐỀ THI',
    statDetail: 'Trường Chuyên & Sở GD&ĐT',
    icon: School,
    cover: '#2D5A3D',
    coverDark: '#1E3E2A',
    ribbonColor: '#F59E0B',
    accentColor: '#86EFAC',
  },
  {
    id: 'book2',
    number: 'QUYỂN 2',
    title: 'Chinh phục 9+ THPT Quốc Gia',
    subtitle: '29 chuyên đề học tập · Học lý thuyết & chiến thuật trước, sau đó luyện tập thực chiến',
    stat: '29 CHUYÊN ĐỀ',
    statDetail: '1.028 Câu hỏi có giải thích',
    icon: BookOpen,
    cover: '#B45309',
    coverDark: '#78350F',
    ribbonColor: '#EAB308',
    accentColor: '#FDE047',
  },
  {
    id: 'book3',
    number: 'QUYỂN 3',
    title: 'Bộ 10 đề dự đoán THPT',
    subtitle: '10 đề phát triển minh họa theo chuẩn ma trận đề thi mới nhất của Bộ GD&ĐT 2026',
    stat: '10 ĐỀ DỰ ĐOÁN',
    statDetail: '40 câu / 50 phút chuẩn ma trận',
    icon: Landmark,
    cover: '#1E3A8A',
    coverDark: '#172554',
    ribbonColor: '#38BDF8',
    accentColor: '#93C5FD',
  },
];

export function PageExercises() {
  const { navigateTo } = useRoute();
  const { allExams, loading, error, bestScores, attemptHistoryMap } = useThptExams();

  // Quyển đang mở: null = đang ở kệ sách, 'book1' | 'book2' | 'book3'
  const [openBook, setOpenBook] = useState(() => {
    try {
      const saved = sessionStorage.getItem(RESUME_KEY);
      return BOOKS.some((b) => b.id === saved) ? saved : null;
    } catch (_) {
      return null;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.removeItem(RESUME_KEY);
    } catch (_) {
      /* ignore */
    }
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [customTimeModal, setCustomTimeModal] = useState(null);
  const [historyModalExam, setHistoryModalExam] = useState(null);

  const handleOpenBook = useCallback((id) => {
    setOpenBook(id);
    setSearchQuery('');
    setActiveFilter('all');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleCloseBook = useCallback(() => {
    setOpenBook(null);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStart = useCallback(
    (examId, minutes, opts = {}) => {
      try {
        sessionStorage.setItem(RESUME_KEY, openBook || '');
      } catch (_) {
        /* ignore */
      }
      window._thptStartConfig = { examId, minutes, isCustomTime: Boolean(opts?.isCustomTime) };
      navigateTo('thpt-room', true);
    },
    [navigateTo, openBook]
  );

  const handleOpenCustomTime = useCallback((examId, examTitle) => {
    setCustomTimeModal({ examId, examTitle });
  }, []);

  const handleCustomTimeStart = useCallback(
    (examId, minutes) => {
      setCustomTimeModal(null);
      handleStart(examId, minutes, { isCustomTime: true });
    },
    [handleStart]
  );

  const handleOpenHistory = useCallback((examObj) => {
    if (!examObj) return;
    setHistoryModalExam(examObj);
  }, []);

  const handleReviewHistoryAttempt = useCallback(
    (attempt) => {
      if (!historyModalExam || !attempt) return;
      try {
        sessionStorage.setItem(RESUME_KEY, openBook || '');
      } catch (_) {
        /* ignore */
      }
      window._thptStartConfig = {
        examId: historyModalExam.id,
        minutes: 0,
        reviewAttempt: attempt,
      };
      setHistoryModalExam(null);
      navigateTo('thpt-room', true);
    },
    [historyModalExam, navigateTo, openBook]
  );

  const schoolExams = useMemo(
    () => (allExams || []).filter((e) => !e.id.startsWith('thpt-exam-dev-')),
    [allExams]
  );
  const predictedExams = useMemo(
    () => (allExams || []).filter((e) => e.id.startsWith('thpt-exam-dev-')),
    [allExams]
  );

  const currentBookExams = useMemo(
    () => (openBook === 'book3' ? predictedExams : schoolExams),
    [openBook, predictedExams, schoolExams]
  );

  const filteredExams = useMemo(() => {
    let list = currentBookExams;
    if (activeFilter === 'free') list = list.filter((e) => !e.is_pro);
    else if (activeFilter === 'pro') list = list.filter((e) => Boolean(e.is_pro));
    else if (activeFilter === 'completed') {
      list = list.filter(
        (e) => Boolean(bestScores[e.id] || (attemptHistoryMap[e.id] || []).length > 0)
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (e) => (e.title || '').toLowerCase().includes(q) || (e.id || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [currentBookExams, activeFilter, searchQuery, bestScores, attemptHistoryMap]);

  const freeCount = useMemo(() => currentBookExams.filter((e) => !e.is_pro).length, [currentBookExams]);
  const proCount = useMemo(() => currentBookExams.filter((e) => Boolean(e.is_pro)).length, [currentBookExams]);
  const completedCount = useMemo(
    () =>
      currentBookExams.filter(
        (e) => Boolean(bestScores[e.id] || (attemptHistoryMap[e.id] || []).length > 0)
      ).length,
    [currentBookExams, bestScores, attemptHistoryMap]
  );

  const activeBookMeta = BOOKS.find((b) => b.id === openBook) || null;

  const pillBase =
    'px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 border-[#3D352E] whitespace-nowrap transition-all cursor-pointer';

  return (
    <div
      id="page-exercises"
      className="page active min-h-screen bg-[#FAF5EB] font-sans antialiased text-[#3D352E] lg:pl-[var(--sidebar-w,244px)] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-12"
    >
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
        {!activeBookMeta ? (
          /* ========================================================================= */
          /* KỆ SÁCH LỘ TRÌNH THPT (3 CUỐN SÁCH THẬT ĐỨNG TRÊN KỆ)                      */
          /* ========================================================================= */
          <div className="space-y-6 animate-fadeIn">
            {/* Top Page Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b-2 border-[#3D352E]">
              <CrayonCard variant="compact" padding="none" className="inline-flex items-center gap-2 p-1.5 rounded-2xl shadow-[0_2px_0px_#3D352E]">
                <CrayonChip tone="neutral" className="bg-[#FEF3C7] text-[#3D352E] border-0">
                  48 Đề thi
                </CrayonChip>
                <CrayonChip tone="primary" className="border-0">
                  29 Chuyên đề
                </CrayonChip>
              </CrayonCard>
            </div>

            {/* 3 COMPACT HARDCOVER BOOKS — Horizontal Snap Bookshelf on Mobile & Shelf Line */}
            <section aria-label="Bộ sách luyện thi THPT" className="pt-1">
              <div className="w-full overflow-x-auto no-scrollbar px-1">
                <div className="flex items-end justify-start gap-3.5 sm:gap-4 min-w-max pt-4 pb-0">
                  {BOOKS.map((book) => {
                    const Icon = book.icon;
                    return (
                      <div
                        key={book.id}
                        onClick={() => handleOpenBook(book.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenBook(book.id);
                          }
                        }}
                        className="book-cover-item group relative w-[154px] sm:w-[176px] min-h-[208px] rounded-tr-xl rounded-br-[3px] rounded-tl-[3px] rounded-bl-[2px] border-2 border-b-0 border-[#382E2B] shadow-[3px_0px_0px_#382E2B] hover:shadow-[5px_4px_0px_#382E2B] cursor-pointer flex flex-col justify-between p-2.5 sm:p-3 text-[#FAF5EB] select-none shrink-0"
                        style={{
                          background: `linear-gradient(155deg, ${book.cover}, ${book.coverDark})`,
                        }}
                      >
                        {/* Left Spine Crease */}
                        <div className="absolute left-0 top-0 bottom-0 w-2.5 border-r border-[#3D352E]/60 bg-black/20 pointer-events-none" />

                        {/* Top Book Meta */}
                        <div className="pl-2 flex items-center justify-between gap-1 text-[9px] font-bold tracking-wider uppercase text-[#E6C98A]">
                          <span className="truncate">{book.number}</span>
                          <span
                            className="px-1 py-0.5 rounded bg-black/25 border border-[#E6C98A]/35 text-[8px] font-black shrink-0 leading-none"
                            style={{ color: book.accentColor }}
                          >
                            {book.stat}
                          </span>
                        </div>

                        {/* Center Framed Book Title & Description */}
                        <div className="pl-2 my-auto py-2 border-y border-[#E6C98A]/35 space-y-1.5">
                          <div className="flex items-start gap-1.5">
                            <div className="w-6 h-6 rounded-md border border-[#E6C98A]/50 bg-black/20 flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-3 h-3 text-[#E6C98A]" />
                            </div>
                            <h2 className="font-heading font-bold text-xs sm:text-[13px] leading-snug text-[#FAF5EB]">
                              {book.title}
                            </h2>
                          </div>
                          <p className="text-[10px] text-[#FAF5EB]/80 font-medium leading-snug line-clamp-2">
                            {book.subtitle}
                          </p>
                        </div>

                        {/* Bottom Footer Meta & Open Cue */}
                        <div className="pl-2 flex items-center justify-between gap-1 text-[9px] text-[#E6C98A]/95 font-semibold">
                          <span className="truncate">{book.statDetail}</span>
                          <span className="inline-flex items-center gap-0.5 font-black text-[#FEF3C7] shrink-0">
                            <span>Mở</span>
                            <ChevronRight className="w-2.5 h-2.5 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div aria-hidden="true" className="w-full">
                <div className="w-full h-[3.5px] bg-[#382E2B] rounded-full" />
                <div className="mx-2 h-[5px] bg-[#DFD2BD] rounded-b-full" />
              </div>
            </section>

            {/* Helpful mascot tip */}
            <CrayonCard variant="elevated" padding="md" className="flex items-center gap-3.5 sm:p-5">
              <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] border-2 border-[#3D352E] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#D97706]" />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#786F66] leading-relaxed">
                <strong className="text-[#3D352E]">Gợi ý lộ trình hiệu quả:</strong> Hãy bắt đầu ôn từ{' '}
                <strong className="text-[#B45309]">Quyển 2 (29 Chuyên đề)</strong> để vững chắc lý thuyết và chiến thuật làm bài, sau đó bứt phá thực chiến cùng{' '}
                <strong className="text-[#557A46]">Quyển 1 (38 Đề trường sở)</strong> và{' '}
                <strong className="text-[#1E3A8A]">Quyển 3 (10 Đề dự đoán 2026)</strong> nhé!
              </p>
            </CrayonCard>
          </div>
        ) : (
          /* ========================================================================= */
          /* NỘI DUNG CHI TIẾT BÊN TRONG QUYỂN SÁCH ĐANG MỞ                              */
          /* ========================================================================= */
          <div key={activeBookMeta.id} className="space-y-5 animate-fadeIn">
            {/* Top Navigation & Back-to-Bookshelf Toolbar */}
            <div
              className="flex items-center justify-between gap-3 rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] px-4 sm:px-6 py-3.5 text-[#FAF5EB]"
              style={{
                background: `linear-gradient(135deg, ${activeBookMeta.cover}, ${activeBookMeta.coverDark})`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <CrayonButton
                  variant="outline"
                  size="sm"
                  onClick={handleCloseBook}
                  className="min-h-[42px] px-3.5 sm:px-4 hover:bg-[#FEF3C7] gap-1.5 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Kệ sách</span>
                </CrayonButton>

                <div className="min-w-0">
                  <div className="text-[10px] font-black tracking-widest text-[#F4D98A] uppercase">
                    {activeBookMeta.number}
                  </div>
                  <h2 className="font-heading font-black text-base sm:text-lg leading-tight truncate">
                    {activeBookMeta.title}
                  </h2>
                </div>
              </div>

              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/25 border border-white/20 text-xs font-black">
                <Layers className="w-3.5 h-3.5" style={{ color: activeBookMeta.accentColor }} />
                <span style={{ color: activeBookMeta.accentColor }}>{activeBookMeta.stat}</span>
              </div>
            </div>

            {/* Book Body Content */}
            {openBook === 'book2' ? (
              /* QUYỂN 2: 29 CHUYÊN ĐỀ HỌC TẬP (LÝ THUYẾT + LUYỆN TẬP) */
              <RoadmapChuyenDeView />
            ) : (
              /* QUYỂN 1 (38 ĐỀ TRƯỜNG SỞ) HOẶC QUYỂN 3 (10 ĐỀ DỰ ĐOÁN) */
              <div className="space-y-5">
                {/* Search & Filter Bar */}
                <CrayonCard variant="elevated" padding="md" className="sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg sm:text-xl font-heading font-black text-[#3D352E]">
                        {openBook === 'book1' ? 'Quyển 1: 38 đề THPT trường, sở' : 'Quyển 3: Bộ 10 đề dự đoán THPT 2026'}
                      </h3>
                      <p className="text-xs sm:text-sm font-semibold text-[#786F66]">
                        {openBook === 'book1'
                          ? 'Tổng hợp 38 đề thi chính thức & khảo sát chất lượng từ các trường THPT Chuyên và Sở GD&ĐT cả nước.'
                          : 'Bộ 10 đề thi phát triển theo đúng ma trận cấu trúc minh họa mới nhất của Bộ GD&ĐT (40 câu / 50 phút).'}
                      </p>
                    </div>
                    <CrayonChip tone="primary" className="px-3 py-1 shrink-0">
                      {currentBookExams.length} Đề thi
                    </CrayonChip>
                  </div>

                  {/* Search Input */}
                  <div className="relative w-full">
                    <CrayonInput
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        openBook === 'book1'
                          ? 'Tìm đề thi theo tỉnh, trường (Hà Nội, Sư Phạm, Chuyên Lam Sơn...)'
                          : 'Tìm theo số đề (Đề 01, Đề 02...)'
                      }
                      className="pl-10 pr-10 py-2.5 text-xs sm:text-sm shadow-[0_2px_0px_#3D352E]"
                    />
                    <Search className="w-4 h-4 text-[#786F66] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa từ khóa"
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-[#786F66] hover:text-[#3D352E] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveFilter('all')}
                      className={`${pillBase} ${
                        activeFilter === 'all'
                          ? 'bg-[#3D352E] text-white shadow-[0_2px_0px_#3D352E]'
                          : 'bg-white text-[#3D352E] hover:bg-[#FAF5EB] hover:-translate-y-0.5 active:translate-y-0.5 shadow-[0_2px_0px_#3D352E]'
                      }`}
                    >
                      Tất cả ({currentBookExams.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('free')}
                      className={`${pillBase} ${
                        activeFilter === 'free'
                          ? 'bg-[#557A46] text-white shadow-[0_2px_0px_#3D352E]'
                          : 'bg-[#EAF5E4] text-[#3D6130] hover:bg-[#dcead4] hover:-translate-y-0.5 active:translate-y-0.5 shadow-[0_2px_0px_#3D352E]'
                      }`}
                    >
                      Miễn phí ({freeCount})
                    </button>
                    {proCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveFilter('pro')}
                        className={`${pillBase} ${
                          activeFilter === 'pro'
                            ? 'bg-[#B87C24] text-white shadow-[0_2px_0px_#3D352E]'
                            : 'bg-[#FFF6E6] text-[#B87C24] hover:bg-[#fceece] hover:-translate-y-0.5 active:translate-y-0.5 shadow-[0_2px_0px_#3D352E]'
                        }`}
                      >
                        Gói PRO ({proCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveFilter('completed')}
                      className={`${pillBase} ${
                        activeFilter === 'completed'
                          ? 'bg-[#557A46] text-white shadow-[0_2px_0px_#3D352E]'
                          : 'bg-white text-[#3D352E] hover:bg-[#FAF5EB] hover:-translate-y-0.5 active:translate-y-0.5 shadow-[0_2px_0px_#3D352E]'
                      }`}
                    >
                      Đã làm ({completedCount})
                    </button>
                  </div>
                </CrayonCard>

                {/* Exam List State */}
                {loading && (
                  <div className="flex flex-col items-center justify-center py-20 gap-3">
                    <div className="w-10 h-10 border-4 border-[#557A46] border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs font-bold text-[#786F66]">Đang tải danh sách đề thi...</p>
                  </div>
                )}

                {error && !loading && (
                  <CrayonCard variant="elevated" padding="lg" className="text-center">
                    <AlertTriangle className="w-8 h-8 text-[#DE5D53] mx-auto mb-2 shrink-0" />
                    <p className="text-xs font-bold text-[#DE5D53]">{error}</p>
                  </CrayonCard>
                )}

                {!loading && !error && filteredExams.length === 0 && (
                  <CrayonCard variant="elevated" padding="lg" className="text-center p-8">
                    <Search className="w-8 h-8 text-[#786F66] mx-auto mb-2 shrink-0" />
                    <h4 className="text-sm font-black text-[#3D352E]">Không tìm thấy đề thi</h4>
                    <p className="text-xs text-[#786F66] mt-1 font-semibold">Thử đổi từ khóa hoặc chọn tab Tất cả nhé!</p>
                  </CrayonCard>
                )}

                {!loading && !error && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 hi-cv-card-list">
                    {filteredExams.map((exam) => (
                      <ExamCard
                        key={exam.id}
                        exam={exam}
                        is_pro={exam.is_pro}
                        bestScore={bestScores[exam.id]}
                        attemptsCount={(attemptHistoryMap[exam.id] || []).length}
                        onStart={handleStart}
                        onCustomTime={handleOpenCustomTime}
                        onOpenHistory={handleOpenHistory}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {customTimeModal && (
        <ExamCustomTimeModal
          examId={customTimeModal.examId}
          examTitle={customTimeModal.examTitle}
          onStart={handleCustomTimeStart}
          onCancel={() => setCustomTimeModal(null)}
        />
      )}

      {historyModalExam && (
        <ExamHistoryModal
          examTitle={historyModalExam.title}
          attempts={attemptHistoryMap[historyModalExam.id] || []}
          onClose={() => setHistoryModalExam(null)}
          onReviewAttempt={handleReviewHistoryAttempt}
          onRetake={() => {
            const target = historyModalExam;
            setHistoryModalExam(null);
            handleStart(target.id, target.duration_minutes || target.time_limit || 50);
          }}
        />
      )}
    </div>
  );
}

export default PageExercises;
