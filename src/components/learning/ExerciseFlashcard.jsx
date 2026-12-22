// src/components/learning/ExerciseFlashcard.jsx
// 100% Cozy Crayon Handcrafted Flashcard — Ergonomic Dual-Face Image Layout & Smart Auto-Pronunciation
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PenTool,
  Star,
  RotateCcw,
  ThumbsUp,
  Volume2,
  VolumeX,
  Eye,
  Turtle,
} from 'lucide-react';
import { triggerHaptic } from '../ui/crayon/index.jsx';
import { evaluateVisualizability } from '../../utils/wordImageFilter.js';

const AUTO_AUDIO_STORAGE_KEY = 'hivocab_fc_auto_audio';
const SESSION_IMAGE_CACHE = new Map(); // wordKey -> imageUrl | null

function readAutoAudioPref() {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_AUDIO_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function speakEnglishWord(word, rate = 0.9) {
  const clean = String(word || '').trim();
  if (!clean || typeof window === 'undefined') return;
  if (window.HiAudio?.playWord) {
    window.HiAudio.playWord(clean, rate);
    return;
  }
  if ('speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
      setTimeout(() => {
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = 'en-US';
        u.rate = rate;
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
}

function FlashcardImageFrame({ imageUrl, loading, alt, onError }) {
  if (!imageUrl && !loading) return null;

  return (
    <div className="relative w-full max-w-[248px] sm:max-w-none h-[120px] sm:h-[178px] rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] overflow-hidden shrink-0 mx-auto">
      {loading && !imageUrl && (
        <div className="w-full h-full animate-pulse bg-gradient-to-br from-[#FAF5EB] via-[#F2E8D5] to-[#FAF5EB]" />
      )}
      {imageUrl && (
        <img
          src={imageUrl}
          alt={alt}
          loading="eager"
          decoding="async"
          onError={onError}
          className="w-full h-full object-cover select-none transition-opacity duration-300"
        />
      )}
    </div>
  );
}

export default function ExerciseFlashcard({ item, onRate }) {
  const [flipped, setFlipped] = useState(false);
  const [isRatingPending, setIsRatingPending] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [autoAudio, setAutoAudio] = useState(() => readAutoAudioPref());
  const [resolvedImageUrl, setResolvedImageUrl] = useState('');
  const [imageLoading, setImageLoading] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const pointerStartRef = useRef(null);
  const didSwipeRef = useRef(false);
  const prevFlippedRef = useRef(false);
  const autoAudioTimerRef = useRef(null);

  const d = item?.exerciseData || {};
  const isEnVi = (d.mode || 'en_vi') === 'en_vi';
  const englishWord = String(d.englishWord || (isEnVi ? d.frontWord : d.backWord) || '').trim();
  const meaningText = String(d.meaning || (isEnVi ? d.backWord : d.frontWord) || '').trim();
  const phoneticText = String(d.phonetic || '').replace(/^\/+|\/+$/g, '').trim();
  const posText = String(d.pos || '').trim();
  const exampleText = String(d.exampleSentence || d.hint || '').trim();

  const isLongEnglish = englishWord.length > 22;
  const isLongMeaning = meaningText.length > 46;

  // Reset per-card UI state when card changes
  useEffect(() => {
    setFlipped(false);
    prevFlippedRef.current = false;
    setIsRatingPending(false);
    setDragX(0);
    setIsDragging(false);
    setImageFailed(false);
    pointerStartRef.current = null;
    didSwipeRef.current = false;
    if (autoAudioTimerRef.current) {
      clearTimeout(autoAudioTimerRef.current);
      autoAudioTimerRef.current = null;
    }
  }, [item]);

  // Resolve card illustration (DB image_url -> session cache -> /api/word-image for concrete words)
  useEffect(() => {
    let active = true;
    const directUrl = String(d.imageUrl || '').trim();
    if (directUrl) {
      setResolvedImageUrl(directUrl);
      setImageLoading(false);
      setImageFailed(false);
      return () => {
        active = false;
      };
    }

    if (!englishWord) {
      setResolvedImageUrl('');
      setImageLoading(false);
      return () => {
        active = false;
      };
    }

    const evalRes = evaluateVisualizability(englishWord, posText);
    if (!evalRes.visualizable) {
      setResolvedImageUrl('');
      setImageLoading(false);
      return () => {
        active = false;
      };
    }

    if (SESSION_IMAGE_CACHE.has(evalRes.key)) {
      const cached = SESSION_IMAGE_CACHE.get(evalRes.key) || '';
      setResolvedImageUrl(cached);
      setImageLoading(false);
      return () => {
        active = false;
      };
    }

    setResolvedImageUrl('');
    setImageLoading(true);
    const controller = new AbortController();
    const qs = new URLSearchParams({
      word: englishWord,
      ...(posText ? { pos: posText } : {}),
    });

    fetch(`/api/word-image?${qs.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const url = data?.ok && data?.imageUrl ? String(data.imageUrl).trim() : '';
        SESSION_IMAGE_CACHE.set(evalRes.key, url || null);
        setResolvedImageUrl(url);
        setImageLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setResolvedImageUrl('');
        setImageLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [d.imageUrl, englishWord, posText]);

  const toggleAutoAudio = useCallback((e) => {
    if (e) e.stopPropagation();
    setAutoAudio((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTO_AUDIO_STORAGE_KEY, next ? '1' : '0');
      } catch (_) {}
      return next;
    });
  }, []);

  const playAudio = useCallback(
    (e, rate = 0.9) => {
      if (e) e.stopPropagation();
      if (!englishWord) return;
      speakEnglishWord(englishWord, rate);
    },
    [englishWord]
  );

  // Auto-pronunciation for Anh - Việt (en_vi): auto-play whenever user moves to a new card
  useEffect(() => {
    if (!autoAudio || !isEnVi || !englishWord) return undefined;
    if (autoAudioTimerRef.current) clearTimeout(autoAudioTimerRef.current);
    autoAudioTimerRef.current = setTimeout(() => {
      speakEnglishWord(englishWord, 0.9);
    }, 180);
    return () => {
      if (autoAudioTimerRef.current) {
        clearTimeout(autoAudioTimerRef.current);
        autoAudioTimerRef.current = null;
      }
    };
  }, [item, autoAudio, isEnVi, englishWord]);

  // Auto-pronunciation for Việt - Anh (vi_en): auto-play right when flipping to the English back face
  useEffect(() => {
    const justFlippedToBack = flipped && !prevFlippedRef.current;
    prevFlippedRef.current = flipped;
    if (!justFlippedToBack || !autoAudio || isEnVi || !englishWord) return undefined;

    if (autoAudioTimerRef.current) clearTimeout(autoAudioTimerRef.current);
    autoAudioTimerRef.current = setTimeout(() => {
      speakEnglishWord(englishWord, 0.9);
    }, 150);
    return () => {
      if (autoAudioTimerRef.current) {
        clearTimeout(autoAudioTimerRef.current);
        autoAudioTimerRef.current = null;
      }
    };
  }, [flipped, autoAudio, isEnVi, englishWord]);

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

  // Keyboard: Space/Enter/ArrowUp/ArrowDown = flip; 1 = Again; 2 = Hard; 3 = Good; 4 = Easy; R = replay audio
  useEffect(() => {
    function handleKey(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.repeat) return;

      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        flip();
        return;
      }

      if ((e.key === 'r' || e.key === 'R') && (isEnVi || flipped)) {
        e.preventDefault();
        playAudio();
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
  }, [flipped, isRatingPending, flip, handleRate, isEnVi, playAudio]);

  const effectiveImageUrl = imageFailed ? '' : resolvedImageUrl;
  const hasVisualSlot = Boolean(effectiveImageUrl || imageLoading);

  const handleImageError = () => {
    setImageFailed(true);
    setImageLoading(false);
  };

  const renderCardTopBar = (sideLabel) => (
    <div className="w-full flex items-center justify-between gap-2 pb-2 border-b border-[#EFE6D6] shrink-0">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/30 text-[10.5px] font-black text-[#554D42] tracking-wide uppercase whitespace-nowrap">
          {sideLabel}
        </span>
        {posText && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#EEF5EC] border border-[#4D6B53]/35 text-[10.5px] font-extrabold text-[#2C4F20] truncate max-w-[140px]">
            {posText}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={toggleAutoAudio}
        title={autoAudio ? 'Tắt tự động phát âm' : 'Bật tự động phát âm'}
        aria-label={autoAudio ? 'Tắt tự động phát âm' : 'Bật tự động phát âm'}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border transition-colors cursor-pointer shrink-0 ${
          autoAudio
            ? 'bg-[#EEF5EC] text-[#2C4F20] border-[#4D6B53]/50'
            : 'bg-[#FAF5EB] text-[#786F66] border-[#3D352E]/25'
        }`}
      >
        {autoAudio ? <Volume2 className="w-3 h-3 shrink-0" /> : <VolumeX className="w-3 h-3 shrink-0" />}
        <span>Tự đọc</span>
      </button>
    </div>
  );

  const renderAudioButtons = (compact = false) => (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={(e) => playAudio(e, 0.9)}
        className={`${
          compact ? 'w-9 h-9 min-w-[36px] min-h-[36px]' : 'w-11 h-11 min-w-[44px] min-h-[44px]'
        } rounded-full bg-[#EBF2F7] hover:bg-[#D8E6F0] active:scale-95 border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] flex items-center justify-center transition-all cursor-pointer shrink-0`}
        title="Nghe phát âm chuẩn (R)"
        aria-label="Nghe phát âm chuẩn"
      >
        <Volume2 className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#264653]`} />
      </button>
      <button
        type="button"
        onClick={(e) => playAudio(e, 0.68)}
        className={`${
          compact ? 'w-8 h-8 min-w-[32px] min-h-[32px]' : 'w-9 h-9 min-w-[36px] min-h-[36px]'
        } rounded-full bg-[#FAF5EB] hover:bg-[#F4E3B4] active:scale-95 border-[1.5px] border-[#3D352E]/70 flex items-center justify-center transition-all cursor-pointer shrink-0`}
        title="Nghe chậm (0.68x)"
        aria-label="Nghe chậm"
      >
        <Turtle className="w-3.5 h-3.5 text-[#554D42]" />
      </button>
    </div>
  );

  return (
    <div className="w-full flex flex-col items-center justify-center select-none font-comfortaa my-auto px-1 sm:px-2">
      {/* ── Single Center Flashcard (Ergonomic Full-Fit Crayon Card) ── */}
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
            transform:
              dragX !== 0
                ? `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.045).toFixed(2)}deg)`
                : undefined,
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

          {/* Flipping 3D Grid Wrapper */}
          <div
            className={`w-full relative preserve-3d grid grid-cols-1 ${flipped ? 'flipped-3d' : ''}`}
            style={{
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              transition: 'transform 0.5s cubic-bezier(0.4, 0.2, 0.2, 1)',
            }}
          >
            {/* ── FRONT FACE ── */}
            <div
              className={`col-start-1 row-start-1 w-full min-h-[300px] sm:min-h-[360px] overflow-y-auto bg-[#FFFDF9] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-6 flex flex-col justify-between gap-3 backface-hidden ${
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
              {renderCardTopBar(isEnVi ? 'Anh → Việt' : 'Việt → Anh')}

              {/* Ergonomic Body: 2-Column on Desktop when Image Exists, Centered 1-Column Otherwise */}
              <div
                className={`w-full my-auto ${
                  hasVisualSlot
                    ? 'grid grid-cols-1 sm:grid-cols-[210px_minmax(0,1fr)] gap-3.5 sm:gap-5 items-center text-center sm:text-left'
                    : 'flex flex-col items-center text-center px-1 sm:px-4'
                }`}
              >
                {hasVisualSlot && (
                  <FlashcardImageFrame
                    imageUrl={effectiveImageUrl}
                    loading={imageLoading}
                    alt={englishWord}
                    onError={handleImageError}
                  />
                )}

                <div className="space-y-2 min-w-0">
                  {isEnVi ? (
                    <>
                      <div
                        className={`flex items-center gap-2.5 flex-wrap ${
                          hasVisualSlot ? 'justify-center sm:justify-start' : 'justify-center'
                        }`}
                      >
                        <h2
                          className={`font-black text-[#2D2825] tracking-tight leading-snug break-words ${
                            isLongEnglish
                              ? 'text-xl sm:text-3xl'
                              : 'text-2xl sm:text-4xl'
                          }`}
                        >
                          {englishWord}
                        </h2>
                        {renderAudioButtons(false)}
                      </div>

                      {phoneticText && (
                        <div
                          className={`flex items-center gap-2 flex-wrap ${
                            hasVisualSlot ? 'justify-center sm:justify-start' : 'justify-center'
                          }`}
                        >
                          <span className="px-2.5 py-0.5 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] font-mono text-xs sm:text-sm font-bold text-[#4D6B53] tracking-wide">
                            /{phoneticText}/
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <h2
                      className={`font-black text-[#2D2825] tracking-normal leading-snug break-words ${
                        isLongMeaning ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                      }`}
                    >
                      {meaningText}
                    </h2>
                  )}

                  {exampleText && isEnVi && (
                    <p className="font-serif italic text-xs sm:text-sm text-[#6E6259] leading-relaxed bg-[#FAF5EB]/70 border border-[#EFE6D6] rounded-xl px-3 py-2">
                      &ldquo;{exampleText}&rdquo;
                    </p>
                  )}
                </div>
              </div>

              {/* Primary Action Button: Reveal Answer (Desktop inside card; Mobile uses Thumb Dock below) */}
              <div className="hidden sm:block w-full pt-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    flip();
                  }}
                  className="w-4/5 mx-auto min-h-[46px] py-2.5 px-6 bg-[#557A46] hover:bg-[#496A3B] text-white font-extrabold text-base rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>Nhấn xem đáp án</span>
                </button>
              </div>
              <p className="sm:hidden text-center text-[11.5px] font-semibold text-[#6E6259]">
                Chạm vào thẻ hoặc bấm nút bên dưới để lật
              </p>
            </div>

            {/* ── BACK FACE ── */}
            <div
              className={`col-start-1 row-start-1 w-full min-h-[300px] sm:min-h-[360px] overflow-y-auto bg-[#FFFDF9] rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-4 sm:p-6 flex flex-col justify-between gap-3 backface-hidden rotate-y-180 ${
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
              {renderCardTopBar(isEnVi ? 'Đáp án · Tiếng Việt' : 'Đáp án · Tiếng Anh')}

              {/* Back Ergonomic Body (Image also shown on Back Face for visual memory reinforcement!) */}
              <div
                className={`w-full my-auto ${
                  hasVisualSlot
                    ? 'grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3.5 sm:gap-5 items-center text-center sm:text-left'
                    : 'flex flex-col items-center text-center px-1 sm:px-4'
                }`}
              >
                {hasVisualSlot && (
                  <FlashcardImageFrame
                    imageUrl={effectiveImageUrl}
                    loading={imageLoading}
                    alt={englishWord}
                    onError={handleImageError}
                  />
                )}

                <div className="space-y-2 min-w-0">
                  {isEnVi ? (
                    <>
                      <h2
                        className={`font-black text-[#2D2825] tracking-tight leading-snug break-words ${
                          isLongMeaning ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'
                        }`}
                      >
                        {meaningText}
                      </h2>

                      <div
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] flex-wrap max-w-full ${
                          hasVisualSlot ? 'justify-center sm:justify-start' : 'justify-center'
                        }`}
                      >
                        <span className="font-black text-sm sm:text-base text-[#2D2825] break-words">
                          {englishWord}
                        </span>
                        {phoneticText && (
                          <span className="text-xs sm:text-sm font-mono font-bold text-[#4D6B53]">
                            /{phoneticText}/
                          </span>
                        )}
                        {renderAudioButtons(true)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div
                        className={`flex items-center gap-2.5 flex-wrap ${
                          hasVisualSlot ? 'justify-center sm:justify-start' : 'justify-center'
                        }`}
                      >
                        <h2
                          className={`font-black text-[#2D2825] tracking-tight leading-snug break-words ${
                            isLongEnglish ? 'text-xl sm:text-3xl' : 'text-2xl sm:text-4xl'
                          }`}
                        >
                          {englishWord}
                        </h2>
                        {renderAudioButtons(false)}
                      </div>

                      {phoneticText && (
                        <div
                          className={`flex items-center gap-2 flex-wrap ${
                            hasVisualSlot ? 'justify-center sm:justify-start' : 'justify-center'
                          }`}
                        >
                          <span className="px-2.5 py-0.5 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] font-mono text-xs sm:text-sm font-bold text-[#4D6B53] tracking-wide">
                            /{phoneticText}/
                          </span>
                        </div>
                      )}

                      {meaningText && (
                        <div className="bg-[#FAF5EB] border border-[#E3D7C5] rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold text-[#382E2B] leading-snug">
                          {meaningText}
                        </div>
                      )}
                    </>
                  )}

                  {exampleText && (
                    <p className="font-serif italic text-xs sm:text-sm text-[#6E6259] leading-relaxed bg-[#FAF5EB]/70 border border-[#EFE6D6] rounded-xl px-3 py-2">
                      &ldquo;{exampleText}&rdquo;
                    </p>
                  )}
                </div>
              </div>

              {/* FSRS 4-State Rating Action Buttons — Desktop inside card */}
              <div className="hidden sm:grid w-full pt-1 grid-cols-4 gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isRatingPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRate('again');
                  }}
                  className="min-h-[46px] py-2 px-2.5 bg-[#FDEAE2] hover:bg-[#F9D6C8] disabled:opacity-50 disabled:cursor-not-allowed text-[#DE5D53] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="min-h-[46px] py-2 px-2.5 bg-[#FAF5EB] hover:bg-[#F2ECE0] disabled:opacity-50 disabled:cursor-not-allowed text-[#C85A32] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="min-h-[46px] py-2 px-2.5 bg-[#EDF5EA] hover:bg-[#DFEDD9] disabled:opacity-50 disabled:cursor-not-allowed text-[#3D6130] font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="min-h-[46px] py-2 px-2.5 bg-[#557A46] hover:bg-[#496A3B] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs sm:text-sm rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Star className="w-4 h-4 shrink-0 inline" />
                  <span>Dễ (4)</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Fixed Thumb-Zone Action Dock (Bottom 1/3 consistent muscle memory) */}
        <div className="sm:hidden w-full mt-3.5 pb-[max(10px,env(safe-area-inset-bottom,0px))] space-y-2">
          {!flipped ? (
            <div className="flex items-center gap-2.5">
              {isEnVi && (
                <button
                  type="button"
                  onClick={(e) => playAudio(e, 0.9)}
                  aria-label="Nghe phát âm"
                  className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] flex items-center justify-center text-[#2A7BA0] active:translate-y-0.5 transition-transform cursor-pointer shrink-0"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
              )}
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

        {/* Quiet Keyboard Shortcuts Hint - Desktop Only */}
        <div className="mt-3 hidden sm:flex items-center justify-center gap-4 text-[12px] font-semibold text-[#6E6259]/85">
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">Space</kbd> Lật thẻ
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">R</kbd> Nghe lại
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">1</kbd> Quên
          </span>
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">2</kbd> Khó
          </span>
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">3</kbd> Tốt
          </span>
          <span>
            <kbd className="font-mono font-bold text-[#382E2B]">4</kbd> Dễ
          </span>
        </div>
      </section>
    </div>
  );
}
