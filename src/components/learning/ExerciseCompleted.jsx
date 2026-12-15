// src/components/learning/ExerciseCompleted.jsx
// Upgraded Rich Session Completion Screen — Warm Crayon Handcrafted Aesthetic
// Features: Accuracy %, Time Elapsed, XP Earned, Word Mastery Breakdown,
// Action Buttons ("Học lại từ sai", "Luyện tập tiếp", "Quay lại bài học", "Về Trang chủ"),
// and Celebration Confetti Particles.

import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, RotateCcw, ArrowLeft, Home, Zap, Clock, Target, CheckCircle2, AlertCircle, Sparkles, Share2 } from 'lucide-react';
import { calculateVocabSessionXp, getRankTierInfo } from '../../utils/xpConfig.js';
import RankCrestBadge from '../common/RankCrestBadge.jsx';
import { triggerHaptic } from '../ui/crayon/index.jsx';
import { StudyIdentityCardSheet } from '../common/StudyIdentityCardSheet.jsx';

function useCountUp(target, durationMs = 560) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (typeof window === 'undefined' || !Number.isFinite(target) || target <= 0) {
      setValue(target);
      return undefined;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      setValue(target);
      return undefined;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    setValue(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);
  return value;
}

function ratingLabel(w) {
  if (w.skipped) return { text: 'Bỏ qua', cls: 'bg-[#F5EFE3] text-[#6E6259] border border-[#E3D7C5]' };
  if (w.rating === 'again') return { text: 'Quên', cls: 'bg-[#FBECE7] text-[#D95D39] border border-[#D95D39]/35' };
  if (w.isNew)   return { text: 'Từ mới',  cls: 'bg-[#EAF4FB] text-[#2A7BA0] border border-[#2A7BA0]/35' };
  if (w.rating === 'easy') return { text: 'Đã nhớ kỹ', cls: 'bg-[#E8F1E8] text-[#4D6B53] border border-[#4D6B53]/35' };
  if (w.rating === 'good') return { text: 'Tốt', cls: 'bg-[#EAF4FB] text-[#2A7BA0] border border-[#2A7BA0]/35' };
  return { text: 'Cần ôn thêm', cls: 'bg-[#FFF7E8] text-[#B45309] border border-[#D98A1C]/40' };
}

// Lightweight Celebration Confetti Particles — 100% Cozy Crayon Palette
function ConfettiOverlay() {
  const particles = useMemo(() => {
    const colors = ['#D95D39', '#4D6B53', '#D98A1C', '#2A7BA0', '#E3D7C5', '#C87D55'];
    return Array.from({ length: 24 }, (_, i) => ({
      id: i,
      color: colors[i % colors.length],
      left: `${(i * 4.1 + 3) % 95}%`,
      delay: `${(i * 0.08).toFixed(2)}s`,
      duration: `${1.8 + (i % 4) * 0.3}s`,
      size: `${6 + (i % 4) * 2}px`,
      shape: i % 3 === 0 ? 'rounded-full' : i % 3 === 1 ? 'rounded-xs rotate-45' : 'rounded-sm rotate-12',
    }));
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
      {particles.map((p) => (
        <span
          key={p.id}
          className={`absolute top-0 inline-block animate-confetti-drop ${p.shape}`}
          style={{
            backgroundColor: p.color,
            left: p.left,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
            animationDuration: p.duration,
            opacity: 0.9,
          }}
        />
      ))}
    </div>
  );
}

export default function ExerciseCompleted({
  completedWords = [],
  allWords = [],
  sessionStartTime = null,
  xpResult = null,
  onGoHome,
  onReviewFailedWords,
  onPracticeAgain,
  onBackToLesson,
}) {
  const [durationSeconds] = useState(() => {
    if (sessionStartTime) {
      return Math.max(1, Math.round((Date.now() - sessionStartTime) / 1000));
    }
    return Math.max(15, completedWords.length * 12);
  });

  const [shareOpen, setShareOpen] = useState(false);
  const [barReady, setBarReady] = useState(false);

  useEffect(() => {
    // Play completion fanfare sound + Peak haptic beat
    if (typeof window !== 'undefined') {
      window.HiSound?.playComplete?.();
    }
    triggerHaptic([14, 40, 18]);
    const t = setTimeout(() => setBarReady(true), 220);
    return () => clearTimeout(t);
  }, []);

  const totalCompleted = completedWords.length;

  // Words that were marked again/hard or failed during session
  const failedWords = useMemo(() => {
    return completedWords
      .filter((w) => w.rating === 'again' || w.rating === 'hard' || (w.failCount && w.failCount > 0))
      .map((w) => w.word)
      .filter(Boolean);
  }, [completedWords]);

  // Accuracy calculation
  const firstAttemptCorrectCount = useMemo(() => {
    return completedWords.filter(
      (w) => w.rating === 'easy' || (w.rating === 'good' && (!w.attempts || w.attempts <= 1))
    ).length;
  }, [completedWords]);

  const accuracyPct = totalCompleted > 0 ? Math.round((firstAttemptCorrectCount / totalCompleted) * 100) : 100;

  // Unified XP calculation matching backend award_xp
  const xpEarned = useMemo(() => {
    if (xpResult && Number.isFinite(Number(xpResult.awarded)) && xpResult.awarded > 0) {
      return Number(xpResult.awarded);
    }
    return calculateVocabSessionXp(totalCompleted, accuracyPct);
  }, [xpResult, totalCompleted, accuracyPct]);

  const rankInfo = useMemo(() => {
    if (!xpResult || !Number.isFinite(Number(xpResult.totalXp))) return null;
    return getRankTierInfo(xpResult.totalXp);
  }, [xpResult]);

  // Mastery Breakdown counts
  const easyCount = useMemo(() => completedWords.filter((w) => w.rating === 'easy').length, [completedWords]);
  const goodCount = useMemo(() => completedWords.filter((w) => w.rating === 'good').length, [completedWords]);
  const hardCount = useMemo(
    () => completedWords.filter((w) => w.rating === 'hard' || w.rating === 'again').length,
    [completedWords]
  );
  const newCount = useMemo(() => completedWords.filter((w) => w.isNew).length, [completedWords]);

  const animatedAccuracy = useCountUp(accuracyPct, 540);
  const animatedXp = useCountUp(xpEarned, 620);

  const peakHeadline =
    accuracyPct >= 90
      ? 'Xuất sắc quá bạn ơi!'
      : accuracyPct >= 70
      ? 'Giữ nhịp rất tốt!'
      : 'Bạn đã hoàn thành phiên học!';

  const endingAffirmation =
    failedWords.length > 0
      ? `Bé Hổ đã đánh dấu ${failedWords.length} từ cần củng cố — ôn lại ngay lúc này sẽ nhớ lâu gấp đôi.`
      : 'Bạn đã giữ nhịp hôm nay. FSRS-6 đã lên lịch ôn thông minh để bạn không quên.';

  const formatDuration = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="w-full flex flex-col items-center gap-4 my-auto text-center px-3 sm:px-4 py-2 sm:py-6 font-comfortaa relative select-none">
      <ConfettiOverlay />

      {/* ── Main Completion Card (Single-column mobile, 2-column 1-viewport laptop on lg:) ── */}
      <div className="hi-peak-pop w-full max-w-xl lg:max-w-4xl bg-[#FFFDF9] border-2 sm:border-[3px] border-[#382E2B] rounded-3xl sm:rounded-[34px] p-4 sm:p-7 shadow-[0_4px_0px_#382E2B] sm:shadow-[5px_6px_0px_#382E2B] grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-7 items-center lg:items-start relative z-10">
        {/* Left Column (lg: 7 cols): Mascot + Metrics + Rank Bar + CTAs */}
        <div className="lg:col-span-7 flex flex-col items-center lg:items-stretch text-center lg:text-left">
          <div className="flex flex-col lg:flex-row items-center gap-3 lg:gap-4 mb-4">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center">
              <img
                src="/mascot/mascot_cozy.png"
                alt="Bé Hổ Churbito chúc mừng"
                className="w-full h-full object-contain mix-blend-multiply drop-shadow-sm select-none"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <Sparkles className="w-5 h-5 absolute -top-1 -right-1 text-[#D98A1C] shrink-0" />
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#FFF7E8] border border-[#D98A1C]/40 text-[#92400E] text-[11px] font-bold uppercase tracking-wider mb-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#D98A1C] inline shrink-0" />
                <span>Hoàn thành phiên ôn tập</span>
              </div>
              <h2 className="text-[22px] sm:text-[26px] font-bold text-[#382E2B] tracking-tight font-heading leading-snug">
                {peakHeadline}
              </h2>
              <p className="text-[#6E6259] text-[13px] font-quicksand font-semibold mt-1 leading-relaxed">
                Đã củng cố{' '}
                <strong className="text-[#D95D39] font-extrabold tabular-nums">{totalCompleted} từ vựng</strong>{' '}
                — {endingAffirmation}
              </p>
            </div>
          </div>

          {/* ── Key Metrics Grid (Values Dominant Over Labels, 60/30/10 Tokens) ── */}
          <div className="w-full grid grid-cols-3 gap-2 sm:gap-3 mb-4">
            <div className="bg-[#E8F1E8] border-[1.5px] border-[#E3D7C5] rounded-2xl p-3 flex flex-col items-center">
              <Target className="w-4 h-4 text-[#4D6B53] mb-1" />
              <span className="text-[22px] sm:text-2xl font-bold text-[#4D6B53] font-mono tabular-nums leading-tight">
                {animatedAccuracy}%
              </span>
              <span className="text-[11px] font-semibold text-[#6E6259] mt-0.5">Chính xác</span>
            </div>

            <div className="bg-[#EAF4FB] border-[1.5px] border-[#E3D7C5] rounded-2xl p-3 flex flex-col items-center">
              <Clock className="w-4 h-4 text-[#2A7BA0] mb-1" />
              <span className="text-[22px] sm:text-2xl font-bold text-[#2A7BA0] font-mono tabular-nums leading-tight">
                {formatDuration(durationSeconds)}
              </span>
              <span className="text-[11px] font-semibold text-[#6E6259] mt-0.5">Thời gian</span>
            </div>

            <div className="bg-[#FFF7E8] border-[1.5px] border-[#E3D7C5] rounded-2xl p-3 flex flex-col items-center">
              <Zap className="w-4 h-4 text-[#D98A1C] mb-1" />
              <span className="text-[22px] sm:text-2xl font-bold text-[#D98A1C] font-mono tabular-nums leading-tight">
                +{animatedXp}
              </span>
              <span className="text-[11px] font-semibold text-[#6E6259] mt-0.5">Điểm XP</span>
            </div>
          </div>

          {/* ── Live Rank Tier Progress Bar (Animated Beat 2) ── */}
          {rankInfo && (
            <div className="w-full mb-4 px-3.5 py-2.5 rounded-2xl bg-[#FAF5EB] border-[1.5px] border-[#E3D7C5] text-left space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#382E2B]">
                  <RankCrestBadge tierId={rankInfo.current.id} size={22} />
                  <span>Hạng {rankInfo.current.name}</span>
                  {xpResult?.leveledUp && (
                    <span className="px-2 py-0.5 rounded-full bg-[#D95D39] text-white text-[10px] font-bold">
                      THĂNG HẠNG!
                    </span>
                  )}
                </span>
                <span className="font-mono text-[#D98A1C] tabular-nums">
                  {rankInfo.totalXp.toLocaleString('vi-VN')} EXP
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#EBDDCB] rounded-full p-0.5 border border-[#382E2B]/40 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-700 ease-out"
                  style={{ width: barReady ? `${rankInfo.progressPct}%` : '0%', backgroundColor: rankInfo.current.barColor }}
                />
              </div>
              <div className="text-[11px] font-semibold text-[#6E6259] flex items-center justify-between">
                {rankInfo.next ? (
                  <>
                    <span>Còn +{rankInfo.xpToNextTier.toLocaleString('vi-VN')} EXP lên {rankInfo.next.emoji} {rankInfo.next.name}</span>
                    <span className="font-bold tabular-nums">{rankInfo.progressPct}%</span>
                  </>
                ) : (
                  <span>Bạn đã chạm đỉnh Huyền Thoại!</span>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons — Desktop visible inside left col; Mobile rendered below word list */}
          <div className="hidden lg:flex w-full flex-col gap-2.5">
            {failedWords.length > 0 && onReviewFailedWords && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onReviewFailedWords(failedWords);
                }}
                className="w-full min-h-[46px] py-2.5 px-5 bg-[#D95D39] hover:brightness-105 active:translate-y-0.5 text-white font-bold text-sm rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Học lại các từ cần ôn ({failedWords.length})</span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-2">
              {onPracticeAgain && (
                <button
                  type="button"
                  onClick={() => onPracticeAgain()}
                  className="min-h-[44px] py-2 px-3 bg-[#EAF4FB] hover:bg-[#DCECF7] text-[#2A7BA0] font-bold text-xs rounded-xl border border-[#2A7BA0]/35 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Luyện lại</span>
                </button>
              )}
              {onBackToLesson && (
                <button
                  type="button"
                  onClick={() => onBackToLesson()}
                  className="min-h-[44px] py-2 px-3 bg-[#FAF5EB] hover:bg-[#F2ECE0] text-[#382E2B] font-bold text-xs rounded-xl border border-[#E3D7C5] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Về bài học</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="min-h-[44px] py-2 px-3 bg-[#FFF7E8] hover:bg-[#FDECC8] text-[#92400E] font-bold text-xs rounded-xl border border-[#D98A1C]/35 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>Thẻ học tập</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onGoHome?.()}
              className="w-full min-h-[46px] py-2.5 px-5 bg-[#4D6B53] hover:brightness-105 active:translate-y-0.5 text-white font-bold text-sm rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Về Trang chủ</span>
            </button>
          </div>
        </div>

        {/* Right Column (lg: 5 cols): Mastery Pills + Scrollable Word SRS List */}
        <div className="lg:col-span-5 flex flex-col w-full">
          {/* ── Mastery Breakdown Pills (Cozy Crayon 60/30/10) ── */}
          <div className="w-full flex items-center justify-center lg:justify-start gap-1.5 flex-wrap mb-3 text-xs font-bold">
            {easyCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#E8F1E8] text-[#4D6B53] rounded-full border border-[#4D6B53]/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{easyCount} Đã nhớ kỹ</span>
              </span>
            )}
            {goodCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EAF4FB] text-[#2A7BA0] rounded-full border border-[#2A7BA0]/30">
                <span>{goodCount} Tốt</span>
              </span>
            )}
            {hardCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FFF7E8] text-[#B45309] rounded-full border border-[#D98A1C]/35">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{hardCount} Cần ôn thêm</span>
              </span>
            )}
            {newCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F5EFE3] text-[#382E2B] rounded-full border border-[#E3D7C5]">
                <span>{newCount} Từ mới</span>
              </span>
            )}
          </div>

          {/* ── Word summary list ── */}
          <div className="w-full bg-[#FAF5EB] border border-[#E3D7C5] rounded-2xl p-3 sm:p-4 text-left mb-4 lg:mb-0 max-h-44 lg:max-h-[380px] overflow-y-auto select-text">
            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-dashed border-[#E3D7C5] text-[11px] font-bold uppercase text-[#6E6259]">
              <span>Từ vựng ({totalCompleted})</span>
              <span>Kết quả SRS</span>
            </div>

            <div className="flex flex-col gap-1.5">
              {completedWords.map((w, i) => {
                const { text, cls } = ratingLabel(w);
                const wordText = w.word?.word || w.word?.frontWord || w.word?.answer || '—';
                const phonetic = w.word?.phonetic ? `/${w.word.phonetic}/` : '';
                return (
                  <div
                    key={i}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-[#FFFDF9] border border-[#E3D7C5]/80"
                  >
                    <div className="flex items-baseline gap-2 min-w-0 pr-2">
                      <span className="font-bold text-[#382E2B] text-sm truncate">{wordText}</span>
                      {phonetic && <span className="text-[11px] font-mono text-[#6E6259] hidden xs:inline">{phonetic}</span>}
                    </div>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold shrink-0 ${cls}`}>{text}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile/Tablet Action Buttons — Thumb Zone Crayon Hierarchy */}
          <div className="lg:hidden w-full flex flex-col gap-2.5">
            {failedWords.length > 0 && onReviewFailedWords && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onReviewFailedWords(failedWords);
                }}
                className="w-full min-h-[48px] py-3 px-5 bg-[#D95D39] hover:brightness-105 active:translate-y-0.5 text-white font-bold text-sm sm:text-base rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Học lại các từ cần ôn ({failedWords.length})</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              {onPracticeAgain && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onPracticeAgain();
                  }}
                  className="w-full min-h-[46px] py-2.5 px-3 bg-[#EAF4FB] hover:bg-[#DCECF7] active:translate-y-0.5 text-[#2A7BA0] font-bold text-xs sm:text-sm rounded-2xl border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Luyện tập lại</span>
                </button>
              )}

              {onBackToLesson ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onBackToLesson();
                  }}
                  className="w-full min-h-[46px] py-2.5 px-3 bg-[#FAF5EB] hover:bg-[#F2ECE0] active:translate-y-0.5 text-[#382E2B] font-bold text-xs sm:text-sm rounded-2xl border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Về bài học</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setShareOpen(true);
                  }}
                  className="w-full min-h-[46px] py-2.5 px-3 bg-[#FFF7E8] hover:bg-[#FDECC8] active:translate-y-0.5 text-[#92400E] font-bold text-xs sm:text-sm rounded-2xl border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Thẻ học tập</span>
                </button>
              )}
            </div>

            {onBackToLesson && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setShareOpen(true);
                }}
                className="w-full min-h-[44px] py-2 px-4 bg-[#FAF5EB] hover:bg-[#F5EFE3] text-[#382E2B] font-bold text-xs sm:text-sm rounded-2xl border border-[#E3D7C5] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4 text-[#D95D39] shrink-0" />
                <span>Chia sẻ thẻ học tập của tôi</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onGoHome?.();
              }}
              className="w-full min-h-[48px] py-3 px-5 bg-[#4D6B53] hover:brightness-105 active:translate-y-0.5 text-white font-bold text-sm sm:text-base rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Về Trang chủ</span>
            </button>
          </div>
        </div>
      </div>

      <StudyIdentityCardSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        masteredCount={totalCompleted}
        rankInfo={rankInfo}
        accuracyPct={accuracyPct}
        xpEarned={xpEarned}
      />
    </div>
  );
}
