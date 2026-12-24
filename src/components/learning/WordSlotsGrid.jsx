// src/components/learning/WordSlotsGrid.jsx
// Per-letter underline typing canvas grouped by word with instant per-character validation.
// Architecture:
// - Desktop (physical keyboard): focuses a non-editable div[tabIndex=0] so OS IMEs
//   (Windows built-in VIE Telex/VNI, macOS Telex, CJK IMEs) are disabled by the OS itself
//   (TEXT_INPUT_TYPE_NONE), while UniKey/EVKey low-level Backspace+Unicode bursts are decoded cleanly.
// - Mobile / Touch (coarse pointer or touch tap): focuses a hidden native <input> to summon
//   the soft keyboard, with compositionstart/update/end diffing and post-compositionend dedupe.
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { HiSound } from '../../services/audioService.js';
import {
  cleanTypedChar,
  normalizeStandaloneTypedText,
  resolveImeBackspaceBurst,
  extractComposingDelta,
} from './typingImeUtils.js';

export { cleanTypedChar };

function isCoarseTouchDevice() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(pointer: coarse)')?.matches) return true;
    const ua = navigator?.userAgent || '';
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  } catch {
    return false;
  }
}

function getSlotScale(maxPartLen, totalChars, wordCount = 1) {
  // Single or short 1–2 word items: large bold underlines cleanly centered on 1 row
  if (wordCount <= 2 && maxPartLen <= 8 && totalChars <= 13) {
    return {
      text: 'text-[26px] sm:text-[36px]',
      slotSize: 'w-[28px] sm:w-[40px] h-[40px] sm:h-[54px]',
      caret: 'h-[26px] sm:h-[36px]',
      charGap: 'gap-1.5 sm:gap-2',
      wordGap: 'gap-x-6 sm:gap-x-10 gap-y-3 sm:gap-y-4',
    };
  }
  // Medium words or 2–3 word phrases: sized to stay on 1 row on laptop/desktop without vertical overflow
  if (maxPartLen <= 10 && totalChars <= 18 && wordCount <= 4) {
    return {
      text: 'text-[22px] sm:text-[30px]',
      slotSize: 'w-[24px] sm:w-[32px] h-[36px] sm:h-[46px]',
      caret: 'h-[22px] sm:h-[30px]',
      charGap: 'gap-1 sm:gap-1.5',
      wordGap: 'gap-x-4 sm:gap-x-7 gap-y-3',
    };
  }
  // Longer multi-word expressions: crisp compact sizing so multi-word phrases fit neatly inside any screen
  return {
    text: 'text-[18px] sm:text-[24px]',
    slotSize: 'w-[20px] sm:w-[27px] h-[32px] sm:h-[40px]',
    caret: 'h-[18px] sm:h-[24px]',
    charGap: 'gap-0.5 sm:gap-1',
    wordGap: 'gap-x-3.5 sm:gap-x-5 gap-y-2.5 sm:gap-y-3',
  };
}

export default function WordSlotsGrid({
  answerParts,
  totalBoxes,
  values,
  submitted,
  hintPulseIdx,
  wrongSlot = null, // { idx, char, seq } | null
  inputRefs,
  dataAttrName = 'data-slot-index',
  onSetValues,
  onWrongChar,
  onClearWrongSlot,
  onComplete,
}) {
  const [isFocused, setIsFocused] = useState(false);
  const [isTouchMode, setIsTouchMode] = useState(() => isCoarseTouchDevice());
  const desktopCatcherRef = useRef(null);
  const mobileInputRef = useRef(null);
  const rowRef = useRef(null);
  const rowSpringAnimRef = useRef(null);
  const rowShakeTimerRef = useRef(null);

  // Live synchronous mirrors so rapid multi-event bursts (fast typing / UniKey / IME)
  // never read stale closure values before React finishes re-rendering.
  const liveValuesRef = useRef(values);
  liveValuesRef.current = values;
  const liveWrongSlotRef = useRef(wrongSlot);
  liveWrongSlotRef.current = wrongSlot;

  // UniKey / EVKey synthetic Backspace + replacement burst detection refs
  const pendingBsCountRef = useRef(0);
  const pendingBsTimerRef = useRef(null);
  const imeBurstTextRef = useRef('');
  const imeBurstTimerRef = useRef(null);

  // Desktop keydown -> keypress deduplication ref (for UniKey VK_PACKET / WM_CHAR)
  const keydownConsumedRef = useRef(false);

  // Mobile / soft-keyboard IME composition tracking refs
  const isComposingRef = useRef(false);
  const composingTextRef = useRef('');
  const suppressInputUntilRef = useRef(0);

  useEffect(() => {
    HiSound.preloadTypingSounds?.();
    return () => {
      if (pendingBsTimerRef.current) clearTimeout(pendingBsTimerRef.current);
      if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
    };
  }, []);

  // Keep parent's inputRefs.current[0] pointed at the active focus target (desktop div or mobile input)
  useEffect(() => {
    if (inputRefs?.current) {
      inputRefs.current[0] = isTouchMode ? mobileInputRef.current : desktopCatcherRef.current;
    }
  }, [inputRefs, isTouchMode]);

  // Reset transient IME buffers whenever the target word changes or answer submits
  useEffect(() => {
    if (pendingBsTimerRef.current) clearTimeout(pendingBsTimerRef.current);
    if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
    pendingBsTimerRef.current = null;
    imeBurstTimerRef.current = null;
    pendingBsCountRef.current = 0;
    imeBurstTextRef.current = '';
    keydownConsumedRef.current = false;
    isComposingRef.current = false;
    composingTextRef.current = '';
    suppressInputUntilRef.current = 0;
  }, [answerParts, submitted]);

  // Elastic spring bounce left-and-right on the whole answer row (WAAPI + CSS fallback)
  useEffect(() => {
    if (!wrongSlot?.seq) return undefined;
    const rowEl = rowRef.current;
    if (!rowEl) return undefined;

    if (rowSpringAnimRef.current) {
      try {
        rowSpringAnimRef.current.cancel();
      } catch {
        // ignore cancel errors
      }
      rowSpringAnimRef.current = null;
    }

    if (typeof rowEl.animate === 'function') {
      rowSpringAnimRef.current = rowEl.animate(
        [
          { transform: 'translate3d(0px, 0, 0) scaleX(1)' },
          { transform: 'translate3d(-18px, 0, 0) scaleX(1.03)', offset: 0.14 },
          { transform: 'translate3d(16px, 0, 0) scaleX(0.985)', offset: 0.30 },
          { transform: 'translate3d(-12px, 0, 0) scaleX(1.02)', offset: 0.46 },
          { transform: 'translate3d(9px, 0, 0) scaleX(0.99)', offset: 0.62 },
          { transform: 'translate3d(-5px, 0, 0) scaleX(1.01)', offset: 0.76 },
          { transform: 'translate3d(3px, 0, 0) scaleX(0.995)', offset: 0.88 },
          { transform: 'translate3d(0px, 0, 0) scaleX(1)' },
        ],
        {
          duration: 950,
          easing: 'ease-in-out',
        }
      );
      return () => {
        try {
          rowSpringAnimRef.current?.cancel();
        } catch {
          // ignore cleanup
        }
      };
    }

    rowEl.classList.remove('hi-word-row-shake');
    void rowEl.offsetWidth;
    rowEl.classList.add('hi-word-row-shake');
    if (rowShakeTimerRef.current) clearTimeout(rowShakeTimerRef.current);
    rowShakeTimerRef.current = setTimeout(() => {
      rowEl.classList.remove('hi-word-row-shake');
    }, 520);
    return () => {
      if (rowShakeTimerRef.current) clearTimeout(rowShakeTimerRef.current);
    };
  }, [wrongSlot?.seq]);

  const answerChars = useMemo(() => answerParts.join('').split(''), [answerParts]);

  const partMeta = useMemo(() => {
    let offset = 0;
    return answerParts.map((part, pi) => {
      const start = offset;
      const end = offset + part.length - 1;
      offset += part.length;
      return { part, pi, start, end, length: part.length };
    });
  }, [answerParts]);

  const maxPartLen = useMemo(
    () => Math.max(...answerParts.map((p) => p.length), 1),
    [answerParts]
  );
  const scale = getSlotScale(maxPartLen, totalBoxes, answerParts.length);

  const computeActiveIdx = (vals) => {
    for (let i = 0; i < totalBoxes; i += 1) {
      const expected = cleanTypedChar(answerChars[i]).toLowerCase();
      const current = cleanTypedChar(vals[i]).toLowerCase();
      if (!expected) continue;
      if (current !== expected) return i;
    }
    return totalBoxes;
  };

  // First unfinished slot index enforces completing each letter & word in order
  const firstPendingIdx = useMemo(() => {
    for (let i = 0; i < totalBoxes; i += 1) {
      const expected = cleanTypedChar(answerChars[i]).toLowerCase();
      const current = cleanTypedChar(values[i]).toLowerCase();
      if (!expected) continue;
      if (current !== expected) return i;
    }
    return totalBoxes;
  }, [answerChars, values, totalBoxes]);

  const activeIdx = Math.min(firstPendingIdx, totalBoxes);

  const focusTypingTarget = (preferTouch = isTouchMode) => {
    if (submitted) return;
    const target = preferTouch ? mobileInputRef.current : desktopCatcherRef.current;
    if (target) {
      target.focus({ preventScroll: true });
    }
  };

  const applyTypedText = (rawText) => {
    const currentVals = liveValuesRef.current;
    let cursor = computeActiveIdx(currentVals);
    if (submitted || !rawText || cursor >= totalBoxes) return;

    // Ignore natural space pressed right at the start of the next word
    if (rawText === ' ') {
      const atNextWordBoundary = partMeta.some((m) => m.pi > 0 && cursor === m.start);
      if (atNextWordBoundary) {
        HiSound.playKeyType('space');
      }
      return;
    }

    const cleaned = cleanTypedChar(rawText);
    if (!cleaned) return;

    const chars = cleaned.split('');
    const nextVals = [...currentVals];
    let changed = false;

    for (let i = 0; i < chars.length; i += 1) {
      if (cursor >= totalBoxes) break;

      const expectedRaw = answerChars[cursor] || '';
      const expectedNorm = cleanTypedChar(expectedRaw).toLowerCase();
      const typedChar = chars[i];
      const typedNorm = typedChar.toLowerCase();

      if (expectedNorm && typedNorm === expectedNorm) {
        nextVals[cursor] = expectedRaw;
        changed = true;
        liveWrongSlotRef.current = null;
        onClearWrongSlot?.();

        const completedWord = partMeta.some(
          (m) => cursor === m.end && nextVals.slice(m.start, m.end + 1).every(Boolean)
        );
        cursor += 1;

        // Advance past any non-typeable punctuation automatically if present
        while (cursor < totalBoxes && !cleanTypedChar(answerChars[cursor])) {
          nextVals[cursor] = answerChars[cursor];
          cursor += 1;
        }

        HiSound.playKeyType(completedWord && answerParts.length > 1 ? 'wordComplete' : 'char');
      } else {
        // Wrong letter: play mechanical keystroke, display in red, spring-bounce row, and wait for replacement
        HiSound.playKeyType('char');
        if (changed) {
          liveValuesRef.current = nextVals;
          onSetValues(nextVals);
        }
        liveWrongSlotRef.current = { idx: cursor, char: typedChar };
        onWrongChar?.(cursor, typedChar);
        return;
      }
    }

    if (changed) {
      liveValuesRef.current = nextVals;
      onSetValues(nextVals);

      if (cursor >= totalBoxes) {
        onComplete?.(nextVals);
      }
    }
  };

  const executeBackspace = (count = 1) => {
    if (submitted) return;
    for (let step = 0; step < count; step += 1) {
      const currentVals = liveValuesRef.current;
      const cursor = computeActiveIdx(currentVals);
      const currentWrong = liveWrongSlotRef.current;

      // If a wrong red letter is currently shown at the active slot, clear it first
      if (currentWrong && currentWrong.idx === cursor) {
        HiSound.playKeyType('backspace');
        liveWrongSlotRef.current = null;
        onClearWrongSlot?.();
        continue;
      }

      // Otherwise step back one letter inside the current word (prevent undoing previous completed words)
      const currentWord =
        partMeta.find((m) => cursor >= m.start && cursor <= m.end) ||
        partMeta[partMeta.length - 1];
      if (cursor > 0 && currentWord && cursor > currentWord.start) {
        const prevIdx = cursor - 1;
        const nextVals = [...currentVals];
        nextVals[prevIdx] = '';
        HiSound.playKeyType('backspace');
        liveWrongSlotRef.current = null;
        onClearWrongSlot?.();
        liveValuesRef.current = nextVals;
        onSetValues(nextVals);
      }
    }
  };

  const getContextForIme = () => {
    const vals = liveValuesRef.current;
    const cursor = computeActiveIdx(vals);
    const currentWord =
      partMeta.find((m) => cursor >= m.start && cursor <= m.end) ||
      partMeta[partMeta.length - 1];
    const wordStart = currentWord ? currentWord.start : 0;
    const wordPrefix = vals.slice(wordStart, cursor).join('');
    const prevChar = cursor > wordStart ? vals[cursor - 1] || '' : '';
    const expectedChar = answerChars[cursor] || '';
    return { expectedChar, prevChar, wordPrefix };
  };

  const flushImeBurst = () => {
    if (imeBurstTimerRef.current) {
      clearTimeout(imeBurstTimerRef.current);
      imeBurstTimerRef.current = null;
    }
    const burst = imeBurstTextRef.current;
    const bsCount = pendingBsCountRef.current;
    imeBurstTextRef.current = '';
    pendingBsCountRef.current = 0;

    if (!burst) {
      if (bsCount > 0) executeBackspace(bsCount);
      return;
    }

    const ctx = getContextForIme();
    const resolved = resolveImeBackspaceBurst(burst, bsCount, ctx);
    if (resolved.action === 'backspace_then_type') {
      executeBackspace(bsCount);
    }
    if (resolved.text) {
      applyTypedText(resolved.text);
    }
  };

  const queueDeferredBackspace = () => {
    pendingBsCountRef.current += 1;
    if (pendingBsTimerRef.current) clearTimeout(pendingBsTimerRef.current);
    // Defer 28ms: imperceptible to humans, catches UniKey/EVKey synthetic Backspace+char bursts (0-15ms)
    pendingBsTimerRef.current = setTimeout(() => {
      pendingBsTimerRef.current = null;
      if (imeBurstTextRef.current) {
        flushImeBurst();
      } else {
        const count = pendingBsCountRef.current;
        pendingBsCountRef.current = 0;
        if (count > 0) executeBackspace(count);
      }
    }, 28);
  };

  const ingestRawTextChunk = (rawChunk) => {
    if (!rawChunk || submitted) return;
    if (pendingBsCountRef.current > 0) {
      if (pendingBsTimerRef.current) {
        clearTimeout(pendingBsTimerRef.current);
        pendingBsTimerRef.current = null;
      }
      imeBurstTextRef.current += rawChunk;
      if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
      imeBurstTimerRef.current = setTimeout(flushImeBurst, 18);
      return;
    }
    const ctx = getContextForIme();
    const normalized = normalizeStandaloneTypedText(rawChunk, ctx);
    if (normalized) applyTypedText(normalized);
  };

  // ── DESKTOP NON-EDITABLE CATCHER HANDLERS (OS IME disabled by browser!) ───
  const handleDesktopKeyDown = (e) => {
    if (submitted || e.target === mobileInputRef.current) return;
    keydownConsumedRef.current = false;

    // Allow browser / app shortcuts (Alt+H, Alt+M, Ctrl+Space, Ctrl+V, Tab, etc.) to pass through
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') {
      return;
    }

    if (e.key === 'Backspace' || e.code === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      keydownConsumedRef.current = true;
      if (imeBurstTimerRef.current) {
        clearTimeout(imeBurstTimerRef.current);
        imeBurstTimerRef.current = null;
      }
      queueDeferredBackspace();
      return;
    }

    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      keydownConsumedRef.current = true;
      const cursor = computeActiveIdx(liveValuesRef.current);
      const atNextWordBoundary = partMeta.some((m) => m.pi > 0 && cursor === m.start);
      if (atNextWordBoundary) {
        HiSound.playKeyType('space');
      }
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
      return;
    }

    // Fallback if any OS/browser still emits Process/229 with a physical KeyA..KeyZ code
    if (
      (e.key === 'Process' || e.keyCode === 229) &&
      typeof e.code === 'string' &&
      /^Key([A-Z])$/.test(e.code)
    ) {
      e.preventDefault();
      e.stopPropagation();
      keydownConsumedRef.current = true;
      ingestRawTextChunk(e.code.slice(3).toLowerCase());
      return;
    }

    // Printable single character (ASCII a-z, 0-9, '-', "'", or UniKey Unicode char like 'á', 'ư', 'ô', 'đ')
    if (typeof e.key === 'string' && e.key.length === 1) {
      e.preventDefault();
      e.stopPropagation();
      keydownConsumedRef.current = true;
      ingestRawTextChunk(e.key);
    }
  };

  // Fallback for UniKey/EVKey KEYEVENTF_UNICODE (VK_PACKET -> WM_CHAR) when keydown had key='Unidentified'
  const handleDesktopKeyPress = (e) => {
    if (submitted || e.target === mobileInputRef.current || keydownConsumedRef.current) {
      keydownConsumedRef.current = false;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const ch = (typeof e.key === 'string' && e.key.length === 1)
      ? e.key
      : (e.charCode ? String.fromCharCode(e.charCode) : '');
    if (!ch) return;
    e.preventDefault();
    e.stopPropagation();
    ingestRawTextChunk(ch);
  };

  // ── MOBILE / TOUCH HIDDEN INPUT HANDLERS ──────────────────────────────────
  const SENTINEL = '\u200B';

  const resetNativeInput = (inputEl) => {
    if (!inputEl) return;
    inputEl.value = SENTINEL;
    try {
      inputEl.setSelectionRange?.(1, 1);
    } catch {
      // ignore selectionRange errors on unsupported inputs
    }
  };

  const handleMobileKeyDown = (e) => {
    if (submitted) return;
    if (e.key === 'Backspace' || e.code === 'Backspace') {
      e.preventDefault();
      if (isComposingRef.current) {
        executeBackspace(1);
        return;
      }
      queueDeferredBackspace();
      return;
    }
    if ((e.key === ' ' || e.code === 'Space') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const cursor = computeActiveIdx(liveValuesRef.current);
      const atNextWordBoundary = partMeta.some((m) => m.pi > 0 && cursor === m.start);
      if (atNextWordBoundary) HiSound.playKeyType('space');
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
    }
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
    composingTextRef.current = '';
  };

  const handleCompositionUpdate = (e) => {
    if (submitted) return;
    const nextText = String(e.data || '').replace(/\u200B/g, '');
    const ctx = getContextForIme();
    const delta = extractComposingDelta(composingTextRef.current, nextText, ctx);
    composingTextRef.current = nextText;
    if (delta) {
      applyTypedText(delta);
    }
  };

  const handleCompositionEnd = (e) => {
    const prevComposed = composingTextRef.current;
    isComposingRef.current = false;
    composingTextRef.current = '';
    // Suppress the trailing React ChangeEventPlugin onChange triggered right after compositionend
    suppressInputUntilRef.current = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 65;

    const finalText = String(e.data || '').replace(/\u200B/g, '');
    resetNativeInput(e.target);

    if (submitted) return;
    if (finalText && finalText !== prevComposed) {
      const ctx = getContextForIme();
      const delta = extractComposingDelta(prevComposed, finalText, ctx);
      if (delta) applyTypedText(delta);
    }
  };

  const handleMobileChange = (e) => {
    const raw = e.target.value;

    // Never mutate e.target.value mid-composition (prevents IME buffer corruption & char replay)
    if (isComposingRef.current || e.nativeEvent?.isComposing) {
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < suppressInputUntilRef.current) {
      resetNativeInput(e.target);
      return;
    }

    resetNativeInput(e.target);

    // Android/iOS soft-keyboard Backspace deletes the sentinel
    if (raw === '') {
      executeBackspace(1);
      return;
    }

    const stripped = raw.replace(/\u200B/g, '');
    if (!stripped) return;
    ingestRawTextChunk(stripped);
  };

  const handleDesktopPaste = (e) => {
    if (e.target === mobileInputRef.current) return;
    e.preventDefault();
    const pasted = e.clipboardData?.getData('text') || '';
    if (pasted) applyTypedText(pasted);
  };

  const handleMobilePaste = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pasted = e.clipboardData?.getData('text') || '';
    if (pasted) applyTypedText(pasted);
  };

  const handleContainerPointerDown = (e) => {
    if (submitted) return;
    const tappedWithFinger = e.pointerType === 'touch';
    if (tappedWithFinger !== isTouchMode) {
      setIsTouchMode(tappedWithFinger);
      if (inputRefs?.current) {
        inputRefs.current[0] = tappedWithFinger ? mobileInputRef.current : desktopCatcherRef.current;
      }
    }
    focusTypingTarget(tappedWithFinger);
  };

  const dataProps = { [dataAttrName]: 0 };

  return (
    <div
      ref={(el) => {
        desktopCatcherRef.current = el;
        if (!isTouchMode && inputRefs?.current) {
          inputRefs.current[0] = el;
        }
      }}
      tabIndex={submitted ? -1 : 0}
      role="group"
      aria-label="Nhập từng chữ cái của từ tiếng Anh"
      {...dataProps}
      onPointerDown={handleContainerPointerDown}
      onClick={() => focusTypingTarget(isTouchMode)}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (e.relatedTarget !== mobileInputRef.current && e.relatedTarget !== desktopCatcherRef.current) {
          setIsFocused(false);
        }
      }}
      onKeyDown={handleDesktopKeyDown}
      onKeyPress={handleDesktopKeyPress}
      onPaste={handleDesktopPaste}
      className="relative w-full py-2.5 sm:py-4 px-1.5 sm:px-3 mb-1 cursor-text select-none rounded-2xl transition-colors overflow-x-clip outline-none"
    >
      {/* Hidden native input ONLY used on touch/mobile devices to summon the virtual keyboard */}
      <input
        ref={(el) => {
          mobileInputRef.current = el;
          if (isTouchMode && inputRefs?.current) {
            inputRefs.current[0] = el;
          }
        }}
        type="text"
        defaultValue={SENTINEL}
        disabled={!!submitted}
        tabIndex={-1}
        aria-hidden={!isTouchMode}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        inputMode="text"
        onFocus={(e) => {
          setIsFocused(true);
          resetNativeInput(e.target);
        }}
        onBlur={(e) => {
          if (e.relatedTarget !== desktopCatcherRef.current) {
            setIsFocused(false);
          }
        }}
        onCompositionStart={handleCompositionStart}
        onCompositionUpdate={handleCompositionUpdate}
        onCompositionEnd={handleCompositionEnd}
        onChange={handleMobileChange}
        onKeyDown={handleMobileKeyDown}
        onPaste={handleMobilePaste}
        className="absolute left-1/2 top-1/2 w-px h-px opacity-0 pointer-events-none text-[16px]"
      />

      {/* Per-Word Groups, Each Divided into Per-Letter Underlines */}
      <div
        ref={rowRef}
        className={`flex flex-wrap items-end justify-center ${scale.wordGap} mx-auto max-w-full py-1`}
      >
        {partMeta.map((meta) => {
          const isWordDone = meta.part.split('').every((_, li) => Boolean(values[meta.start + li]));
          const isCurrentWord = !submitted && activeIdx >= meta.start && activeIdx <= meta.end;

          return (
            <div
              key={`${meta.pi}-${meta.part}`}
              onClick={(e) => {
                e.stopPropagation();
                focusTypingTarget(isTouchMode);
              }}
              aria-label={`Từ ${meta.pi + 1} gồm ${meta.length} chữ cái`}
              className={`inline-flex items-end justify-center ${scale.charGap} px-1 py-0.5 rounded-xl transition-opacity ${
                !submitted && !isWordDone && !isCurrentWord ? 'opacity-65' : 'opacity-100'
              }`}
            >
              {Array.from({ length: meta.length }).map((_, li) => {
                const flatIdx = meta.start + li;
                const val = values[flatIdx] || '';
                const isWrongHere = !submitted && wrongSlot && wrongSlot.idx === flatIdx;
                const isActiveSlot = !submitted && activeIdx === flatIdx;
                const isPulsed = hintPulseIdx === flatIdx;
                const displayChar = isWrongHere ? wrongSlot.char : val;

                let slotBorderClass = 'border-b-[2.5px] sm:border-b-[3px] transition-all duration-150 ';
                if (submitted) {
                  slotBorderClass += submitted.correct
                    ? 'border-[#2E3440]'
                    : 'border-[#D34E36]';
                } else if (isWrongHere) {
                  slotBorderClass += 'border-[#DE5D53]';
                } else if (isActiveSlot && isFocused) {
                  slotBorderClass += 'border-[#4C6EF5]';
                } else if (isActiveSlot) {
                  slotBorderClass += 'border-[#4C6EF5]/75';
                } else if (val) {
                  slotBorderClass += 'border-[#2E3440]';
                } else {
                  slotBorderClass += 'border-[#B9C0CE]';
                }

                let charColorClass = 'text-[#2B303A]';
                if (submitted) {
                  charColorClass = submitted.correct ? 'text-[#2B303A]' : 'text-[#D33A26]';
                } else if (isWrongHere) {
                  charColorClass = 'text-[#D33A26]';
                } else if (isPulsed) {
                  charColorClass = 'text-[#4C6EF5] scale-115';
                } else if (val) {
                  charColorClass = 'text-[#2B303A]';
                }

                return (
                  <div
                    key={isWrongHere ? `slot-${flatIdx}-wrong-${wrongSlot.seq}` : `slot-${flatIdx}`}
                    className={`relative inline-flex items-end justify-center pb-1.5 ${scale.slotSize} ${scale.text} font-nunito font-extrabold leading-none ${slotBorderClass} ${
                      isWrongHere ? 'hi-slot-wrong-pop' : ''
                    }`}
                  >
                    {displayChar ? (
                      <span className={`inline-block font-extrabold transition-transform duration-150 ${charColorClass}`}>
                        {displayChar}
                      </span>
                    ) : isActiveSlot ? (
                      <span
                        aria-hidden="true"
                        className={`inline-block w-[2.5px] sm:w-[3px] ${scale.caret} bg-[#2B5D9E] rounded-full mb-0.5 ${
                          isFocused ? 'hi-typing-caret' : 'opacity-45'
                        }`}
                      />
                    ) : (
                      <span className="opacity-0 select-none" aria-hidden="true">
                        a
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
