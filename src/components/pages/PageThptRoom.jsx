// src/components/pages/PageThptRoom.jsx
// Phòng thi THPT - Tích hợp kiểm tra cờ is_pro & CrayonLockOverlay trước khi nạp timer và câu hỏi

import React, { useEffect, useCallback, useRef, useState } from 'react';
import { useThptSession } from '../../hooks/useThptSession';
import { useThptTimer } from '../../hooks/useThptTimer';
import { useSplitPanel } from '../../hooks/useSplitPanel';
import { ExamHeader } from '../thpt/ExamHeader';
import { ExamPassagePanel } from '../thpt/ExamPassagePanel';
import { ExamQuestionsPanel } from '../thpt/ExamQuestionsPanel';
import { ExamPalette } from '../thpt/ExamPalette';
import { ExamHighlightPopover } from '../thpt/ExamHighlightPopover';
import { ExamConfirmModal, ExamResultsModal } from '../thpt/ExamModals';
import {
  clearAllHighlights,
  clearSavedHighlightsForExam,
  countUniqueHighlights,
  restoreHighlightsForExam,
} from '../../utils/examHighlightUtils.js';
import { useRoute } from '../../router/RouteContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { CrayonLockOverlay } from '../common/CrayonLockOverlay.jsx';
import { AlertTriangle, Flag, X, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { getExerciseTheory, getExerciseQuestions } from '../../services/exercisesService.js';
import {
  loadActiveExamStartConfig,
  saveActiveExamStartConfig,
  clearActiveExamStartConfig,
  fetchThptExamForTaking,
  fetchThptExamReview,
  fetchExamAttemptDetail,
  fetchCloudExamDraft,
} from '../../services/examHistoryService.js';

const SPLIT_PRESETS = [
  { label: '50/50', leftPct: 50 },
  { label: '58/42', leftPct: 58 },
  { label: '42/58', leftPct: 42 },
];

export function PageThptRoom() {
  const { navigateTo } = useRoute();
  const { isPro, user, loading: authLoading } = useAuth();
  const { openModal } = useModal();

  const roomRef = useRef(null);
  const [examMetadata, setExamMetadata] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [initError, setInitError] = useState(null);
  const [isZenMode, setIsZenMode] = useState(false);
  const [splitPresetIdx, setSplitPresetIdx] = useState(0);
  const [highlightCount, setHighlightCount] = useState(0);

  const session = useThptSession();
  const currentQuestion = session.exam?.questions?.[session.currentQIndex] || null;
  const showPassagePanel = Boolean(
    session.exam && (
      !session.exam.is_exercise ||
      (currentQuestion && (
        (currentQuestion.passage && currentQuestion.passage.trim().length > 0) ||
        (currentQuestion.context_passage && currentQuestion.context_passage.trim().length > 0) ||
        currentQuestion.is_arrangement ||
        currentQuestion.question_type === 'sentence_arrangement'
      ))
    )
  );
  const splitPanel = useSplitPanel(Boolean(session.exam && !isLocked && showPassagePanel));

  // Report modal state (answer report)
  const [reportModal, setReportModal] = useState(null); // { qNum, q }
  const [reportSelAns, setReportSelAns] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [reportSending, setReportSending] = useState(false);

  // Timer — onTimeUp auto-submits (chỉ áp dụng cho đề thi thật có giới hạn thời gian; dùng ref tránh stale closure)
  const handleTimeUp = useCallback(() => {
    const curExam = session.examRef.current;
    if (!curExam) return;
    if (
      curExam.is_exercise ||
      session.initialSecondsRef.current === 0 ||
      curExam.duration_minutes === 0
    ) {
      return;
    }
    window.showHiToast?.('Hết giờ làm bài! Hệ thống đang tự động nộp bài thi của bạn.', 'info');
    void session.submitExam(session.answersRef.current, curExam, 0);
  }, [session]);

  const timer = useThptTimer({
    initialSeconds: session.initialSecondsRef.current,
    onTimeUp: handleTimeUp,
  });

  const handleExit = useCallback(() => {
    timer.stop();
    clearActiveExamStartConfig();
    if (session.exam?.is_exercise || window._thptStartConfig?.isExercise) {
      sessionStorage.setItem('hv_roadmap_open_book', 'book2');
      const exId =
        session.exam?.baseExerciseId ||
        window._thptStartConfig?.exerciseId ||
        session.exam?.id ||
        window._thptStartConfig?.examId;
      if (exId) {
        sessionStorage.setItem('hv_chuyende_active_id', exId);
      }
    }
    navigateTo('exercises', false);
  }, [timer, navigateTo, session.exam]);

  const handleSaveAndExit = useCallback(async () => {
    if (!session.isReviewMode && session.exam) {
      try {
        await session.persistProgress(
          { timerSec: session.timerSecondsRef.current },
          { immediateCloud: true }
        );
        window.showHiToast?.('Đã lưu tiến độ làm bài! Bạn có thể quay lại làm tiếp bất cứ lúc nào.', 'success');
      } catch (_) {
        // local copy already saved synchronously
      }
    }
    handleExit();
  }, [session, handleExit]);

  // ──────────────────────────────────────────────
  // 1. Kiểm tra quyền PRO & Nạp đề thi (F5 resilient + Server-side RPC)
  // ──────────────────────────────────────────────
  useEffect(() => {
    const config = loadActiveExamStartConfig();
    if (!config || !config.examId) {
      navigateTo('exercises');
      return;
    }
    saveActiveExamStartConfig(config);

    try {
      const expectedHash = `#thpt-room?exam=${encodeURIComponent(config.examId)}`;
      if (window.location.hash !== expectedHash) {
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${expectedHash}`);
      }
    } catch (_) {}

    if (authLoading) return; // Chờ xác thực xong

    const { examId, minutes } = config;
    let cancelled = false;

    async function verifyAndLoadExam() {
      try {
        setInitError(null);

        // ========================================================
        // 1. CHẾ ĐỘ 29 CHUYÊN ĐỀ HỌC TẬP THPT (Luyện tập chuyên đề)
        // ========================================================
        const isExercise = Boolean(
          config?.isExercise ||
          config?.exerciseId ||
          (examId && String(examId).startsWith('c0000000-'))
        );
        const exerciseId = config?.exerciseId || examId;

        if (isExercise) {
          if (!cancelled) {
            setIsLocked(false);
          }

          const [theoryText, rawQuestions] = await Promise.all([
            getExerciseTheory(exerciseId),
            getExerciseQuestions(exerciseId),
          ]);

          if (!rawQuestions || rawQuestions.length === 0) {
            throw new Error('Chuyên đề chưa có câu hỏi luyện tập.');
          }

          const practiceTestCfg = config?.practiceTest || null;
          const slicedRawQuestions = practiceTestCfg
            ? rawQuestions.slice(practiceTestCfg.startOffset, practiceTestCfg.endOffset)
            : rawQuestions;

          if (slicedRawQuestions.length === 0) {
            throw new Error('Không tìm thấy câu hỏi cho bài tập này.');
          }

          const normalizedQuestions = slicedRawQuestions.map((q, idx) => {
            let opts = {};
            if (Array.isArray(q.options)) {
              const letters = ['A', 'B', 'C', 'D', 'E'];
              q.options.forEach((opt, oIdx) => {
                const letter = letters[oIdx] || 'A';
                const cleanText = typeof opt === 'string'
                  ? opt.replace(/^[A-E]\.\s*/, '').trim()
                  : String(opt || '');
                opts[letter] = cleanText;
              });
            } else if (q.options && typeof q.options === 'object') {
              opts = { ...q.options };
            }

            return {
              id: q.id,
              number: idx + 1,
              question_number: idx + 1,
              prompt: q.prompt,
              options: opts,
              correct_answer: (q.answer || '').toUpperCase().trim(),
              explanation: q.hint || '',
              passage: q.passage || '',
              context_passage: q.passage || '',
              is_arrangement: Boolean(q.is_arrangement),
              arrangement_sentences: q.arrangement_sentences || [],
              type: q.is_arrangement ? 'arrangement' : 'multiple_choice',
              question_type: q.question_type || (q.is_arrangement ? 'sentence_arrangement' : 'multiple_choice'),
            };
          });

          // Xây dựng sections cho bài tập chuyên đề: CHỈ tạo section cho câu hỏi có ngữ liệu (bài đọc/sắp xếp câu)
          // Tuyệt đối không tạo bảng giới thiệu "Câu hỏi độc lập" hay lôi lý thuyết vào phòng luyện
          const sections = [];
          let currentKey = null;
          let currentSec = null;

          normalizedQuestions.forEach((q) => {
            const p = (q.passage || '').trim();
            const isArr = Boolean(q.is_arrangement || q.question_type === 'sentence_arrangement');
            if (!p && !isArr) {
              currentKey = null;
              currentSec = null;
              return;
            }

            const key = isArr ? '__arrangement__' : p;
            if (key !== currentKey || !currentSec) {
              currentKey = key;
              currentSec = {
                index: sections.length + 1,
                part: sections.length + 1,
                name: isArr ? 'Sentence Arrangement' : `Reading Passage ${sections.length + 1}`,
                type: isArr ? 'arrangement' : 'reading',
                startQ: q.number,
                endQ: q.number,
                start_q: q.number,
                end_q: q.number,
                from_question: q.number,
                to_question: q.number,
                instruction: isArr
                  ? 'Mark the letter A, B, C, or D on your answer sheet to indicate the correct arrangement of the sentences to make a meaningful text.'
                  : 'Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the correct answer to each of the questions.',
                passage: p,
                raw_text: p,
                paragraphs: p ? p.split(/\n\s*\n/).filter(Boolean) : [],
              };
              sections.push(currentSec);
            } else {
              currentSec.endQ = q.number;
              currentSec.end_q = q.number;
              currentSec.to_question = q.number;
            }
          });

          const effectiveExamId = practiceTestCfg?.storageKey || exerciseId;
          const examData = {
            id: effectiveExamId,
            baseExerciseId: exerciseId,
            practiceTestIndex: practiceTestCfg?.index || null,
            title: config.exerciseTitle || 'Chuyên đề THPT',
            is_exercise: true,
            total_questions: normalizedQuestions.length,
            duration_minutes: 0,
            theory: theoryText,
            questions: normalizedQuestions,
            sections,
          };

          if (cancelled) return;

          setExamMetadata({
            id: effectiveExamId,
            title: examData.title,
            total_questions: examData.total_questions,
            is_pro: false,
          });

          if (config?.reviewAttempt) {
            let attemptToReview = config.reviewAttempt;
            if (!attemptToReview.details && attemptToReview.id) {
              const full = await fetchExamAttemptDetail(attemptToReview.id);
              if (full) attemptToReview = full;
            }
            if (!cancelled) session.loadReviewAttempt(examData, attemptToReview);
            return;
          }
          const localSaved = session.loadSavedProgress(effectiveExamId);
          const cloudSaved = await fetchCloudExamDraft(effectiveExamId);
          const savedProgress =
            cloudSaved && (!localSaved || (cloudSaved.updatedAt || 0) > (localSaved.savedAt || 0))
              ? cloudSaved
              : localSaved;
          if (cancelled) return;
          const { restoredSeconds } = session.startExam(examData, 0, savedProgress);
          session.timerSecondsRef.current = restoredSeconds;
          timer.start(restoredSeconds, 0);
          return;
        }

        // ========================================================
        // 2. CHẾ ĐỘ THI THỬ THPT (Mock Exams — Server-Side RPC)
        // ========================================================
        if (config?.reviewAttempt) {
          if (!cancelled) setIsLocked(false);

          let reviewBundle = null;
          try {
            reviewBundle = await fetchThptExamReview(examId, config.reviewAttempt.id);
          } catch (_) {
            reviewBundle = null;
          }

          if (cancelled) return;

          if (reviewBundle?.exam) {
            setExamMetadata(reviewBundle.exam);
            session.loadReviewAttempt(
              reviewBundle.exam,
              reviewBundle.attempt || config.reviewAttempt
            );
            return;
          }

          const safeExam = await fetchThptExamForTaking(examId);
          if (cancelled) return;
          setExamMetadata(safeExam);
          session.loadReviewAttempt(safeExam, config.reviewAttempt);
          return;
        }

        let examData;
        try {
          examData = await fetchThptExamForTaking(examId);
        } catch (err) {
          if (err?.code === 'PRO_REQUIRED') {
            if (!cancelled) {
              setExamMetadata({ id: examId, title: config.examTitle || 'Đề thi THPT PRO', is_pro: true });
              setIsLocked(true);
            }
            return;
          }
          throw err;
        }

        if (cancelled) return;
        setIsLocked(false);
        setExamMetadata(examData);

        const localSaved = session.loadSavedProgress(examId);
        const cloudSaved = await fetchCloudExamDraft(examId);
        const savedProgress =
          cloudSaved && (!localSaved || (cloudSaved.updatedAt || 0) > (localSaved.savedAt || 0))
            ? cloudSaved
            : localSaved;

        if (cancelled) return;

        const targetMinutes =
          minutes !== undefined && minutes !== null
            ? minutes
            : savedProgress?.durationMinutes || examData.duration_minutes || 50;

        // Bắt đầu phiên làm bài và đếm ngược thời gian
        const { restoredSeconds } = session.startExam(examData, targetMinutes, savedProgress, {
          forceResetTime: Boolean(config?.isCustomTime),
        });
        session.timerSecondsRef.current = restoredSeconds;
        timer.start(restoredSeconds, session.initialSecondsRef.current);

      } catch (err) {
        if (!cancelled) {
          setInitError(err.message || 'Lỗi khi khởi tạo phòng thi');
        }
      }
    }

    verifyAndLoadExam();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isPro]);

  // ──────────────────────────────────────────────
  // 2. Keyboard navigation & Timer sync
  // ──────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      const roomEl = document.getElementById('page-thpt-room');
      if (!roomEl || isLocked) return;

      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const key = e.key;

      if (!session.isReviewMode) {
        const keyUpper = key.toUpperCase();
        if (['A', 'B', 'C', 'D'].includes(keyUpper)) {
          e.preventDefault();
          handleSelectAnswer(session.currentQIndex + 1, keyUpper);
          return;
        }
        if (['1', '2', '3', '4'].includes(key)) {
          e.preventDefault();
          const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
          handleSelectAnswer(session.currentQIndex + 1, map[key]);
          return;
        }
        if (key === 'f' || key === 'F') {
          e.preventDefault();
          handleToggleFlag(session.currentQIndex + 1);
          return;
        }
      }

      if (key === 'z' || key === 'Z') {
        e.preventDefault();
        setIsZenMode((prev) => !prev);
        return;
      }

      if (key === 'ArrowRight' || key === 'Enter') {
        e.preventDefault();
        session.nextQuestion(session.exam?.total_questions || 40);
      } else if (key === 'ArrowLeft') {
        e.preventDefault();
        session.prevQuestion();
      }
    };

    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [session, isLocked]);

  // Restore saved yellow highlights whenever exam loads or mobile view mounts a pane
  useEffect(() => {
    const examId = session.exam?.id;
    const root = roomRef.current;
    if (!examId || !root || isLocked) return undefined;
    const raf = requestAnimationFrame(() => {
      restoreHighlightsForExam(root, examId);
      setHighlightCount(countUniqueHighlights(root));
    });
    return () => cancelAnimationFrame(raf);
  }, [session.exam?.id, session.mobileView, showPassagePanel, isLocked]);

  const applySplitPreset = useCallback(
    (nextIdx) => {
      setSplitPresetIdx(nextIdx);
      const preset = SPLIT_PRESETS[nextIdx] || SPLIT_PRESETS[0];
      const leftEl = splitPanel.leftRef.current;
      const rightEl = splitPanel.rightRef.current;
      if (leftEl && rightEl && typeof window !== 'undefined' && window.innerWidth >= 768) {
        leftEl.style.width = `${preset.leftPct}%`;
        rightEl.style.width = `${100 - preset.leftPct}%`;
      }
    },
    [splitPanel.leftRef, splitPanel.rightRef]
  );

  const handleCycleSplitPreset = useCallback(() => {
    applySplitPreset((splitPresetIdx + 1) % SPLIT_PRESETS.length);
  }, [applySplitPreset, splitPresetIdx]);

  const handleClearHighlights = useCallback(() => {
    const root = roomRef.current;
    if (root) {
      clearAllHighlights(root);
    }
    if (session.exam?.id) {
      clearSavedHighlightsForExam(session.exam.id);
    }
    setHighlightCount(0);
  }, [session.exam?.id]);

  useEffect(() => {
    session.timerSecondsRef.current = timer.secondsLeft;
  }, [timer.secondsLeft, session.timerSecondsRef]);

  // Lưu checkpoint thời gian mỗi 10s + pagehide/visibilitychange để F5 không bị trôi đồng hồ
  useEffect(() => {
    if (!session.exam || session.isReviewMode || isLocked) return undefined;
    const interval = setInterval(() => {
      session.persistProgress({ timerSec: session.timerSecondsRef.current }, { syncCloud: false });
    }, 10000);
    const onLeave = () => {
      session.persistProgress({ timerSec: session.timerSecondsRef.current }, { syncCloud: false });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        session.persistProgress({ timerSec: session.timerSecondsRef.current }, { syncCloud: true });
      }
    };
    window.addEventListener('pagehide', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('pagehide', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session.exam, session.isReviewMode, isLocked, session]);

  // Handlers
  const handleSelectAnswer = useCallback((qNum, letter) => {
    session.selectAnswer(qNum, letter, session.timerSecondsRef.current);
  }, [session]);

  const handleToggleFlag = useCallback((qNum) => {
    session.toggleFlag(qNum, session.timerSecondsRef.current);
  }, [session]);

  const handleJumpToQuestion = useCallback((qNum, fromPassage = false) => {
    session.jumpToQuestion(qNum);
    if (fromPassage && typeof window !== 'undefined' && window.innerWidth < 768) {
      session.setMobileView('questions');
    }
  }, [session]);

  const handleConfirmSubmit = useCallback(() => {
    if (session.exam?.is_exercise && session.answeredCount > 0) {
      timer.stop();
      void session.submitExam(session.answersRef.current, session.exam, session.timerSecondsRef.current);
      return;
    }
    session.setShowConfirmModal(true);
  }, [session, timer]);

  const handleDoSubmit = useCallback(async () => {
    timer.stop();
    await session.submitExam(session.answersRef.current, session.exam, session.timerSecondsRef.current);
  }, [session, timer]);

  const handleEnterReview = useCallback(() => {
    session.enterReviewMode();
  }, [session]);

  const handleRetake = useCallback(async () => {
    const curExam = session.exam;
    if (!curExam) return;
    const initSec = session.initialSecondsRef.current;
    const targetMinutes = curExam.is_exercise || initSec === 0
      ? 0
      : (initSec > 0 ? initSec / 60 : curExam.duration_minutes || 50);
    let freshExam = curExam;
    if (!curExam.is_exercise) {
      try {
        freshExam = await fetchThptExamForTaking(curExam.id);
      } catch (_) {
        freshExam = {
          ...curExam,
          questions: (curExam.questions || []).map(({ correct_answer, explanation, ...rest }) => rest),
        };
      }
    }
    const { restoredSeconds } = session.retakeExam(freshExam, targetMinutes);
    timer.start(restoredSeconds, session.initialSecondsRef.current);
  }, [session, timer]);

  // ──────────────────────────────────────────────
  // 3. Render khi bị khóa (Lock Overlay Gating)
  // ──────────────────────────────────────────────
  if (isLocked) {
    return (
      <div id="page-thpt-room" className="page active fixed inset-0 z-[100] bg-[#FAF5EB] flex flex-col h-[100dvh] min-h-[100dvh] w-screen overflow-hidden">
        <header className="px-6 py-3.5 bg-[#FFFDF9] border-b-2 border-[#382E2B] flex items-center justify-between select-none">
          <button
            type="button"
            onClick={handleExit}
            className="px-3.5 py-1.5 rounded-xl bg-white border-2 border-[#382E2B] text-xs font-black shadow-[2px_2px_0px_#382E2B] flex items-center gap-1.5 cursor-pointer hover:bg-[#FAF5EB] active:translate-y-0.5"
          >
            <span>←</span>
            <span>Quay lại</span>
          </button>
          <div className="font-heading font-black text-sm text-[#382E2B]">
            {examMetadata?.title || 'Phòng Luyện Đề THPT Quốc Gia'}
          </div>
          <div className="w-20" />
        </header>

        <div className="flex-1 flex items-center justify-center p-4">
          <CrayonLockOverlay
            mode="inline"
            title="Đề Thi Dành Riêng Cho Gói PRO"
            description={`Đề thi "${examMetadata?.title || 'này'}" thuộc kho đề thi nâng cao của HiVocab PRO. Nâng cấp ngay để làm bài thi có bấm giờ tự động 50 phút, ma trận 40 câu hỏi và chấm điểm chi tiết!`}
            onUpgrade={() => openModal('pricingModal', { defaultPlanId: 'pro_6m' })}
            onBack={handleExit}
            ctaText="Nâng Cấp PRO Để Vào Thi Ngay"
            backText="Quay lại danh sách đề thi"
          />
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────
  // 4. Render Loading & Error state
  // ──────────────────────────────────────────────
  if (initError) {
    return (
      <div id="page-thpt-room" className="page active fixed inset-0 z-[100] bg-[#FAF5EB] flex flex-col h-[100dvh] min-h-[100dvh] w-screen overflow-hidden items-center justify-center p-6">
        <div className="bg-white rounded-3xl border-2 border-[#382E2B] p-8 max-w-md w-full text-center shadow-[4px_6px_0px_#382E2B]">
          <AlertTriangle className="w-10 h-10 text-[#C85A3F] mx-auto mb-3 shrink-0" />
          <h3 className="font-heading font-black text-lg text-[#382E2B] mb-2">Không thể tải đề thi</h3>
          <p className="text-xs font-semibold text-[#766C5F] mb-6">{initError}</p>
          <button
            type="button"
            onClick={handleExit}
            className="w-full py-2.5 px-4 bg-[#5a7d4d] text-white font-black text-xs rounded-xl border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B]"
          >
            Quay lại danh sách đề thi
          </button>
        </div>
      </div>
    );
  }

  if (!session.exam) {
    return (
      <div id="page-thpt-room" className="page active fixed inset-0 z-[100] bg-[#FAF5EB] flex flex-col h-[100dvh] min-h-[100dvh] w-screen overflow-hidden items-center justify-center gap-4">
        <div className="w-12 h-12 border-4 border-[#5a7d4d]/30 border-t-[#5a7d4d] rounded-full animate-spin" />
        <p className="text-[#382E2B] text-sm font-bold">Đang nạp đề thi THPT...</p>
      </div>
    );
  }

  // ──────────────────────────────────────────────
  // 5. Main Exam Room Interface
  // ──────────────────────────────────────────────
  const leftColClass = {
    passage:   'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-full transition-all',
    questions: 'hidden md:flex w-full md:w-1/2 flex-col bg-white overflow-hidden min-h-0 md:h-full transition-all',
    both:      'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-1/2 md:h-full transition-all',
  }[session.mobileView] || 'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-1/2 md:h-full';

  const rightColClass = !showPassagePanel
    ? 'w-full flex flex-col bg-white overflow-hidden min-h-0 h-full transition-all'
    : ({
        passage:   'hidden md:flex w-full md:w-1/2 flex-col bg-white overflow-hidden min-h-0 md:h-full transition-all border-l border-[#E5E7EB] md:border-l-0',
        questions: 'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-full transition-all border-l border-[#E5E7EB] md:border-l-0',
        both:      'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-1/2 md:h-full transition-all border-l border-[#E5E7EB] md:border-l-0',
      }[session.mobileView] || 'w-full md:w-1/2 flex flex-col bg-white overflow-hidden min-h-0 h-1/2 md:h-full');

  return (
    <div
      ref={roomRef}
      id="page-thpt-room"
      className="page active fixed inset-0 z-[100] bg-white flex flex-col h-[100dvh] min-h-[100dvh] w-screen overflow-hidden"
    >
      <ExamHeader
        exam={session.exam}
        answers={session.answers}
        currentQIndex={session.currentQIndex}
        answeredCount={session.answeredCount}
        isReviewMode={session.isReviewMode}
        results={session.results}
        timerDisplay={timer.displayText}
        isTimerWarning={timer.isWarning}
        isZenMode={isZenMode}
        onToggleZenMode={() => setIsZenMode((prev) => !prev)}
        showPassagePanel={showPassagePanel}
        splitPresetLabel={SPLIT_PRESETS[splitPresetIdx]?.label || '50/50'}
        onCycleSplitPreset={handleCycleSplitPreset}
        onPrev={session.prevQuestion}
        onNext={() => session.nextQuestion(session.exam?.total_questions || 40)}
        onChangeFontSize={session.changeFontSize}
        onToggleFullscreen={() => {
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          } else {
            document.exitFullscreen?.().catch(() => {});
          }
        }}
        onConfirmSubmit={handleConfirmSubmit}
        onShowResults={() => session.setShowResultsModal(true)}
        onSaveAndExit={handleSaveAndExit}
        onExit={handleSaveAndExit}
      />

      <div ref={splitPanel.containerRef} className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative">
        {showPassagePanel && (
          <div ref={splitPanel.leftRef} className={leftColClass}>
            <ExamPassagePanel
              exam={session.exam}
              answers={session.answers}
              currentQIndex={session.currentQIndex}
              fontSizeClass={session.fontSizeClass}
              onJumpToQuestion={(qNum) => handleJumpToQuestion(qNum, true)}
              passagePaneRef={splitPanel.passagePaneRef}
            />
          </div>
        )}

        {showPassagePanel && (
          <div
            ref={splitPanel.dividerRef}
            onDoubleClick={() => applySplitPreset(0)}
            className="hidden md:flex items-center justify-center w-1 bg-[#E5E7EB] hover:bg-[#4D6B53]/70 cursor-col-resize shrink-0 transition-colors z-10 select-none group"
            title="Kéo trái/phải để chỉnh kích thước · Nháy đúp để về 50/50"
          >
            <span className="w-0.5 h-8 rounded-full bg-[#CBD5E1] group-hover:bg-white transition-colors" />
          </div>
        )}

        <div ref={splitPanel.rightRef} className={rightColClass}>
          <ExamQuestionsPanel
            exam={session.exam}
            currentQIndex={session.currentQIndex}
            answers={session.answers}
            flags={session.flags}
            isReviewMode={session.isReviewMode}
            results={session.results}
            fontSizeClass={session.fontSizeClass}
            isFullWidth={!showPassagePanel}
            questionsPaneRef={splitPanel.questionsPaneRef}
            onSelectAnswer={handleSelectAnswer}
            onToggleFlag={handleToggleFlag}
            onJumpToQuestion={(qNum) => handleJumpToQuestion(qNum, false)}
            onNextQuestion={() => session.nextQuestion(session.exam?.total_questions || 40)}
            onOpenResults={handleConfirmSubmit}
            onReportAnswer={(qNum, q) => {
              setReportModal({ qNum, q });
              setReportSelAns(session.answers[qNum] || '');
              setReportNote('');
              setReportSent(false);
            }}
          />
        </div>
      </div>

      <ExamHighlightPopover
        roomRef={roomRef}
        examId={session.exam?.id}
        onHighlightsChange={setHighlightCount}
      />

      <ExamPalette
        exam={session.exam}
        currentQIndex={session.currentQIndex}
        answers={session.answers}
        flags={session.flags}
        isReviewMode={session.isReviewMode}
        results={session.results}
        mobileView={session.mobileView}
        showPassagePanel={showPassagePanel}
        isZenMode={isZenMode}
        onToggleZenMode={() => setIsZenMode((prev) => !prev)}
        highlightCount={highlightCount}
        onClearHighlights={handleClearHighlights}
        onSetMobileView={session.setMobileView}
        onJumpToQuestion={(qNum) => handleJumpToQuestion(qNum, true)}
      />

      {session.showConfirmModal && (
        <ExamConfirmModal
          exam={session.exam}
          answers={session.answers}
          onConfirm={handleDoSubmit}
          onCancel={() => session.setShowConfirmModal(false)}
        />
      )}

      {session.showResultsModal && (
        <ExamResultsModal
          exam={session.exam}
          results={session.results}
          onReview={handleEnterReview}
          onRetake={handleRetake}
          onExit={handleExit}
        />
      )}

      {/* Answer Report Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-xl p-6 max-w-md w-full select-none animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-[#ECEFF1] mb-4">
              <h3 className="font-heading font-black text-base text-[#382E2B] flex items-center gap-2">
                <Flag className="w-4 h-4 text-[#C85A3F] shrink-0" />
                <span>Báo lỗi câu {reportModal.qNum}</span>
              </h3>
              <button
                type="button"
                onClick={() => setReportModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-xs font-bold"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSent ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#5a7d4d] mx-auto block shrink-0" />
                <p className="font-bold text-sm text-[#382E2B]">Cảm ơn bạn đã phản hồi!</p>
                <p className="text-xs text-[#766C5F]">Đội ngũ giáo viên HiVocab sẽ kiểm tra và điều chỉnh câu hỏi sớm nhất.</p>
                <button
                  type="button"
                  onClick={() => setReportModal(null)}
                  className="mt-4 px-6 py-2 rounded-2xl bg-[#5a7d4d] text-white text-xs font-black border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B]"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <>
                <p className="text-xs text-[#766C5F] mb-3">
                  Nếu bạn thấy đáp án hoặc nội dung câu hỏi có sai sót, hãy chọn đáp án bạn cho là đúng và gửi góp ý:
                </p>

                <div className="space-y-2 mb-4">
                  <label className="block text-xs font-bold text-[#382E2B]">Theo bạn đáp án đúng là:</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['A', 'B', 'C', 'D'].map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setReportSelAns(letter)}
                        className={`py-2 rounded-xl text-xs font-black border-2 transition-all cursor-pointer ${
                          reportSelAns === letter
                            ? 'bg-[#D36135] text-white border-[#382E2B] shadow-[2px_2px_0px_#382E2B]'
                            : 'bg-white text-[#382E2B] border-[#382E2B]/30 hover:border-[#382E2B]'
                        }`}
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-xs font-bold text-[#382E2B] mb-1">Ghi chú thêm (không bắt buộc):</label>
                  <textarea
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="Giải thích vì sao bạn nghĩ đáp án này đúng..."
                    rows={3}
                    className="w-full p-2.5 text-xs bg-[#FAF5EB] rounded-xl border border-[#382E2B]/40 focus:outline-none focus:border-[#382E2B] font-medium resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold hover:bg-slate-200"
                  >
                    Huỷ
                  </button>
                  <button
                    type="button"
                    disabled={reportSending}
                    onClick={async () => {
                      if (!reportSelAns) {
                        window.showHiToast?.('Vui lòng chọn đáp án bạn cho là đúng.', 'error');
                        return;
                      }
                      if (!user?.id) {
                        window.showHiToast?.('Vui lòng đăng nhập tài khoản HiVocab để gửi báo lỗi câu hỏi.', 'error');
                        return;
                      }
                      setReportSending(true);
                      try {
                        const { error: insErr } = await supabase.from('answer_reports').insert([{
                          user_id: user.id,
                          exam_id: String(session.exam.id),
                          question_number: Number(reportModal.qNum),
                          system_answer: reportModal.q?.correct_answer ? String(reportModal.q.correct_answer) : null,
                          reported_answer: String(reportSelAns),
                          note: reportNote ? String(reportNote) : null,
                          status: 'pending',
                          created_at: new Date().toISOString(),
                        }]);
                        if (insErr) {
                          console.warn('[PageThptRoom] answer_reports insert error:', insErr);
                          window.showHiToast?.(insErr.message || 'Gửi báo lỗi thất bại. Vui lòng thử lại.', 'error');
                          setReportSending(false);
                          return;
                        }
                        setReportSent(true);
                      } catch (err) {
                        console.error('[PageThptRoom] Answer report exception:', err);
                        window.showHiToast?.('Gửi báo lỗi thất bại. Vui lòng thử lại.', 'error');
                      }
                      setReportSending(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors disabled:opacity-60 shadow-xs cursor-pointer"
                  >
                    {reportSending ? 'Đang gửi...' : 'Gửi báo cáo'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PageThptRoom;
