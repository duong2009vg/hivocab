// src/components/thpt/ExamPalette.jsx
// Bottom bar: Thanh điều hướng 40 câu hỏi, hỗ trợ lọc nhanh câu chưa làm / gắn cờ và mở lưới tổng quan.
// Chuẩn phong cách HiVocab Exam Focus Mode: công thái học cao, tương phản rõ nét.

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  LayoutGrid,
  Flag,
  CheckCircle2,
  HelpCircle,
  X,
  Filter,
  BookOpen,
  Highlighter,
  Eraser,
  ChevronUp,
} from 'lucide-react';
import { CrayonSheet, triggerHaptic } from '../ui/crayon/index.jsx';

export function ExamPalette({
  exam,
  answers = {},
  flags = {},
  currentQIndex = 0,
  isReviewMode = false,
  results,
  mobileView = 'both',
  showPassagePanel = true,
  isZenMode = false,
  onToggleZenMode,
  highlightCount = 0,
  onClearHighlights,
  onSetMobileView,
  onJumpToQuestion,
}) {
  const [showGridModal, setShowGridModal] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unanswered' | 'flagged' | 'wrong' | 'correct'
  const paletteRef = useRef(null);

  useEffect(() => {
    const container = paletteRef.current;
    if (!container) return;
    const activeNum = (currentQIndex ?? 0) + 1;
    if (activeNum === 1) {
      container.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }
    const btn = container.querySelector(`[data-palette-q="${activeNum}"]`);
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [currentQIndex]);

  if (!exam) return null;

  const total = exam.total_questions || 40;
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = total - answeredCount;
  const flaggedCount = Object.keys(flags).filter((k) => flags[k]).length;

  // Filtered list of question numbers
  const questionNumbers = useMemo(() => {
    const list = [];
    for (let i = 1; i <= total; i++) {
      if (filterMode === 'unanswered' && answers[i]) continue;
      if (filterMode === 'flagged' && !flags[i]) continue;
      if (filterMode === 'wrong' && isReviewMode && results?.details?.[i]?.isCorrect) continue;
      if (filterMode === 'correct' && isReviewMode && !results?.details?.[i]?.isCorrect) continue;
      list.push(i);
    }
    return list;
  }, [total, filterMode, answers, flags, isReviewMode, results]);

  const wrongCount = isReviewMode && results ? Number(results.wrong || 0) : 0;
  const correctCount = isReviewMode && results ? Number(results.correct || 0) : 0;

  const renderQuestionBtn = (i, isLarge = false) => {
    const isAnswered = Boolean(answers[i]);
    const isFlagged = Boolean(flags[i]);
    const isCurrent = i === currentQIndex + 1;

    let cls = isLarge
      ? 'h-11 w-full rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center relative transition-all cursor-pointer select-none '
      : 'h-8 md:h-7 min-w-[34px] md:min-w-[29px] px-1 rounded-lg text-[11.5px] font-bold flex items-center justify-center relative transition-all cursor-pointer select-none shrink-0 ';
    let title = `Câu ${i}`;

    if (isReviewMode && results) {
      const detail = results.details?.[i];
      const isCorrect = Boolean(detail?.isCorrect);
      const userAns = detail?.userAns || '';
      const correctAns = detail?.correctAns || exam.questions?.[i - 1]?.correct_answer || '?';

      if (isCorrect) {
        cls += 'bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700 ';
        title = `Câu ${i}: Đúng (+0.25đ) - Bạn chọn ${userAns}`;
      } else if (userAns) {
        cls += 'bg-rose-600 text-white shadow-2xs hover:bg-rose-700 ';
        title = `Câu ${i}: Sai - Bạn chọn ${userAns} · Đúng là ${correctAns}`;
      } else {
        cls += 'bg-[#FAF9F6] text-[#8C827A] border-2 border-dashed border-[#EFE8D6] hover:bg-slate-100 ';
        title = `Câu ${i}: Chưa làm · Đáp án đúng là ${correctAns}`;
      }
    } else {
      if (isAnswered) {
        cls += 'bg-[#5a7d4d] text-white shadow-2xs hover:bg-[#4d6d41] ';
        title = `Câu ${i}: Đã trả lời (${answers[i]})`;
      } else {
        cls += 'bg-[#FAF9F6] text-[#6B5A4E] border border-[#EFE8D6] hover:border-[#382E2B]/40 hover:bg-white ';
        title = `Câu ${i}: Chưa trả lời`;
      }
    }

    if (isCurrent) {
      cls += 'ring-2 ring-[#382E2B] ring-offset-1 font-black shadow-xs ';
    }

    return (
      <button
        key={i}
        type="button"
        data-palette-q={!isLarge ? i : undefined}
        className={cls}
        title={title}
        onClick={() => {
          onJumpToQuestion(i);
          if (showGridModal) setShowGridModal(false);
        }}
      >
        <span>{i}</span>
        {isFlagged && !isReviewMode && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500 border border-white" />
        )}
      </button>
    );
  };

  return (
    <>
      {isZenMode ? (
        <div
          data-no-highlight="true"
          className="fixed bottom-3 right-3 z-40 flex items-center gap-1.5 select-none pb-[env(safe-area-inset-bottom,0px)]"
        >
          {showPassagePanel && typeof onSetMobileView === 'function' && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onSetMobileView(mobileView === 'passage' ? 'questions' : 'passage');
              }}
              className="md:hidden px-3 py-1.5 min-h-[36px] rounded-full bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] text-xs font-bold text-[#382E2B] inline-flex items-center gap-1 cursor-pointer active:translate-y-0.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span>{mobileView === 'passage' ? 'Câu hỏi' : 'Bài đọc'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleZenMode?.()}
            className="px-3 py-1.5 min-h-[34px] rounded-full bg-[#FFFDF9]/95 backdrop-blur-sm border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] text-xs font-extrabold text-[#382E2B] hover:bg-[#FAF5EB] inline-flex items-center gap-1.5 cursor-pointer active:translate-y-0.5 transition-all"
            title="Mở lại thanh điều hướng câu hỏi (Z)"
          >
            <ChevronUp className="w-3.5 h-3.5 text-[#4D6B53]" />
            <span className="tabular-nums">Câu {currentQIndex + 1}/{total}</span>
          </button>
        </div>
      ) : (
      <div
        id="exam-bottom-bar"
        data-no-highlight="true"
        className="min-h-[44px] md:min-h-[40px] bg-[#FFFDF9] text-[#2D2422] border-t border-[#EFE8D6] px-2 sm:px-3 pb-[env(safe-area-inset-bottom,0px)] flex items-center justify-between gap-1.5 shrink-0 z-30 select-none w-full max-w-full overflow-hidden"
      >
        {/* ── Left: Mobile Passage/Question Thumb Switcher + Filters ───────── */}
        <div className="flex items-center gap-1 shrink-0">
          {showPassagePanel && typeof onSetMobileView === 'function' && (
            <div className="md:hidden flex items-center bg-[#F5EFE3] border border-[#E3D7C5] p-0.5 rounded-full text-[11px] font-bold mr-0.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSetMobileView(mobileView === 'passage' ? 'questions' : 'passage');
                }}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-full inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  mobileView === 'passage'
                    ? 'bg-[#4D6B53] text-white'
                    : 'bg-[#FFFDF9] text-[#382E2B] border border-[#E3D7C5]'
                }`}
                title="Chuyển nhanh giữa Bài đọc và Câu hỏi"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{mobileView === 'passage' ? 'Câu hỏi' : 'Bài đọc'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-2 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
              filterMode === 'all'
                ? 'bg-[#4D6B53] text-white shadow-2xs'
                : 'text-[#6B5A4E] hover:bg-[#FAF5EB]'
            }`}
            title={`Hiện tất cả ${total} câu hỏi`}
          >
            <span>Tất cả</span>
          </button>

          {!isReviewMode && unansweredCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMode(filterMode === 'unanswered' ? 'all' : 'unanswered')}
              className={`hidden sm:flex px-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer items-center justify-center ${
                filterMode === 'unanswered'
                  ? 'bg-[#D98A1C] text-white shadow-2xs'
                  : 'text-[#92400E] bg-[#FFF7E8] border border-[#D98A1C]/35 hover:bg-[#FDECC8]'
              }`}
              title={`Thu gọn chỉ hiện ${unansweredCount} câu chưa làm`}
            >
              <span>Chưa làm ({unansweredCount})</span>
            </button>
          )}

          {isReviewMode && wrongCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMode(filterMode === 'wrong' ? 'all' : 'wrong')}
              className={`px-2 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                filterMode === 'wrong'
                  ? 'bg-[#D95D39] text-white'
                  : 'text-[#D95D39] bg-[#FBECE7] border border-[#D95D39]/35'
              }`}
            >
              <span>Sai ({wrongCount})</span>
            </button>
          )}

          {isReviewMode && correctCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMode(filterMode === 'correct' ? 'all' : 'correct')}
              className={`hidden sm:flex px-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer items-center justify-center ${
                filterMode === 'correct'
                  ? 'bg-[#4D6B53] text-white'
                  : 'text-[#4D6B53] bg-[#E8F1E8] border border-[#4D6B53]/30'
              }`}
            >
              <span>Đúng ({correctCount})</span>
            </button>
          )}

          {!isReviewMode && flaggedCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMode(filterMode === 'flagged' ? 'all' : 'flagged')}
              className={`px-2 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                filterMode === 'flagged'
                  ? 'bg-[#D98A1C] text-white shadow-2xs'
                  : 'text-[#92400E] bg-[#FFF7E8] border border-[#D98A1C]/35 hover:bg-[#FDECC8]'
              }`}
              title={`Lọc ${flaggedCount} câu đã gắn cờ`}
            >
              <Flag className="w-3 h-3 fill-current" />
              <span>({flaggedCount})</span>
            </button>
          )}
        </div>

        {/* ── Center: Dãy nút 40 câu hỏi co giãn tối ưu ──────────────── */}
        <div
          id="exam-palette-container"
          ref={paletteRef}
          className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-hide py-1 px-0.5"
        >
          {questionNumbers.map((i) => renderQuestionBtn(i, false))}
        </div>

        {/* ── Right: Highlight indicator + Mở lưới 40 câu tổng quan ──────── */}
        <div className="shrink-0 flex items-center gap-1">
          {highlightCount > 0 && typeof onClearHighlights === 'function' && (
            <button
              type="button"
              onClick={onClearHighlights}
              className="px-2 py-1 min-h-[30px] rounded-lg border border-[#EAB308]/50 bg-[#FEF08A]/70 hover:bg-[#FDE047] text-[11px] font-bold text-[#382E2B] flex items-center gap-1 transition-colors cursor-pointer"
              title={`Xóa toàn bộ ${highlightCount} đoạn đã highlight vàng`}
            >
              <Highlighter className="w-3 h-3 shrink-0" />
              <span className="tabular-nums">{highlightCount}</span>
              <Eraser className="w-3 h-3 text-[#B43E1D] shrink-0" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowGridModal(true)}
            className="p-1.5 sm:px-2 sm:py-1 min-w-[32px] min-h-[32px] md:min-h-[28px] rounded-lg border border-[#EFE8D6] bg-[#FAF5EB] hover:bg-white text-xs font-bold text-[#6B5A4E] hover:text-[#2D2422] flex items-center justify-center gap-1 transition-colors cursor-pointer"
            title="Mở bảng tổng quan câu hỏi"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#5a7d4d]" />
            <span className="hidden sm:inline text-[11.5px]">Lưới</span>
          </button>
        </div>
      </div>
      )}

      {/* ── Native Bottom Sheet / Top-Layer Dialog Lưới Tổng Quan ─────── */}
      <CrayonSheet
        open={showGridModal}
        onClose={() => setShowGridModal(false)}
        labelledBy="exam-palette-grid-title"
        className="max-w-lg px-4 pt-1 pb-5 sm:p-6"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E3D7C5] mb-4">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-5 h-5 text-[#4D6B53]" />
            <h3 id="exam-palette-grid-title" className="font-heading font-bold text-base text-[#382E2B]">
              Bảng tổng quan {total} câu hỏi
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowGridModal(false)}
            aria-label="Đóng"
            className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#FFFDF9] border border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Chú giải trạng thái */}
        <div className="flex items-center gap-3 text-xs font-bold text-[#6E6259] mb-4 flex-wrap bg-[#FAF5EB] p-3 rounded-2xl border border-[#E3D7C5]">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-md bg-[#4D6B53]" />
            <span>Đã làm ({answeredCount})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-md bg-[#FFFDF9] border border-[#E3D7C5]" />
            <span>Chưa làm ({unansweredCount})</span>
          </div>
          {flaggedCount > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-md bg-[#FFF7E8] border border-[#D98A1C] inline-block" />
              <span>Gắn cờ ({flaggedCount})</span>
            </div>
          )}
        </div>

        {/* Lưới câu hỏi */}
        <div className="max-h-[45dvh] overflow-y-auto grid grid-cols-5 sm:grid-cols-8 gap-2 py-1">
          {Array.from({ length: total }, (_, idx) => idx + 1).map((i) =>
            renderQuestionBtn(i, true)
          )}
        </div>

        <div className="pt-4 mt-3 border-t border-[#E3D7C5] flex justify-end">
          <button
            type="button"
            onClick={() => setShowGridModal(false)}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-2xl bg-[#4D6B53] text-white text-xs font-bold border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] cursor-pointer hover:bg-[#3F5944] flex items-center justify-center"
          >
            Đóng
          </button>
        </div>
      </CrayonSheet>
    </>
  );
}

export default ExamPalette;
