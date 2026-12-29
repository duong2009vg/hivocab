// src/hooks/useThptSession.js
// Quản lý toàn bộ state của một buổi thi THPT:
// answers, flags, eliminated (loại trừ ABC), questionTimes (đồng hồ từng câu),
// review mode, server-side grading, cloud + local draft persistence, paper theme

import { useState, useCallback, useRef, useEffect } from 'react';
import { saveExerciseScore } from '../services/exercisesService.js';
import {
  recordExamAttempt,
  submitThptExamServer,
  saveCloudExamDraft,
  deleteCloudExamDraft,
} from '../services/examHistoryService.js';
import { awardActivityXp } from '../services/xpService.js';
import { XP_SOURCES, calculateThptXp, getVietnamDateKey } from '../utils/xpConfig.js';

const BEST_SCORES_KEY = 'thpt_best_scores';
const PAPER_THEME_KEY = 'hv_thpt_paper_theme';

function readInitialTheme() {
  if (typeof window === 'undefined') return 'cream';
  try {
    const t = window.localStorage.getItem(PAPER_THEME_KEY);
    return ['cream', 'white', 'dark'].includes(t) ? t : 'cream';
  } catch {
    return 'cream';
  }
}

export function useThptSession() {
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});            // { [qNum]: 'A'|'B'|'C'|'D' }
  const [flags, setFlags] = useState({});                // { [qNum]: true }
  const [eliminated, setEliminated] = useState({});      // { [qNum]: { A?: true, ... } }
  const [eliminatorMode, setEliminatorMode] = useState(false); // [ABC] cross-out mode toggle
  const [questionTimes, setQuestionTimes] = useState({}); // { [qNum]: seconds }
  const [currentQIndex, setCurrentQIndex] = useState(0); // 0-based
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [results, setResults] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fontSizeLevel, setFontSizeLevel] = useState(0); // -1,0,1,2
  const [paperTheme, setPaperThemeState] = useState(readInitialTheme);
  const [mobileView, setMobileView] = useState('both'); // 'passage' | 'both' | 'questions'
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);

  // Refs to prevent stale closures in timer callbacks & pagehide saves
  const examRef = useRef(null);
  const answersRef = useRef({});
  const flagsRef = useRef({});
  const eliminatedRef = useRef({});
  const questionTimesRef = useRef({});
  const currentQIndexRef = useRef(0);
  const isReviewModeRef = useRef(false);
  const timerSecondsRef = useRef(0);
  const initialSecondsRef = useRef(0);
  const startedAtRef = useRef(Date.now());
  const cloudSyncTimerRef = useRef(null);

  useEffect(() => { examRef.current = exam; }, [exam]);
  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { flagsRef.current = flags; }, [flags]);
  useEffect(() => { eliminatedRef.current = eliminated; }, [eliminated]);
  useEffect(() => { questionTimesRef.current = questionTimes; }, [questionTimes]);
  useEffect(() => { currentQIndexRef.current = currentQIndex; }, [currentQIndex]);
  useEffect(() => { isReviewModeRef.current = isReviewMode; }, [isReviewMode]);

  useEffect(() => {
    return () => {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
    };
  }, []);

  const setPaperTheme = useCallback((nextTheme) => {
    if (!['cream', 'white', 'dark'].includes(nextTheme)) return;
    setPaperThemeState(nextTheme);
    try {
      localStorage.setItem(PAPER_THEME_KEY, nextTheme);
    } catch (_) {}
  }, []);

  // ---------- PROGRESS PERSISTENCE (Local instant + Cloud debounced) ----------
  const persistProgress = useCallback((overrides = {}, { syncCloud = false, immediateCloud = false } = {}) => {
    const examObj = overrides.exam ?? examRef.current;
    if (!examObj || isReviewModeRef.current) return;

    const payload = {
      examId: examObj.id,
      examTitle: examObj.title || '',
      isExercise: Boolean(examObj.is_exercise),
      answers: overrides.answers ?? answersRef.current,
      flags: overrides.flags ?? flagsRef.current,
      eliminated: overrides.eliminated ?? eliminatedRef.current,
      questionTimes: overrides.questionTimes ?? questionTimesRef.current,
      timeRemaining: overrides.timerSec ?? timerSecondsRef.current,
      secondsLeft: overrides.timerSec ?? timerSecondsRef.current,
      initialSeconds: initialSecondsRef.current,
      durationMinutes: Math.round((initialSecondsRef.current || 0) / 60),
      currentQIndex: overrides.currentQIndex ?? currentQIndexRef.current,
      savedAt: Date.now(),
      submitted: false,
    };

    try {
      localStorage.setItem('thpt_progress_' + examObj.id, JSON.stringify(payload));
    } catch (_) {}

    if (immediateCloud) {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      return saveCloudExamDraft(payload);
    }

    if (syncCloud) {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = setTimeout(() => {
        void saveCloudExamDraft(payload);
      }, 4500);
    }
    return undefined;
  }, []);

  const loadSavedProgress = useCallback((examId) => {
    try {
      const str = localStorage.getItem('thpt_progress_' + examId);
      return str ? JSON.parse(str) : null;
    } catch (_) {
      return null;
    }
  }, []);

  const clearProgress = useCallback((examId) => {
    try {
      localStorage.removeItem('thpt_progress_' + examId);
    } catch (_) {}
    void deleteCloudExamDraft(examId);
  }, []);

  // ---------- BEST SCORES ----------
  const saveBestScore = useCallback((examId, res) => {
    try {
      const str = localStorage.getItem(BEST_SCORES_KEY);
      const all = str ? JSON.parse(str) : {};
      const existing = all[examId];
      if (!existing || res.score > existing.score) {
        all[examId] = {
          score: res.score,
          correct: res.correct,
          total: res.total,
          percentage: res.percentage,
          date: Date.now(),
        };
        localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(all));
      }
    } catch (_) {}
  }, []);

  // ---------- START EXAM ----------
  const startExam = useCallback((examData, minutes, savedProgress, { forceResetTime = false } = {}) => {
    const secs = (minutes === 0 ? 0 : Number(minutes) > 0 ? Number(minutes) : 50) * 60;
    initialSecondsRef.current = secs;
    startedAtRef.current = Date.now();

    setExam(examData);
    examRef.current = examData;
    setIsReviewMode(false);
    isReviewModeRef.current = false;
    setResults(null);
    setEliminatorMode(false);
    setShowConfirmModal(false);
    setShowResultsModal(false);
    setShowExitModal(false);
    setMobileView('both');

    if (savedProgress && !savedProgress.submitted) {
      const restoredAnswers = savedProgress.answers || {};
      const restoredFlags = savedProgress.flags || {};
      const restoredEliminated = savedProgress.eliminated || {};
      const restoredTimes = savedProgress.questionTimes || savedProgress.question_times || {};
      const totalQ = examData?.questions?.length || examData?.total_questions || 40;
      const savedIdx = Number(savedProgress.currentQIndex ?? savedProgress.current_q_index ?? 0);
      const safeIdx = Number.isFinite(savedIdx) ? Math.max(0, Math.min(totalQ - 1, savedIdx)) : 0;

      setAnswers(restoredAnswers);
      answersRef.current = restoredAnswers;
      setFlags(restoredFlags);
      flagsRef.current = restoredFlags;
      setEliminated(restoredEliminated);
      eliminatedRef.current = restoredEliminated;
      setQuestionTimes(restoredTimes);
      questionTimesRef.current = restoredTimes;
      setCurrentQIndex(safeIdx);
      currentQIndexRef.current = safeIdx;

      const sameDuration = savedProgress.initialSeconds === secs;
      const savedLeft = savedProgress.timeRemaining ?? savedProgress.secondsLeft ?? secs;
      const restored =
        forceResetTime || !sameDuration
          ? secs
          : secs === 0
            ? 0
            : Math.max(1, Number(savedLeft));
      timerSecondsRef.current = restored;
      return { restoredSeconds: restored };
    }

    setAnswers({});
    answersRef.current = {};
    setFlags({});
    flagsRef.current = {};
    setEliminated({});
    eliminatedRef.current = {};
    setQuestionTimes({});
    questionTimesRef.current = {};
    setCurrentQIndex(0);
    currentQIndexRef.current = 0;
    timerSecondsRef.current = secs;
    return { restoredSeconds: secs };
  }, []);

  // ---------- LOAD HISTORICAL ATTEMPT IN REVIEW MODE ----------
  const loadReviewAttempt = useCallback((examData, attempt) => {
    initialSecondsRef.current = 0;
    timerSecondsRef.current = 0;

    const details = attempt?.details && typeof attempt.details === 'object' ? attempt.details : {};
    const reconstructedAnswers = {};
    Object.entries(details).forEach(([qNum, entry]) => {
      if (entry?.userAns) {
        reconstructedAnswers[qNum] = entry.userAns;
      }
    });

    const totalQ = attempt?.total || examData?.total_questions || examData?.questions?.length || 40;
    const correctCount = Number(attempt?.correct || 0);

    setExam(examData);
    examRef.current = examData;
    setAnswers(reconstructedAnswers);
    answersRef.current = reconstructedAnswers;
    setFlags({});
    flagsRef.current = {};
    setEliminated({});
    eliminatedRef.current = {};
    setQuestionTimes({});
    questionTimesRef.current = {};
    setCurrentQIndex(0);
    currentQIndexRef.current = 0;
    setShowConfirmModal(false);
    setShowResultsModal(false);
    setShowExitModal(false);
    setMobileView('both');
    setResults({
      examId: examData?.id || attempt?.examId,
      title: examData?.title || attempt?.title,
      score: Number(attempt?.score || 0),
      correct: correctCount,
      wrong: Math.max(0, totalQ - correctCount),
      unanswered: Math.max(0, totalQ - Object.keys(reconstructedAnswers).length),
      total: totalQ,
      percentage: Number(attempt?.percentage ?? Math.round((correctCount / Math.max(1, totalQ)) * 100)),
      timeSpentSeconds: Number(attempt?.timeSpentSeconds || 0),
      submittedAt: attempt?.submittedAt || Date.now(),
      details,
    });
    setIsReviewMode(true);
    isReviewModeRef.current = true;
  }, []);

  // ---------- ANSWER ----------
  const selectAnswer = useCallback(
    (qNum, letter, timerSec) => {
      if (isReviewModeRef.current) return;
      // Clear elimination on the letter being chosen
      setEliminated((prev) => {
        if (!prev[qNum]?.[letter]) return prev;
        const nextQ = { ...prev[qNum] };
        delete nextQ[letter];
        const next = { ...prev, [qNum]: nextQ };
        eliminatedRef.current = next;
        return next;
      });
      setAnswers((prev) => {
        const next = { ...prev, [qNum]: letter };
        answersRef.current = next;
        persistProgress({ answers: next, timerSec }, { syncCloud: true });
        return next;
      });
      setCurrentQIndex(qNum - 1);
      currentQIndexRef.current = qNum - 1;
    },
    [persistProgress]
  );

  // ---------- ELIMINATE (Strike-through ABC) ----------
  const toggleEliminate = useCallback(
    (qNum, letter) => {
      if (isReviewModeRef.current) return;
      setEliminated((prev) => {
        const curQ = prev[qNum] || {};
        const nextQ = { ...curQ };
        if (nextQ[letter]) {
          delete nextQ[letter];
        } else {
          nextQ[letter] = true;
        }
        const next = { ...prev, [qNum]: nextQ };
        eliminatedRef.current = next;
        persistProgress({ eliminated: next }, { syncCloud: true });
        return next;
      });
    },
    [persistProgress]
  );

  // ---------- FLAG ----------
  const toggleFlag = useCallback(
    (qNum, timerSec) => {
      setFlags((prev) => {
        const next = { ...prev };
        if (next[qNum]) delete next[qNum];
        else next[qNum] = true;
        flagsRef.current = next;
        persistProgress({ flags: next, timerSec }, { syncCloud: true });
        return next;
      });
    },
    [persistProgress]
  );

  // ---------- PER-QUESTION TIME TICK ----------
  const tickCurrentQuestionTime = useCallback(() => {
    const curExam = examRef.current;
    if (!curExam || isReviewModeRef.current) return;
    const q = curExam.questions?.[currentQIndexRef.current];
    const qNum = q?.number ?? q?.question_number ?? currentQIndexRef.current + 1;
    setQuestionTimes((prev) => {
      const next = { ...prev, [qNum]: (prev[qNum] || 0) + 1 };
      questionTimesRef.current = next;
      return next;
    });
  }, []);

  // ---------- NAVIGATION ----------
  const jumpToQuestion = useCallback(
    (qNum) => {
      const totalQ = examRef.current?.questions?.length || examRef.current?.total_questions || 40;
      const idx = Math.max(0, Math.min(totalQ - 1, qNum - 1));
      setCurrentQIndex(idx);
      currentQIndexRef.current = idx;
      persistProgress({ currentQIndex: idx }, { syncCloud: false });
    },
    [persistProgress]
  );

  const prevQuestion = useCallback(() => {
    setCurrentQIndex((prev) => {
      const next = Math.max(0, prev - 1);
      currentQIndexRef.current = next;
      return next;
    });
  }, []);

  const nextQuestion = useCallback((totalQ) => {
    const limit = totalQ || examRef.current?.questions?.length || 40;
    setCurrentQIndex((prev) => {
      const next = Math.min(limit - 1, prev + 1);
      currentQIndexRef.current = next;
      return next;
    });
  }, []);

  // ---------- SUBMIT (Server-side RPC for THPT Mock Exams, local for 29 Chuyên đề) ----------
  const submitExam = useCallback(
    async (overrideAnswers, overrideExam, overrideTimerSecs) => {
      const currentExam = overrideExam ?? examRef.current;
      const currentAnswers = overrideAnswers ?? answersRef.current;
      const currentTimerSecs = overrideTimerSecs ?? timerSecondsRef.current;
      if (!currentExam || isSubmitting) return null;

      setIsSubmitting(true);
      try {
        const initSecs = initialSecondsRef.current || 0;
        const timeSpentSeconds =
          initSecs === 0
            ? Math.max(0, Math.round((Date.now() - (startedAtRef.current || Date.now())) / 1000))
            : Math.max(0, initSecs - (currentTimerSecs || 0));
        const durationMinutes = Math.round(initSecs / 60);

        let res;

        if (!currentExam.is_exercise) {
          // Authoritative server-side grading via Postgres RPC
          res = await submitThptExamServer({
            examId: currentExam.id,
            answers: currentAnswers,
            timeSpentSeconds,
            durationMinutes,
          });

          // Hydrate returned solutions (correct_answer + explanation) into exam state for Review Mode
          if (res.solutions && typeof res.solutions === 'object') {
            const hydratedQuestions = (currentExam.questions || []).map((q) => {
              const qNum = String(q.number ?? q.question_number ?? '');
              const sol = res.solutions[qNum];
              if (!sol) return q;
              return {
                ...q,
                correct_answer: sol.correct_answer || q.correct_answer || '',
                explanation: sol.explanation ?? q.explanation ?? '',
              };
            });
            const hydratedExam = { ...currentExam, questions: hydratedQuestions };
            setExam(hydratedExam);
            examRef.current = hydratedExam;
          }
        } else {
          // 29 Chuyên đề exercise mode (instant practice from static corpus)
          let correctCount = 0;
          const details = {};
          (currentExam.questions || []).forEach((q) => {
            const qNum = q.number ?? q.question_number;
            const userAns = currentAnswers[qNum] || '';
            const isCorrect = userAns.toUpperCase() === (q.correct_answer || '').toUpperCase();
            if (isCorrect) correctCount++;
            details[qNum] = { userAns, correctAns: q.correct_answer, isCorrect };
          });

          const totalQ = currentExam.total_questions || currentExam.questions?.length || 1;
          const score = Math.round((correctCount / totalQ) * 10 * 100) / 100;
          res = {
            examId: currentExam.id,
            title: currentExam.title,
            score,
            correct: correctCount,
            wrong: totalQ - correctCount,
            unanswered: totalQ - Object.keys(currentAnswers).length,
            total: totalQ,
            percentage: Math.round((correctCount / totalQ) * 100),
            timeSpentSeconds,
            durationMinutes,
            submittedAt: Date.now(),
            details,
          };

          saveBestScore(currentExam.id, res);
          void recordExamAttempt({
            examId: currentExam.id,
            examTitle: currentExam.title,
            isExercise: true,
            score,
            correct: correctCount,
            total: totalQ,
            percentage: res.percentage,
            timeSpentSeconds,
            durationMinutes,
            details,
            submittedAt: res.submittedAt,
          });
          try {
            saveExerciseScore(currentExam.id, correctCount, totalQ);
          } catch (_) {}
        }

        const thptXp = calculateThptXp({
          isExercise: Boolean(currentExam.is_exercise),
          correct: res.correct,
          total: res.total,
          answered: Object.keys(currentAnswers).length,
          score: res.score,
        });
        if (thptXp > 0) {
          void awardActivityXp({
            source: currentExam.is_exercise ? XP_SOURCES.THPT_EXERCISE : XP_SOURCES.THPT_EXAM,
            amount: thptXp,
            sourceRef: `${currentExam.id}:${getVietnamDateKey()}`,
            meta: { examId: currentExam.id, score: res.score, correct: res.correct, total: res.total },
          });
        }

        // Remove active draft locally & remotely
        try {
          localStorage.removeItem('thpt_progress_' + currentExam.id);
        } catch (_) {}
        void deleteCloudExamDraft(currentExam.id);

        setResults(res);
        setShowResultsModal(true);
        setShowConfirmModal(false);
        return res;
      } catch (err) {
        window.showHiToast?.(err?.message || 'Có lỗi khi nộp bài. Vui lòng thử lại.', 'error');
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, saveBestScore]
  );

  // ---------- REVIEW MODE ----------
  const enterReviewMode = useCallback((startQNum = 1) => {
    setIsReviewMode(true);
    isReviewModeRef.current = true;
    setShowResultsModal(false);
    const totalQ = examRef.current?.questions?.length || 40;
    const idx = Math.max(0, Math.min(totalQ - 1, (startQNum || 1) - 1));
    setCurrentQIndex(idx);
    currentQIndexRef.current = idx;
  }, []);

  // ---------- RETAKE ----------
  const retakeExam = useCallback(
    (examData, minutes) => {
      if (examData) clearProgress(examData.id);
      return startExam(examData, minutes, null);
    },
    [clearProgress, startExam]
  );

  // ---------- FONT SIZE ----------
  const changeFontSize = useCallback((delta) => {
    setFontSizeLevel((prev) => Math.max(-1, Math.min(2, prev + delta)));
  }, []);

  const fontSizeClass = [
    'text-[13px] sm:text-[14px]',
    'text-[15px] sm:text-[16px]',
    'text-[17px] sm:text-[18px]',
    'text-[19px] sm:text-[20px]',
  ][fontSizeLevel + 1];

  const answeredCount = Object.keys(answers).length;
  const flaggedCount = Object.keys(flags).filter((k) => flags[k]).length;

  return {
    // State
    exam,
    answers,
    flags,
    eliminated,
    eliminatorMode,
    questionTimes,
    currentQIndex,
    isReviewMode,
    results,
    isSubmitting,
    fontSizeLevel,
    fontSizeClass,
    paperTheme,
    mobileView,
    showConfirmModal,
    showResultsModal,
    showExitModal,
    answeredCount,
    flaggedCount,
    timerSecondsRef,
    initialSecondsRef,
    examRef,
    answersRef,

    // Actions
    startExam,
    loadReviewAttempt,
    selectAnswer,
    toggleEliminate,
    setEliminatorMode,
    toggleFlag,
    tickCurrentQuestionTime,
    jumpToQuestion,
    prevQuestion,
    nextQuestion,
    submitExam,
    enterReviewMode,
    retakeExam,
    changeFontSize,
    setPaperTheme,
    saveProgress: persistProgress,
    persistProgress,
    loadSavedProgress,
    clearProgress,

    // Modal controls
    setShowConfirmModal,
    setShowResultsModal,
    setShowExitModal,
    setMobileView,
    setExam,
  };
}
