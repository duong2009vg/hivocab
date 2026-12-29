// src/components/thpt/ExamCard.jsx
// Card hiển thị một đề thi THPT - Phong cách Cozy Crayon ấm áp (Sáp màu & Giấy thủ công)
// Hỗ trợ nhận diện cờ is_pro, hiển thị huy hiệu ổ khóa sáp màu và mở PricingModal khi chưa là PRO

import React from 'react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { Lock, Crown, FileQuestion, Clock, Check, History } from 'lucide-react';

const LEVEL_COLORS = {
  easy:   { bg: 'bg-[#eaf4e8]', text: 'text-[#4f7d4b]', border: 'border-[#6e9b6a]', label: 'Cơ bản' },
  medium: { bg: 'bg-[#fff6e6]', text: 'text-[#b87c24]', border: 'border-[#e5a13c]', label: 'Trung bình' },
  hard:   { bg: 'bg-[#ffece4]', text: 'text-[#cf4f23]', border: 'border-[#ea7349]', label: 'Nâng cao' },
};

export function ExamCard({
  exam,
  is_pro,
  bestScore,
  draft = null,
  attemptsCount = 0,
  onStart,
  onCustomTime,
  onOpenHistory,
}) {
  const { isPro } = useAuth();
  const { openModal } = useModal();

  const isExamPro = is_pro !== undefined ? Boolean(is_pro) : Boolean(exam?.is_pro);
  const isLocked = isExamPro && !isPro;

  const level = LEVEL_COLORS[exam?.difficulty] || LEVEL_COLORS.medium;
  const hasScore = bestScore && typeof bestScore.score === 'number';
  const hasHistory = Boolean(hasScore || attemptsCount > 0);
  const hasDraft = Boolean(
    draft &&
      !draft.submitted &&
      (draft.answeredCount > 0 ||
        Object.keys(draft.flags || {}).length > 0 ||
        draft.currentQIndex > 0 ||
        (draft.initialSeconds > 0 && draft.secondsLeft < draft.initialSeconds))
  );
  const draftTotalQ = exam?.total_questions || 40;
  const draftPct = hasDraft ? Math.min(100, Math.round((draft.answeredCount / draftTotalQ) * 100)) : 0;
  const draftMinsLeft =
    hasDraft && draft.secondsLeft > 0 ? Math.ceil(draft.secondsLeft / 60) : null;
  const scoreColor = hasScore
    ? (bestScore.score >= 8 ? 'text-[#4f7d4b]' : bestScore.score >= 5 ? 'text-[#b87c24]' : 'text-[#cf4f23]')
    : '';

  const handleOpenPricing = () => {
    openModal('pricingModal', { defaultPlanId: 'pro_6m' });
  };

  const handleCardClick = (e) => {
    if (isLocked) {
      e.stopPropagation();
      handleOpenPricing();
    }
  };

  return (
    <div
      onClick={handleCardClick}
      className={`bg-white rounded-2xl border border-[#E3D7C5] shadow-xs hover:shadow-md hover:border-[#C9BBA5] hover:-translate-y-0.5 transition-all p-5 sm:p-6 flex flex-col justify-between group relative overflow-hidden select-none ${
        isLocked ? 'cursor-pointer ring-1 ring-amber-500/20' : ''
      }`}
    >
      {/* Top Header Tags */}
      <div>
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {exam.year && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F6F1E7] text-[#4A3E39] border border-[#E3D7C5] whitespace-nowrap">
                Năm {exam.year}
              </span>
            )}
            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${level.bg} ${level.text} ${level.border}`}>
              {level.label}
            </span>

            {/* PRO Badge / Lock Badge */}
            {isExamPro && !isPro && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-[#D8B27A] bg-[#FFF4E0] text-[#8C5311] whitespace-nowrap">
                <Lock className="w-3 h-3 text-[#8C5311] shrink-0" />
                <span>Gói PRO</span>
              </span>
            )}

            {isExamPro && isPro && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-[#E5C98B] bg-[#FFF5E6] text-[#B87C24] whitespace-nowrap">
                <Crown className="w-3 h-3 text-[#B87C24] shrink-0" />
                <span>PRO</span>
              </span>
            )}
          </div>

          {hasScore && (
            <div className={`shrink-0 text-right ${scoreColor} bg-[#FAF5EB] px-2.5 py-1 rounded-xl border border-[#E3D7C5]`}>
              <div className="text-base font-black tabular-nums leading-none">{bestScore.score.toFixed(2)}</div>
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-80 mt-0.5">Điểm cao nhất</div>
            </div>
          )}
        </div>

        {/* Exam Title */}
        <h3 className="font-heading font-bold text-base sm:text-[17px] text-[#231F1D] group-hover:text-[#4D6B53] transition-colors leading-snug line-clamp-2 mt-1">
          {exam.title}
        </h3>

        {/* Specs row */}
        <div className="flex items-center gap-2.5 flex-wrap mt-3.5 pt-3 border-t border-[#EFE8D6] text-xs font-semibold text-[#6B5A4E]">
          <span className="inline-flex items-center gap-1">
            <FileQuestion className="w-3.5 h-3.5 text-[#6B5A4E] shrink-0" />
            <span>{exam.total_questions || 40} câu</span>
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#6B5A4E] shrink-0" />
            <span>{exam.duration_minutes || exam.time_limit || 50} phút</span>
          </span>
          {hasScore && (
            <>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#4f7d4b]">
                <Check className="w-3.5 h-3.5 text-[#4f7d4b] shrink-0" />
                <span>{bestScore.correct}/{exam.total_questions || 40} đúng</span>
              </span>
            </>
          )}
        </div>

        {/* Saved In-Progress Draft Indicator */}
        {hasDraft && !isLocked && (
          <div className="mt-3 p-2.5 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#7C5318] tabular-nums">
              <span>Đã lưu tiến độ: {draft.answeredCount}/{draftTotalQ} câu</span>
              {draftMinsLeft !== null && <span>Còn ~{draftMinsLeft} phút</span>}
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E8DEC9] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#4D6B53] transition-all duration-300"
                style={{ width: `${Math.max(5, draftPct)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 pt-4 mt-2">
        {isLocked ? (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenPricing();
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#D96C4D] hover:bg-[#C85A3F] text-white text-xs sm:text-sm font-bold tracking-wide transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>Mở Khóa PRO</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenPricing();
              }}
              className="w-10 h-10 rounded-xl bg-[#FAF5EB] hover:bg-[#F3E7D5] text-[#382E2B] border border-[#E3D7C5] transition-all flex items-center justify-center cursor-pointer shrink-0 opacity-80"
              title="Đề thi yêu cầu gói PRO"
            >
              <Lock className="w-4 h-4 text-[#382E2B] shrink-0" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStart(exam.id, exam.duration_minutes || exam.time_limit || 50);
              }}
              className={`flex-1 min-w-0 py-2.5 px-3 rounded-xl text-white text-xs sm:text-sm font-bold tracking-wide transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap ${
                hasDraft
                  ? 'bg-[#D95D39] hover:bg-[#C64D2B]'
                  : 'bg-[#4D6B53] hover:bg-[#3F5944]'
              }`}
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
              <span>{hasDraft ? 'Làm tiếp' : hasHistory ? 'Làm lại' : 'Làm bài'}</span>
            </button>
            {hasHistory && typeof onOpenHistory === 'function' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenHistory(exam);
                }}
                title="Xem lịch sử làm bài"
                className="py-2.5 px-3 rounded-xl bg-[#FAF5EB] hover:bg-[#EFE8D6] text-[#382E2B] text-xs font-bold border border-[#E3D7C5] transition-all flex items-center justify-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <History className="w-4 h-4 shrink-0 text-[#6B5A4E]" />
                <span>Lịch sử{attemptsCount > 1 ? ` (${attemptsCount})` : ''}</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCustomTime(exam.id, exam.title);
              }}
              aria-label="Tùy chỉnh thời gian làm bài"
              className="w-10 h-10 rounded-xl bg-[#FAF5EB] hover:bg-[#EFE8D6] text-[#4A3E39] border border-[#E3D7C5] transition-all flex items-center justify-center cursor-pointer shrink-0"
              title="Tùy chỉnh thời gian làm bài"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2" />
              </svg>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default ExamCard;
