// src/components/learning/ExerciseFlashcard.jsx
// 100% Cozy Crayon Handcrafted Flashcard - Centered & Responsive
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sparkles, PenTool, Star, RotateCcw, ThumbsUp, Volume2, Eye } from 'lucide-react';
import { triggerHaptic } from '../ui/crayon/index.jsx';

export default function ExerciseFlashcard({ item, onRate, sessionInfo }) {
  const [flipped, setFlipped] = useState(false);
  const [isRatingPending, setIsRatingPending] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pointerStartRef = useRef(null);
  const didSwipeRef = useRef(false);
  const d = item?.exerciseData || {};

  const currentNum = sessionInfo?.currentNum ?? 1;
  const totalNum = sessionInfo?.totalNum ?? 10;

  // Reset flip state, swipe offset, and rating pending when new card appears
  useEffect(() => {
    setFlipped(false);
    setIsRatingPending(false);
    setDragX(0);
    setIsDragging(false);
    pointerStartRef.current = null;
    didSwipeRef.current = false;
  }, [item]);

  const flip = useCallback(() => {
    triggerHaptic(8);
    setFlipped((f) => !f);
  }, []);

  const handleRate = useCallback(
    (rating) => {
      if (isRatingPending) return;
      triggerHaptic(rating === 'easy' || rating === 'good' ? 12 : 8);
      setIsRatingPending(true);
      onRate?.(rating);
    },
    [isRatingPending, onRate]
  );

  const handleCardPointerDown = (e) => {
    if (!flipped || isRatingPending || e.pointerType === 'mouse') return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, locked: null };
    didSwipeRef.current = false;
  };

  const handleCardPointerMove = (e) => {
    const start = pointerStartRef.current;
    if (!start || !flipped || isRatingPending) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        start.locked = 'x';
        setIsDragging(true);
      } else if (Math.abs(dy) > 10) {
        start.locked = 'y';
      }
    }
    if (start.locked === 'x') {
      const clamped = Math.max(-140, Math.min(140, dx));
      setDragX(clamped);
    }
  };

  const handleCardPointerEnd = () => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.locked !== 'x') {
      setIsDragging(false);
      setDragX(0);
      return;
    }
    setIsDragging(false);
    if (dragX >= 76) {
      didSwipeRef.current = true;
      setDragX(0);
      handleRate('good');
    } else if (dragX <= -76) {
      didSwipeRef.current = true;
      setDragX(0);
      handleRate('again');
    } else {
      setDragX(0);
    }
  };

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
        {/* 3D Perspective Flip Container + Mobile Swipe Gesture */}
        <div
          onClick={() => {
            if (didSwipeRef.current) {
              didSwipeRef.current = false;
              return;
            }
            flip();
          }}
          onPointerDown={handleCardPointerDown}
          onPointerMove={handleCardPointerMove}
          onPointerUp={handleCardPointerEnd}
          onPointerCancel={handleCardPointerEnd}
          tabIndex={0}
          role="button"
          aria-label={`Thẻ ghi nhớ - ${flipped ? 'Mặt sau (Đáp án)' : 'Mặt trước (Câu hỏi)'} - Chạm hoặc bấm Space để lật`}
          className="relative w-full card-flip-container cursor-pointer focus:outline-none select-none touch-pan-y"
          style={{
            perspective: '1200px',
            WebkitPerspective: '1200px',
            transform: dragX !== 0 ? `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.045).toFixed(2)}deg)` : undefined,
            transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Tactile Crayon Swipe Stamp Overlays (Mobile Flipped State) */}
          {flipped && dragX > 24 && (
            <div
              aria-hidden="true"
              className="sm:hidden pointer-events-none absolute top-4 left-4 z-30 px-3 py-1 rounded-xl border-2 border-[#4D6B53] bg-[#E8F1E8]/95 text-[#4D6B53] text-xs font-black tracking-wider -rotate-6 shadow-xs"
              style={{ opacity: Math.min(1, (dragX - 20) / 56) }}
            >
              NHỚ TỐT →
            </div>
          )}
          {flipped && dragX < -24 && (
            <div
              aria-hidden="true"
              className="sm:hidden pointer-events-none absolute top-4 right-4 z-30 px-3 py-1 rounded-xl border-2 border-[#D95D39] bg-[#FBECE7]/95 text-[#D95D39] text-xs font-black tracking-wider rotate-6 shadow-xs"
              style={{ opacity: Math.min(1, (-dragX - 20) / 56) }}
            >
              ← ÔN LẠI
            </div>
          )}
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
              className={`col-start-1 row-start-1 w-full min-h-[340px] sm:min-h-[420px] overflow-y-auto bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-7 md:p-8 flex flex-col justify-between items-center text-center backface-hidden ${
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
                  <Sparkles className="w-4 h-4 absolute -top-1.5 -right-1.5 text-[#D98A1C] shrink-0" />
                </div>
              ) : (
                <div className="my-1 sm:my-2.5 relative flex items-center justify-center w-24 h-24 sm:w-32 sm:h-32 shrink-0">
                  <div className="absolute inset-0 bg-[#FFF5EB] rounded-full border-2 border-dashed border-[#E76F51]/30"></div>
                  <img
                    alt="Bé hổ học tập"
                    className="relative z-10 w-20 h-20 sm:w-28 sm:h-28 object-contain mix-blend-multiply select-none"
                    src="/mascot/mascot_cozy.png"
                  />
                  <Sparkles className="w-3.5 h-3.5 absolute -top-1 -right-1 text-[#D98A1C] shrink-0" />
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

              {/* Primary Action Button: Reveal Answer (Desktop inside card; Mobile uses fixed Thumb Dock below) */}
              <div className="hidden sm:block w-full pt-4 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    flip();
                  }}
                  className="w-4/5 mx-auto min-h-[48px] py-3.5 px-6 bg-[#557A46] hover:bg-[#496A3B] text-white font-bold text-lg rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Nhấn xem đáp án</span>
                </button>
              </div>
              <p className="sm:hidden text-[12px] font-semibold text-[#6E6259] pt-2">
                Chạm vào thẻ hoặc bấm nút bên dưới để lật
              </p>
            </div>

            {/* ── BACK FACE ── */}
            <div
              className={`col-start-1 row-start-1 w-full min-h-[340px] sm:min-h-[420px] overflow-y-auto bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-7 md:p-8 flex flex-col justify-between items-center text-center backface-hidden rotate-y-180 ${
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
                    <div className="inline-flex items-center justify-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-[#F5EFE3] border-[1.5px] border-[#E3D7C5] flex-wrap max-w-full">
                      <span className="font-extrabold text-sm sm:text-lg text-[#382E2B] break-words">
                        {d.englishWord || d.frontWord}
                      </span>
                      {d.phonetic && (
                        <span className="text-xs sm:text-base font-mono text-[#6E6259] font-semibold">/{d.phonetic}/</span>
                      )}
                      {d.pos && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] text-[#6E6259] border border-[#E3D7C5] font-bold text-[11px] sm:text-xs">
                          {d.pos}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={playAudio}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#FFFDF9] hover:bg-stone-100 active:scale-95 border-[1.5px] border-[#382E2B] flex items-center justify-center transition-all cursor-pointer shrink-0"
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
                        className={`bg-[#FAF5EB] border-[1.5px] border-[#E3D7C5] rounded-xl sm:rounded-2xl p-2.5 sm:p-4 font-extrabold text-[#382E2B] ${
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

              {/* FSRS 4-State Rating Action Buttons — Desktop inside card; Mobile uses fixed Thumb Dock below */}
              <div className="hidden sm:grid w-full pt-3 grid-cols-4 gap-2.5 shrink-0">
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

        {/* Mobile Fixed Thumb-Zone Action Dock (Bottom 1/3 consistent muscle memory) */}
        <div className="sm:hidden w-full mt-4 pb-[max(10px,env(safe-area-inset-bottom,0px))] space-y-2">
          {!flipped ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={playAudio}
                aria-label="Nghe phát âm"
                className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] flex items-center justify-center text-[#2A7BA0] active:translate-y-0.5 transition-transform cursor-pointer shrink-0"
              >
                <Volume2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={flip}
                className="flex-1 min-h-[48px] px-5 bg-[#4D6B53] text-white font-bold text-[15px] rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight active:translate-y-0.5 flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <Eye className="w-5 h-5 shrink-0" />
                <span>Lật xem đáp án</span>
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={() => handleRate('again')}
                  className="min-h-[52px] py-2 px-1 bg-[#FBECE7] disabled:opacity-50 text-[#D95D39] font-bold text-[12px] rounded-2xl border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Quên</span>
                </button>
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={() => handleRate('hard')}
                  className="min-h-[52px] py-2 px-1 bg-[#FAF5EB] disabled:opacity-50 text-[#B45309] font-bold text-[12px] rounded-2xl border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <PenTool className="w-4 h-4 shrink-0" />
                  <span>Khó</span>
                </button>
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={() => handleRate('good')}
                  className="min-h-[52px] py-2 px-1 bg-[#E8F1E8] disabled:opacity-50 text-[#4D6B53] font-bold text-[12px] rounded-2xl border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <ThumbsUp className="w-4 h-4 shrink-0" />
                  <span>Tốt</span>
                </button>
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={() => handleRate('easy')}
                  className="min-h-[52px] py-2 px-1 bg-[#4D6B53] disabled:opacity-50 text-white font-bold text-[12px] rounded-2xl border-2 border-[#382E2B] hi-crayon-btn-highlight active:translate-y-0.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <Star className="w-4 h-4 shrink-0" />
                  <span>Dễ</span>
                </button>
              </div>
              <p className="text-center text-[11px] font-semibold text-[#6E6259]">
                Mẹo: vuốt trái để Ôn lại · vuốt phải để Nhớ tốt
              </p>
            </>
          )}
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
