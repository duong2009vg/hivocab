// src/components/pages/PageLessonDetail.jsx
// 100% Pixel-Perfect match to Stitch Design (desktop_lesson_detail.html & mobile_lesson_detail.html)
import React, { useMemo } from 'react';
import {
  Zap,
  HelpCircle,
  PenTool,
  Headphones,
  Volume2,
  Trash2,
  Search,
  BookOpen,
  ArrowRight,
  BarChart2,
  Sparkles,
  Gamepad2,
  ArrowLeft,
} from 'lucide-react';
import { useLessonDetail } from '../../hooks/useLessonDetail.js';
import { useModal } from '../../context/ModalContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { CrayonLockOverlay } from '../common/CrayonLockOverlay.jsx';

export function PageLessonDetail() {
  const {
    topicId,
    topicName,
    passageId,
    lessonName,
    words,
    filteredWords,
    loading,
    error,
    canEditWords,
    progressPercent,
    learnedCount,
    remainingUnlearnedCount,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    handleDeleteWord,
    handlePlayWord,
    startPractice,
    startReading,
    goBack,
  } = useLessonDetail();

  const { openModal } = useModal();
  const { user } = useAuth();

  const isPassage = Boolean(passageId && passageId !== '__unlinked__');

  // Stats calculation
  const newCount = useMemo(() => words.filter((w) => (w.level || 0) === 0).length, [words]);
  const learningCount = useMemo(() => words.filter((w) => (w.level || 0) >= 1 && (w.level || 0) <= 3).length, [words]);
  const masteredCount = useMemo(() => words.filter((w) => (w.level || 0) >= 4).length, [words]);

  const handleAddWord = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để thêm từ mới',
        message: 'Bạn cần đăng nhập tài khoản để lưu và bổ sung từ vựng mới vào bài học nhé!',
        actionName: 'thêm từ vựng',
      });
      return;
    }
    if (!canEditWords) return;
    openModal('addWord', { topicId, passageId: isPassage ? passageId : null });
  };

  const isMidwayResume = learnedCount > 0 && remainingUnlearnedCount > 0;

  const handleOpenFlashcard = (options = {}) => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để học Flashcard',
        message: 'Đăng nhập tài khoản để lật thẻ Flashcard hai mặt và đồng bộ tiến độ ghi nhớ SRS nhé!',
        actionName: 'học Flashcard',
      });
      return;
    }
    openModal('flashcardMode', {
      onSelect: (mode) => {
        startPractice(0, mode, options);
      },
    });
  };

  const handleStartPractice = (modeIndex) => {
    if (!user) {
      const modeNames = {
        1: 'Trắc nghiệm',
        2: 'Điền từ',
        3: 'Nghe chính tả',
        4: 'Hangman Đoán Từ',
      };
      const name = modeNames[modeIndex] || 'Luyện tập';
      openModal('requireLogin', {
        title: `Đăng nhập để luyện tập ${name}`,
        message: `Đăng nhập tài khoản để làm bài ${name}, tích lũy điểm kinh nghiệm và tăng level từ vựng nhé!`,
        actionName: `luyện tập ${name}`,
      });
      return;
    }
    startPractice(modeIndex);
  };

  if (error === 'PRO_REQUIRED') {
    return (
      <div
        id="page-lesson-detail"
        className="page active min-h-screen text-[#322e2b] font-['Quicksand',sans-serif] bg-[#faf7f2] flex flex-col justify-between"
        style={{
          backgroundImage: 'radial-gradient(#e2d9cd 1px, transparent 1px), radial-gradient(#eedecb 0.7px, transparent 0.7px)',
          backgroundSize: '24px 24px, 12px 12px',
          backgroundPosition: '0 0, 6px 6px',
        }}
      >
        <header className="w-full max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-2">
          <button
            onClick={goBack}
            aria-label="Quay lại"
            className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-full bg-white flex items-center justify-center text-[#1e1b17] border-2 border-[#3d352e] shadow-[1.5px_2px_0px_#3d352e] active:scale-95 transition-transform cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
            </svg>
          </button>
          <span className="font-bold text-sm text-[#786F66] truncate min-w-0 flex-1 text-center">
            {lessonName || topicName || 'Bài học PRO'}
          </span>
          <div className="w-11 shrink-0" />
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8">
          <CrayonLockOverlay
            mode="inline"
            badgeText="NỘI DUNG GÓI PRO"
            title="Bài Học Này Yêu Cầu Gói PRO"
            description="Toàn bộ danh sách từ vựng chuyên sâu, phiên âm, ví dụ ngữ cảnh và các chế độ Flashcard SRS của bài học này dành riêng cho thành viên HiVocab PRO."
            ctaText="Nâng Cấp PRO Ngay"
            onUnlockSuccess={() => window.location.reload()}
            onBack={goBack}
            backText="Quay lại danh sách bài"
          />
        </main>
      </div>
    );
  }

  return (
    <div id="page-lesson-detail" className="page active min-h-screen text-[#322e2b] font-['Quicksand',sans-serif] bg-[#faf7f2]" style={{ backgroundImage: 'radial-gradient(#e2d9cd 1px, transparent 1px), radial-gradient(#eedecb 0.7px, transparent 0.7px)', backgroundSize: '24px 24px, 12px 12px', backgroundPosition: '0 0, 6px 6px' }}>

      {/* ========================================================================= */}
      {/* MOBILE LAYOUT (block lg:hidden) — Native Minimalist Crayon */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full max-w-[540px] mx-auto min-h-screen relative flex flex-col px-4 pt-2 hi-mobile-pb pwa-safe-top">
        {/* Top Native Header */}
        <header className="flex items-center justify-between gap-2 py-2 mb-2">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={goBack}
              aria-label="Quay lại"
              className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-full bg-[#FFFDF9] flex items-center justify-center text-[#382E2B] border-[1.5px] border-[#E3D7C5] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-lg text-[#382E2B] font-heading truncate min-w-0 flex-1">
              {lessonName || 'Bài học'}
            </h1>
          </div>
          {isPassage && (
            <button
              type="button"
              onClick={startReading}
              className="min-h-[40px] px-3 py-1.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] border-[1.5px] border-[#4D6B53]/40 text-xs font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Đọc bài</span>
            </button>
          )}
        </header>

        {/* Lesson Overview Card — Tier 1 Hero */}
        <section className="bg-[#FFFDF9] rounded-3xl border-2 border-[#382E2B] shadow-[2px_3px_0px_#382E2B] p-4 mb-4 relative overflow-hidden">
          <div className="flex justify-between items-start gap-2 mb-2">
            <div className="min-w-0">
              <span className="inline-block bg-[#F5EFE3] px-2.5 py-0.5 rounded-full text-[11px] font-extrabold text-[#6E6259] mb-1">
                {isPassage ? 'Reading Passage' : 'Lesson'}
              </span>
              <h2 className="text-lg font-black text-[#382E2B] leading-tight">{lessonName}</h2>
              <p className="text-xs text-[#6E6259] mt-0.5 font-semibold tabular-nums">{words.length} từ vựng</p>
            </div>
            {canEditWords && (
              <button
                type="button"
                onClick={handleAddWord}
                aria-label="Thêm từ vào bài học"
                className="flex items-center gap-1 bg-[#D95D39] text-white text-xs font-extrabold px-3.5 py-2 min-h-[44px] rounded-full border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer shrink-0"
              >
                <span>+ Thêm từ</span>
              </button>
            )}
          </div>

          {/* Progress Bar */}
          <div className="mt-3 pt-2.5 border-t border-dashed border-[#E3D7C5]">
            <div className="flex justify-between items-center mb-1.5 text-xs tabular-nums">
              <span className="text-[#6E6259] font-semibold">
                Đã học <strong className="text-[#382E2B]">{learnedCount}/{words.length}</strong>
                {isMidwayResume ? <span className="text-[#D95D39] font-extrabold"> · còn {remainingUnlearnedCount}</span> : null}
              </span>
              <span className="font-extrabold text-[#4D6B53]">{progressPercent}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#F5EFE3] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#4D6B53] rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>
        </section>

        {/* Study Modes: Clean 2x2 Grid (Readable on 360px) + Hangman Game */}
        <section className="mb-4">
          <div className="flex items-center justify-between mb-2 px-1">
            <h3 className="text-xs font-extrabold text-[#6E6259] uppercase tracking-[0.04em]">Chế độ luyện tập</h3>
            <span className="text-[11px] text-[#4D6B53] font-extrabold">4 bài tập · 1 game</span>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <button
              type="button"
              onClick={() => handleOpenFlashcard()}
              className="bg-[#FFFDF9] rounded-2xl px-3.5 py-3 min-h-[56px] flex items-center gap-2.5 border-[1.5px] border-[#E3D7C5] active:bg-[#F5EFE3] transition-colors text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#FBECE7] text-[#D95D39] flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </span>
              <span className="text-xs font-extrabold text-[#382E2B] leading-tight">Flashcard</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartPractice(1)}
              className="bg-[#FFFDF9] rounded-2xl px-3.5 py-3 min-h-[56px] flex items-center gap-2.5 border-[1.5px] border-[#E3D7C5] active:bg-[#F5EFE3] transition-colors text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#D98A1C] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </span>
              <span className="text-xs font-extrabold text-[#382E2B] leading-tight">Trắc nghiệm</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartPractice(2)}
              className="bg-[#FFFDF9] rounded-2xl px-3.5 py-3 min-h-[56px] flex items-center gap-2.5 border-[1.5px] border-[#E3D7C5] active:bg-[#F5EFE3] transition-colors text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#E8F1E8] text-[#4D6B53] flex items-center justify-center shrink-0">
                <PenTool className="w-5 h-5" />
              </span>
              <span className="text-xs font-extrabold text-[#382E2B] leading-tight">Điền từ</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartPractice(3)}
              className="bg-[#FFFDF9] rounded-2xl px-3.5 py-3 min-h-[56px] flex items-center gap-2.5 border-[1.5px] border-[#E3D7C5] active:bg-[#F5EFE3] transition-colors text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#EAF4FB] text-[#2A7BA0] flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5" />
              </span>
              <span className="text-xs font-extrabold text-[#382E2B] leading-tight">Nghe chính tả</span>
            </button>
          </div>

          {/* Mobile Hangman Game Entry */}
          <button
            type="button"
            onClick={() => handleStartPractice(4)}
            className="w-full min-h-[54px] bg-[#FFFDF9] active:bg-[#F5EFE3] rounded-2xl px-3.5 py-2.5 border-[1.5px] border-[#E3D7C5] transition-colors flex items-center justify-between gap-2.5 cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#7C3AED] flex items-center justify-center shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#382E2B]">Game Hangman</span>
                  <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                    Mini Game
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#6E6259] truncate">
                  Đoán từng chữ cái trước khi hết 10 lượt
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#A5988C] shrink-0" />
          </button>
        </section>

        {/* Search & Status Filters */}
        <section className="space-y-2.5 mb-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#6E6259] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm từ, phát âm, nghĩa..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-[#FFFDF9] rounded-2xl border-[1.5px] border-[#E3D7C5] focus:border-[#4D6B53] text-base font-semibold text-[#382E2B] placeholder-[#8E8176] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {[
              { id: 'all', label: `Tất cả (${words.length})` },
              { id: 'new', label: `Mới (${newCount})` },
              { id: 'learning', label: `Đang ôn (${learningCount})` },
              { id: 'mastered', label: `Đã thuộc (${masteredCount})` },
            ].map((chip) => {
              const isActive = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap active:scale-95 transition-all cursor-pointer tabular-nums ${
                    isActive
                      ? 'bg-[#382E2B] text-white border-[1.5px] border-[#382E2B]'
                      : 'bg-[#F5EFE3] text-[#382E2B]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Word List — Tier 2 Grouped Rows */}
        <section className="flex-1">
          {filteredWords.length === 0 ? (
            <div className="text-center py-12 text-[#6E6259]">
              <p className="font-bold text-sm">Không tìm thấy từ vựng nào</p>
            </div>
          ) : (
            <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75">
              {filteredWords.map((word, index) => {
                const status = (word.level || 0) >= 4 ? 'mastered' : (word.level || 0) >= 1 ? 'learning' : 'new';
                const statusLabel = status === 'mastered' ? 'Đã thuộc' : status === 'learning' ? 'Đang ôn' : 'Mới';
                const statusClass =
                  status === 'mastered'
                    ? 'bg-[#E8F1E8] text-[#4D6B53]'
                    : status === 'learning'
                    ? 'bg-[#FBECE7] text-[#D95D39]'
                    : 'bg-[#EAF4FB] text-[#2A7BA0]';

                return (
                  <article
                    key={word.id || index}
                    className="p-3.5 relative"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[16px] font-black text-[#382E2B]">{word.word}</span>
                          {word.phonetic && (
                            <span className="text-xs font-mono text-[#6E6259]">{word.phonetic}</span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${statusClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#382E2B] mt-1 leading-snug">{word.meaning}</p>
                        {(word.englishMeaning || word.english_meaning) && (
                          <div className="mt-1 flex items-start gap-1.5 text-xs text-[#6E6259] font-medium leading-relaxed">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#E8F1E8] text-[#4D6B53] font-black text-[10px] shrink-0 mt-0.5">
                              EN
                            </span>
                            <span>{word.englishMeaning || word.english_meaning}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePlayWord(word.word)}
                          aria-label={`Phát âm ${word.word}`}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#FAF5EB] active:bg-[#EFE5D5] text-[#382E2B] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Volume2 className="w-4.5 h-4.5" />
                        </button>
                        {canEditWords && (
                          <button
                            type="button"
                            onClick={() => handleDeleteWord(word.id, word.word)}
                            aria-label={`Xoá ${word.word}`}
                            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full text-[#8E8176] hover:text-[#D95D39] active:bg-[#FBECE7] flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Example Sentence in Sketch Quote */}
                    {(word.exampleSentence || word.example_sentence) && (
                      <div className="mt-2 p-2.5 bg-[#FAF5EB] rounded-xl border-l-[3px] border-[#D98A1C]">
                        <p className="text-xs text-[#382E2B] italic leading-relaxed">
                          "{word.exampleSentence || word.example_sentence}"
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP LAYOUT (hidden lg:flex) - 100% Verbatim Stitch Desktop Screen      */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-1 w-full min-h-screen lg:pl-[var(--sidebar-w,244px)]">
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 xl:px-8 py-6 flex flex-col min-w-0 overflow-y-auto">
        
        {/* Breadcrumbs & Top Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b-2 border-dashed border-[#b8ae9f]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#78726b] min-w-0 flex-wrap">
            <button
              onClick={goBack}
              className="hover:text-[#322e2b] flex items-center gap-1.5 cursor-pointer font-bold whitespace-nowrap shrink-0"
            >
              <span>←</span>
              <span>Quay lại</span>
            </button>
            <span>/</span>
            <span onClick={goBack} className="hover:text-[#322e2b] cursor-pointer truncate max-w-[200px]">
              {topicName || 'Chủ đề'}
            </span>
            <span>/</span>
            <span className="text-[#322e2b] font-bold bg-white px-2.5 py-0.5 rounded-full border border-[#322e2b] text-xs truncate max-w-[260px]">
              {lessonName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isPassage && (
              <button
                onClick={startReading}
                className="px-3.5 py-1.5 text-xs font-bold bg-white rounded-full border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] hover:bg-gray-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#322e2b] shrink-0" />
                <span>Đọc bài song ngữ</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 px-3 py-1 bg-[#eef5ec] rounded-full border border-[#799b6e] text-xs font-bold text-[#799b6e] whitespace-nowrap shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-[#799b6e] shrink-0" />
              <span>Churbito Level 1</span>
            </div>
          </div>
        </div>

        {/* Hero Header: Lesson Overview Banner */}
        <section className="bg-white rounded-[22px] border-2 border-[#322e2b] shadow-[3px_4px_0px_#322e2b] p-6 mb-7 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2.5 mb-2">
                <span className="px-3 py-0.5 text-xs font-bold bg-[#f4ede4] text-[#322e2b] border border-[#322e2b] rounded-full">
                  {isPassage ? 'Reading Passage' : 'Lesson'}
                </span>
                {isPassage && (
                  <span className="px-2.5 py-0.5 text-xs font-bold bg-[#fff9e6] text-[#322e2b] border border-[#322e2b] rounded-full">
                    IELTS Academic Reading
                  </span>
                )}
                <span className="text-xs text-[#78726b] font-medium">Ước tính học: ~25 phút</span>
              </div>
              <h1 className="text-3xl font-bold text-[#322e2b] tracking-tight mb-2">
                {lessonName}
              </h1>
              <p className="text-sm text-[#78726b] font-medium leading-relaxed">
                Tổng hợp {words.length} từ vựng học thuật cao cấp, cụm collocations và ngữ cảnh trích xuất từ bài học này.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-row md:flex-col lg:flex-row items-center gap-3 shrink-0 flex-wrap">
              {canEditWords && (
                <button
                  onClick={handleAddWord}
                  className="px-4 py-2.5 bg-[#322e2b] hover:bg-black text-white font-bold text-sm rounded-[16px] border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
                >
                  <span>+</span>
                  <span>Thêm từ vào bài</span>
                </button>
              )}
              <button
                onClick={() => handleOpenFlashcard()}
                className="px-5 py-2.5 bg-[#799b6e] hover:bg-[#688a5d] text-white font-bold text-sm rounded-[16px] border-2 border-[#322e2b] shadow-[3px_4px_0px_#322e2b] flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span>
                  {isMidwayResume
                    ? `Tiếp tục học (còn ${remainingUnlearnedCount} từ)`
                    : learnedCount === words.length && words.length > 0
                    ? `Ôn lại bài (${words.length} từ)`
                    : 'Bắt đầu học ngay'}
                </span>
              </button>
              {isMidwayResume && (
                <button
                  onClick={() => handleOpenFlashcard({ forceAll: true })}
                  className="px-3.5 py-2.5 bg-white hover:bg-[#f4ede4] text-[#322e2b] font-bold text-xs rounded-[16px] border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
                  title="Học lại toàn bộ từ trong bài học này"
                >
                  Học lại cả {words.length} từ
                </button>
              )}
            </div>
          </div>

          {/* Memorization Progress Bar */}
          <div className="mt-6 pt-5 border-t border-dashed border-[#dcd4c7]">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-[#322e2b] flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-[#5F7C66] shrink-0" /> Tiến độ bài học
                <span className="font-semibold text-[#78726b]">
                  · Đã học {learnedCount}/{words.length} từ
                  {masteredCount > 0 ? ` · Thuộc sâu ${masteredCount}` : ''}
                </span>
              </span>
              <span className="text-[#322e2b] font-bold">
                Ghi nhớ {progressPercent}%
              </span>
            </div>
            <div className="w-full h-4 bg-[#f4ede4] rounded-full border-2 border-[#322e2b] p-0.5 overflow-hidden">
              <div
                className="h-full bg-[#799b6e] rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>
        </section>

        {/* Learning Modes Section (4 Study Cards + Hangman Game Card) */}
        <section className="mb-7">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-bold uppercase tracking-wider text-[#322e2b] flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#799b6e] shrink-0" /> Chế Độ Học Tập
            </h2>
            <span className="text-xs font-bold text-[#78726b] bg-[#f4ede4] px-2.5 py-1 rounded-full border border-[#322e2b]/30">
              4 dạng bài tập + 1 Mini Game
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {/* Flashcard */}
            <button
              onClick={() => handleOpenFlashcard()}
              className="group p-4 bg-white hover:bg-[#fff2ec] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-left transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]"
            >
              <div className="flex items-center justify-between mb-3">
                <Zap className="w-8 h-8 text-[#DE5D53] group-hover:scale-110 transition-transform shrink-0" />
                <span className="text-[10px] font-bold px-2.5 py-0.5 bg-[#DE5D53] text-white rounded-full">
                  Phổ biến
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#211A14] mb-1">Flashcard</h3>
              <p className="text-xs text-[#43493E] font-medium leading-snug">
                Lật thẻ ghi nhớ hai mặt &amp; phản xạ từ vựng tức thì.
              </p>
            </button>

            {/* Trắc nghiệm */}
            <button
              onClick={() => handleStartPractice(1)}
              className="group p-4 bg-white hover:bg-[#fff9e6] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-left transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]"
            >
              <div className="flex items-center justify-between mb-3">
                <HelpCircle className="w-8 h-8 text-[#d49817] group-hover:scale-110 transition-transform shrink-0" />
                <span className="text-[10px] font-bold px-2.5 py-0.5 bg-[#f5c35b] text-[#3D352E] rounded-full border border-[#3D352E]">
                  SRS v2
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#211A14] mb-1">Trắc Nghiệm</h3>
              <p className="text-xs text-[#43493E] font-medium leading-snug">
                Chọn nghĩa tiếng Việt &amp; ngữ cảnh câu chính xác.
              </p>
            </button>

            {/* Điền từ */}
            <button
              onClick={() => handleStartPractice(2)}
              className="group p-4 bg-white hover:bg-[#eef5ec] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-left transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]"
            >
              <div className="flex items-center justify-between mb-3">
                <PenTool className="w-8 h-8 text-[#557A46] group-hover:scale-110 transition-transform shrink-0" />
                <span className="text-[10px] font-bold px-2.5 py-0.5 bg-[#557A46] text-white rounded-full">
                  Ghi nhớ
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#211A14] mb-1">Điền Từ</h3>
              <p className="text-xs text-[#43493E] font-medium leading-snug">
                Nhìn nghĩa tiếng Việt &amp; gõ lại từ tiếng Anh chuẩn xác.
              </p>
            </button>

            {/* Nghe chép chính tả */}
            <button
              onClick={() => handleStartPractice(3)}
              className="group p-4 bg-white hover:bg-[#f3e8ff] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-left transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]"
            >
              <div className="flex items-center justify-between mb-3">
                <Headphones className="w-8 h-8 text-[#8b5cf6] group-hover:scale-110 transition-transform shrink-0" />
                <span className="text-[10px] font-bold px-2.5 py-0.5 bg-[#8b5cf6] text-white rounded-full">
                  Nghe hiểu
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#211A14] mb-1">Nghe Chính Tả</h3>
              <p className="text-xs text-[#43493E] font-medium leading-snug">
                Luyện tai nghe phát âm chuẩn giọng Anh - Mỹ.
              </p>
            </button>

            {/* Game Hangman */}
            <button
              onClick={() => handleStartPractice(4)}
              className="group p-4 bg-[#FBF4FF] hover:bg-[#F3E5FA] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] text-left transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]"
            >
              <div className="flex items-center justify-between mb-3">
                <Gamepad2 className="w-8 h-8 text-[#8B5A96] group-hover:scale-110 transition-transform shrink-0" />
                <span className="text-[10px] font-bold px-2.5 py-0.5 bg-amber-300 text-[#3D352E] rounded-full border border-[#3D352E]">
                  Game mới
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#211A14] mb-1">Hangman Đoán Từ</h3>
              <p className="text-xs text-[#43493E] font-medium leading-snug">
                Đoán từng chữ cái trước khi hết 10 lượt!
              </p>
            </button>
          </div>
        </section>

        {/* Filter and Search Bar */}
        <section className="bg-white p-4 rounded-[16px] border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] mb-6">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="relative w-full lg:w-96">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm từ, phát âm, nghĩa tiếng Việt..."
                className="w-full pl-10 pr-4 py-2 bg-[#faf7f2] rounded-xl border-2 border-[#322e2b] text-sm font-medium focus:ring-0 focus:border-[#799b6e] focus:bg-white placeholder-[#78726b]"
              />
              <Search className="w-4 h-4 text-[#78726b] absolute left-3.5 top-3" />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              {[
                { id: 'all', label: `Tất cả (${words.length})` },
                { id: 'new', label: `Từ mới (${newCount})` },
                { id: 'learning', label: `Đang ôn (${learningCount})` },
                { id: 'mastered', label: `Đã thuộc (${masteredCount})` },
              ].map((btn) => {
                const isActive = statusFilter === btn.id;
                return (
                  <button
                    key={btn.id}
                    onClick={() => setStatusFilter(btn.id)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold border-2 border-[#322e2b] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#322e2b] text-white shadow-[2px_2px_0px_#322e2b]'
                        : 'bg-white text-[#322e2b] hover:bg-[#faf7f2]'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: Word Cards List (Span 8) */}
          <div className="lg:col-span-8 space-y-4">
            {filteredWords.length === 0 ? (
              <div className="bg-white rounded-[22px] border-2 border-[#322e2b] p-12 text-center text-[#78726b]">
                <p className="font-bold text-base">Không có từ vựng nào phù hợp bộ lọc.</p>
              </div>
            ) : (
              filteredWords.map((word, index) => {
                const status = (word.level || 0) >= 4 ? 'mastered' : (word.level || 0) >= 1 ? 'learning' : 'new';
                const statusLabel = status === 'mastered' ? 'Đã thuộc' : status === 'learning' ? 'Đang ôn' : 'Mới';
                const statusClass =
                  status === 'mastered'
                    ? 'bg-[#eef5ec] text-[#799b6e] border-[#799b6e]'
                    : status === 'learning'
                    ? 'bg-[#fff9e6] text-[#d49817] border-[#d49817]'
                    : 'bg-[#fff2ec] text-[#e87248] border-[#e87248]';

                return (
                  <article
                    key={word.id || index}
                    className="bg-white rounded-[22px] border-2 border-[#322e2b] shadow-[3px_4px_0px_#322e2b] p-5 transition-transform hover:-translate-y-0.5"
                  >
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full border-2 border-[#322e2b] flex items-center justify-center font-bold text-sm bg-[#f4ede4]">
                          {index + 1}
                        </div>
                        <div>
                          <div className="flex items-center gap-3 flex-wrap">
                            <h3 className="text-xl font-bold text-[#322e2b]">{word.word}</h3>
                            {word.phonetic && (
                              <span className="text-sm font-semibold text-[#78726b] tracking-wide">
                                {word.phonetic}
                              </span>
                            )}
                            <span className={`text-[11px] font-bold px-2 py-0.5 border rounded-md ${statusClass}`}>
                              {statusLabel}
                            </span>
                          </div>
                          {word.pos && (
                            <div className="text-xs text-[#78726b] font-semibold mt-0.5 flex items-center gap-1">
                              {word.pos}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Audio & Delete Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handlePlayWord(word.word)}
                          className="w-8 h-8 rounded-xl border-2 border-[#322e2b] flex items-center justify-center hover:bg-[#f4ede4] transition-colors cursor-pointer text-sm"
                          title="Phát âm"
                        >
                          <Volume2 className="w-4 h-4 text-[#322e2b]" />
                        </button>
                        {canEditWords && (
                          <button
                            onClick={() => handleDeleteWord(word.id, word.word)}
                            className="w-8 h-8 rounded-xl border-2 border-[#322e2b] flex items-center justify-center hover:bg-rose-50 text-rose-500 transition-colors cursor-pointer text-sm"
                            title="Xóa từ"
                          >
                            <Trash2 className="w-4 h-4 text-rose-500" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Meaning */}
                    <div className="mb-3 pl-11">
                      <p className="text-base font-bold text-[#322e2b]">{word.meaning}</p>
                      {(word.englishMeaning || word.english_meaning) && (
                        <div className="mt-1.5 flex items-start gap-2 text-xs sm:text-[13px] text-[#5c534a] font-medium leading-relaxed">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#eef5ec] border border-[#799b6e]/60 text-[#4b6540] font-black text-[10px] shrink-0 mt-0.5">
                            EN
                          </span>
                          <span>{word.englishMeaning || word.english_meaning}</span>
                        </div>
                      )}
                      {word.notes && (
                        <p className="text-xs text-[#78726b] font-medium mt-0.5">{word.notes}</p>
                      )}
                    </div>

                    {/* Example Sentence Context Box */}
                    {(word.exampleSentence || word.example_sentence) && (
                      <div className="ml-11 p-3.5 bg-[#fff2ec]/50 rounded-[14px] border-l-4 border-[#e87248] border-t border-r border-b border-[#e87248]/30">
                        <p className="text-sm italic font-medium text-[#322e2b] mb-1">
                          "{word.exampleSentence || word.example_sentence}"
                        </p>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {/* Right Column: Mini Mascot & Lesson Stats (Span 4) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Mascot Companion Box */}
            <div className="p-4 bg-[#fff9e6]/60 rounded-[16px] border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] flex items-center gap-3">
              <div className="w-14 h-14 shrink-0 rounded-xl overflow-hidden bg-white border border-[#322e2b] p-1 flex items-center justify-center">
                <img
                  alt="Bé Hổ Mascot"
                  className="w-full h-full object-contain"
                  src="/mascot/mascot_cozy.png"
                />
              </div>
              <div>
                <span className="text-[11px] font-bold text-[#e87248] uppercase tracking-wide block">
                  Bé Hổ Đồng Hành
                </span>
                <p className="text-xs font-semibold text-[#322e2b] leading-snug">
                  "Ôn tập 10 phút hôm nay để giữ chuỗi nha bạn ơi!"
                </p>
              </div>
            </div>

            {/* Lesson Quick Stats Box */}
            <div className="p-4 bg-white rounded-[16px] border-2 border-[#322e2b] shadow-[2px_2px_0px_#322e2b] space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#78726b]">
                Phân bố ghi nhớ bài học
              </h4>
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[#e87248]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#e87248]"></span> Từ mới (Lvl 0)
                  </span>
                  <span className="font-bold">{newCount} từ</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[#d49817]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f5c35b]"></span> Đang ôn (Lvl 1-3)
                  </span>
                  <span className="font-bold">{learningCount} từ</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[#799b6e]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#799b6e]"></span> Đã thuộc (Lvl 4-5)
                  </span>
                  <span className="font-bold">{masteredCount} từ</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        </main>
      </div>
    </div>
  );
}

export default PageLessonDetail;
