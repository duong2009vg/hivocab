// src/components/learning/ExerciseListen.jsx
// Listen & type exercise — Compact Crayon card + separated multi-word trays

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AlertTriangle, Lightbulb, Eye, RotateCcw, Volume2 } from 'lucide-react';
import ExerciseResultModal from './ExerciseResultModal.jsx';
import WordSlotsGrid, { cleanTypedChar } from './WordSlotsGrid.jsx';
import { buildTypedAnswerForParts, formatTypedDisplayForParts } from './letterSlotUtils.js';
import { HiSound } from '../../services/audioService.js';

export default function ExerciseListen({ item, onSubmit, onNext, speakWord, onReport, sessionInfo }) {
  const d = item?.exerciseData || {};
  const answer = (d.answer || '').trim();
  const answerParts = useMemo(
    () => (d.answerParts?.length ? d.answerParts : answer.split(/\s+/).filter(Boolean)),
    [d.answerParts, answer]
  );
  const answerChars = useMemo(() => answerParts.join('').split(''), [answerParts]);
  const totalLetters = d.letters || answerChars.length;

  const boxes = useMemo(
    () => answerParts.flatMap((part, pi) => [...part].map((_, li) => ({ partIdx: pi, letterIdx: li }))),
    [answerParts]
  );

  const [values, setValues] = useState(() => boxes.map(() => ''));
  const [hintLevel, setHintLevel] = useState(0);
  const [submitted, setSubmitted] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [showMeaning, setShowMeaning] = useState(false);
  const [currentSpeed, setCurrentSpeed] = useState(1.0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [hintPulseIdx, setHintPulseIdx] = useState(null);
  const [wrongSlot, setWrongSlot] = useState(null); // { idx, char, seq }
  const cardRef = useRef(null);
  const inputRefs = useRef([]);
  const valuesRef = useRef(values);
  const completeTimerRef = useRef(null);
  const shakeTimerRef = useRef(null);
  valuesRef.current = values;

  const currentNum = sessionInfo?.currentNum ?? 1;

  // Auto-play audio on new item
  useEffect(() => {
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    cardRef.current?.classList.remove('hi-card-wrong-shake');
    const empty = boxes.map(() => '');
    setValues(empty);
    valuesRef.current = empty;
    setHintLevel(0);
    setSubmitted(null);
    setShowResultModal(false);
    setShowMeaning(false);
    setAutoplayBlocked(false);
    setHintPulseIdx(null);
    setWrongSlot(null);
    const t = setTimeout(() => handlePlay(1.0, true), 350);
    return () => {
      clearTimeout(t);
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.word?.id || item?.word?.wordId, currentNum]);

  function handlePlay(rate = 1.0, isAuto = false) {
    setCurrentSpeed(rate);
    setIsPlayingAudio(true);
    setAutoplayBlocked(false);
    const word = d.wordToSpeak || d.answer || '';
    try {
      if (speakWord) {
        speakWord(word, rate);
      } else if (window.HiAudio?.playWord) {
        const played = window.HiAudio.playWord(word, rate);
        if (played === false && isAuto) {
          setAutoplayBlocked(true);
        }
      } else if ('speechSynthesis' in window) {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(word);
        u.lang = 'en-US';
        u.rate = rate;
        window._activeUtterance = u;
        u.onend = () => {
          setIsPlayingAudio(false);
          if (window._activeUtterance === u) window._activeUtterance = null;
        };
        u.onerror = () => {
          setIsPlayingAudio(false);
          if (window._activeUtterance === u) window._activeUtterance = null;
          if (isAuto) setAutoplayBlocked(true);
        };
        window.speechSynthesis.speak(u);
      }
    } catch (_) {
      if (isAuto) setAutoplayBlocked(true);
    }
    setTimeout(() => setIsPlayingAudio(false), 900);

    // Focus typing canvas input gently without stealing scroll
    setTimeout(() => {
      const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
      if (activeEl && activeEl.dataset?.listenIndex !== undefined) return;
      inputRefs.current[0]?.focus({ preventScroll: true });
    }, 360);
  }

  const handleCompleteAnswer = useCallback(
    (completedValues) => {
      if (submitted) return;
      const typed = buildTypedAnswerForParts(answerParts, completedValues);
      const r = onSubmit(typed);
      setSubmitted(r);
      setWrongSlot(null);
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
      completeTimerRef.current = setTimeout(() => {
        setShowResultModal(true);
      }, 180);
    },
    [submitted, answerParts, onSubmit]
  );

  const handleWrongChar = useCallback((idx, char) => {
    setWrongSlot((prev) => ({ idx, char, seq: (prev?.seq || 0) + 1 }));
    const cardEl = cardRef.current;
    if (cardEl) {
      if (typeof cardEl.animate === 'function') {
        cardEl.animate(
          [
            { borderColor: '#DE5D53', boxShadow: '0 0 0 5px rgba(222, 93, 83, 0.26), 0 4px 0 #B83822', backgroundColor: '#FFF5F3' },
            { borderColor: '#DE5D53', boxShadow: '0 0 0 2px rgba(222, 93, 83, 0.12), 0 4px 0 #DE5D53', backgroundColor: '#FFFAF9', offset: 0.6 },
            { borderColor: '#3D352E', boxShadow: '0 4px 0 #3D352E', backgroundColor: '#FFFFFF' },
          ],
          { duration: 460, easing: 'ease-out' }
        );
      } else {
        cardEl.classList.remove('hi-card-wrong-shake');
        void cardEl.offsetWidth;
        cardEl.classList.add('hi-card-wrong-shake');
        if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = setTimeout(() => {
          cardEl.classList.remove('hi-card-wrong-shake');
        }, 500);
      }
    }
  }, []);

  // Smart hint: fills the first remaining letter and clears any wrong red char on it
  const handleRevealHint = useCallback(() => {
    if (submitted || answerChars.length === 0) return;

    const latestVals = valuesRef.current;
    const targetIdx = answerChars.findIndex(
      (ch, idx) => cleanTypedChar(latestVals[idx]).toLowerCase() !== cleanTypedChar(ch).toLowerCase()
    );
    if (targetIdx === -1) return;

    const revealedChar = answerChars[targetIdx] || '';
    const nextValues = [...latestVals];
    nextValues[targetIdx] = revealedChar;

    let nextIdx = targetIdx + 1;
    while (nextIdx < answerChars.length && !cleanTypedChar(answerChars[nextIdx])) {
      nextValues[nextIdx] = answerChars[nextIdx];
      nextIdx += 1;
    }

    setValues(nextValues);
    setWrongSlot(null);
    setHintLevel((h) => h + 1);
    setHintPulseIdx(targetIdx);
    HiSound.playKeyType('hint');
    setTimeout(() => setHintPulseIdx((curr) => (curr === targetIdx ? null : curr)), 450);

    const nextPending = answerChars.findIndex(
      (ch, idx) =>
        cleanTypedChar(ch) &&
        cleanTypedChar(nextValues[idx]).toLowerCase() !== cleanTypedChar(ch).toLowerCase()
    );

    if (nextPending === -1) {
      handleCompleteAnswer(nextValues);
      return;
    }

    setTimeout(() => {
      inputRefs.current[0]?.focus({ preventScroll: true });
    }, 30);
  }, [submitted, answerChars, handleCompleteAnswer]);

  // PC keyboard shortcuts (works inside or outside input cleanly without double firing)
  useEffect(() => {
    function onKey(e) {
      if (showResultModal) return;

      // Global inside & outside input: Tab = 0.8x slow listen, Ctrl+Space = replay current speed
      if (e.key === 'Tab') {
        e.preventDefault();
        handlePlay(0.8, false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === ' ' || e.code === 'Space')) {
        e.preventDefault();
        handlePlay(currentSpeed, false);
        return;
      }
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        handleRevealHint();
        return;
      }
      if (e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        setShowMeaning((m) => !m);
        return;
      }

      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handlePlay(currentSpeed, false);
      } else if (e.key === '1') {
        e.preventDefault();
        handleRevealHint();
      } else if (e.key === '2') {
        e.preventDefault();
        setShowMeaning((m) => !m);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, currentSpeed, showResultModal, handleRevealHint]);

  const handleModalContinue = useCallback(() => {
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    setShowResultModal(false);
    setValues(boxes.map(() => ''));
    setSubmitted(null);
    setHintLevel(0);
    setWrongSlot(null);
    onNext?.();
  }, [boxes, onNext]);

  const handleClearAll = useCallback(() => {
    if (submitted) return;
    HiSound.playKeyType('backspace');
    setValues(boxes.map(() => ''));
    setWrongSlot(null);
    setTimeout(() => {
      inputRefs.current[0]?.focus({ preventScroll: true });
    }, 30);
  }, [submitted, boxes]);

  const userTypedDisplay = formatTypedDisplayForParts(answerParts, values);
  const hasAnyInput = values.some(Boolean) || Boolean(wrongSlot);
  const canHint =
    !submitted &&
    answerChars.some((ch, idx) => cleanTypedChar(values[idx]).toLowerCase() !== cleanTypedChar(ch).toLowerCase());

  return (
    <div className="w-full flex flex-col items-center justify-center select-none font-nunito py-1 sm:py-2 px-2 sm:px-4">
      {/* ── Viewport-Adaptive Spacious Crayon Card (fits cleanly in every viewport height) ── */}
      <div
        ref={cardRef}
        className="w-full max-w-4xl max-h-[calc(100dvh-10rem)] sm:max-h-[calc(100dvh-9.5rem)] overflow-y-auto bg-white border-2 border-[#3D352E] rounded-3xl shadow-[0_4px_0px_#3D352E] px-4 sm:px-9 py-4 sm:py-6 flex flex-col items-center relative transition-colors"
      >
        {/* Top Mascot Guidance & Report Header */}
        <div className="w-full flex items-center justify-between gap-2 pb-2.5 mb-3.5 sm:mb-4 border-b-2 border-[#EFE8DC]">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-400/50 text-blue-700 text-xs font-bold min-w-0">
            <span className="w-4 h-4 rounded-full overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/mascot/mascot_cozy.png"
                alt="Bé hổ"
                className="w-full h-full object-contain mix-blend-multiply"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </span>
            <span className="truncate">
              {answerParts.length > 1
                ? `Churbito: Nghe & gõ ${answerParts.length} từ (${answerParts.map((p) => p.length).join(' + ')} chữ)`
                : `Churbito: Nghe & gõ lại từ tiếng Anh (${totalLetters} ký tự)`}
            </span>
          </div>

          {onReport && (
            <button
              type="button"
              onClick={onReport}
              className="text-stone-400 hover:text-stone-700 text-xs transition cursor-pointer px-1.5 py-0.5 rounded-lg hover:bg-stone-50 shrink-0"
              title="Báo cáo câu hỏi"
            >
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Báo lỗi
              </span>
            </button>
          )}
        </div>

        {/* Visual Fallback Button when browser autoplay is blocked */}
        {autoplayBlocked && (
          <div className="mb-3 animate-bounce">
            <button
              type="button"
              onClick={() => handlePlay(currentSpeed, false)}
              className="px-4 py-1.5 bg-amber-100 hover:bg-amber-200 border-2 border-[#2B2523] rounded-full text-amber-900 font-bold text-xs flex items-center gap-1.5 shadow-[2px_2px_0px_#2B2523] cursor-pointer"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Chạm để nghe phát âm</span>
            </button>
          </div>
        )}

        {/* ── Audio Studio Pod (Speaker + IPA + Speed Controls) ── */}
        <div className="w-full max-w-xl bg-[#FAF5EB] border-2 border-[#3D352E] rounded-3xl px-5 sm:px-6 py-3.5 sm:py-4 mb-2 shadow-[0_3px_0px_#3D352E] flex items-center justify-between gap-3.5">
          {/* Left: Play Speaker Button */}
          <button
            type="button"
            onClick={() => handlePlay(currentSpeed, false)}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#557A46] hover:bg-[#496A3B] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0 group ${
              isPlayingAudio ? 'scale-105 ring-4 ring-[#557A46]/25' : ''
            }`}
            title="Bấm để nghe phát âm"
            aria-label="Phát âm từ vựng"
          >
            <svg
              className="w-6 h-6 sm:w-7 sm:h-7 text-white drop-shadow-sm group-hover:scale-110 transition-transform"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4a2 2 0 00-2 2v5a2 2 0 002 2h2.44l4.5 4.5c.944.945 2.56.276 2.56-1.06V4.06zM18.5 12A6.49 6.49 0 0017 7.75a1 1 0 10-1.414 1.414A4.49 4.49 0 0116.5 12c0 1.2-.47 2.29-1.236 3.107a1 1 0 101.442 1.386A6.49 6.49 0 0018.5 12zm3 0c0-3.32-1.72-6.24-4.32-7.9a1 1 0 10-1.08 1.68 7.48 7.48 0 013.4 6.22c0 2.54-1.26 4.79-3.18 6.13a1 1 0 101.16 1.63A9.48 9.48 0 0021.5 12z" />
            </svg>
          </button>

          {/* Center: Phonetic + POS */}
          <div className="flex-1 min-w-0 text-center">
            {d.phonetic ? (
              <div className="text-lg sm:text-2xl font-black tracking-wider text-[#1E1A18] font-mono truncate select-text">
                /{d.phonetic}/
              </div>
            ) : (
              <div className="text-base sm:text-lg font-extrabold text-[#1E1A18] truncate">
                Nghe &amp; gõ chính xác
              </div>
            )}
            <div className="flex items-center justify-center gap-1.5 mt-1 text-xs font-semibold text-stone-500">
              {(item?.word?.pos || d.pos) && (
                <span className="px-2 py-0.5 bg-white border border-stone-300 rounded-md text-stone-700 font-bold">
                  {item?.word?.pos || d.pos}
                </span>
              )}
              <span>{answerParts.length > 1 ? `Cụm ${answerParts.length} từ` : 'Bấm loa để nghe lại'}</span>
            </div>
          </div>

          {/* Right: 1.0x / 0.8x Segmented Speed Controls */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-full border-2 border-[#3D352E] shrink-0">
            <button
              type="button"
              onClick={() => handlePlay(1.0, false)}
              className={`px-2.5 py-1.5 rounded-full font-bold text-xs transition-all cursor-pointer ${
                currentSpeed === 1.0
                  ? 'bg-[#3D6130] text-white shadow-2xs'
                  : 'text-[#3D352E] hover:bg-[#FAF5EB]'
              }`}
              title="Tốc độ chuẩn 1.0x"
            >
              1.0x
            </button>
            <button
              type="button"
              onClick={() => handlePlay(0.8, false)}
              className={`px-2.5 py-1.5 rounded-full font-bold text-xs transition-all cursor-pointer ${
                currentSpeed === 0.8
                  ? 'bg-[#DE5D53] text-white shadow-2xs'
                  : 'text-[#3D352E] hover:bg-[#FAF5EB]'
              }`}
              title="Đọc chậm 0.8x (Phím Tab)"
            >
              0.8x
            </button>
          </div>
        </div>

        {/* Meaning prompt if user toggles "Xem nghĩa" */}
        {showMeaning && (
          <div className="mt-2.5 px-5 py-2.5 bg-amber-50/90 border-2 border-dashed border-amber-400 rounded-2xl text-xl sm:text-2xl text-[#2B303A] text-center font-extrabold animate-fade-in max-w-2xl w-full">
            {d.meaning || d.meaningHint || '...'}
          </div>
        )}

        {/* ── Per-Letter Underline Typing Canvas with Instant Validation ── */}
        <WordSlotsGrid
          answerParts={answerParts}
          totalBoxes={boxes.length}
          values={values}
          submitted={submitted}
          hintPulseIdx={hintPulseIdx}
          wrongSlot={wrongSlot}
          inputRefs={inputRefs}
          dataAttrName="data-listen-index"
          onSetValues={setValues}
          onWrongChar={handleWrongChar}
          onClearWrongSlot={() => setWrongSlot(null)}
          onComplete={handleCompleteAnswer}
        />

        {/* ── Unified Action Toolbar (Hint + Meaning + Clear) ── */}
        <div className="flex items-center justify-center gap-2.5 flex-wrap mb-1">
          <button
            type="button"
            onClick={handleRevealHint}
            disabled={!canHint}
            title="Điền chữ cái kế tiếp còn thiếu (Alt+H)"
            className="px-3.5 py-1.5 bg-[#FAF5EB] border-2 border-[#3D352E] rounded-full flex items-center gap-1.5 font-bold text-xs text-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:bg-[#F3ECE0] cursor-pointer active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[#DE5D53] inline shrink-0" />
            <span>Gợi ý ({hintLevel}/{totalLetters})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMeaning((m) => !m)}
            title="Ẩn/hiện nghĩa tiếng Việt (Alt+M)"
            className={`px-3.5 py-1.5 border-2 border-[#3D352E] rounded-full flex items-center gap-1.5 font-bold text-xs shadow-[0_2px_0px_#3D352E] cursor-pointer active:translate-y-0.5 transition-colors ${
              showMeaning
                ? 'bg-[#3D6130] text-white'
                : 'bg-white text-[#3D352E] hover:bg-[#FAF5EB]'
            }`}
          >
            <Eye className="w-3.5 h-3.5 inline shrink-0" />
            <span>{showMeaning ? 'Ẩn nghĩa' : 'Xem nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={!hasAnyInput || !!submitted}
            title="Xóa toàn bộ chữ đã nhập"
            className="px-3.5 py-1.5 bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] rounded-full flex items-center gap-1.5 font-bold text-xs text-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5 inline shrink-0" />
            <span>Làm lại</span>
          </button>
        </div>
      </div>

      {/* Compact 1-Line Keyboard Shortcuts Below Card - Tall Desktop Screens Only */}
      <p className="mt-2.5 hidden [@media(min-height:740px)_and_(min-width:640px)]:flex text-[11px] font-semibold text-stone-600 text-center items-center flex-wrap justify-center gap-2 font-quicksand">
        <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2B2523]/25 shadow-2xs">
          Gõ đúng từng chữ cái để hoàn thành
        </span>
        <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2B2523]/25 shadow-2xs">
          <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded text-[10px] font-mono font-bold text-stone-800">
            Tab
          </kbd>
          nghe chậm 0.8x
        </span>
        <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2B2523]/25 shadow-2xs">
          <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded text-[10px] font-mono font-bold text-stone-800">
            Ctrl+Space
          </kbd>
          nghe lại
        </span>
        <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#2B2523]/25 shadow-2xs">
          <kbd className="px-1 py-0.2 bg-stone-100 border border-stone-400 rounded text-[10px] font-mono font-bold text-stone-800">
            Alt+H
          </kbd>
          gợi ý
        </span>
      </p>

      {/* ── Modern Bottom Sheet Result Notification Modal ── */}
      <ExerciseResultModal
        isOpen={showResultModal}
        isCorrect={!!submitted?.correct}
        word={d.answer}
        phonetic={d.phonetic}
        pos={item?.word?.pos || d.pos}
        meaning={
          item?.word?.meaning ||
          d.meaning ||
          (d.meaningHint ? d.meaningHint.replace(/^Điền từ tiếng Anh có nghĩa:\s*"|"$/g, '') : '')
        }
        exampleSentence={item?.word?.example_sentence || item?.word?.exampleSentence || d.sentence}
        notes={item?.word?.notes || d.notes}
        userAnswer={userTypedDisplay}
        onContinue={handleModalContinue}
        onReport={onReport}
      />
    </div>
  );
}
