// src/components/learning/WordSlotsGrid.jsx
// Per-letter underline typing canvas grouped by word with instant per-character validation.
// Each character has its own underline slot; wrong letters turn red, shake/flash the card,
// and require typing a replacement letter before advancing to the next letter or next word.
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { HiSound } from '../../services/audioService.js';
import {
  cleanTypedChar,
  normalizeStandaloneTypedText,
  resolveImeBackspaceBurst,
  extractComposingDelta,
} from './typingImeUtils.js';

export { cleanTypedChar };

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

  // OS / Mobile IME composition tracking refs
  const isComposingRef = useRef(false);
  const composingTextRef = useRef('');
  const physicalImeKeyHandledRef = useRef(false);

  useEffect(() => {
    HiSound.preloadTypingSounds?.();
    return () => {
      if (pendingBsTimerRef.current) clearTimeout(pendingBsTimerRef.current);
      if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
    };
  }, []);

  // Reset transient IME buffers whenever the target word changes or answer submits
  useEffect(() => {
    if (pendingBsTimerRef.current) clearTimeout(pendingBsTimerRef.current);
    if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
    pendingBsTimerRef.current = null;
    imeBurstTimerRef.current = null;
    pendingBsCountRef.current = 0;
    imeBurstTextRef.current = '';
    isComposingRef.current = false;
    composingTextRef.current = '';
    physicalImeKeyHandledRef.current = false;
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

  const focusNativeInput = () => {
    if (submitted) return;
    const inp = inputRefs?.current?.[0];
    if (inp) {
      inp.focus({ preventScroll: true });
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
    // Defer 28ms: imperceptible to humans, but catches UniKey/EVKey synthetic Backspace+char bursts (0-15ms)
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

  const handleKeyDown = (e) => {
    if (submitted) return;

    const isImeKeyEvent = Boolean(e.isComposing || e.key === 'Process' || e.keyCode === 229);

    if (e.key === 'Backspace' || e.code === 'Backspace') {
      e.preventDefault();
      if (isComposingRef.current && physicalImeKeyHandledRef.current) {
        executeBackspace(1);
        return;
      }
      // If an IME burst was already being buffered and another BS arrives, keep batching
      if (imeBurstTimerRef.current) {
        clearTimeout(imeBurstTimerRef.current);
        imeBurstTimerRef.current = null;
      }
      queueDeferredBackspace();
      return;
    }

    // Desktop native OS IME (e.g. Windows built-in Vietnamese Telex): intercept physical letter keys
    // directly via e.code so English letters never get swallowed or rewritten into accented vowels.
    if (
      isImeKeyEvent &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      typeof e.code === 'string' &&
      /^Key([A-Z])$/.test(e.code)
    ) {
      const physicalLetter = e.code.slice(3).toLowerCase();
      physicalImeKeyHandledRef.current = true;
      applyTypedText(physicalLetter);
      return;
    }

    if (!isImeKeyEvent) {
      physicalImeKeyHandledRef.current = false;
    }

    if ((e.key === ' ' || e.code === 'Space') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const cursor = computeActiveIdx(liveValuesRef.current);
      const atNextWordBoundary = partMeta.some((m) => m.pi > 0 && cursor === m.start);
      if (atNextWordBoundary) {
        HiSound.playKeyType('space');
      }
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
    // If desktop physical key already applied the raw ASCII letter in keydown, skip duplicate IME echo
    if (physicalImeKeyHandledRef.current) return;

    const nextText = String(e.data || '').replace(/\u200B/g, '');
    const ctx = getContextForIme();
    const delta = extractComposingDelta(composingTextRef.current, nextText, ctx);
    composingTextRef.current = nextText;
    if (delta) {
      applyTypedText(delta);
    }
  };

  const handleCompositionEnd = (e) => {
    const wasPhysical = physicalImeKeyHandledRef.current;
    const prevComposed = composingTextRef.current;
    isComposingRef.current = false;
    composingTextRef.current = '';
    physicalImeKeyHandledRef.current = false;

    const finalText = String(e.data || '').replace(/\u200B/g, '');
    resetNativeInput(e.target);

    if (submitted || wasPhysical) return;
    if (finalText && finalText !== prevComposed) {
      const ctx = getContextForIme();
      const delta = extractComposingDelta(prevComposed, finalText, ctx);
      if (delta) applyTypedText(delta);
    }
  };

  const handleChange = (e) => {
    const raw = e.target.value;

    // While OS/mobile IME is actively composing, DO NOT mutate e.target.value mid-composition
    // (mutating breaks OS IME buffers and causes previous letters to replay on the next keystroke).
    if (isComposingRef.current || e.nativeEvent?.isComposing) {
      return;
    }

    // If desktop physical IME key already processed this keystroke in keydown, consume quietly
    if (physicalImeKeyHandledRef.current) {
      physicalImeKeyHandledRef.current = false;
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

    // If a Backspace fired within the last 28ms, this is likely a UniKey/EVKey rewrite burst
    // (e.g. BS + 'á', or BS + BS + 'ẻ' + 'a', or BS + 'as' for Telex undo). Buffer briefly to decode whole burst!
    if (pendingBsCountRef.current > 0) {
      if (pendingBsTimerRef.current) {
        clearTimeout(pendingBsTimerRef.current);
        pendingBsTimerRef.current = null;
      }
      imeBurstTextRef.current += stripped;
      if (imeBurstTimerRef.current) clearTimeout(imeBurstTimerRef.current);
      imeBurstTimerRef.current = setTimeout(flushImeBurst, 18);
      return;
    }

    const ctx = getContextForIme();
    const normalized = normalizeStandaloneTypedText(stripped, ctx);
    if (!normalized) return;
    applyTypedText(normalized);
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData?.getData('text') || '';
    if (pasted) applyTypedText(pasted);
  };

  const dataProps = { [dataAttrName]: 0 };

  return (
    <div
      className="relative w-full py-2.5 sm:py-4 px-1.5 sm:px-3 mb-1 cursor-text select-none rounded-2xl transition-colors overflow-x-clip"
      onClick={focusNativeInput}
    >
      {/* Single hidden native input with sentinel for bulletproof Desktop + Mobile typing & Backspace */}
      <input
        ref={(el) => {
          if (inputRefs?.current) {
            inputRefs.current[0] = el;
          }
        }}
        type="text"
        defaultValue={SENTINEL}
        disabled={!!submitted}
        {...dataProps}
        aria-label="Nhập từng chữ cái của từ tiếng Anh"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        inputMode="text"
        onFocus={(e) => {
          setIsFocused(true);
          e.target.value = SENTINEL;
          try {
            e.target.setSelectionRange?.(1, 1);
          } catch {
            // ignore selectionRange errors
          }
        }}
        onBlur={() => setIsFocused(false)}
        onCompositionStart={handleCompositionStart}
        onCompositionUpdate={handleCompositionUpdate}
        onCompositionEnd={handleCompositionEnd}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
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
                focusNativeInput();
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
