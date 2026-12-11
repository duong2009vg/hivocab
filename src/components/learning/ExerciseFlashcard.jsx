// src/components/learning/ExerciseFlashcard.jsx
// 100% Cozy Crayon Handcrafted Flashcard - Centered & Responsive
import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, PenTool, Star, RotateCcw, ThumbsUp } from 'lucide-react';

export default function ExerciseFlashcard({ item, onRate, sessionInfo }) {
  const [flipped, setFlipped] = useState(false);
  const [isRatingPending, setIsRatingPending] = useState(false);
  const d = item?.exerciseData || {};

  const currentNum = sessionInfo?.currentNum ?? 1;
  const totalNum = sessionInfo?.totalNum ?? 10;

  // Reset flip state and rating pending when new card appears
  useEffect(() => {
    setFlipped(false);
    setIsRatingPending(false);
  }, [item]);

  const flip = useCallback(() => {
    setFlipped((f) => !f);
  }, []);

  const handleRate = useCallback(
    (rating) => {
      if (isRatingPending) return;
      setIsRatingPending(true);
      onRate?.(rating);
    },
    [isRatingPending, onRate]
  );

  // Keyboard: Space/Enter/ArrowUp/ArrowDown = flip; 1 = Again (Quên); 2 = Hard (Khó); 3 = Good (Tốt); 4 = Easy (Dễ)
  useEffect(() => {
    function handleKey(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.repeat) return;

      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        flip();
        return;
      }

      if (flipped && !isRatingPending) {
        if (e.key === '1') {
          e.preventDefault();
          handleRate('again');
        } else if (e.key === '2' || e.key === 'ArrowLeft') {
          e.preventDefault();
          handleRate('hard');
        } else if (e.key === '3') {
          e.preventDefault();
          handleRate('good');
        } else if (e.key === '4' || e.key === 'ArrowRight') {
          e.preventDefault();
          handleRate('easy');
        }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [flipped, isRatingPending, flip, handleRate]);

  const playAudio = useCallback(
    (e) => {
      if (e) e.stopPropagation();
      const word = d.englishWord || (d.mode === 'en_vi' ? d.frontWord : d.backWord);
      if (!word) return;
      if (typeof window !== 'undefined' && window.HiAudio?.playWord) {
        window.HiAudio.playWord(word, 0.9);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          if (window.speechSynthesis.paused) window.speechSynthesis.resume();
          if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
          setTimeout(() => {
            const u = new SpeechSynthesisUtterance(word);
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
    [d.englishWord, d.mode, d.frontWord, d.backWord]
  );

  const meaningText = String(d.meaning || d.backWord || '');
  const isLongMeaning = meaningText.length > 48;
  const frontText = String(d.frontWord || '');
  const isLongFront = frontText.length > 48;

  return (
    <div className="w-full flex flex-col items-center justify-center select-none font-comfortaa my-auto px-1 sm:px-2">
      {/* ── Single Center Flashcard (Full Mobile Fit, Zero Inner Scroll Trap) ── */}
      <section className="flex flex-col items-center w-full max-w-xl sm:max-w-2xl shrink-0">
        {/* 3D Perspective Flip Container */}
        <div
          onClick={flip}
          tabIndex={0}
          role="button"
          aria-label={`Thẻ ghi nhớ - ${flipped ? 'Mặt sau (Đáp án)' : 'Mặt trước (Câu hỏi)'} - Chạm hoặc bấm Space để lật`}
          className="w-full card-flip-container cursor-pointer focus:outline-none select-none transition-transform hover:-translate-y-0.5 duration-200"
          style={{
            perspective: '1200px',
            WebkitPerspective: '1200px',
          }}
        >
          {/* Flipping 3D Grid Wrapper — Both faces occupy cell (1,1) so height expands naturally to fit all content + buttons */}
          <div
            className={`w-full relative preserve-3d grid grid-cols-1 ${
              flipped ? 'flipped-3d' : ''
            }`}
            style={{
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              transition: 'transform 0.5s cubic-bezier(0.4, 0.2, 0.2, 1)',
            }}
          >
            {/* ── FRONT FACE ── */}
            <div
              className={`col-start-1 row-start-1 w-full min-h-[calc(100dvh-116px)] sm:min-h-[430px] overflow-y-auto bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-7 md:p-8 flex flex-col justify-between items-center text-center backface-hidden ${
                flipped ? 'pointer-events-none select-none' : 'pointer-events-auto'
              }`}
              style={{
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: 'rotateY(0deg) translate3d(0, 0, 1px)',
                WebkitTransform: 'rotateY(0deg) translate3d(0, 0, 1px)',
                willChange: 'transform',
              }}
            >
              {/* Center Mascot / Word Art Illustration (Balanced for Mobile Full Fit) */}
              {d.imageUrl ? (
                <div className="my-1 sm:my-2.5 relative flex items-center justify-center w-32 h-32 sm:w-48 sm:h-48 md:w-52 md:h-52 max-w-full shrink-0">
                  <div className="absolute inset-0 bg-[#FFF5EB] rounded-3xl border-2 border-dashed border-[#E76F51]/40 shadow-xs"></div>
                  <img
                    alt={d.frontWord}
                    className="relative z-10 w-28 h-28 sm:w-44 sm:h-44 md:w-48 md:h-48 object-contain rounded-2xl select-none transition-transform hover:scale-105 duration-200"
                    src={d.imageUrl}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <Sparkles className="w-4 h-4 absolute -top-1.5 -right-1.5 text-[#feab79] animate-bounce shrink-0" />
                </div>
              ) : (
                <div className="my-1 sm:my-2.5 relative flex items-center justify-center w-24 h-24 sm:w-32 sm:h-32 shrink-0">
                  <div className="absolute inset-0 bg-[#FFF5EB] rounded-full border-2 border-dashed border-[#E76F51]/30"></div>
                  <img
                    alt="Bé hổ học tập"
                    className="relative z-10 w-20 h-20 sm:w-28 sm:h-28 object-contain mix-blend-multiply select-none"
                    src="/mascot/mascot_cozy.png"
                  />
                  <Sparkles className="w-3.5 h-3.5 absolute -top-1 -right-1 text-[#feab79] animate-bounce shrink-0" />
                </div>
              )}

              {/* Word Prompt Content */}
              <div className="space-y-2 sm:space-y-2.5 max-w-xl my-auto px-1 sm:px-2">
                {d.mode === 'en_vi' ? (
                  <>
                    <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
                      <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#2D2825] tracking-tight leading-snug break-words">
                        {d.frontWord}
                      </h2>
                      <button
                        type="button"
                        onClick={playAudio}
                        className="w-11 h-11 sm:w-12 sm:h-12 min-w-[44px] min-h-[44px] rounded-full bg-[#EBF2F7] hover:bg-[#D8E6F0] active:scale-95 border-2 border-[#2D2825] shadow-[1.5px_1.5px_0px_#2D2825] flex items-center justify-center transition-all cursor-pointer shrink-0"
                        title="Nghe phát âm chuẩn"
                        aria-label="Nghe phát âm chuẩn"
                      >
                        <svg className="w-5 h-5 sm:w-6 sm:h-6 text-[#264653]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                          <path d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                    {(d.phonetic || d.pos) && (
                      <div className="flex items-center justify-center gap-2 sm:gap-2.5 text-sm sm:text-base flex-wrap">
                        {d.phonetic && (
                          <span className="font-mono text-stone-600 font-semibold tracking-wider">
                            /{d.phonetic}/
                          </span>
                        )}
                        {d.pos && (
                          <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-300 font-bold text-xs sm:text-sm">
                            {d.pos}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <h2
                    className={`font-black text-[#2D2825] tracking-normal leading-snug break-words ${
                      isLongFront ? 'text-xl sm:text-3xl' : 'text-2xl sm:text-3xl lg:text-4xl'
                    }`}
                  >
                    {d.frontWord}
                  </h2>
                )}
                {(d.exampleSentence || d.hint) && (
                  <p className="font-serif italic text-xs sm:text-base text-stone-600 px-1 sm:px-2 leading-relaxed">
                    "{d.exampleSentence || d.hint}"
                  </p>
                )}
              </div>

              {/* Primary Action Button: Reveal Answer */}
              <div className="w-full pt-2.5 sm:pt-4 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    flip();
                  }}
                  className="w-full sm:w-4/5 mx-auto min-h-[46px] sm:min-h-[48px] py-2.5 sm:py-3.5 px-6 bg-[#557A46] hover:bg-[#496A3B] text-white font-bold text-sm sm:text-lg rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Nhấn xem đáp án</span>
                </button>
              </div>
            </div>

            {/* ── BACK FACE ── */}
            <div
              className={`col-start-1 row-start-1 w-full min-h-[calc(100dvh-116px)] sm:min-h-[430px] overflow-y-auto bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-7 md:p-8 flex flex-col justify-between items-center text-center backface-hidden rotate-y-180 ${
                !flipped ? 'pointer-events-none select-none' : 'pointer-events-auto'
              }`}
              style={{
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: 'rotateY(180deg) translate3d(0, 0, 1px)',
                WebkitTransform: 'rotateY(180deg) translate3d(0, 0, 1px)',
                willChange: 'transform',
              }}
            >
              {/* Back content */}
              <div className="space-y-2.5 sm:space-y-3.5 max-w-xl my-auto pt-1 px-1 sm:px-2 w-full">
                {d.mode === 'en_vi' ? (
                  <>
                    <h2
                      className={`font-black text-[#2D2825] tracking-tight leading-snug break-words ${
                        isLongMeaning ? 'text-xl sm:text-3xl lg:text-4xl' : 'text-2xl sm:text-4xl lg:text-5xl'
                      }`}
                    >
                      {d.meaning || d.backWord}
                    </h2>

                    {/* English reference banner */}
                    <div className="inline-flex items-center justify-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-[#F5EFE6] border-2 border-[#2D2825] shadow-xs flex-wrap max-w-full">
                      <span className="font-extrabold text-sm sm:text-lg text-[#264653] break-words">
                        {d.englishWord || d.frontWord}
                      </span>
                      {d.phonetic && (
                        <span className="text-xs sm:text-base font-mono text-stone-600 font-semibold">/{d.phonetic}/</span>
                      )}
                      {d.pos && (
                        <span className="px-2 py-0.5 rounded-full bg-white text-stone-700 border border-stone-300 font-bold text-[11px] sm:text-xs">
                          {d.pos}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={playAudio}
                        className="w-10 h-10 sm:w-11 sm:h-11 min-w-[40px] min-h-[40px] rounded-full bg-white hover:bg-stone-100 active:scale-95 border-2 border-[#2D2825] flex items-center justify-center transition-all cursor-pointer shrink-0"
                        title="Nghe phát âm chuẩn"
                        aria-label="Nghe phát âm chuẩn"
                      >
                        <svg className="w-4 h-4 sm:w-5 sm:h-5 text-[#264653]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                          <path d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
                      <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#2D2825] tracking-tight leading-snug break-words">
                        {d.backWord || d.englishWord}
                      </h2>
                      <button
                        type="button"
                        onClick={playAudio}
                        className="w-11 h-11 sm:w-12 sm:h-12 min-w-[44px] min-h-[44px] rounded-full bg-[#EBF2F7] hover:bg-[#D8E6F0] active:scale-95 border-2 border-[#2D2825] shadow-[1.5px_1.5px_0px_#2D2825] flex items-center justify-center transition-all cursor-pointer shrink-0"
                        title="Nghe phát âm chuẩn"
                        aria-label="Nghe phát âm chuẩn"
                      >
                        <svg className="w-5 h-5 sm:w-6 sm:h-6 text-[#264653]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                          <path d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>

                    {d.phonetic && (
                      <p className="text-xs sm:text-base font-mono text-stone-600 font-semibold tracking-wider">
                        /{d.phonetic}/
                      </p>
                    )}

                    {d.meaning && (
                      <div
                        className={`bg-[#FAF5EB] border-2 border-[#2D2825] rounded-xl sm:rounded-2xl p-2.5 sm:p-4 font-extrabold text-stone-800 shadow-2xs ${
                          isLongMeaning ? 'text-sm sm:text-lg' : 'text-base sm:text-xl'
                        }`}
                      >
                        {d.meaning}
                      </div>
                    )}
                  </>
                )}

                {d.exampleSentence && (
                  <p className="font-serif italic text-xs sm:text-base text-stone-600 px-1 sm:px-2 leading-snug sm:leading-relaxed">
                    "{d.exampleSentence}"
                  </p>
                )}
              </div>

              {/* FSRS 4-State Rating Action Buttons (No interval time labels) */}
              <div className="w-full pt-2.5 sm:pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRate('again');
                  }}
                  className="min-h-[48px] py-2.5 px-2.5 bg-[#FDEAE2] hover:bg-[#F9D6C8] disabled:opacity-50 disabled:cursor-not-allowed text-[#DE5D53] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0 inline" />
                  <span>Quên (1)</span>
                </button>

                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRate('hard');
                  }}
                  className="min-h-[48px] py-2.5 px-2.5 bg-[#FAF5EB] hover:bg-[#F2ECE0] disabled:opacity-50 disabled:cursor-not-allowed text-[#C85A32] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PenTool className="w-4 h-4 shrink-0 inline" />
                  <span>Khó (2)</span>
                </button>

                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRate('good');
                  }}
                  className="min-h-[48px] py-2.5 px-2.5 bg-[#EDF5EA] hover:bg-[#DFEDD9] disabled:opacity-50 disabled:cursor-not-allowed text-[#3D6130] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ThumbsUp className="w-4 h-4 shrink-0 inline" />
                  <span>Tốt (3)</span>
                </button>

                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRate('easy');
                  }}
                  className="min-h-[48px] py-2.5 px-2.5 bg-[#557A46] hover:bg-[#496A3B] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Star className="w-4 h-4 shrink-0 inline" />
                  <span>Dễ (4)</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Keyboard Shortcuts Hint - Desktop Only */}
        <div className="mt-3 hidden sm:flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-stone-600">
          <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2D2825]/30 shadow-2xs">
            <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded font-mono font-bold text-stone-800">[Space / ↑ / ↓]</kbd>
            Lật thẻ
          </span>
          <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2D2825]/30 shadow-2xs">
            <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded font-mono font-bold text-stone-800">[1]</kbd>
            Quên
          </span>
          <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2D2825]/30 shadow-2xs">
            <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded font-mono font-bold text-stone-800">[2]</kbd>
            Khó
          </span>
          <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2D2825]/30 shadow-2xs">
            <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded font-mono font-bold text-stone-800">[3]</kbd>
            Tốt
          </span>
          <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2D2825]/30 shadow-2xs">
            <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded font-mono font-bold text-stone-800">[4]</kbd>
            Dễ
          </span>
        </div>
      </section>
    </div>
  );
}
