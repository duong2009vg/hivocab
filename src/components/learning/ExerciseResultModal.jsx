// src/components/learning/ExerciseResultModal.jsx
// Modern Bottom Sheet Result Notification matching 100% the reference design
// Green for correct, Red for wrong, with audio button, phonetic, meaning, example, notes & auto-countdown timer.

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Volume2, BookOpen } from 'lucide-react';

export default function ExerciseResultModal({
  isOpen,
  isCorrect,
  word = '',
  phonetic = '',
  pos = '',
  meaning = '',
  exampleSentence = '',
  notes = '',
  userAnswer = '',
  onContinue,
  onReport,
}) {
  const [countdown, setCountdown] = useState(4);
  const [isPaused, setIsPaused] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const timerRef = useRef(null);

  // Play word pronunciation audio
  const handlePlayAudio = useCallback(
    (e) => {
      if (e) e.stopPropagation();
      const targetWord = word || '';
      if (!targetWord) return;
      if (typeof window !== 'undefined' && window.HiAudio?.playWord) {
        window.HiAudio.playWord(targetWord, 0.9);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          if (window.speechSynthesis.paused) window.speechSynthesis.resume();
          if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
          setTimeout(() => {
            const u = new SpeechSynthesisUtterance(targetWord);
            u.lang = 'en-US';
            u.rate = 0.9;
            window._activeUtterance = u;
            u.onend = () => {
              if (window._activeUtterance === u) window._activeUtterance = null;
            };
            u.onerror = () => {
              if (window._activeUtterance === u) window._activeUtterance = null;
            };
            window.speechSynthesis.speak(u);
          }, 30);
        } catch (_) {}
      }
    },
    [word]
  );

  // Play example sentence audio
  const handlePlayExample = useCallback(
    (e) => {
      if (e) e.stopPropagation();
      const text = exampleSentence || word || '';
      if (!text) return;
      if (typeof window !== 'undefined' && window.HiAudio?.playWord) {
        window.HiAudio.playWord(text, 0.9);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          if (window.speechSynthesis.paused) window.speechSynthesis.resume();
          if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
          setTimeout(() => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'en-US';
            u.rate = 0.9;
            window._activeUtterance = u;
            u.onend = () => {
              if (window._activeUtterance === u) window._activeUtterance = null;
            };
            u.onerror = () => {
              if (window._activeUtterance === u) window._activeUtterance = null;
            };
            window.speechSynthesis.speak(u);
          }, 30);
        } catch (_) {}
      }
    },
    [exampleSentence, word]
  );

  // Reset countdown and state when opened, sequencing audio after chime (850ms)
  useEffect(() => {
    if (isOpen) {
      setCountdown(4);
      setIsPaused(false);
      setIsCollapsed(false);
      // Auto-play pronunciation sequenced after sound effects (~800ms) to prevent collision
      const audioTimer = setTimeout(() => {
        handlePlayAudio();
      }, 850);
      return () => clearTimeout(audioTimer);
    }
  }, [isOpen, word, handlePlayAudio]);

  // Decoupled countdown timer logic: ONLY auto-advance when isCorrect is TRUE
  // When incorrect, timer is inactive so learner can carefully review mistake and pronunciation
  useEffect(() => {
    if (!isOpen || !isCorrect || isPaused) {
      return;
    }

    if (countdown <= 0) {
      onContinue?.();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [isOpen, isCorrect, isPaused, countdown, onContinue]);

  // Keyboard shortcut: Space / Enter advances to next question immediately
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        onContinue?.();
      }
      // P = pause / resume countdown
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onContinue]);

  if (!isOpen) return null;

  const cleanPos = pos ? String(pos).replace(/[()]/g, '').trim() : '';
  const cleanPhonetic = phonetic ? String(phonetic).trim().replace(/^\/+|\/+$/g, '') : '';

  return (
    <>
      {/* Light backdrop overlay */}
      <div
        className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1.5px] transition-opacity duration-300 animate-fade-in"
        onClick={() => setIsCollapsed((c) => !c)}
      />

      {/* ── Bottom Sheet Notification Wrapper (overflow-visible so collapse/expand button is NEVER clipped) ── */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 w-full max-w-3xl mx-auto px-0 sm:px-2 transition-transform duration-300 ease-out font-nunito ${
          isCollapsed ? 'translate-y-[calc(100%-78px)]' : 'translate-y-0'
        }`}
        role="dialog"
        aria-modal="true"
      >
        {/* Collapse / Expand Toggle Button Floating Cleanly Above Sheet */}
        <button
          type="button"
          onClick={() => setIsCollapsed((c) => !c)}
          className={`absolute -top-5 right-5 sm:right-8 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full border-[3px] border-white shadow-[0_3px_10px_rgba(0,0,0,0.28)] flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 text-white ${
            isCorrect ? 'bg-[#15803D] hover:bg-[#166534]' : 'bg-[#DC2626] hover:bg-[#991B1B]'
          }`}
          aria-label={isCollapsed ? 'Mở rộng bảng kết quả' : 'Thu gọn xem lại câu hỏi'}
          title={isCollapsed ? 'Mở rộng chi tiết' : 'Thu nhỏ xem lại câu hỏi'}
        >
          <svg
            className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-300 ${
              isCollapsed ? 'rotate-180' : 'rotate-0'
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            viewBox="0 0 24 24"
          >
            <path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* Inner Scrollable Sheet Container */}
        <div
          className={`w-full max-h-[80dvh] overflow-y-auto rounded-t-[28px] sm:rounded-t-[36px] shadow-[0_-8px_30px_rgba(0,0,0,0.26)] ${
            isCorrect
              ? 'bg-[#1DB954] text-white border-t-2 border-emerald-300'
              : 'bg-[#EF4444] text-white border-t-2 border-red-300'
          }`}
        >
          <div className="px-5 sm:px-9 pt-5 sm:pt-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-7 flex flex-col gap-2.5 sm:gap-3 select-text">
            {/* Row 1: Audio Speaker + Word + POS + Result Badge */}
            <div className="flex items-start justify-between gap-3 pr-10">
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handlePlayAudio}
                  className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-2xl bg-white text-[#EA580C] hover:bg-orange-50 active:scale-95 shadow-md flex items-center justify-center shrink-0 transition-transform cursor-pointer"
                  title="Phát âm từ này"
                >
                  <svg
                    className="w-6 h-6 text-[#EA580C]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                <div className="flex flex-col min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-white font-black text-2xl sm:text-3xl tracking-tight leading-tight">
                      {word}
                    </span>
                    {cleanPos && (
                      <span className="text-white/90 text-xs sm:text-sm font-bold">
                        ({cleanPos})
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-white/20 text-white border border-white/30">
                      {isCorrect ? 'Chính xác' : 'Chưa đúng'}
                    </span>
                  </div>

                  {cleanPhonetic && (
                    <div className="text-white/95 text-sm sm:text-base font-mono font-bold tracking-wider mt-0.5">
                      /{cleanPhonetic}/
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Compact Detail Card (Meaning, User Wrong Answer, Example, Notes) */}
            {(meaning || (!isCorrect && userAnswer) || exampleSentence || notes) && (
              <div className="rounded-2xl bg-black/10 border border-white/15 px-3.5 sm:px-4 py-2.5 sm:py-3 space-y-2 text-sm sm:text-base">
                {meaning && (
                  <div className="text-white leading-snug">
                    <strong className="font-black text-white">Nghĩa: </strong>
                    <span className="font-bold text-white/95">{meaning}</span>
                  </div>
                )}

                {!isCorrect && userAnswer && (
                  <div className="text-white/95 text-xs sm:text-sm font-semibold">
                    <span>Bạn đã nhập: </span>
                    <span className="line-through bg-black/25 px-2 py-0.5 rounded-md font-bold text-white">
                      "{userAnswer}"
                    </span>
                  </div>
                )}

                {exampleSentence && (
                  <div className="text-white/95 text-xs sm:text-sm leading-relaxed flex items-start gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={handlePlayExample}
                      className="hover:scale-110 active:scale-95 transition-transform shrink-0 mt-0.5 cursor-pointer text-white"
                      title="Nghe câu ví dụ"
                    >
                      <Volume2 className="w-4 h-4 text-white" />
                    </button>
                    <div className="min-w-0">
                      <strong className="font-extrabold text-white">Ví dụ: </strong>
                      <span className="italic font-serif text-white/95">"{exampleSentence}"</span>
                    </div>
                  </div>
                )}

                {notes && (
                  <div className="text-white/90 text-xs sm:text-sm flex items-start gap-2 font-medium pt-0.5">
                    <BookOpen className="w-4 h-4 text-white/90 shrink-0 mt-0.5" />
                    <span className="leading-snug">
                      <strong className="font-bold text-white">Ghi chú:</strong> {notes}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Row 3: Action Controls */}
            <div className="flex items-center gap-2.5 sm:gap-3 pt-1">
              {isCorrect ? (
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl border-2 border-white/60 flex items-center justify-center text-white hover:bg-white/20 active:scale-95 transition cursor-pointer shrink-0 ${
                    isPaused ? 'bg-white/30 ring-2 ring-white' : 'bg-white/10'
                  }`}
                  title={isPaused ? 'Tiếp tục tự động đếm ngược' : 'Tạm dừng đếm ngược'}
                >
                  {isPaused ? (
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePlayAudio}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl border-2 border-white/60 bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                  title="Nghe lại phát âm"
                >
                  <Volume2 className="w-5 h-5 text-white" />
                </button>
              )}

              <button
                type="button"
                onClick={onReport || (() => setIsCollapsed((c) => !c))}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl border-2 border-white/60 bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                title={onReport ? 'Báo lỗi câu hỏi này' : 'Đóng xem lại'}
              >
                {isCorrect ? (
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                onClick={onContinue}
                className={`flex-1 py-2.5 sm:py-3 px-5 rounded-2xl bg-white shadow-lg active:translate-y-0.5 active:shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer font-black text-base sm:text-lg ${
                  isCorrect
                    ? 'text-[#16A34A] hover:bg-emerald-50'
                    : 'text-[#EF4444] hover:bg-red-50'
                }`}
              >
                <span>{isCorrect ? (isPaused ? 'Tiếp tục' : `Tiếp tục (${countdown}s)`) : 'Tiếp tục'}</span>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                  <path d="M13 7l5 5m0 0l-5 5m5-5H6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
