// src/components/thpt/ExamHeader.jsx
// Header bar (52px): điều hướng câu hỏi, đồng hồ đếm ngược, kiểm soát font chữ, nộp bài
// Chuẩn phong cách HiVocab Exam Focus Mode: tối giản, tương phản cao, công thái học

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Send,
  Award,
  GraduationCap,
  Sparkles,
} from 'lucide-react';

export function ExamHeader({
  exam,
  answers = {},
  currentQIndex,
  answeredCount,
  isReviewMode,
  results,
  timerDisplay,
  isTimerWarning,
  onPrev,
  onNext,
  onChangeFontSize,
  onToggleFullscreen,
  onConfirmSubmit,
  onShowResults,
  onExit,
}) {
  const totalQ = exam?.total_questions || 40;
  const currentQNum = currentQIndex + 1;
  const isExercise = Boolean(exam?.is_exercise || exam?.duration_minutes === 0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const exerciseCorrectCount = isExercise
    ? (exam?.questions || []).reduce((acc, q) => {
        const num = q.number ?? q.question_number;
        const userAns = answers?.[num];
        if (!userAns) return acc;
        return String(userAns).toUpperCase() === String(q.correct_answer || '').toUpperCase()
          ? acc + 1
          : acc;
      }, 0)
    : 0;

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <header className="w-full max-w-full bg-[#FFFDF9] text-[#382E2B] border-b border-[#E3D7C5] shrink-0 shadow-xs z-30 select-none pwa-safe-top-sticky">
      {/* Row 1: Primary Bar (Exit · Desktop Nav · Timer · Submit) */}
      <div className="min-h-[52px] px-2.5 sm:px-4 md:px-5 py-1.5 flex items-center justify-between gap-2">
        {/* ── Left: Thoát & Tên Đề Thi ─────────────────────────────────── */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="w-11 h-11 md:w-9 md:h-9 -ml-1 text-[#382E2B] hover:bg-[#FAF5EB] rounded-full md:rounded-xl transition-colors cursor-pointer flex items-center gap-1 justify-center shrink-0"
            title="Thoát phòng thi"
            aria-label="Thoát phòng thi"
          >
            <ArrowLeft className="w-5 h-5 shrink-0" />
            <span className="hidden xl:inline text-xs font-bold text-[#6E6259]">Thoát</span>
          </button>

          <div className="h-5 w-px bg-[#E3D7C5] hidden sm:block shrink-0" />

          <div className="min-w-0 hidden sm:flex items-center gap-2">
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#4D6B53]/10 text-[#4D6B53] border border-[#4D6B53]/25 shrink-0">
              <GraduationCap className="w-3 h-3" />
              <span>THPT QG</span>
            </span>

            <h2
              className="font-heading font-black text-xs sm:text-sm text-[#382E2B] truncate max-w-[120px] sm:max-w-[180px] md:max-w-[280px] xl:max-w-md"
              title={exam?.title || 'Phòng luyện thi THPT'}
            >
              {exam?.title || 'Phòng luyện thi THPT'}
            </h2>

            {isReviewMode && (
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                <span>Xem giải chi tiết</span>
              </span>
            )}
          </div>
        </div>

        {/* ── Center: Desktop Q-Nav + Timer ───────────────── */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          {/* Desktop Question Stepper (moved to Row 2 on <md for ergonomic 44px touch targets) */}
          <div className="hidden md:flex items-center bg-[#FAF5EB] border border-[#E3D7C5] rounded-xl p-0.5">
            <button
              type="button"
              onClick={onPrev}
              className="w-7 h-7 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] hover:bg-white rounded-lg transition-colors cursor-pointer active:scale-95"
              title="Câu trước (←)"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-2 text-xs font-bold text-[#382E2B] whitespace-nowrap tabular-nums">
              <span>Câu </span>
              <span className="font-black text-[#4D6B53]">{currentQNum}</span>
              <span className="text-[#6E6259] font-normal">/{totalQ}</span>
            </div>
            <button
              type="button"
              onClick={onNext}
              className="w-7 h-7 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] hover:bg-white rounded-lg transition-colors cursor-pointer active:scale-95"
              title="Câu kế tiếp (→ hoặc Enter)"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Đồng hồ: Đếm ngược cho đề thi thật; Đếm tiến "Tự do · mm:ss" cho chuyên đề */}
          {!isReviewMode && (
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] md:min-h-0 rounded-full md:rounded-xl border text-xs sm:text-sm font-bold transition-colors ${
                isExercise
                  ? 'bg-[#E8F1E8]/80 text-[#4D6B53] border-[#4D6B53]/30'
                  : isTimerWarning
                  ? 'bg-[#FBECE7] text-[#D95D39] border-[#D95D39] animate-pulse'
                  : 'bg-[#FAF5EB] text-[#8C5311] border-[#E3D7C5]'
              }`}
              title={isExercise ? 'Thời gian đã luyện (không giới hạn)' : 'Thời gian còn lại'}
            >
              <Clock
                className={`w-3.5 h-3.5 ${
                  isExercise ? 'text-[#4D6B53]' : isTimerWarning ? 'text-[#D95D39]' : 'text-[#D98A1C]'
                }`}
              />
              {isExercise && <span className="hidden sm:inline text-[11px] font-bold">Tự do ·</span>}
              <span className="tabular-nums font-mono tracking-tight">{timerDisplay}</span>
            </div>
          )}

          {/* Tiến độ hoàn thành bài thi / Độ chính xác tức thì chuyên đề */}
          <div className="hidden lg:flex items-center gap-1.5 text-xs font-bold text-[#6E6259] bg-[#FAF5EB] border border-[#E3D7C5] px-2.5 py-1 rounded-xl">
            {isReviewMode && results ? (
              <span className="text-emerald-800 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-emerald-600" />
                <span>Đúng: <strong>{results.correct}</strong>/{results.total} ({results.score.toFixed(2)}đ)</span>
              </span>
            ) : isExercise ? (
              <span className="flex items-center gap-1 tabular-nums text-[#4D6B53]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4D6B53]" />
                <span>
                  Đúng <strong>{exerciseCorrectCount}</strong>/{answeredCount} ({answeredCount}/{totalQ})
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-1 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4D6B53]" />
                <span><strong>{answeredCount}</strong>/{totalQ} đã làm</span>
              </span>
            )}
          </div>
        </div>

        {/* ── Right: Desktop Controls & Nộp bài ──────────────────────────── */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Cỡ chữ */}
          <div className="hidden lg:flex items-center bg-[#FAF5EB] border border-[#E3D7C5] p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => onChangeFontSize(-1)}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold text-[#6E6259] hover:text-[#382E2B] hover:bg-white transition-colors cursor-pointer"
              title="Giảm cỡ chữ (A-)"
            >
              A-
            </button>
            <div className="w-px h-3.5 bg-[#E3D7C5]" />
            <button
              type="button"
              onClick={() => onChangeFontSize(1)}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold text-[#6E6259] hover:text-[#382E2B] hover:bg-white transition-colors cursor-pointer"
              title="Tăng cỡ chữ (A+)"
            >
              A+
            </button>
          </div>

          {/* Toàn màn hình */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="hidden sm:flex w-9 h-9 rounded-xl text-[#6E6259] hover:text-[#382E2B] hover:bg-[#FAF5EB] border border-transparent hover:border-[#E3D7C5] items-center justify-center transition-colors cursor-pointer"
            title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          {/* Nút Nộp Bài / Tổng Kết / Xem Kết Quả */}
          {isReviewMode ? (
            <button
              type="button"
              onClick={onShowResults}
              className="px-3.5 py-1.5 min-h-[40px] md:min-h-0 rounded-full md:rounded-xl bg-[#4D6B53] hover:bg-[#3F5944] text-white font-black text-xs uppercase tracking-wider border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>Kết quả</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirmSubmit}
              className="px-3.5 py-1.5 min-h-[40px] md:min-h-0 rounded-full md:rounded-xl bg-[#4D6B53] hover:bg-[#3F5944] text-white font-black text-xs uppercase tracking-wider border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>{isExercise ? 'Tổng kết' : 'Nộp bài'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Ergonomic Sub-Bar (<md): Compact Question Stepper + Live Exercise Score (Passage toggle moved to bottom Thumb Zone) */}
      <div className="md:hidden px-3 pb-2 pt-0.5 flex items-center justify-between gap-2">
        <div className="flex items-center bg-[#FAF5EB] border border-[#E3D7C5] rounded-full p-0.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Câu trước"
            className="w-10 h-9 flex items-center justify-center text-[#382E2B] active:bg-white rounded-full transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-2 text-xs font-extrabold text-[#382E2B] whitespace-nowrap tabular-nums">
            Câu <span className="text-[#4D6B53]">{currentQNum}</span>
            <span className="text-[#6E6259] font-semibold">/{totalQ}</span>
          </div>
          <button
            type="button"
            onClick={onNext}
            aria-label="Câu tiếp theo"
            className="w-10 h-9 flex items-center justify-center text-[#382E2B] active:bg-white rounded-full transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <span className="text-xs font-bold text-[#6E6259] tabular-nums truncate">
          {isReviewMode && results
            ? `${results.correct}/${results.total} (${results.score.toFixed(1)}đ)`
            : isExercise
            ? `Đúng ${exerciseCorrectCount}/${answeredCount}`
            : `Đã làm ${answeredCount}/${totalQ}`}
        </span>
      </div>
    </header>
  );
}

export default ExamHeader;
