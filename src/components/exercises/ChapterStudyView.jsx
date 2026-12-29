// src/components/exercises/ChapterStudyView.jsx
// Giao diện Học Lý thuyết Chuyên đề 9+ THPT + Nút gạt Lý thuyết / Bài tập (chia 25 câu / Practice Test)
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  History,
  BookOpen,
  PenTool,
  CheckCircle2,
  Play,
  Layers,
} from 'lucide-react';
import { TheoryContentRenderer } from './TheoryContentRenderer.jsx';
import {
  getExerciseTheoryData,
  getExerciseQuestions,
  getExerciseScores,
} from '../../services/exercisesService.js';
import {
  fetchUserExamAttempts,
  getLocalBestScoresMap,
  saveActiveExamStartConfig,
} from '../../services/examHistoryService.js';
import {
  buildExercisePracticeTests,
  getPracticeTestExamId,
  readPracticeTestProgress,
} from '../../utils/exercisePracticeTests.js';
import { ExamHistoryModal } from '../thpt/ExamModals.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { triggerHaptic } from '../ui/crayon/index.jsx';

function PracticeTestCard({ test, bestScore, savedProgress, onStart }) {
  const answeredCount = savedProgress && !savedProgress.submitted
    ? Object.keys(savedProgress.answers || {}).length
    : 0;
  const hasBest = bestScore && typeof bestScore.score === 'number';
  const scoreColor = hasBest
    ? bestScore.score >= 8
      ? 'text-[#4D6B53] bg-[#E8F1E8] border-[#4D6B53]/30'
      : bestScore.score >= 5
      ? 'text-[#B45309] bg-[#FFF7E8] border-[#D98A1C]/40'
      : 'text-[#D95D39] bg-[#FBECE7] border-[#D95D39]/35'
    : '';

  return (
    <div className="bg-[#FFFDF9] rounded-2xl border-[1.5px] border-[#E3D7C5] hover:border-[#382E2B] p-4 flex flex-col justify-between gap-3 transition-colors">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-[11px] font-bold">
              <Layers className="w-3 h-3 shrink-0" />
              <span>{test.count} câu</span>
            </span>
            <span className="text-[12px] font-semibold text-[#6E6259] tabular-nums">
              {test.rangeLabel}
            </span>
          </div>
          <h3 className="font-heading font-bold text-[16px] text-[#382E2B] mt-1.5 leading-snug">
            {test.title}
          </h3>
        </div>

        {hasBest && (
          <div className={`shrink-0 px-2.5 py-1 rounded-xl border text-right tabular-nums ${scoreColor}`}>
            <div className="text-[15px] font-bold font-mono leading-none">
              {bestScore.score.toFixed(2)}
            </div>
            <div className="text-[10px] font-bold mt-0.5">
              {bestScore.correct}/{test.count} đúng
            </div>
          </div>
        )}
      </div>

      {answeredCount > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E6259]">
            <span>Đang làm dở</span>
            <span className="font-bold text-[#D98A1C] tabular-nums">
              {answeredCount}/{test.count} câu
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#FAF5EB] overflow-hidden border border-[#E3D7C5]">
            <div
              className="h-full bg-[#D98A1C] rounded-full"
              style={{ width: `${Math.min(100, Math.round((answeredCount / Math.max(1, test.count)) * 100))}%` }}
            />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          triggerHaptic(10);
          onStart(test);
        }}
        className={`w-full min-h-[44px] px-4 py-2 rounded-xl font-bold text-xs sm:text-sm border-2 border-[#382E2B] hi-crayon-btn-highlight active:translate-y-0.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
          answeredCount > 0
            ? 'bg-[#D95D39] text-white'
            : hasBest
            ? 'bg-[#FAF5EB] text-[#382E2B] hover:bg-[#F5EFE3]'
            : 'bg-[#4D6B53] text-white hover:bg-[#3F5944]'
        }`}
      >
        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
        <span>
          {answeredCount > 0
            ? `Làm tiếp (${answeredCount}/${test.count})`
            : hasBest
            ? 'Luyện lại'
            : `Bắt đầu ${test.title}`}
        </span>
      </button>
    </div>
  );
}

export function ChapterStudyView({ exercise, onBack }) {
  const { navigateTo } = useRoute();
  const [theoryData, setTheoryData] = useState({ theory_and_strategy: '', examples: [] });
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('theory'); // 'theory' | 'exercises'
  const [attempts, setAttempts] = useState([]);
  const [bestScoresMap, setBestScoresMap] = useState(() => getLocalBestScoresMap());
  const [showHistory, setShowHistory] = useState(false);

  const practiceTests = useMemo(
    () => buildExercisePracticeTests(questions, 25),
    [questions]
  );

  // Start a specific 25-question Practice Test (or full set if test == null)
  const handleStartPracticeTest = useCallback(
    (test = null) => {
      if (!navigateTo) return;
      sessionStorage.setItem('hv_roadmap_open_book', 'book2');
      sessionStorage.setItem('hv_chuyende_active_id', exercise.id);

      if (test) {
        const ptExamId = getPracticeTestExamId(exercise.id, test.index);
        saveActiveExamStartConfig({
          examId: ptExamId,
          exerciseId: exercise.id,
          isExercise: true,
          exerciseTitle: `${exercise.title} · ${test.title} (${test.rangeLabel})`,
          topicGroup: exercise.topic_group,
          minutes: 0,
          practiceTest: {
            index: test.index,
            title: test.title,
            rangeLabel: test.rangeLabel,
            startOffset: test.startOffset,
            endOffset: test.endOffset,
            storageKey: ptExamId,
            baseExerciseId: exercise.id,
          },
        });
      } else {
        saveActiveExamStartConfig({
          examId: exercise.id,
          exerciseId: exercise.id,
          isExercise: true,
          exerciseTitle: exercise.title,
          topicGroup: exercise.topic_group,
          minutes: 0,
        });
      }
      navigateTo('thpt-room', true);
    },
    [exercise, navigateTo]
  );

  const handleReviewAttempt = useCallback(
    (attempt) => {
      if (!navigateTo || !attempt) return;
      sessionStorage.setItem('hv_roadmap_open_book', 'book2');
      sessionStorage.setItem('hv_chuyende_active_id', exercise.id);
      const ptMatch = String(attempt.examId || '').match(/::pt_(\d+)$/);
      const matchedPt = ptMatch
        ? practiceTests.find((t) => t.index === Number(ptMatch[1]))
        : null;

      saveActiveExamStartConfig({
        examId: attempt.examId || exercise.id,
        exerciseId: exercise.id,
        isExercise: true,
        exerciseTitle: attempt.title || exercise.title,
        topicGroup: exercise.topic_group,
        minutes: 0,
        reviewAttempt: attempt,
        ...(matchedPt
          ? {
              practiceTest: {
                index: matchedPt.index,
                title: matchedPt.title,
                rangeLabel: matchedPt.rangeLabel,
                startOffset: matchedPt.startOffset,
                endOffset: matchedPt.endOffset,
                storageKey: attempt.examId,
                baseExerciseId: exercise.id,
              },
            }
          : {}),
      });
      setShowHistory(false);
      navigateTo('thpt-room', true);
    },
    [exercise, navigateTo, practiceTests]
  );

  // Load theory, questions & attempt history
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [thData, qs, histRes] = await Promise.all([
          getExerciseTheoryData(exercise.id),
          getExerciseQuestions(exercise.id),
          fetchUserExamAttempts(),
        ]);
        if (!cancelled) {
          setTheoryData({
            theory_and_strategy: thData?.theory_and_strategy || exercise.description || '',
            examples: Array.isArray(thData?.examples) ? thData.examples : [],
          });
          setQuestions(qs || []);
          const allMap = histRes?.historyMap || {};
          const combinedAttempts = [];
          Object.entries(allMap).forEach(([k, list]) => {
            if (k === exercise.id || k.startsWith(`${exercise.id}::pt_`)) {
              if (Array.isArray(list)) combinedAttempts.push(...list);
            }
          });
          combinedAttempts.sort((a, b) => b.submittedAt - a.submittedAt);
          setAttempts(combinedAttempts);
          if (histRes?.bestScores) {
            setBestScoresMap(histRes.bestScores);
          }
        }
      } catch (err) {
        console.error('Error loading chapter:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [exercise]);

  const totalCount = questions.length || exercise.total_questions || 0;
  const legacyScore = getExerciseScores()?.[exercise.id];
  const hasHistory = attempts.length > 0 || Boolean(legacyScore);

  const completedTestsCount = useMemo(
    () =>
      practiceTests.filter((t) => {
        const ptId = getPracticeTestExamId(exercise.id, t.index);
        return typeof bestScoresMap?.[ptId]?.score === 'number';
      }).length,
    [practiceTests, exercise.id, bestScoresMap]
  );

  const renderPracticeTestsSection = () => (
    <section
      aria-label="Bài tập thực hành chia 25 câu"
      className="rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_4px_0px_#382E2B] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-dashed border-[#E3D7C5]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4D6B53]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Chia nhỏ 25 câu / Practice Test · Thoát giữa chừng vẫn lưu bài</span>
          </div>
          <h2 className="text-[18px] sm:text-xl font-bold text-[#382E2B] font-heading mt-0.5">
            Bài tập thực chiến ({practiceTests.length} đề · {totalCount} câu)
          </h2>
        </div>

        {practiceTests.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-xs font-bold tabular-nums">
              Đã hoàn thành {completedTestsCount}/{practiceTests.length}
            </span>
            <button
              type="button"
              onClick={() => handleStartPracticeTest(null)}
              className="px-3 py-1.5 rounded-full bg-[#FAF5EB] hover:bg-[#F5EFE3] border border-[#E3D7C5] text-xs font-bold text-[#6E6259] hover:text-[#382E2B] cursor-pointer transition-colors"
            >
              Làm liền {totalCount} câu
            </button>
          </div>
        )}
      </div>

      {practiceTests.length === 0 ? (
        <p className="text-sm font-semibold text-[#6E6259] py-6 text-center">
          Chuyên đề này chưa có câu hỏi bài tập.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {practiceTests.map((test) => {
            const ptId = getPracticeTestExamId(exercise.id, test.index);
            return (
              <PracticeTestCard
                key={test.id}
                test={test}
                bestScore={bestScoresMap?.[ptId]}
                savedProgress={readPracticeTestProgress(ptId)}
                onStart={handleStartPracticeTest}
              />
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="w-full max-w-6xl mx-auto pb-24 px-3 sm:px-6 pt-3 space-y-4">
      {/* Top Bar: Back + Segmented Theory / Exercises Toggle + History */}
      <div className="sticky top-0 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[#FAF5EB]/95 backdrop-blur-md border-b border-[#E3D7C5] flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] font-bold text-xs border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] flex items-center gap-1.5 cursor-pointer active:translate-y-0.5 transition-all"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">29 Chuyên đề</span>
          <span className="sm:hidden">Thoát</span>
        </button>

        {/* Top Switcher between Theory & Practice Exercises */}
        <div
          role="tablist"
          aria-label="Chuyển đổi Lý thuyết và Bài tập"
          className="flex items-center bg-[#F5EFE3] border-[1.5px] border-[#382E2B] p-1 rounded-full gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'theory'}
            onClick={() => {
              triggerHaptic(8);
              setActiveTab('theory');
              if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'theory'
                ? 'bg-[#4D6B53] text-white shadow-[0_1.5px_0px_#382E2B]'
                : 'text-[#6E6259] hover:text-[#382E2B]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Lý thuyết</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'exercises'}
            onClick={() => {
              triggerHaptic(8);
              setActiveTab('exercises');
              if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'exercises'
                ? 'bg-[#D95D39] text-white shadow-[0_1.5px_0px_#382E2B]'
                : 'text-[#6E6259] hover:text-[#382E2B]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 shrink-0" />
            <span>Bài tập ({practiceTests.length || 1} đề)</span>
          </button>
        </div>

        {hasHistory ? (
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#FFF7E8] hover:bg-[#FDE68A] text-[#92400E] font-bold text-xs border border-[#D98A1C]/40 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Lịch sử</span>
            <span className="tabular-nums">({attempts.length || 1})</span>
          </button>
        ) : (
          <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-[#FFFDF9] text-[#6E6259] font-bold text-xs border border-[#E3D7C5] truncate max-w-[200px]">
            {exercise.topic_group || 'Chuyên đề 9+ THPT'}
          </span>
        )}
      </div>

      {/* Compact Chapter Title Banner */}
      <div className="rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#4D6B53]">
            {exercise.topic_group || 'Chuyên đề 9+ THPT'}
          </span>
          <h1 className="text-[19px] sm:text-2xl font-heading font-bold text-[#382E2B] leading-snug">
            {exercise.title}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[#6E6259]">
            {practiceTests.length > 0
              ? `Chia thành ${practiceTests.length} bài Practice Test (${totalCount} câu, tối đa 25 câu/đề)`
              : `Lý thuyết trọng tâm & ${totalCount} câu thực chiến`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (practiceTests.length > 0) {
              handleStartPracticeTest(practiceTests[0]);
            } else {
              handleStartPracticeTest(null);
            }
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#4D6B53] hover:bg-[#3F5944] text-white font-bold text-xs sm:text-sm border-2 border-[#382E2B] hi-crayon-btn-highlight cursor-pointer shrink-0 active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-2"
        >
          <span>
            {practiceTests.length > 0
              ? `Làm ngay ${practiceTests[0].title} (${practiceTests[0].count} câu)`
              : `Vào luyện tập (${totalCount} câu)`}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      {/* Body */}
      {loading ? (
        <div className="py-20 text-center">
          <div className="w-10 h-10 border-4 border-[#4D6B53] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-[#6E6259]">Đang tải nội dung lý thuyết &amp; chia bộ Practice Test...</p>
        </div>
      ) : activeTab === 'exercises' ? (
        renderPracticeTestsSection()
      ) : (
        <div className="space-y-6">
          <TheoryContentRenderer
            theoryText={theoryData.theory_and_strategy}
            theoryExamples={theoryData.examples}
            chapterTitle={exercise.title}
            onOpenExamRoom={() => handleStartPracticeTest(practiceTests[0] || null)}
            questionCount={practiceTests[0]?.count || totalCount}
          />

          {/* Bottom of Theory: Practice Tests directly visible after reading theory */}
          {renderPracticeTestsSection()}
        </div>
      )}

      {showHistory && (
        <ExamHistoryModal
          examTitle={exercise.title}
          attempts={
            attempts.length > 0
              ? attempts
              : legacyScore
                ? [
                    {
                      id: 'legacy-best',
                      examId: exercise.id,
                      title: exercise.title,
                      score: Math.round((legacyScore.score / Math.max(1, legacyScore.total)) * 10 * 100) / 100,
                      correct: legacyScore.score,
                      total: legacyScore.total,
                      percentage: legacyScore.percentage || 0,
                      timeSpentSeconds: 0,
                      submittedAt: legacyScore.completedAt || Date.now(),
                    },
                  ]
                : []
          }
          onClose={() => setShowHistory(false)}
          onReviewAttempt={handleReviewAttempt}
          onRetake={() => {
            setShowHistory(false);
            handleStartPracticeTest(practiceTests[0] || null);
          }}
        />
      )}
    </div>
  );
}

export default ChapterStudyView;
