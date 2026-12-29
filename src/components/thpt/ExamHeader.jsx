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
  PanelBottomClose,
  PanelBottomOpen,
  Columns2,
  LogOut,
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
  isZenMode = false,
  onToggleZenMode,
  showPassagePanel = false,
  splitPresetLabel = '',
  onCycleSplitPreset,
  onPrev,
  onNext,
  onChangeFontSize,
  onToggleFullscreen,
  onConfirmSubmit,
  onShowResults,
  onSaveAndExit,
  onExit,
}) {
  const totalQ = exam?.total_questions || 40;
  const currentQNum = currentQIndex + 1;
  const isExercise = Boolean(exam?.is_exercise || exam?.duration_minutes === 0);
  const progressPct = totalQ > 0 ? Math.min(100, Math.round((answeredCount / totalQ) * 100)) : 0;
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
    <header
      data-no-highlight="true"
      className="relative w-full max-w-full bg-[#FFFDF9]/95 backdrop-blur-sm text-[#382E2B] border-b border-[#E3D7C5] shrink-0 z-30 select-none pwa-safe-top-sticky"
    >
      {/* Row 1: Slim Modern Command Bar (44px desktop) */}
      <div className="min-h-[44px] px-2 sm:px-3.5 md:px-4 py-1 flex items-center justify-between gap-1.5 sm:gap-2">
        {/* ── Left: Thoát & Tên Đề Thi ─────────────────────────────────── */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="w-9 h-9 md:w-8 md:h-8 text-[#382E2B] hover:bg-[#FAF5EB] rounded-full md:rounded-lg transition-colors cursor-pointer flex items-center gap-1 justify-center shrink-0"
            title="Thoát phòng thi"
            aria-label="Thoát phòng thi"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>

          <div className="h-4 w-px bg-[#E3D7C5] hidden sm:block shrink-0" />

          <div className="min-w-0 hidden sm:flex items-center gap-1.5">
            <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#4D6B53]/10 text-[#4D6B53] border border-[#4D6B53]/25 shrink-0">
              <GraduationCap className="w-3 h-3" />
              <span>{isExercise ? 'Chuyên đề' : 'THPT QG'}</span>
            </span>

            <h2
              className="font-heading font-black text-xs sm:text-[13px] text-[#382E2B] truncate max-w-[120px] sm:max-w-[180px] md:max-w-[260px] xl:max-w-md"
              title={exam?.title || 'Phòng luyện thi THPT'}
            >
              {exam?.title || 'Phòng luyện thi THPT'}
            </h2>

            {isReviewMode && (
              <span className="hidden md:inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                <span>Xem giải</span>
              </span>
            )}
          </div>
        </div>

        {/* ── Center: Desktop Q-Nav + Timer ───────────────── */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="hidden md:flex items-center bg-[#FAF5EB] border border-[#E3D7C5] rounded-lg p-0.5">
            <button
              type="button"
              onClick={onPrev}
              className="w-6 h-6 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] hover:bg-white rounded-md transition-colors cursor-pointer active:scale-95"
              title="Câu trước (←)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="px-2 text-[11.5px] font-bold text-[#382E2B] whitespace-nowrap tabular-nums">
              <span>Câu </span>
              <span className="font-black text-[#4D6B53]">{currentQNum}</span>
              <span className="text-[#6E6259] font-normal">/{totalQ}</span>
            </div>
            <button
              type="button"
              onClick={onNext}
              className="w-6 h-6 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] hover:bg-white rounded-md transition-colors cursor-pointer active:scale-95"
              title="Câu kế tiếp (→ hoặc Enter)"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isReviewMode && (
            <div
              className={`flex items-center gap-1 px-2.5 py-1 min-h-[32px] md:min-h-0 rounded-full md:rounded-lg border text-xs font-bold transition-colors ${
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
              {isExercise && <span className="hidden sm:inline text-[10.5px] font-bold">Tự do ·</span>}
              <span className="tabular-nums font-mono tracking-tight">{timerDisplay}</span>
            </div>
          )}

          <div className="hidden xl:flex items-center gap-1 text-[11.5px] font-bold text-[#6E6259] bg-[#FAF5EB] border border-[#E3D7C5] px-2 py-0.5 rounded-lg">
            {isReviewMode && results ? (
              <span className="text-emerald-800 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-emerald-600" />
                <span><strong>{results.correct}</strong>/{results.total} ({results.score.toFixed(2)}đ)</span>
              </span>
            ) : isExercise ? (
              <span className="flex items-center gap-1 tabular-nums text-[#4D6B53]">
                <CheckCircle2 className="w-3 h-3 text-[#4D6B53]" />
                <span>
                  Đúng <strong>{exerciseCorrectCount}</strong>/{answeredCount}
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-1 tabular-nums">
                <CheckCircle2 className="w-3 h-3 text-[#4D6B53]" />
                <span><strong>{answeredCount}</strong>/{totalQ}</span>
              </span>
            )}
          </div>
        </div>

        {/* ── Right: Layout Presets, Font, Zen Mode & Nộp bài ────────────── */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showPassagePanel && typeof onCycleSplitPreset === 'function' && (
            <button
              type="button"
              onClick={onCycleSplitPreset}
              className="hidden md:inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-[#FAF5EB] hover:bg-white border border-[#E3D7C5] text-[11px] font-bold text-[#6E6259] hover:text-[#382E2B] transition-colors cursor-pointer"
              title="Đổi nhanh tỷ lệ cột Ngữ liệu / Câu hỏi (50/50 · 58/42 · 42/58)"
            >
              <Columns2 className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span className="tabular-nums">{splitPresetLabel || '50/50'}</span>
            </button>
          )}

          {/* Cỡ chữ */}
          <div className="hidden lg:flex items-center bg-[#FAF5EB] border border-[#E3D7C5] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeFontSize(-1)}
              className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold text-[#6E6259] hover:text-[#382E2B] hover:bg-white transition-colors cursor-pointer"
              title="Giảm cỡ chữ (A-)"
            >
              A-
            </button>
            <div className="w-px h-3 bg-[#E3D7C5]" />
            <button
              type="button"
              onClick={() => onChangeFontSize(1)}
              className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold text-[#6E6259] hover:text-[#382E2B] hover:bg-white transition-colors cursor-pointer"
              title="Tăng cỡ chữ (A+)"
            >
              A+
            </button>
          </div>

          {/* Focus / Zen mode: ẩn thanh palette đáy để tối đa chiều cao */}
          {typeof onToggleZenMode === 'function' && (
            <button
              type="button"
              onClick={onToggleZenMode}
              className={`hidden sm:flex w-7 h-7 rounded-lg border items-center justify-center transition-colors cursor-pointer ${
                isZenMode
                  ? 'bg-[#E8F1E8] text-[#4D6B53] border-[#4D6B53]/40'
                  : 'text-[#6E6259] hover:text-[#382E2B] hover:bg-[#FAF5EB] border-transparent hover:border-[#E3D7C5]'
              }`}
              title={isZenMode ? 'Hiện lại thanh số câu (Z)' : 'Chế độ tập trung: ẩn thanh đáy để mở rộng vùng đọc (Z)'}
              aria-label="Chuyển chế độ tập trung"
            >
              {isZenMode ? <PanelBottomOpen className="w-4 h-4" /> : <PanelBottomClose className="w-4 h-4" />}
            </button>
          )}

          {/* Toàn màn hình */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="hidden sm:flex w-7 h-7 rounded-lg text-[#6E6259] hover:text-[#382E2B] hover:bg-[#FAF5EB] border border-transparent hover:border-[#E3D7C5] items-center justify-center transition-colors cursor-pointer"
            title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Nút Save & Exit (Lưu tiến độ & Thoát) */}
          {!isReviewMode && typeof onSaveAndExit === 'function' && (
            <button
              type="button"
              onClick={onSaveAndExit}
              className="px-2.5 sm:px-3 py-1 min-h-[34px] md:min-h-[30px] rounded-full md:rounded-lg bg-[#FAF5EB] hover:bg-[#EFE8D6] text-[#382E2B] font-bold text-[11.5px] border border-[#D8CBB8] transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Lưu lại tiến độ làm bài hiện tại và thoát ra ngoài"
            >
              <LogOut className="w-3.5 h-3.5 text-[#6E6259] shrink-0" />
              <span className="hidden sm:inline">Save &amp; Exit</span>
              <span className="sm:hidden">Lưu</span>
            </button>
          )}

          {/* Nút Nộp Bài / Tổng Kết / Xem Kết Quả */}
          {isReviewMode ? (
            <button
              type="button"
              onClick={onShowResults}
              className="px-3 py-1 min-h-[34px] md:min-h-[30px] rounded-full md:rounded-lg bg-[#4D6B53] hover:bg-[#3F5944] text-white font-bold text-[11.5px] tracking-wide border border-[#3F5944] shadow-xs transition-all flex items-center gap-1 cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>Kết quả</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirmSubmit}
              className="px-3.5 py-1 min-h-[34px] md:min-h-[30px] rounded-full md:rounded-lg bg-[#4D6B53] hover:bg-[#3F5944] text-white font-bold text-[11.5px] tracking-wide border border-[#3F5944] shadow-xs transition-all flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3 shrink-0" />
              <span>{isExercise ? 'Tổng kết' : 'Nộp bài'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Slim Sub-Bar (<md): Compact Stepper + Progress + Font */}
      <div className="md:hidden px-2.5 pb-1.5 pt-0 flex items-center justify-between gap-2">
        <div className="flex items-center bg-[#FAF5EB] border border-[#E3D7C5] rounded-full p-0.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Câu trước"
            className="w-8 h-7 flex items-center justify-center text-[#382E2B] active:bg-white rounded-full transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-1.5 text-[11.5px] font-extrabold text-[#382E2B] whitespace-nowrap tabular-nums">
            Câu <span className="text-[#4D6B53]">{currentQNum}</span>
            <span className="text-[#6E6259] font-semibold">/{totalQ}</span>
          </div>
          <button
            type="button"
            onClick={onNext}
            aria-label="Câu tiếp theo"
            className="w-8 h-7 flex items-center justify-center text-[#382E2B] active:bg-white rounded-full transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold text-[#6E6259] tabular-nums truncate">
            {isReviewMode && results
              ? `${results.correct}/${results.total} (${results.score.toFixed(1)}đ)`
              : isExercise
              ? `Đúng ${exerciseCorrectCount}/${answeredCount}`
              : `Đã làm ${answeredCount}/${totalQ}`}
          </span>

          <div className="flex items-center bg-[#FAF5EB] border border-[#E3D7C5] rounded-full p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeFontSize(-1)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#6E6259] active:bg-white cursor-pointer"
              aria-label="Giảm cỡ chữ"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => onChangeFontSize(1)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#6E6259] active:bg-white cursor-pointer"
              aria-label="Tăng cỡ chữ"
            >
              A+
            </button>
          </div>
        </div>
      </div>

      {/* Hairline 2px progress bar flush along bottom edge */}
      <div className="h-[2px] w-full bg-[#EFE8D6]/80 overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-[#4D6B53] transition-[width] duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </header>
  );
}

export default ExamHeader;
