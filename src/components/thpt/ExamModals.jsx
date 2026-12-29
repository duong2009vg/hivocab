// src/components/thpt/ExamModals.jsx
// 3 modals: Confirm Submit, Results, Custom Time — Chuẩn theme HiVocab Pure React

import React, { useState, useMemo } from 'react';
import {
  Send,
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  BookOpen,
  ArrowRight,
  Sparkles,
  History,
  X,
  Calendar,
  Eye,
  Share2,
} from 'lucide-react';
import { StudyIdentityCardSheet } from '../common/StudyIdentityCardSheet.jsx';
import { useProfileStats } from '../../hooks/useProfileStats.js';

// ============================================
// Modal xác nhận nộp bài
// ============================================
export function ExamConfirmModal({ exam, answers = {}, onConfirm, onCancel }) {
  if (!exam) return null;
  const total = exam.total_questions || 40;
  const answered = Object.keys(answers).length;
  const unans = total - answered;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-[#FFFDF9] rounded-3xl border-2 border-[#382E2B] shadow-[5px_6px_0px_#382E2B] w-full max-w-sm max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-4 font-sans select-none">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#5a7d4d]/10 text-[#5a7d4d] border-2 border-[#5a7d4d]/30 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-heading font-black text-[#382E2B] text-base sm:text-lg">Xác nhận nộp bài?</h3>
            <p className="text-xs font-semibold text-[#766C5F]">Bạn không thể chỉnh sửa bài thi sau khi nộp</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF5EB] border border-[#EFE8D6] space-y-2 text-xs sm:text-sm">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-[#6B5A4E]">Đã hoàn thành:</span>
            <span className="font-black text-[#5a7d4d]">{answered} / {total} câu</span>
          </div>
          {unans > 0 && (
            <div className="flex justify-between items-center">
              <span className="font-semibold text-rose-600">Chưa trả lời:</span>
              <span className="font-black text-rose-600">{unans} câu</span>
            </div>
          )}
        </div>

        {unans > 0 && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl font-medium leading-relaxed">
            ⚠️ Còn <strong>{unans} câu</strong> bạn chưa chọn đáp án. Bạn có chắc chắn muốn nộp bài ngay bây giờ?
          </p>
        )}

        <div className="flex gap-2.5 justify-end pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm text-[#766C5F] hover:text-[#382E2B] hover:bg-[#FAF5EB] border border-[#EFE8D6] transition-all font-bold cursor-pointer"
          >
            Tiếp tục làm
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-5 py-2.5 rounded-xl bg-[#5a7d4d] hover:bg-[#4d6d41] text-white text-xs sm:text-sm font-black transition-all border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] active:translate-y-0.5 cursor-pointer"
          >
            Nộp bài ngay
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Modal kết quả (Peak-End Cozy Crayon + Phân tích dạng bài + Thẻ chia sẻ điểm)
// ============================================
export function ExamResultsModal({ exam, results, onReview, onRetake, onExit }) {
  const [shareOpen, setShareOpen] = useState(false);
  const { streak, masteredCount } = useProfileStats();

  const sectionBreakdown = useMemo(() => {
    if (!exam?.sections?.length || !results?.details) return [];
    return exam.sections.slice(0, 6).map((sec) => {
      const startQ = Number(sec.startQ ?? sec.start_q ?? sec.from_question ?? 1);
      const endQ = Number(sec.endQ ?? sec.end_q ?? sec.to_question ?? 40);
      let totalSec = 0;
      let correctSec = 0;
      for (let qNum = startQ; qNum <= endQ; qNum++) {
        const entry = results.details[qNum];
        if (entry) {
          totalSec++;
          if (entry.isCorrect) correctSec++;
        }
      }
      return {
        label: sec.name || sec.group || `Phần ${sec.index || ''}`,
        correct: correctSec,
        total: totalSec,
        pct: totalSec > 0 ? Math.round((correctSec / totalSec) * 100) : 0,
      };
    }).filter((s) => s.total > 0);
  }, [exam, results]);

  if (!results) return null;

  const isExercise = Boolean(exam?.is_exercise);
  const m = Math.floor(results.timeSpentSeconds / 60);
  const s = results.timeSpentSeconds % 60;
  const scoreColor =
    results.score >= 8
      ? 'text-[#4D6B53]'
      : results.score >= 5
      ? 'text-[#D98A1C]'
      : 'text-[#D95D39]';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="hi-peak-pop bg-[#FFFDF9] rounded-3xl border-2 border-[#382E2B] shadow-[5px_6px_0px_#382E2B] w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-6 space-y-4 font-sans select-none">
        {/* Header */}
        <div className="text-center space-y-1">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E8F1E8] border-[1.5px] border-[#4D6B53]/35 text-[#4D6B53] flex items-center justify-center mb-1.5">
            <Award className="w-7 h-7" />
          </div>
          <h3 className="font-heading font-bold text-[#382E2B] text-lg">
            {isExercise ? 'Tổng kết bài luyện chuyên đề' : 'Kết quả bài thi THPT'}
          </h3>
          <p className="text-xs font-semibold text-[#6E6259] line-clamp-2 max-w-xs mx-auto">
            {results.title}
          </p>
        </div>

        {/* Score */}
        <div className="text-center bg-[#FAF5EB] p-4 rounded-2xl border border-[#E3D7C5]">
          <div className={`text-5xl font-bold tabular-nums tracking-tight font-mono ${scoreColor}`}>
            {results.score.toFixed(2)}
          </div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#6E6259] mt-1">
            {results.correct}/{results.total} câu đúng · {results.percentage}%
          </div>
        </div>

        {/* Compact Stats Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-2xl bg-[#E8F1E8] border border-[#E3D7C5] text-center">
            <div className="text-lg font-bold text-[#4D6B53] font-mono tabular-nums">{results.correct}</div>
            <div className="text-[11px] text-[#4D6B53] font-semibold">Đúng</div>
          </div>
          <div className="p-2.5 rounded-2xl bg-[#FBECE7] border border-[#E3D7C5] text-center">
            <div className="text-lg font-bold text-[#D95D39] font-mono tabular-nums">{results.wrong}</div>
            <div className="text-[11px] text-[#D95D39] font-semibold">Sai</div>
          </div>
          <div className="p-2.5 rounded-2xl bg-[#EAF4FB] border border-[#E3D7C5] text-center">
            <div className="text-lg font-bold text-[#2A7BA0] font-mono tabular-nums">{m}p {s}s</div>
            <div className="text-[11px] text-[#2A7BA0] font-semibold">Thời gian</div>
          </div>
        </div>

        {/* Per-Section Breakdown (when exam has reading/arrangement sections) */}
        {sectionBreakdown.length > 0 && (
          <div className="bg-[#FAF5EB] rounded-2xl border border-[#E3D7C5] p-3 space-y-2 text-left">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6E6259]">
              Phân tích theo phần trong đề
            </div>
            <div className="space-y-2">
              {sectionBreakdown.map((sec, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#382E2B] gap-2">
                    <span className="truncate">{sec.label}</span>
                    <span className="font-mono font-bold text-[#4D6B53] shrink-0 tabular-nums">
                      {sec.correct}/{sec.total} ({sec.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EBDDCB] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#4D6B53] transition-all duration-500"
                      style={{ width: `${sec.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onReview}
            className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-[#4D6B53] hover:bg-[#3F5944] text-white text-sm font-bold transition-all border-2 border-[#382E2B] hi-crayon-btn-highlight active:translate-y-0.5 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <BookOpen className="w-4 h-4" />
            <span>Xem đáp án &amp; giải chi tiết</span>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[42px] py-2 px-2.5 rounded-xl border border-[#E3D7C5] text-[#6E6259] hover:text-[#382E2B] text-xs font-bold hover:bg-[#FAF5EB] transition-colors cursor-pointer flex items-center justify-center"
            >
              Thoát
            </button>
            <button
              type="button"
              onClick={onRetake}
              className="min-h-[42px] py-2 px-2.5 rounded-xl border border-[#4D6B53]/35 text-[#4D6B53] hover:bg-[#E8F1E8] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại</span>
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="min-h-[42px] py-2 px-2.5 rounded-xl border border-[#D98A1C]/40 bg-[#FFF7E8] text-[#92400E] hover:bg-[#FDECC8] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Khoe điểm</span>
            </button>
          </div>
        </div>
      </div>

      <StudyIdentityCardSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        streak={streak}
        masteredCount={masteredCount}
        accuracyPct={results.percentage}
      />
    </div>
  );
}

// ============================================
// Modal tùy chỉnh thời gian thi - Cozy Crayon
// ============================================
export function ExamCustomTimeModal({
  examId,
  examTitle,
  defaultMinutes = 50,
  onStart,
  onConfirm,
  onCancel,
  onClose,
}) {
  const [selectedMinutes, setSelectedMinutes] = useState(defaultMinutes);
  const [customInput, setCustomInput] = useState('');
  const timeOptions = [20, 30, 40, 50, 60, 90, 0]; // 0 = không giới hạn

  const handleClose = onCancel || onClose || (() => {});
  const handleStart = () => {
    const customParsed = Number.parseInt(String(customInput || '').trim(), 10);
    const finalMinutes =
      customInput.trim() !== '' && Number.isFinite(customParsed) && customParsed >= 1
        ? Math.min(180, customParsed)
        : selectedMinutes;

    if (typeof onStart === 'function') {
      onStart(examId, finalMinutes);
    } else if (typeof onConfirm === 'function') {
      onConfirm(finalMinutes);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={handleClose}
    >
      <div
        className="bg-[#FFFDF9] rounded-3xl border-[3px] border-[#382E2B] shadow-[6px_8px_0px_#382E2B] w-full max-w-sm max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-4 sm:space-y-5 font-sans select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF3D6] text-[#D36135] border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] flex items-center justify-center text-xl shrink-0">
            <Clock className="w-6 h-6 text-[#D36135]" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-heading font-black text-[#382E2B] text-lg">Tùy chỉnh thời gian</h3>
            <p className="text-xs font-semibold text-[#786F66] truncate">{examTitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {timeOptions.map((mins) => {
            const isSelected = customInput.trim() === '' && selectedMinutes === mins;
            return (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  setCustomInput('');
                  setSelectedMinutes(mins);
                }}
                className={`py-3 px-3.5 rounded-2xl border-2 text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[44px] flex flex-col items-center justify-center ${
                  isSelected
                    ? 'border-[#382E2B] bg-[#5a7d4d] text-white shadow-[2px_3px_0px_#382E2B]'
                    : 'border-[#382E2B]/30 bg-white text-[#382E2B] hover:border-[#382E2B] hover:bg-[#FAF5EB]'
                }`}
              >
                <span>{mins === 0 ? 'Không giới hạn' : `${mins} phút`}</span>
                {mins === 50 && (
                  <span
                    className={`block text-[10px] font-bold mt-0.5 ${
                      isSelected ? 'text-amber-200' : 'text-[#D36135]'
                    }`}
                  >
                    (chuẩn Bộ GD)
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-extrabold text-[#6B5A4E]">
            Hoặc tự nhập số phút mong muốn (1 – 180 phút):
          </span>
          <input
            type="number"
            min={1}
            max={180}
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Ví dụ: 35"
            className="w-full px-3.5 py-2 rounded-xl bg-white border-2 border-[#382E2B]/40 focus:border-[#382E2B] text-sm font-bold text-[#382E2B] focus:outline-none"
          />
        </label>

        <div className="flex gap-2.5 justify-end pt-2 border-t-2 border-dashed border-[#EFE8D6]">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm text-[#786F66] hover:text-[#382E2B] hover:bg-[#FAF5EB] border-2 border-transparent transition-colors font-bold cursor-pointer flex items-center justify-center"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={handleStart}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#D36135] text-white text-xs sm:text-sm font-black hover:bg-[#c2542a] transition-all border-2 border-[#382E2B] shadow-[2px_3px_0px_#382E2B] active:translate-y-0.5 cursor-pointer flex items-center justify-center"
          >
            Bắt đầu thi
          </button>
        </div>
      </div>
    </div>
  );
}

function formatHistoryDuration(sec) {
  const safe = Math.max(0, Number(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s} giây`;
  return `${m}p ${String(s).padStart(2, '0')}s`;
}

function formatHistoryDate(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

// ============================================
// Modal Lịch sử làm bài - Cozy Crayon
// ============================================
export function ExamHistoryModal({
  examTitle,
  attempts = [],
  loading = false,
  onClose,
  onReviewAttempt,
  onRetake,
}) {
  const bestScore = attempts.reduce((max, a) => (a.score > max ? a.score : max), -1);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFDF9] rounded-3xl border-[3px] border-[#382E2B] shadow-[6px_8px_0px_#382E2B] w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b-2 border-[#EFE8D6] flex items-start justify-between gap-3 bg-[#FAF5EB]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#EEF5EC] text-[#4f7d4b] border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-heading font-black text-[#382E2B] text-base sm:text-lg leading-tight">
                Lịch sử làm bài
              </h3>
              <p className="text-xs font-bold text-[#786F66] truncate mt-0.5">{examTitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lịch sử"
            className="w-9 h-9 rounded-xl bg-white hover:bg-[#FEF3C7] border-2 border-[#382E2B] flex items-center justify-center text-[#382E2B] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Bar */}
        {attempts.length > 0 && (
          <div className="px-5 py-3 bg-white border-b border-[#EFE8D6] flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#382E2B]/25 text-xs font-black text-[#382E2B]">
              {attempts.length} lần đã làm
            </span>
            {bestScore >= 0 && (
              <span className="px-2.5 py-1 rounded-xl bg-[#EEF5EC] border border-[#5a7d4d]/40 text-xs font-black text-[#4f7d4b]">
                Điểm cao nhất: {bestScore.toFixed(2)}/10
              </span>
            )}
          </div>
        )}

        {/* Body List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-8 h-8 border-4 border-[#5a7d4d]/30 border-t-[#5a7d4d] rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-[#786F66]">Đang tải lịch sử làm bài...</p>
            </div>
          ) : attempts.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <History className="w-9 h-9 text-[#9C8F85] mx-auto" />
              <p className="text-sm font-black text-[#382E2B]">Chưa có lịch sử làm bài cho mục này</p>
              <p className="text-xs font-semibold text-[#786F66]">
                Khi bạn hoàn thành và nộp bài, điểm số và chi tiết từng lần làm sẽ được lưu tại đây.
              </p>
            </div>
          ) : (
            attempts.map((att, index) => {
              const attemptOrder = attempts.length - index;
              const isBest = att.score === bestScore && bestScore >= 0;
              const scoreBadgeColor =
                att.score >= 8
                  ? 'bg-[#EEF5EC] text-[#355A3B] border-[#5a7d4d]/40'
                  : att.score >= 5
                    ? 'bg-[#FFF6E6] text-[#9A5B13] border-[#e5a13c]/50'
                    : 'bg-[#FDECE8] text-[#B53D2A] border-[#D96B43]/40';

              return (
                <div
                  key={att.id || `${att.submittedAt}-${index}`}
                  className="rounded-2xl bg-white border-2 border-[#382E2B]/25 hover:border-[#382E2B]/60 p-3.5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-[#382E2B]">Lần {attemptOrder}</span>
                      {isBest && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] text-[10px] font-black">
                          Cao nhất
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#786F66]">
                        <Calendar className="w-3 h-3" />
                        <span>{formatHistoryDate(att.submittedAt)}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap text-xs font-bold text-[#6B5A4E]">
                      <span className={`px-2 py-0.5 rounded-lg border font-black tabular-nums ${scoreBadgeColor}`}>
                        {att.score.toFixed(2)} điểm
                      </span>
                      <span>
                        Đúng <strong className="text-[#382E2B]">{att.correct}/{att.total}</strong> ({att.percentage}%)
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{formatHistoryDuration(att.timeSpentSeconds)}</span>
                      </span>
                    </div>
                  </div>

                  {(att.details || att.hasDetails) && typeof onReviewAttempt === 'function' && (
                    <button
                      type="button"
                      onClick={() => onReviewAttempt(att)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF5EB] hover:bg-[#FEF3C7] text-[#382E2B] text-xs font-black border-2 border-[#382E2B] shadow-[1.5px_1.5px_0px_#382E2B] cursor-pointer shrink-0 active:translate-y-0.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem lại bài</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t-2 border-[#EFE8D6] bg-[#FAF5EB] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white text-xs sm:text-sm font-bold text-[#6B5A4E] border-2 border-[#382E2B]/30 hover:border-[#382E2B] cursor-pointer"
          >
            Đóng
          </button>
          {typeof onRetake === 'function' && (
            <button
              type="button"
              onClick={onRetake}
              className="px-4 py-2 rounded-xl bg-[#5a7d4d] hover:bg-[#4d6d41] text-white text-xs sm:text-sm font-black border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại ngay</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default {
  ExamConfirmModal,
  ExamResultsModal,
  ExamCustomTimeModal,
  ExamHistoryModal,
};
