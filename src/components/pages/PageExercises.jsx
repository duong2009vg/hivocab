// src/components/pages/PageExercises.jsx
// Lộ trình ôn thi THPT Quốc Gia - 3 Quyển sách trên Kệ sách
// Quyển 1: 38 đề THPT trường, sở
// Quyển 2: Chinh phục 9+ THPT Quốc Gia (29 chuyên đề: lý thuyết + bài tập)
// Quyển 3: Bộ 10 đề dự đoán THPT
// Thiết kế: 3 cuốn sách thật trên kệ sách gỗ, nhấp vào sách mới mở nội dung chi tiết bên trong.

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useThptExams } from '../../hooks/useThptExams';
import { saveActiveExamStartConfig } from '../../services/examHistoryService.js';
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

function RoadmapEditorialArt({ bookId }) {
  if (bookId === 'book1') {
    // Quyển 1: 38 Đề Trường, Sở — Cobalt Stopwatch + Exam Sheets + Grad Cap
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 220 124"
        className="w-full h-[108px] sm:h-[118px] overflow-visible transition-transform duration-300 group-hover:scale-105"
      >
        <g className="topic-star-twinkle">
          <path d="M22 20 L24 25 L29 27 L24 29 L22 34 L20 29 L15 27 L20 25 Z" fill="#FDE068" />
        </g>
        <circle cx="198" cy="24" r="3.2" fill="#FCA5A5" />
        {/* Exam sheets stack */}
        <g transform="rotate(-8 118 56)">
          <rect x="76" y="20" width="102" height="60" rx="9" fill="#FFFDF5" stroke="#152E27" strokeWidth="2.4" />
          <line x1="90" y1="36" x2="162" y2="36" stroke="#469A54" strokeWidth="4" strokeLinecap="round" />
          <line x1="90" y1="50" x2="148" y2="50" stroke="#F9CA68" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="90" y1="64" x2="138" y2="64" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        {/* Cobalt Stopwatch */}
        <g className="topic-float-slow">
          <rect x="48" y="20" width="18" height="10" rx="3" fill="#5563B8" stroke="#1E2554" strokeWidth="2.4" />
          <line x1="57" y1="30" x2="57" y2="37" stroke="#1E2554" strokeWidth="3.2" />
          <circle cx="57" cy="72" r="35" fill="#5563B8" stroke="#1E2554" strokeWidth="2.8" />
          <circle cx="57" cy="72" r="26" fill="#FFFDF9" stroke="#1E2554" strokeWidth="2" />
          <path d="M57 72 L57 46 A26 26 0 0 1 83 72 Z" fill="#FDE068" />
          <line x1="57" y1="72" x2="73" y2="80" stroke="#C44B3B" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="57" cy="72" r="4" fill="#C44B3B" />
        </g>
        {/* Purple Graduation Cap */}
        <g transform="translate(164, 34)">
          <polygon points="0,-16 32,-3 0,10 -32,-3" fill="#5B67CA" stroke="#22275A" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-16,4 V15 C-8,20 8,20 16,15 V4 Z" fill="#4651AD" stroke="#22275A" strokeWidth="2.2" />
          <path d="M0,-3 L20,3 V20" fill="none" stroke="#EC4899" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="20" cy="21" r="3.8" fill="#EC4899" />
        </g>
      </svg>
    );
  }

  if (bookId === 'book2') {
    // Quyển 2: 29 Chuyên Đề — Open Textbook + Orbiting Atom + Yellow Pencil + 9+ Badge
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 220 124"
        className="w-full h-[108px] sm:h-[118px] overflow-visible transition-transform duration-300 group-hover:scale-105"
      >
        <g className="topic-star-twinkle">
          <path d="M24 22 L26 27 L31 29 L26 31 L24 36 L22 31 L17 29 L22 27 Z" fill="#FDE068" />
        </g>
        {/* Open textbook */}
        <path d="M22 46 Q62 28 100 50 Q136 28 172 46 L164 100 Q130 84 100 102 Q66 84 30 100 Z" fill="#5EB970" stroke="#142620" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M32 42 Q66 28 100 48 Q134 28 164 42 L156 92 Q126 78 100 94 Q70 78 38 92 Z" fill="#FFFDF5" stroke="#142620" strokeWidth="2.4" strokeLinejoin="round" />
        <line x1="100" y1="48" x2="100" y2="94" stroke="#142620" strokeWidth="2.2" />
        <line x1="48" y1="58" x2="86" y2="62" stroke="#1E4D3E" strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />
        <line x1="48" y1="71" x2="84" y2="75" stroke="#1E4D3E" strokeWidth="2.8" strokeLinecap="round" opacity="0.4" />
        <line x1="114" y1="62" x2="148" y2="58" stroke="#1E4D3E" strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />
        {/* Orbiting Atom */}
        <g className="topic-float-slow">
          <circle cx="136" cy="38" r="23" fill="#FFFDF5" stroke="#1E4D3E" strokeWidth="3.4" />
          <ellipse cx="136" cy="38" rx="15" ry="5.8" transform="rotate(-30 136 38)" fill="none" stroke="#1E4D3E" strokeWidth="2" />
          <ellipse cx="136" cy="38" rx="15" ry="5.8" transform="rotate(30 136 38)" fill="none" stroke="#1E4D3E" strokeWidth="2" />
          <ellipse cx="136" cy="38" rx="15" ry="5.8" transform="rotate(90 136 38)" fill="none" stroke="#5EB970" strokeWidth="2" />
          <circle cx="136" cy="38" r="3.8" fill="#E15B3E" />
        </g>
        {/* Pencil */}
        <g transform="translate(174, 56) rotate(28)">
          <rect x="-5.5" y="-26" width="11" height="36" rx="2" fill="#FDE068" stroke="#2A221D" strokeWidth="2.2" />
          <polygon points="-5.5,10 5.5,10 0,21" fill="#FDE6C4" stroke="#2A221D" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="-2,17 2,17 0,21" fill="#2A221D" />
        </g>
        {/* 9+ Circle Badge */}
        <circle cx="48" cy="84" r="16" fill="#1E4D3E" stroke="#FDE068" strokeWidth="2.4" />
        <text x="48" y="88" textAnchor="middle" fill="#FDE068" fontSize="10" fontWeight="900" fontFamily="Nunito, sans-serif">
          9+
        </text>
      </svg>
    );
  }

  // Quyển 3: Bộ 10 Đề Dự Đoán — Golden Trophy + Swirling Ribbon + Milestone Flag
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 124"
      className="w-full h-[108px] sm:h-[118px] overflow-visible transition-transform duration-300 group-hover:scale-105"
    >
      <g className="topic-star-twinkle">
        <path d="M26 24 L28 29 L33 31 L28 33 L26 38 L24 33 L19 31 L24 29 Z" fill="#FDE068" />
      </g>
      <circle cx="192" cy="24" r="3.5" fill="#93C5FD" />
      {/* Sweeping forecast ribbon */}
      <path d="M18 82 Q68 54 110 82 Q152 108 198 68" fill="none" stroke="#93C5FD" strokeWidth="9" strokeLinecap="round" opacity="0.65" />
      {/* Golden Trophy */}
      <g className="topic-float-slow">
        <path d="M80 34 H66 C60 34 59 47 66 53 C70 57 76 57 81 57" fill="none" stroke="#FFFDF5" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M140 34 H154 C160 34 161 47 154 53 C150 57 144 57 139 57" fill="none" stroke="#FFFDF5" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M78 22 H142 V50 C142 68 128 79 110 79 C92 79 78 68 78 50 Z" fill="#FDE068" stroke="#1E2554" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M110 34 L114.5 45 L126 46 L117 53 L120 64 L110 58 L100 64 L103 53 L94 46 L105.5 45 Z" fill="#FFFDF5" stroke="#1E2554" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="103" y="79" width="14" height="13" fill="#F59E42" stroke="#1E2554" strokeWidth="2.4" />
        <rect x="84" y="91" width="52" height="11" rx="5" fill="#E05A47" stroke="#1E2554" strokeWidth="2.6" />
      </g>
      {/* 2026 Tag */}
      <g transform="translate(158, 30) rotate(8)">
        <rect x="-24" y="-11" width="48" height="22" rx="11" fill="#F59E42" stroke="#1E2554" strokeWidth="2.2" />
        <text x="0" y="3.5" textAnchor="middle" fill="#1E2B5C" fontSize="10" fontWeight="900" fontFamily="Nunito, sans-serif">
          2026
        </text>
      </g>
    </svg>
  );
}

export function PageExercises() {
  const { navigateTo } = useRoute();
  const { allExams, loading, error, bestScores, attemptHistoryMap, draftByExamId } = useThptExams();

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
      saveActiveExamStartConfig({ examId, minutes, isCustomTime: Boolean(opts?.isCustomTime) });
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
      saveActiveExamStartConfig({
        examId: historyModalExam.id,
        minutes: 0,
        reviewAttempt: attempt,
      });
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
    else if (activeFilter === 'uncompleted') {
      list = list.filter(
        (e) => !bestScores[e.id] && (attemptHistoryMap[e.id] || []).length === 0
      );
    } else if (activeFilter === 'completed') {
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

  const uncompletedCount = useMemo(
    () =>
      currentBookExams.filter(
        (e) => !bestScores[e.id] && (attemptHistoryMap[e.id] || []).length === 0
      ).length,
    [currentBookExams, bestScores, attemptHistoryMap]
  );

  const recommendedExam = useMemo(
    () =>
      currentBookExams.find(
        (e) => !e.is_pro && !bestScores[e.id] && (attemptHistoryMap[e.id] || []).length === 0
      ) ||
      currentBookExams.find(
        (e) => !bestScores[e.id] && (attemptHistoryMap[e.id] || []).length === 0
      ) ||
      null,
    [currentBookExams, bestScores, attemptHistoryMap]
  );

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
      className="page active min-h-screen bg-[#FAF5EB] font-sans antialiased text-[#382E2B] lg:pl-[var(--sidebar-w,244px)] hi-mobile-pb lg:pb-12 pwa-safe-top"
    >
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-7 space-y-5 sm:space-y-6">
        {!activeBookMeta ? (
          /* ========================================================================= */
          /* KỆ SÁCH LỘ TRÌNH THPT (3 CUỐN SÁCH THẬT ĐỨNG TRÊN KỆ)                      */
          /* ========================================================================= */
          <div className="space-y-5 sm:space-y-6 animate-fadeIn">
            {/* Top Page Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E3D7C5] sm:border-b-2 sm:border-[#382E2B]">
              <h1 className="text-[22px] sm:text-2xl font-black font-heading text-[#382E2B] tracking-tight">
                Lộ trình THPT
              </h1>
              <div className="inline-flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#FEF3C7] text-[#382E2B] tabular-nums">
                  48 Đề thi
                </span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#E8F1E8] text-[#4D6B53] tabular-nums">
                  29 Chuyên đề
                </span>
              </div>
            </div>

            {/* 3 EDITORIAL ROADMAP BOOKS (Tổng Ôn & Tăng Tốc Poster Style) */}
            <section aria-label="Bộ sách luyện thi THPT" className="pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                {BOOKS.map((book, idx) => {
                  const palette =
                    idx === 0
                      ? { bg: '#1F4E42', panel: '#14352C', wave: '#F9CA68', blob: '#326E54', arc: '#C44B3B', accent: '#FDE068', accentInk: '#1F4E42' }
                      : idx === 1
                        ? { bg: '#1E4D3E', panel: '#14362B', wave: '#F9CA68', blob: '#5EB970', arc: '#A3D977', accent: '#FDE068', accentInk: '#1E4D3E' }
                        : { bg: '#1E2B5C', panel: '#141D40', wave: '#F59E42', blob: '#34478C', arc: '#E05A47', accent: '#FDE068', accentInk: '#1E2B5C' };

                  return (
                    <article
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
                      style={{ backgroundColor: palette.bg }}
                      className="group topic-card-sheen relative min-h-[290px] sm:min-h-[340px] w-full rounded-[24px] sm:rounded-[28px] border-2 border-[#3D352E] shadow-[0_5px_0px_#3D352E] hover:-translate-y-1.5 hover:shadow-[0_8px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-4 text-left"
                    >
                      {/* Background Editorial Waves & Orbs */}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 220 280"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full"
                      >
                        {idx === 1 ? (
                          <>
                            <path d="M124 166 Q174 150 220 124 V280 H104 Q142 224 124 166 Z" fill={palette.wave} />
                            <circle cx="96" cy="236" r="34" fill={palette.blob} opacity="0.92" />
                            <circle cx="96" cy="230" r="21" fill={palette.arc} />
                            <circle cx="96" cy="225" r="11" fill={palette.accent} />
                          </>
                        ) : (
                          <>
                            <circle cx="52" cy="126" r="82" fill={palette.blob} opacity="0.78" />
                            <path d="M116 74 Q170 94 220 52 V164 Q164 182 116 146 Z" fill={palette.arc} opacity="0.92" />
                            <path d="M-10 212 Q54 186 88 280 H-10 Z" fill={palette.wave} opacity="0.9" />
                          </>
                        )}
                      </svg>

                      {/* Top Row: Unified Bar + Label + Stat */}
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            style={{ backgroundColor: palette.accent }}
                            className="w-1.5 h-6 rounded-full shrink-0"
                          />
                          <span
                            style={{ color: palette.accent }}
                            className="text-xs font-black uppercase tracking-wider truncate drop-shadow-[0_1px_0_rgba(0,0,0,0.25)]"
                          >
                            {book.number}
                          </span>
                        </div>

                        <span className="px-2.5 py-0.5 rounded-full bg-black/30 border border-white/25 text-[10px] font-black text-white backdrop-blur-[2px]">
                          {book.stat}
                        </span>
                      </div>

                      {/* Center Editorial Illustration */}
                      <div className="relative z-10 my-auto py-2">
                        <RoadmapEditorialArt bookId={book.id} />
                      </div>

                      {/* Bottom High-Contrast Info Panel */}
                      <div
                        style={{ backgroundColor: `${palette.panel}F0` }}
                        className="relative z-10 rounded-2xl border-[1.5px] border-white/25 p-3 backdrop-blur-[2px] space-y-1.5"
                      >
                        <h2 className="font-display font-black text-sm sm:text-[15.5px] leading-snug text-[#FFFDF5]">
                          {book.title}
                        </h2>
                        <p className="text-[11px] text-white/80 font-semibold leading-snug line-clamp-2">
                          {book.subtitle}
                        </p>
                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span
                            style={{ backgroundColor: palette.accent, color: palette.accentInk }}
                            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black truncate"
                          >
                            {book.statDetail}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-xs font-black text-[#FDE068] shrink-0">
                            <span>Mở</span>
                            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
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
                      onClick={() => setActiveFilter('uncompleted')}
                      className={`${pillBase} ${
                        activeFilter === 'uncompleted'
                          ? 'bg-[#D95D39] text-white shadow-[0_2px_0px_#3D352E]'
                          : 'bg-[#FBECE7] text-[#D95D39] hover:bg-[#f9dcd4] hover:-translate-y-0.5 active:translate-y-0.5 shadow-[0_2px_0px_#3D352E]'
                      }`}
                    >
                      Chưa làm ({uncompletedCount})
                    </button>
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

                  {recommendedExam && !searchQuery.trim() && activeFilter === 'all' && (
                    <div className="mt-2 pt-2.5 border-t border-dashed border-[#E3D7C5] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4D6B53] uppercase tracking-wider">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span>Đề gợi ý tiếp theo · Đã làm {completedCount}/{currentBookExams.length}</span>
                        </span>
                        <div className="text-sm font-bold text-[#382E2B] truncate mt-0.5">
                          {recommendedExam.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleStart(recommendedExam.id, recommendedExam.duration_minutes || recommendedExam.time_limit || 50)
                        }
                        className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#4D6B53] hover:bg-[#3F5944] text-white text-xs font-bold border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        <span>Làm ngay</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  )}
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
                        draft={draftByExamId[exam.id] || null}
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
