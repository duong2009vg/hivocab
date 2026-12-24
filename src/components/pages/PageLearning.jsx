// src/components/pages/PageLearning.jsx
// 100% Pure React implementation with Stitch Crayon Picture Book aesthetic
// Loads words from window globals or directly from db.js via getWordsInLesson / getWordsInPassage / getWordsDueForReview.

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useStudySession } from '../../hooks/useStudySession.js';
import { useRoute } from '../../router/RouteContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { getWordsInLesson, getWordsInPassage, getWordsDueForReview } from '../../services/db.js';
import {
  buildLessonSessionKey,
  selectLessonWordsToStudy,
} from '../../utils/lessonProgress.js';
import { registerReportContext } from '../../utils/browserLogger.js';
import { Compass, Home, Sparkles, AlertTriangle, MoreHorizontal, Volume2, VolumeX, ArrowLeftRight, Flag, X } from 'lucide-react';
import { CrayonDialog, CrayonSheet } from '../ui/crayon/index.jsx';
import ExerciseFlashcard  from '../learning/ExerciseFlashcard.jsx';
import ExerciseMCQ        from '../learning/ExerciseMCQ.jsx';
import ExerciseFill       from '../learning/ExerciseFill.jsx';
import ExerciseListen     from '../learning/ExerciseListen.jsx';
import ExerciseHangman    from '../learning/ExerciseHangman.jsx';
import ExerciseCompleted  from '../learning/ExerciseCompleted.jsx';

// Mode index → allowedType mapping
const MODE_TYPE_MAP = {
  0: 'flashcard',
  1: 'mcq',
  2: 'fill',
  3: 'listen',
  4: 'hangman',
};

// Activity title mapping
const ACTIVITY_TITLE_MAP = {
  flashcard: 'BÀI TẬP: THẺ GHI NHỚ',
  mcq: 'BÀI TẬP: TRẮC NGHIỆM TỪ VỰNG',
  fill: 'BÀI TẬP: ĐIỀN TỪ',
  listen: 'BÀI TẬP: LUYỆN NGHE & ĐIỀN TỪ',
  hangman: 'GAME: HANGMAN ĐOÁN TỪ',
};

export function PageLearning() {
  const { navigateTo } = useRoute();
  const { openModal } = useModal();
  const {
    currentItem,
    isComplete,
    progress,
    session,
    lastXpResult,
    flashcardMode,
    setFlashcardMode,
    startSession,
    rateFlashcard,
    submitAnswer,
    nextQuestion,
    speakWord,
    endSession,
  } = useStudySession();

  const [soundMuted, setSoundMuted] = useState(false);
  const [isLoadingWords, setIsLoadingWords] = useState(true);
  const [noWordsToStudy, setNoWordsToStudy] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [hangmanStreak, setHangmanStreak] = useState(0);
  const [hangmanBestStreak, setHangmanBestStreak] = useState(() => {
    try {
      return Number(localStorage.getItem('hivocab_hangman_best_streak') || 0) || 0;
    } catch (_) {
      return 0;
    }
  });
  const initialized = useRef(false);

  useEffect(() => {
    return registerReportContext('learning', () => ({
      exerciseType: currentItem?.type || null,
      word: currentItem?.word?.word || currentItem?.exerciseData?.answer || null,
      wordId: currentItem?.word?.id || currentItem?.word?.wordId || null,
      topicId: session?.topicId || currentItem?.word?.topic_id || null,
      progress: progress ? `${progress.current || 0}/${progress.total || 0}` : null,
      flashcardMode,
      isComplete: Boolean(isComplete),
      isLoadingWords: Boolean(isLoadingWords),
    }));
  }, [currentItem, session?.topicId, progress, flashcardMode, isComplete, isLoadingWords]);

  const handleHangmanStreakResult = useCallback((won) => {
    if (won) {
      setHangmanStreak((prev) => {
        const next = prev + 1;
        setHangmanBestStreak((best) => {
          const updatedBest = Math.max(best, next);
          try {
            localStorage.setItem('hivocab_hangman_best_streak', String(updatedBest));
          } catch (_) {}
          return updatedBest;
        });
        return next;
      });
    } else {
      setHangmanStreak(0);
    }
  }, []);

  // ── Init: load words ────────────────────────────────────────────────────────
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    async function initSession() {
      setIsLoadingWords(true);
      setNoWordsToStudy(false);

      // 1. Try reading saved session config from sessionStorage
      let savedConfig = null;
      if (typeof window !== 'undefined') {
        try {
          const raw = sessionStorage.getItem('hivocab_study_session_config');
          if (raw) {
            savedConfig = JSON.parse(raw);
          }
        } catch (e) {
          console.warn('[PageLearning] Failed to parse hivocab_study_session_config:', e);
        }
      }

      // 2. Resolve modeIndex (window global has precedence if set; fallback to savedConfig)
      let modeIndex = null;
      if (typeof window !== 'undefined' && window._practiceMode !== undefined && window._practiceMode !== null) {
        modeIndex = window._practiceMode;
      } else if (savedConfig && savedConfig.modeIndex !== undefined && savedConfig.modeIndex !== null) {
        modeIndex = savedConfig.modeIndex;
        if (typeof window !== 'undefined') {
          window._practiceMode = modeIndex;
        }
      }

      const allowedType = modeIndex !== null ? (MODE_TYPE_MAP[modeIndex] || null) : null;

      // 3. Resolve flashcardMode
      let mode = typeof window !== 'undefined' ? window._flashcardMode : null;
      if (!mode && savedConfig?.flashcardMode) {
        mode = savedConfig.flashcardMode;
      }
      if (!mode) {
        try { mode = localStorage.getItem('hivocab_flashcard_mode'); } catch (_) {}
      }
      mode = (mode === 'vi_en' || mode === 'en_vi') ? mode : 'en_vi';
      if (typeof window !== 'undefined') {
        window._flashcardMode = mode;
      }

      // 4. Resolve words, distractor pool & resumeKey
      let words = typeof window !== 'undefined'
        ? (window._currentLessonWords || window._currentSessionWords || [])
        : [];
      let distractorPool = typeof window !== 'undefined'
        ? (window._currentLessonDistractorPool || savedConfig?.distractorPool || null)
        : (savedConfig?.distractorPool || null);
      let resumeKey = typeof window !== 'undefined'
        ? (window._currentLessonResumeKey ?? savedConfig?.resumeKey ?? null)
        : (savedConfig?.resumeKey ?? null);

      // Restore words from sessionStorage if window globals were erased by reload
      if ((!words || words.length === 0) && savedConfig?.words && savedConfig.words.length > 0) {
        words = savedConfig.words;
        if (typeof window !== 'undefined') {
          window._currentLessonWords = words;
        }
      }

      // 5. Fallback database fetch if words are still empty
      if (!words || words.length === 0) {
        let topicId = typeof window !== 'undefined' ? window._currentTopicId : null;
        let lessonIdx = typeof window !== 'undefined' ? (window._currentLessonIndex ?? 0) : 0;
        let passageId = typeof window !== 'undefined' ? window._currentPassageId : null;

        if (savedConfig) {
          if (!topicId && savedConfig.topicId) topicId = savedConfig.topicId;
          if (!passageId && savedConfig.passageId) passageId = savedConfig.passageId;
          if (savedConfig.lessonIndex !== undefined) lessonIdx = savedConfig.lessonIndex;
        }

        if (!topicId && !passageId && typeof window !== 'undefined') {
          try {
            const savedState = JSON.parse(sessionStorage.getItem('hi_current_lesson_state') || '{}');
            if (savedState.passageId) passageId = savedState.passageId;
            if (savedState.topicId) topicId = savedState.topicId;
            if (typeof savedState.lessonIndex === 'number') lessonIdx = savedState.lessonIndex;
          } catch (_) {}
        }

        try {
          if (passageId) {
            const fullPassageWords = await getWordsInPassage(passageId);
            resumeKey = buildLessonSessionKey({ topicId, passageId, lessonIndex: lessonIdx, modeIndex });
            const sel = selectLessonWordsToStudy(fullPassageWords, { lessonKey: resumeKey });
            words = sel.wordsToStudy;
            distractorPool = fullPassageWords;
          } else if (topicId) {
            const fullLessonWords = await getWordsInLesson(topicId, lessonIdx);
            resumeKey = buildLessonSessionKey({ topicId, passageId: null, lessonIndex: lessonIdx, modeIndex });
            const sel = selectLessonWordsToStudy(fullLessonWords, { lessonKey: resumeKey });
            words = sel.wordsToStudy;
            distractorPool = fullLessonWords;
          } else {
            // General SRS review session
            words = await getWordsDueForReview(50);
          }
        } catch (err) {
          console.warn('[PageLearning] Failed to fetch fallback words:', err);
        }
      }

      if (words && words.length > 0) {
        try {
          sessionStorage.setItem(
            'hivocab_study_session_config',
            JSON.stringify({
              modeIndex,
              allowedType,
              flashcardMode: mode,
              words,
              distractorPool: distractorPool || words,
              resumeKey: resumeKey || null,
              topicId: typeof window !== 'undefined' ? window._currentTopicId : (savedConfig?.topicId || null),
              passageId: typeof window !== 'undefined' ? window._currentPassageId : (savedConfig?.passageId || null),
              lessonIndex: typeof window !== 'undefined' ? (window._currentLessonIndex ?? 0) : (savedConfig?.lessonIndex ?? 0),
              timestamp: Date.now(),
            })
          );
        } catch (_) {}

        startSession(words, allowedType, mode, {
          distractorPool: distractorPool || words,
          resumeKey: resumeKey || null,
        });
        setIsLoadingWords(false);
      } else {
        setIsLoadingWords(false);
        setNoWordsToStudy(true);
      }
    }

    initSession();
  }, [startSession]);

  // ── Sound mute ─────────────────────────────────────────────────────────────
  const handleToggleSound = useCallback(() => {
    setSoundMuted((m) => {
      const next = !m;
      if (typeof window !== 'undefined' && window.HiSound?.setMuted) {
        window.HiSound.setMuted(next);
      }
      return next;
    });
  }, []);

  // ── Report error ────────────────────────────────────────────────────────────
  const handleReport = useCallback(() => {
    const wordObj = currentItem?.word;
    const wordText = wordObj?.word || '';
    openModal('bugReport', {
      initialType: 'bug',
      feature: 'Luyện tập từ vựng',
      title: wordText ? `Báo lỗi từ: "${wordText}"` : 'Báo lỗi câu hỏi từ vựng',
      contextData: {
        word: wordText,
        meaning: wordObj?.meaning || '',
        phonetic: wordObj?.phonetic || '',
        exerciseType: currentItem?.exerciseType || '',
        queueIndex: session?.queueIndex,
      },
    });
  }, [currentItem, session?.queueIndex, openModal]);

  // ── Go home ─────────────────────────────────────────────────────────────────
  const goHome = useCallback(async () => {
    await endSession();
    try {
      sessionStorage.removeItem('hivocab_study_session_config');
    } catch (_) {}
    navigateTo('dashboard');
  }, [endSession, navigateTo]);

  // ── Back (to lesson detail or dashboard) with exit confirmation guard ──────
  const handleClose = useCallback(async () => {
    if (!isComplete && session.isActive) {
      setShowExitConfirm(true);
      return;
    }
    await endSession();
    try {
      sessionStorage.removeItem('hivocab_study_session_config');
    } catch (_) {}
    const hasLessonContext = typeof window !== 'undefined' && (window._currentTopicId || window._currentPassageId);
    navigateTo(hasLessonContext ? 'lesson-detail' : 'dashboard');
  }, [isComplete, session.isActive, endSession, navigateTo]);

  const confirmExit = useCallback(async () => {
    setShowExitConfirm(false);
    await endSession();
    try {
      sessionStorage.removeItem('hivocab_study_session_config');
    } catch (_) {}
    const hasLessonContext = typeof window !== 'undefined' && (window._currentTopicId || window._currentPassageId);
    navigateTo(hasLessonContext ? 'lesson-detail' : 'dashboard');
  }, [endSession, navigateTo]);

  const cancelExit = useCallback(() => {
    setShowExitConfirm(false);
  }, []);

  const handlePracticeAgain = useCallback(() => {
    setHangmanStreak(0);
    const fullList = session.distractorPool?.length ? session.distractorPool : session.allWords;
    if (fullList && fullList.length > 0) {
      startSession(fullList, session.allowedType, flashcardMode, {
        distractorPool: fullList,
        resumeKey: session.resumeKey,
      });
    } else {
      goHome();
    }
  }, [session.distractorPool, session.allWords, session.allowedType, session.resumeKey, flashcardMode, startSession, goHome]);

  const handleReviewFailedWords = useCallback(
    (failedWords) => {
      if (failedWords && failedWords.length > 0) {
        const pool = session.distractorPool?.length ? session.distractorPool : session.allWords;
        startSession(failedWords, session.allowedType, flashcardMode, {
          distractorPool: pool,
          resumeKey: null,
        });
      } else {
        handlePracticeAgain();
      }
    },
    [session.distractorPool, session.allWords, session.allowedType, flashcardMode, startSession, handlePracticeAgain]
  );

  const handleBackToLesson = useCallback(async () => {
    await endSession();
    try {
      sessionStorage.removeItem('hivocab_study_session_config');
    } catch (_) {}
    const hasLessonContext = typeof window !== 'undefined' && (window._currentTopicId || window._currentPassageId);
    navigateTo(hasLessonContext ? 'lesson-detail' : 'dashboard');
  }, [endSession, navigateTo]);

  // Total word counts & Progress
  const totalNum = useMemo(() => {
    return Math.max(session.allWords?.length || session.queue?.length || 1, 1);
  }, [session.allWords?.length, session.queue?.length]);

  const currentNum = useMemo(() => {
    if (isComplete) return totalNum;
    return Math.min((session.queueIndex || 0) + 1, totalNum);
  }, [session.queueIndex, isComplete, totalNum]);

  const progressPct = useMemo(() => {
    if (isComplete) return 100;
    const current = session.queueIndex || 0;
    const total = session.queue?.length || totalNum || 1;
    const pct = Math.round((current / total) * 100);
    return Math.max(5, Math.min(pct, 95));
  }, [session.queueIndex, session.queue?.length, totalNum, isComplete]);

  const currentTitle = ACTIVITY_TITLE_MAP[currentItem?.exerciseType] || 'BÀI TẬP TỪ VỰNG';

  const sessionInfo = useMemo(
    () => ({
      currentNum,
      totalNum,
      lessonName: session.lessonName || '',
    }),
    [currentNum, totalNum, session.lessonName]
  );

  // ── Loading state ────────────────────────────────────────────────────────────
  if (isLoadingWords || (!session.isActive && !isComplete && !noWordsToStudy)) {
    return (
      <div id="page-learning" className="page active min-h-screen flex flex-col items-center justify-center crayon-paper-pattern font-comfortaa">
        <div className="flex flex-col items-center justify-center gap-4 text-stone-700">
          <div className="w-16 h-16 rounded-full border-4 border-t-[#D36135] border-stone-300 animate-spin"></div>
          <p className="text-base font-bold">Đang tải bài tập cùng Bé Hổ...</p>
        </div>
      </div>
    );
  }

  // ── Empty state (No words found) ─────────────────────────────────────────────
  if (noWordsToStudy) {
    return (
      <div id="page-learning" className="page active min-h-screen flex flex-col items-center justify-center p-6 crayon-paper-pattern font-comfortaa text-center">
        <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mb-4 text-emerald-700 border-2 border-[#2B2523] shadow-[3px_4px_0px_#2B2523]">
          <svg className="w-10 h-10 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 mb-2">Chưa có từ vựng cần ôn tập!</h2>
        <p className="text-sm sm:text-base text-stone-600 max-w-md mb-6 leading-relaxed font-quicksand font-semibold">
          Bạn đã hoàn thành xuất sắc các từ cần ôn hôm nay, hoặc chưa có từ nào trong danh sách. Hãy khám phá thêm các chủ đề mới để bắt đầu học nhé!
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo('topics')}
            className="px-6 py-3 bg-[#D36135] text-white rounded-2xl font-bold text-sm flex items-center gap-2 border-2 border-[#2B2523] shadow-[2px_3px_0px_#2B2523] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5"><Compass className="w-4 h-4 shrink-0" /> Khám phá chủ đề</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="px-6 py-3 bg-white text-stone-800 rounded-2xl font-bold text-sm border-2 border-[#2B2523] shadow-[2px_3px_0px_#2B2523] flex items-center gap-2 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5"><Home className="w-4 h-4 shrink-0" /> Về trang chủ</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="page-learning" className="page active min-h-[100dvh] flex flex-col justify-between crayon-paper-pattern selection:bg-orange-200 selection:text-stone-900 font-comfortaa">
      {/* ── Top Navigation Bar: Minimalist 1-row focus bar on mobile, full utility bar on desktop ── */}
      <header className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3.5 pb-1.5 sm:pb-2.5 relative z-30 shrink-0 bg-[#FAF5EB]/95 backdrop-blur-xs pwa-safe-top" data-purpose="quiz-top-bar">
        <div className="flex items-center justify-between gap-2.5 sm:gap-4">
          {/* Close / Exit Exercise Button */}
          <button
            type="button"
            onClick={handleClose}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full sm:rounded-2xl bg-[#FFFDF9] border-[1.5px] sm:border-2 border-[#382E2B] sm:shadow-[2px_2px_0px_#382E2B] flex items-center justify-center text-[#382E2B] hover:bg-stone-50 active:scale-95 transition-all cursor-pointer shrink-0"
            title="Quay lại"
            aria-label="Quay lại"
          >
            <X className="w-5 h-5" strokeWidth={2.5} />
          </button>

          {/* Center Progress Track with Crayon Aesthetic */}
          <div className="flex-1 min-w-0 max-w-2xl px-0.5 sm:px-4 flex flex-col gap-1 sm:gap-1.5" data-purpose="learning-progress">
            <div className="hidden sm:flex items-center justify-between text-sm font-bold text-stone-700 gap-1">
              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D95D39] inline-block shrink-0"></span>
                <span className="truncate tracking-wide">{currentTitle}</span>
              </span>
              <span className="bg-amber-100/90 text-stone-800 px-2.5 py-0.5 rounded-full border border-stone-300 font-bold shrink-0 ml-2 text-xs tabular-nums">
                Từ {currentNum} / {totalNum}
              </span>
            </div>

            {/* Progress Bar Track */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-3 sm:h-4 bg-[#EBDDCB] rounded-full p-0.5 border-2 border-[#382E2B] shadow-inner relative overflow-hidden">
                <div
                  className="h-full crayon-stripe-bg rounded-full relative transition-all duration-500 ease-out border-r border-[#382E2B]"
                  style={{ width: `${progressPct}%` }}
                >
                  <div className="absolute top-0.5 left-2 right-2 h-1 bg-white/40 rounded-full"></div>
                </div>
              </div>
              <span className="sm:hidden text-xs font-black text-[#382E2B] tabular-nums shrink-0">
                {currentNum}/{totalNum}
              </span>
            </div>
          </div>

          {/* Mobile Compact More Button (opens CrayonSheet with EN->VI, Sound, Report) */}
          <button
            type="button"
            onClick={() => setShowMobileOptions(true)}
            className="sm:hidden w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] active:scale-95 transition-all cursor-pointer shrink-0"
            title="Tuỳ chọn phiên học"
            aria-label="Tuỳ chọn phiên học"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {/* Desktop Action Utilities: Flashcard Mode Toggle, Sound & Report */}
          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            {currentItem?.exerciseType === 'flashcard' && (
              <button
                type="button"
                onClick={() => setFlashcardMode(flashcardMode === 'en_vi' ? 'vi_en' : 'en_vi')}
                className="h-12 px-3 rounded-2xl bg-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] flex items-center gap-1.5 hover:bg-amber-50/70 active:translate-y-0.5 transition cursor-pointer text-stone-800 text-sm font-bold"
                title={`Đang học: ${flashcardMode === 'en_vi' ? 'Anh - Việt' : 'Việt - Anh'}. Nhấp để đổi chiều.`}
              >
                <span className="text-xs font-bold">{flashcardMode === 'en_vi' ? 'EN → VI' : 'VI → EN'}</span>
                <span className="font-extrabold text-[11px] uppercase tracking-wider text-stone-700">
                  {flashcardMode === 'en_vi' ? 'Anh - Việt' : 'Việt - Anh'}
                </span>
                <span className="text-xs text-[#D95D39]">⇄</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleSound}
              className="w-12 h-12 rounded-2xl bg-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] flex items-center justify-center hover:bg-amber-50 active:translate-y-0.5 transition cursor-pointer"
              title={soundMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {soundMuted ? (
                <VolumeX className="w-5 h-5 text-stone-400" />
              ) : (
                <Volume2 className="w-5 h-5 text-stone-700" />
              )}
            </button>
            <button
              type="button"
              onClick={handleReport}
              className="flex w-12 h-12 rounded-2xl bg-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] items-center justify-center hover:bg-red-50 text-stone-700 hover:text-red-600 active:translate-y-0.5 transition cursor-pointer"
              title="Báo cáo lỗi từ này"
            >
              <Flag className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Exercise Area ── */}
      <main
        id="learning-main"
        className={`flex-1 min-h-0 w-full mx-auto flex flex-col justify-start items-center relative overflow-y-auto overflow-x-hidden ${
          currentItem?.exerciseType === 'hangman'
            ? 'max-w-6xl px-1.5 sm:px-5 lg:px-8 py-1.5 sm:py-3'
            : 'max-w-5xl px-2 sm:px-6 lg:px-8 py-2 sm:py-3'
        }`}
      >
        {isComplete ? (
          /* ── Completion screen ── */
          <ExerciseCompleted
            completedWords={session.completed}
            allWords={session.allWords}
            sessionStartTime={session.startTime}
            xpResult={lastXpResult}
            onGoHome={goHome}
            onReviewFailedWords={handleReviewFailedWords}
            onPracticeAgain={handlePracticeAgain}
            onBackToLesson={handleBackToLesson}
          />
        ) : currentItem ? (
          /* ── Active exercise ── */
          <div id="exercise-container" className="w-full flex flex-col items-center my-auto">
            {currentItem.exerciseType === 'flashcard' && (
              <ExerciseFlashcard
                key={`${currentItem.word?.wordId || currentItem.word?.id}-${session.queueIndex}`}
                item={currentItem}
                onRate={rateFlashcard}
                onReport={handleReport}
                sessionInfo={sessionInfo}
              />
            )}
            {currentItem.exerciseType === 'mcq' && (
              <ExerciseMCQ
                key={`${currentItem.word?.wordId || currentItem.word?.id}-${session.queueIndex}`}
                item={currentItem}
                onSubmit={submitAnswer}
                onNext={nextQuestion}
                onReport={handleReport}
                sessionInfo={sessionInfo}
              />
            )}
            {currentItem.exerciseType === 'fill' && (
              <ExerciseFill
                key={`${currentItem.word?.wordId || currentItem.word?.id}-${session.queueIndex}`}
                item={currentItem}
                onSubmit={submitAnswer}
                onNext={nextQuestion}
                speakWord={speakWord}
                onReport={handleReport}
                sessionInfo={sessionInfo}
              />
            )}
            {currentItem.exerciseType === 'listen' && (
              <ExerciseListen
                key={`${currentItem.word?.wordId || currentItem.word?.id}-${session.queueIndex}`}
                item={currentItem}
                onSubmit={submitAnswer}
                onNext={nextQuestion}
                speakWord={speakWord}
                onReport={handleReport}
                sessionInfo={sessionInfo}
              />
            )}
            {currentItem.exerciseType === 'hangman' && (
              <ExerciseHangman
                key={`${currentItem.word?.wordId || currentItem.word?.id}-${session.queueIndex}`}
                item={currentItem}
                onSubmit={submitAnswer}
                onNext={nextQuestion}
                speakWord={speakWord}
                onReport={handleReport}
                streak={hangmanStreak}
                bestStreak={hangmanBestStreak}
                onStreakResult={handleHangmanStreakResult}
              />
            )}
          </div>
        ) : (
          /* ── Fallback ── */
          <div className="flex flex-col items-center justify-center gap-4 text-center py-20">
            <p className="text-stone-600 font-bold">Không tìm thấy từ vựng nào để luyện tập.</p>
            <button
              type="button"
              onClick={handleClose}
              className="bg-[#2B4566] text-white px-6 py-2.5 rounded-2xl font-bold text-sm border-2 border-[#2B2523] shadow-sm"
            >
              Quay lại
            </button>
          </div>
        )}
      </main>

      {/* ── Subtitle / Footer notes (desktop only; mobile header already shows word count) ── */}
      <footer className="hidden sm:flex w-full max-w-5xl mx-auto px-6 py-2 items-center justify-between text-stone-600 font-crayon text-base shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="text-stone-500">Từ</span>
          <span className="font-bold text-stone-800 text-sm sm:text-xl">{currentNum}</span>
          <span className="text-stone-400">/</span>
          <span className="text-stone-600">{totalNum}</span>
          <span className="text-[10px] sm:text-xs font-sans bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full ml-1 sm:ml-2">
            Thuật toán SRS
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-stone-500 text-[10px] sm:text-sm font-sans font-semibold">
          <span className="hidden xs:inline">HiVocab! Crayon Study Room</span>
          <span className="xs:hidden">HiVocab!</span>
          <Sparkles className="w-4 h-4 text-emerald-600 inline shrink-0" />
        </div>
      </footer>

      {/* ── Mobile Options Bottom Sheet ── */}
      <CrayonSheet
        open={showMobileOptions}
        onClose={() => setShowMobileOptions(false)}
        labelledBy="learning-mobile-options-title"
        className="max-w-sm px-4 pt-1 pb-5"
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
          <div>
            <h2 id="learning-mobile-options-title" className="text-base font-black text-[#382E2B]">
              Tuỳ chọn phiên học
            </h2>
            <p className="text-[11px] font-semibold text-[#6E6259]">{currentTitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowMobileOptions(false)}
            aria-label="Đóng"
            className="w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75">
          {currentItem?.exerciseType === 'flashcard' && (
            <button
              type="button"
              onClick={() => {
                setFlashcardMode(flashcardMode === 'en_vi' ? 'vi_en' : 'en_vi');
                setShowMobileOptions(false);
              }}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F5EFE3] cursor-pointer"
            >
              <span className="flex items-center gap-3 text-sm font-extrabold text-[#382E2B]">
                <ArrowLeftRight className="w-4 h-4 text-[#D95D39]" />
                <span>Chiều Flashcard</span>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#F5EFE3] text-xs font-extrabold text-[#382E2B]">
                {flashcardMode === 'en_vi' ? 'Anh → Việt' : 'Việt → Anh'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              handleToggleSound();
              setShowMobileOptions(false);
            }}
            className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F5EFE3] cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-extrabold text-[#382E2B]">
              {soundMuted ? <VolumeX className="w-4 h-4 text-[#6E6259]" /> : <Volume2 className="w-4 h-4 text-[#4D6B53]" />}
              <span>Âm thanh hiệu ứng</span>
            </span>
            <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${soundMuted ? 'bg-[#F5EFE3] text-[#6E6259]' : 'bg-[#E8F1E8] text-[#4D6B53]'}`}>
              {soundMuted ? 'Đang tắt' : 'Đang bật'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMobileOptions(false);
              handleReport();
            }}
            className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F5EFE3] cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-extrabold text-[#D95D39]">
              <Flag className="w-4 h-4" />
              <span>Báo cáo lỗi từ này</span>
            </span>
          </button>
        </div>
      </CrayonSheet>

      {/* ── Exit Confirmation Dialog (Bottom Sheet on mobile, Dialog on desktop) ── */}
      <CrayonDialog
        open={showExitConfirm}
        onClose={cancelExit}
        labelledBy="exit-learning-dialog-title"
        className="max-w-sm p-5 sm:p-6 text-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] mx-auto mb-3 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6 text-[#D95D39]" />
        </div>
        <h3 id="exit-learning-dialog-title" className="text-lg sm:text-xl font-extrabold text-[#382E2B] mb-1.5 font-heading">
          Dừng bài học tại đây?
        </h3>
        <p className="text-xs sm:text-sm text-[#6E6259] mb-5 leading-relaxed font-quicksand font-semibold">
          {progress.completed > 0
            ? `Đã lưu tiến độ ${progress.completed}/${totalNum} từ bạn vừa học. Lần sau quay lại, bạn chỉ cần học tiếp các từ còn lại!`
            : 'Bạn chưa hoàn thành từ nào trong lượt này. Bạn có chắc chắn muốn quay lại không?'}
        </p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={cancelExit}
            className="flex-1 min-h-[48px] py-2.5 px-4 bg-[#4D6B53] hover:bg-[#3F5944] active:translate-y-0.5 text-white font-extrabold text-sm rounded-full border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] cursor-pointer transition-all"
          >
            Tiếp tục học
          </button>
          <button
            type="button"
            onClick={confirmExit}
            className="flex-1 min-h-[48px] py-2.5 px-4 bg-[#FFFDF9] hover:bg-[#F5EFE3] active:translate-y-0.5 text-[#382E2B] hover:text-[#D95D39] font-extrabold text-sm rounded-full border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] cursor-pointer transition-all"
          >
            Rời khỏi
          </button>
        </div>
      </CrayonDialog>
    </div>
  );
}

export default PageLearning;
