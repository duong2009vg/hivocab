// src/components/pages/PageTopicDetail.jsx
// 100% Exact match to "frontend fix" (code.html, DESIGN.md, screen.png)
import React, { useMemo, useState, useEffect, useRef, useId } from 'react';
import { 
  BookOpen, 
  Lock, 
  FileText, 
  Lightbulb, 
  Sparkles, 
  Flag, 
  ArrowLeft, 
  Check, 
  RotateCcw, 
  Folder, 
  Plus, 
  Search, 
  Award, 
  GraduationCap, 
  Briefcase, 
  Landmark, 
  Compass, 
  Share2,
  Pencil,
  Settings,
  X
} from 'lucide-react';
import { useTopicDetail } from '../../hooks/useTopicDetail.js';
import { useRoute } from '../../router/RouteContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { CrayonProBadge } from '../common/CrayonProBadge.jsx';
import { CrayonCard, CrayonButton } from '../ui/crayon/index.jsx';

export function PageTopicDetail() {
  const { user, isPro: isAuthPro } = useAuth();
  const {
    topicId,
    topicName,
    category,
    loading,
    error,
    isUserPro,
    isOwner,
    hasExplicitMergedLesson,
    isUpdatingLessons,
    isRenamingTopic,
    isCambridge,
    camHierarchy,
    camStats,
    currentTestIndex,
    setCurrentTestIndex,
    currentPassages,
    lessons,
    nonCamTotalWords,
    openPassage,
    openLesson,
    toggleSplitLessons,
    renameCurrentTopic,
    startPractice,
    startReading,
  } = useTopicDetail();

  const { navigateTo } = useRoute();
  const { openModal } = useModal();

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftPerLesson, setDraftPerLesson] = useState('50');
  const splitDialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const splitTitleId = useId();
  const splitInputId = useId();

  useEffect(() => {
    setIsEditingTitle(false);
    setDraftTitle('');
  }, [topicId]);

  const currentPerLesson = useMemo(() => {
    if (lessons.length > 1 && Number(lessons[0]?.totalWords) > 0) {
      return Number(lessons[0].totalWords);
    }
    if (topicId && typeof window !== 'undefined') {
      try {
        const saved = Number(localStorage.getItem(`hivocab_words_per_lesson:${topicId}`));
        if (Number.isFinite(saved) && saved >= 5) return Math.floor(saved);
      } catch (_) {}
    }
    return 50;
  }, [lessons, topicId]);

  const openSplitSettings = () => {
    if (isUpdatingLessons) return;
    setDraftPerLesson(String(currentPerLesson));
    const dlg = splitDialogRef.current;
    if (dlg && !dlg.open) {
      dlg.returnValue = '';
      dlg.showModal();
    }
  };

  const closeSplitSettings = () => {
    const dlg = splitDialogRef.current;
    if (dlg?.open) {
      dlg.close('cancel');
    }
  };

  const handleApplyPerLesson = async (e) => {
    e.preventDefault();
    const maxCap = Math.max(50, totalWords || 50);
    const parsed = Math.floor(Number(draftPerLesson) || 0);
    if (!Number.isFinite(parsed) || parsed < 5) return;
    const targetPerLesson = Math.min(maxCap, parsed);
    if (totalWords > 0 && targetPerLesson >= totalWords) {
      closeSplitSettings();
      await toggleSplitLessons(false, targetPerLesson);
      return;
    }
    closeSplitSettings();
    await toggleSplitLessons(true, targetPerLesson);
  };

  const startEditingTitle = () => {
    if (!isOwner || isRenamingTopic) return;
    setDraftTitle(topicName || '');
    setIsEditingTitle(true);
  };

  const cancelEditingTitle = () => {
    if (isRenamingTopic) return;
    setIsEditingTitle(false);
    setDraftTitle('');
  };

  const submitEditingTitle = async (e) => {
    if (e) e.preventDefault();
    const ok = await renameCurrentTopic(draftTitle);
    if (ok) {
      setIsEditingTitle(false);
    }
  };

  const effectiveIsPro = Boolean(isAuthPro || isUserPro);
  const handleOpenProModal = (passage) => {
    openModal('pricingModal', {
      defaultPlanId: 'pro_6m',
      onSuccess: () => openPassage(passage, currentTest?.name),
    });
  };

  // Metrics computation safely guarded against NaN
  const totalTests = useMemo(() => {
    return isCambridge ? (camHierarchy?.tests?.length || 0) : 0;
  }, [isCambridge, camHierarchy]);

  const totalPassages = useMemo(() => {
    return isCambridge
      ? (camStats?.totalPassages || camHierarchy?.tests?.reduce((sum, t) => sum + (t.passages?.length || 0), 0) || 0)
      : 0;
  }, [isCambridge, camStats, camHierarchy]);

  const totalWords = useMemo(() => {
    if (isCambridge) {
      if (camStats?.totalWords && camStats.totalWords > 0) return camStats.totalWords;
      return (
        camHierarchy?.tests?.reduce(
          (sum, t) => sum + (t.passages?.reduce((pSum, p) => pSum + (p.totalWords || p.wordsCount || 0), 0) || 0),
          0
        ) || 0
      );
    }
    return nonCamTotalWords || 0;
  }, [isCambridge, camStats, camHierarchy, nonCamTotalWords]);

  const learnedCount = useMemo(() => {
    if (isCambridge) {
      return (
        camHierarchy?.tests?.reduce(
          (sum, t) => sum + (t.passages?.reduce((pSum, p) => pSum + (p.learnedWords || 0), 0) || 0),
          0
        ) || 0
      );
    }
    return lessons?.reduce((sum, l) => sum + (l.learnedWords || 0), 0) || 0;
  }, [isCambridge, camHierarchy, lessons]);

  const overallProgress = useMemo(() => {
    if (totalWords > 0 && learnedCount > 0) {
      return Math.min(100, Math.round((learnedCount / totalWords) * 100));
    }
    if (isCambridge) {
      const allPassages = camHierarchy?.tests?.flatMap((t) => t.passages || []) || [];
      if (allPassages.length === 0) return 0;
      const totalProg = allPassages.reduce((sum, p) => sum + (p.progress || 0), 0);
      return Math.round(totalProg / allPassages.length);
    }
    if (!lessons || lessons.length === 0) return 0;
    const totalProg = lessons.reduce((sum, l) => sum + (l.progress || 0), 0);
    return Math.round(totalProg / lessons.length);
  }, [totalWords, learnedCount, isCambridge, camHierarchy, lessons]);

  const dueOrLearningCount = useMemo(() => {
    return Math.max(0, totalWords - learnedCount);
  }, [totalWords, learnedCount]);

  // Owner-only 2-way toggle: merge existing multi-lessons into 1, or split back by 50 words/lesson
  const canToggleLessonSplit = !isCambridge && isOwner && totalWords > 0;
  const isLessonSplitOn = lessons.length > 1 || (totalWords <= 50 && !hasExplicitMergedLesson);

  // Only topics in CAM and IELTS Actual Tests are IELTS Reading topics
  const isIeltsReadingTopic = useMemo(() => {
    const cat = String(category || '').trim().toLowerCase();
    const isCamOrActual = (
      cat === 'cam' ||
      cat === 'cambridge' ||
      cat === 'ielts actual tests' ||
      cat === 'ielts actual test' ||
      cat.includes('actual test')
    );
    return isCamOrActual || (isCambridge && (cat === 'cam' || cat.includes('actual') || /^cam\b/i.test(topicName) || /^ielts\s*vol\b/i.test(topicName)));
  }, [category, isCambridge, topicName]);

  const topicCategoryLabel = useMemo(() => {
    const cat = String(category || '').trim().toLowerCase();
    if (cat === 'cam' || cat === 'cambridge') return 'Bộ đề Cambridge Official';
    if (cat.includes('actual')) return 'Bộ đề IELTS Actual Tests';
    if (cat.includes('dest')) return 'Destination C1-C2';
    if (cat.includes('common')) return 'Common Words';
    if (cat.includes('oxford')) return 'Oxford 3000';
    if (cat.includes('tuvungcuatoi') || cat.includes('cuatoi') || cat === 'personal') return 'Từ vựng của tôi';
    if (cat.includes('9+') || (cat.includes('thpt') && cat.includes('2027'))) return '9+ THPT Quốc Gia 2027';
    if (cat.includes('thpt') || cat.includes('dgnl')) return 'THPT/ĐGNL';
    if (cat.includes('sat')) return 'SAT 3500';
    if (category && category !== 'general') return category;
    return 'Chủ đề từ vựng';
  }, [category]);

  const currentTest = isCambridge && camHierarchy?.tests ? camHierarchy.tests[currentTestIndex] : null;
  const firstPassage = currentPassages?.[0];

  const passage1Suggestion = useMemo(() => {
    if (!firstPassage) return 'Passage 1';
    const rawTitle = (firstPassage.title || '').trim();
    if (!rawTitle) return 'Passage 1';
    if (/^passage\s*1\b/i.test(rawTitle)) return rawTitle;
    return `Passage 1: ${rawTitle}`;
  }, [firstPassage]);

  const handleAddWord = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để thêm từ mới',
        message: 'Bạn cần đăng nhập tài khoản để thêm và lưu từ vựng vào chủ đề nhé!',
        actionName: 'thêm từ vựng',
      });
      return;
    }
    if (!isOwner) return;
    openModal('addWord', { topicId });
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `HiVocab - ${topicName}`,
          text: `Cùng học từ vựng bài đọc ${topicName} trên HiVocab nhé!`,
          url: window.location.href,
        });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        alert('Đã sao chép liên kết vào bộ nhớ tạm!');
      }
    } catch (_) {}
  };

  // Colors for passage badges
  const passageBadgeColors = [
    { badgeBg: 'bg-[#FFF5E6]', progBg: 'bg-[#E0F2E9] text-emerald-800 border-emerald-400', barColor: 'bg-[#4D6B53]' },
    { badgeBg: 'bg-[#EBF4FA]', progBg: 'bg-[#FEF3C7] text-amber-800 border-amber-300', barColor: 'bg-amber-500' },
    { badgeBg: 'bg-[#FFF0ED]', progBg: 'bg-[#F3EEEA] text-[#786F66] border-gray-300', barColor: 'bg-gray-300' },
  ];

  return (
    <div
      id="page-topic-detail"
      className="page active min-h-screen text-[#302A24] font-['Quicksand',sans-serif] bg-[#FBF8F1] antialiased selection:bg-[#C85A3F] selection:text-white"
      style={{ backgroundImage: 'radial-gradient(#D6CEC2 1.2px, transparent 1.2px)', backgroundSize: '20px 20px' }}
    >
      {/* ========================================================================= */}
      {/* MOBILE LAYOUT (block lg:hidden)                                           */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full max-w-md mx-auto min-h-screen flex flex-col pb-28">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-40 bg-[#FBF8F1]/95 backdrop-blur-xs px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 border-b border-[#E8DEC8] pwa-safe-top-sticky">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <button
              onClick={() => navigateTo('topics')}
              aria-label="Quay lại"
              className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl bg-white flex items-center justify-center text-[#302A24] border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:scale-95 transition-transform cursor-pointer"
              type="button"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
              </svg>
            </button>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-bold text-base text-[#302A24] truncate font-['Comfortaa',sans-serif]">{topicName || 'Chi tiết'}</span>
              <span className="text-[11px] text-[#786F66] truncate">
                {isIeltsReadingTopic ? 'Luyện đọc & Từ vựng' : 'Chủ đề từ vựng'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleShare}
              aria-label="Chia sẻ chủ đề"
              className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl bg-white text-[#302A24] flex items-center justify-center border border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:scale-95 transition-transform cursor-pointer"
              title="Chia sẻ"
              type="button"
            >
              <svg className="w-4 h-4 text-[#786F66]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
              </svg>
            </button>
            {isOwner && (
              <CrayonButton
                variant="secondary"
                size="sm"
                onClick={handleAddWord}
                aria-label="Thêm từ mới vào chủ đề"
                className="min-h-[44px]"
              >
                + Từ mới
              </CrayonButton>
            )}
          </div>
        </header>

        {/* Mascot Encouragement Strip - Only for CAM and IELTS Actual Tests */}
        {isIeltsReadingTopic && (
          <section className="px-4 mt-3">
            <div
              onClick={() => {
                if (firstPassage) openPassage(firstPassage, currentTest?.name);
              }}
              className="bg-[#EFF6EE] rounded-2xl p-3.5 flex items-center gap-3 border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] cursor-pointer active:scale-[0.98] transition-transform"
            >
              <Sparkles className="w-8 h-8 text-[#4D6B53] shrink-0" />
              <div className="flex-1 text-xs text-[#302A24]">
                <span className="font-bold text-[#4D6B53]">Bé Hổ HiVocab nhắn nhủ: </span>
                <p className="font-medium inline">
                  "Hôm nay mình đọc thử <strong>{passage1Suggestion}</strong> nhé! Bám sát từ vựng thực chiến sẽ nâng band điểm rất nhanh đấy!"
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Course Overview Card — Crayon One */}
        <main className="px-4 mt-3 flex flex-col gap-4">
          <CrayonCard className="relative overflow-hidden">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 text-[11px] font-bold text-[#302A24] bg-[#EFE7DA] rounded-full border border-[#3D352E] inline-flex items-center gap-1">
                <BookOpen className="w-3 h-3 text-[#302A24] shrink-0" />
                <span>{topicCategoryLabel}</span>
              </span>
              {isIeltsReadingTopic && (
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-md border border-emerald-300">
                  IELTS Academic Reading
                </span>
              )}
            </div>
            {isOwner && isEditingTitle ? (
              <form onSubmit={submitEditingTitle} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelEditingTitle();
                  }}
                  maxLength={120}
                  autoFocus
                  disabled={isRenamingTopic}
                  aria-label="Tên chủ đề mới"
                  placeholder="Nhập tên chủ đề..."
                  className="flex-1 min-w-0 px-3 py-1.5 text-base font-bold text-[#3D352E] bg-[#FFFDF9] border-2 border-[#3D352E] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4D6B53] font-['Comfortaa',sans-serif]"
                />
                <button
                  type="submit"
                  disabled={isRenamingTopic || !draftTitle.trim()}
                  title="Lưu tên mới"
                  aria-label="Lưu tên mới"
                  className="w-9 h-9 rounded-xl bg-[#4D6B53] hover:bg-[#3D5642] text-white border border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={cancelEditingTitle}
                  disabled={isRenamingTopic}
                  title="Hủy"
                  aria-label="Hủy đổi tên"
                  className="w-9 h-9 rounded-xl bg-white hover:bg-[#EFE7DA] text-[#786F66] border border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-[#3D352E] tracking-tight font-['Comfortaa',sans-serif] min-w-0 break-words">
                  {topicName}
                </h1>
                {isOwner && (
                  <button
                    type="button"
                    onClick={startEditingTitle}
                    title="Đổi tên chủ đề"
                    aria-label="Đổi tên chủ đề"
                    className="w-7 h-7 rounded-lg bg-[#FFFDF9] hover:bg-[#EFE7DA] text-[#786F66] hover:text-[#3D352E] border border-[#3D352E]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <div className="mt-3 p-3 rounded-xl bg-[#FFFDF9] border border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E]">
              <div className="flex justify-between items-center text-xs font-bold mb-1">
                <span>Tổng tiến độ ghi nhớ khóa</span>
                <span className="text-[#4D6B53] font-bold">{overallProgress}% hoàn thành</span>
              </div>
              <div className="w-full h-3 bg-[#EAE2D5] rounded-full border border-[#3D352E] overflow-hidden p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-[#4D6B53] to-[#6AA173] rounded-full transition-all duration-500"
                  style={{ width: `${overallProgress}%` }}
                ></div>
              </div>
              <div className="flex justify-between items-center text-[10px] font-semibold text-[#786F66] mt-1.5">
                <span>Đã nạp: <strong className="text-[#302A24]">{learnedCount} / {totalWords}</strong> từ</span>
                <span>SRS đang ôn: <strong className="text-[#DE5D53]">{dueOrLearningCount} từ</strong></span>
              </div>
            </div>
          </CrayonCard>

          {/* Test Selector Pills (if Cambridge) */}
          {isCambridge && camHierarchy?.tests && camHierarchy.tests.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#C85A3F] shrink-0" />
                  <h2 className="font-bold text-xs uppercase tracking-wide text-[#3D352E]">CHỌN BÀI TEST ĐỌC</h2>
                </div>
                <span className="text-[11px] font-bold text-[#786F66]">
                  {currentTest?.name || `Test ${currentTestIndex + 1}`} ({currentPassages.length} bài)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {camHierarchy.tests.map((test, index) => {
                  const isActive = index === currentTestIndex;
                  const testWords = test.passages?.reduce((sum, p) => sum + (p.totalWords || p.wordsCount || 0), 0) || 0;
                  return (
                    <button
                      key={test.id || index}
                      onClick={() => setCurrentTestIndex(index)}
                      className={`p-2.5 rounded-xl border-2 border-[#3D352E] flex items-center justify-between text-left transition-all active:scale-95 ${
                        isActive
                          ? 'bg-[#302A24] text-white shadow-[2px_3px_0px_#3D352E]'
                          : 'bg-white text-[#302A24] shadow-[1.5px_2px_0px_#3D352E]'
                      }`}
                      type="button"
                    >
                      <div>
                        <div className={`text-[10px] uppercase font-bold ${isActive ? 'text-amber-300' : 'text-[#786F66]'}`}>
                          {isActive ? 'Đang học' : 'Bài Test'}
                        </div>
                        <div className="text-xs font-bold">{test.name || `Test ${index + 1}`}</div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        isActive ? 'bg-[#473E36] text-white border-[#5C5147]' : 'bg-[#EFE7DA] text-[#302A24] border-[#3D352E]/30'
                      }`}>
                        {testWords} từ
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Owner-only Mobile Toggle: Chia lesson / Gộp thành 1 lesson + Cài đặt số từ */}
          {canToggleLessonSplit && (
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_3px_0px_#3D352E]">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-[#302A24]">Chia lesson</div>
                <p className="text-[11px] font-semibold text-[#786F66]">
                  {isUpdatingLessons
                    ? 'Đang cập nhật bố cục...'
                    : isLessonSplitOn
                    ? `Đang chia ${lessons.length} lesson (${currentPerLesson} từ/lesson)`
                    : `Đang gộp toàn bộ ${totalWords} từ · bật để chia ${currentPerLesson} từ`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openSplitSettings}
                  disabled={isUpdatingLessons}
                  title="Cài đặt số từ mỗi lesson"
                  aria-label="Cài đặt số từ mỗi lesson"
                  className="w-8 h-8 rounded-full bg-[#FAF5EC] hover:bg-[#EFE5D5] border-[1.5px] border-[#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isLessonSplitOn}
                  aria-label="Chia lesson"
                  disabled={isUpdatingLessons}
                  onClick={() => toggleSplitLessons(!isLessonSplitOn, currentPerLesson)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-[#3D352E] transition-colors cursor-pointer disabled:opacity-60 ${
                    isLessonSplitOn ? 'bg-[#557A46]' : 'bg-[#E5DCD0]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white border-2 border-[#3D352E] shadow-xs transition-transform ${
                      isLessonSplitOn ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {/* Passages List */}
          <div className="flex flex-col gap-4">
            {isCambridge ? (
              currentPassages.map((passage, pIdx) => {
                const pNum = passage.passageNumber || pIdx + 1;
                const pTitle = passage.title || `Passage ${pNum}`;
                const pWords = passage.totalWords || passage.wordsCount || 0;
                const pProg = passage.progress || 0;
                const pLearned = Math.round((pProg * pWords) / 100);
                const colorTheme = passageBadgeColors[pIdx % passageBadgeColors.length];
                const isLocked = Boolean(passage.isPro) && !effectiveIsPro;

                return (
                  <article
                    key={passage.id || pIdx}
                    className="bg-white rounded-[20px] border-2 border-[#3D352E] shadow-[3px_4px_0px_#3D352E] p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2.5 py-1 text-xs font-bold text-[#302A24] ${colorTheme.badgeBg} rounded-xl border border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] flex items-center gap-1`}>
                            <FileText className="w-3.5 h-3.5 text-[#302A24] shrink-0" />
                            <span>Passage {pNum}</span>
                          </span>
                          {isLocked && (
                            <span className="px-2 py-0.5 text-[11px] font-black bg-[#FFE8C2] text-[#8C5311] border border-[#3D352E] rounded-full shadow-[1px_1px_0px_#3D352E] flex items-center gap-1">
                              <Lock className="w-3 h-3 text-[#8C5311] shrink-0" />
                              <span>Gói PRO</span>
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 text-xs font-bold rounded-full border ${colorTheme.progBg}`}>
                          {pProg}% hoàn thành
                        </span>
                      </div>

                      <h3
                        onClick={() => (isLocked ? handleOpenProModal(passage) : openPassage(passage, currentTest?.name))}
                        className="font-bold text-lg text-[#302A24] leading-snug cursor-pointer hover:text-[#C85A3F] font-['Playfair_Display',serif] uppercase"
                      >
                        {pTitle}
                      </h3>
                      <p className="text-xs font-semibold text-[#786F66] mt-0.5 line-clamp-1">
                        {passage.topicLabel || 'History, Architecture, Science'}
                      </p>

                      <div className="mt-2.5 w-full h-2 bg-[#EFE8DD] rounded-full border border-[#3D352E] overflow-hidden">
                        <div className={`h-full ${colorTheme.barColor} rounded-full`} style={{ width: `${pProg}%` }}></div>
                      </div>

                      <div className="mt-3 p-3 bg-[#FAF7F0] rounded-xl border border-dashed border-[#C4B9AA] text-xs text-[#302A24]/90 italic font-['Playfair_Display',serif] relative">
                        <span className="text-base text-[#C85A3F] font-bold absolute -top-0.5 left-2">“</span>
                        <p className="pl-3.5 line-clamp-3">
                          {isLocked
                            ? 'Nội dung bài đọc học thuật IELTS thuộc gói PRO. Vui lòng mở khóa để đọc toàn văn và học từ vựng ngữ cảnh.'
                            : (passage.contentEn ? passage.contentEn.slice(0, 140) + '...' : 'Đoạn trích bài đọc học thuật IELTS...')}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs py-1.5 border-y border-[#EBE4D8]">
                        <span className="font-bold text-[#3D352E] flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
                          <span>{pWords} từ vựng</span>
                        </span>
                        <span className="text-[11px] text-[#786F66]">
                          Đã thuộc: <strong className="text-[#4D6B53]">{pLearned}/{pWords}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="mt-4">
                      {isLocked ? (
                        <button
                          onClick={() => handleOpenProModal(passage)}
                          className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#D96C4D] hover:bg-[#C85A3F] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                          type="button"
                        >
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>Mở khóa PRO</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => openPassage(passage, currentTest?.name)}
                          className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#4D6B53] hover:bg-[#3D5642] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                          type="button"
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span>Học bài ngay</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            ) : (
              lessons.map((lesson, lIdx) => {
                const lWords = lesson.totalWords || lesson.wordsCount || 0;
                const lProg = lesson.progress || 0;
                const lLearned = typeof lesson.learnedWords === 'number'
                  ? lesson.learnedWords
                  : (typeof lesson.masteredCount === 'number' ? lesson.masteredCount : Math.round((lProg * lWords) / 100));
                const lRemaining = Math.max(0, lWords - lLearned);

                return (
                  <article
                    key={lesson.id || lIdx}
                    className="bg-white rounded-[20px] border-2 border-[#3D352E] shadow-[3px_4px_0px_#3D352E] p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-1 text-xs font-bold text-[#302A24] bg-[#FFF5E6] rounded-xl border border-[#3D352E]">
                          Lesson {lIdx + 1}
                        </span>
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full border bg-[#E0F2E9] text-emerald-800 border-emerald-400">
                          {lProg}% ghi nhớ
                        </span>
                      </div>
                      <h3
                        onClick={() => openLesson(lesson)}
                        className="font-bold text-lg text-[#302A24] cursor-pointer hover:text-[#C85A3F]"
                      >
                        {lesson.name || lesson.title}
                      </h3>

                      <div className="mt-2.5 w-full h-2 bg-[#EFE8DD] rounded-full border border-[#3D352E] overflow-hidden">
                        <div className="h-full bg-[#4D6B53] rounded-full transition-all duration-300" style={{ width: `${lProg}%` }}></div>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs py-1.5 border-y border-[#EBE4D8]">
                        <span className="font-bold text-[#3D352E] flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
                          <span>{lWords} từ vựng</span>
                        </span>
                        <span className="text-[11px] text-[#786F66]">
                          Đã học: <strong className="text-[#4D6B53]">{lLearned}/{lWords}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="mt-4">
                      <button
                        onClick={() => openLesson(lesson)}
                        className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#4D6B53] hover:bg-[#3D5642] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>{lLearned > 0 && lRemaining > 0 ? `Học tiếp (còn ${lRemaining} từ)` : 'Học bài ngay'}</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </main>
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP LAYOUT (hidden lg:flex) - 100% Verbatim Stitch Screen (screen.png) */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-1 w-full min-h-screen lg:pl-[var(--sidebar-w,244px)]">
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 xl:px-8 py-6 flex flex-col min-w-0 overflow-y-auto" data-purpose="main-content">
        
        {/* BEGIN: TopBar & Breadcrumbs */}
        <header className="mb-5 space-y-3" data-purpose="top-navigation-bar">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Breadcrumb & Back Link */}
            <div className="flex items-center gap-2 text-xs font-bold min-w-0 flex-wrap">
              <button
                onClick={() => navigateTo('topics')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] text-[#302A24] hover:bg-[#EFE7DA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                type="button"
              >
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                </svg>
                <span>Quay lại danh sách chủ đề</span>
              </button>
              <span className="text-[#786F66]">/</span>
              <span onClick={() => navigateTo('topics')} className="text-[#786F66] hover:text-[#302A24] cursor-pointer whitespace-nowrap">
                Chủ đề &amp; Khóa học
              </span>
              <span className="text-[#786F66]">/</span>
              <span className="text-[#786F66] truncate max-w-[160px]">
                {topicCategoryLabel}
              </span>
              <span className="text-[#786F66]">/</span>
              <span className="text-[#C85A3F] font-bold font-['Comfortaa',sans-serif] truncate max-w-[220px]">{topicName}</span>
            </div>

            {/* Quick Actions & Search */}
            <div className="flex items-center gap-2.5 shrink-0">
              {/* Search bar */}
              <div className="relative w-52 xl:w-64">
                <input
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white rounded-xl border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] focus:outline-none focus:ring-2 focus:ring-[#4D6B53] font-body placeholder:text-gray-400"
                  placeholder="Tìm từ, passage..."
                  type="text"
                />
                <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#786F66]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                </svg>
              </div>

              {/* Share Button */}
              <button
                onClick={handleShare}
                className="px-3.5 py-1.5 text-xs font-bold bg-white text-[#302A24] rounded-xl border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] hover:bg-[#EFE7DA] transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                type="button"
              >
                <svg className="w-4 h-4 text-[#786F66] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                </svg>
                <span>Chia sẻ</span>
              </button>

              {/* Add new word (owner personal folders only) */}
              {isOwner && (
                <button
                  onClick={handleAddWord}
                  className="px-3.5 py-1.5 text-xs font-bold bg-[#C85A3F] text-white rounded-xl border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] hover:brightness-105 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  type="button"
                >
                  <span className="text-sm leading-none font-bold">+</span>
                  <span>Thêm từ mới</span>
                </button>
              )}

              {/* Report issue button (replaces overlapping floating FAB on desktop) */}
              <button
                onClick={() => openModal('bugReport', {
                  feature: 'Chi tiết chủ đề',
                  title: `Báo lỗi chủ đề: ${topicName}`,
                })}
                className="px-2.5 py-1.5 text-xs font-bold bg-white text-[#C85A3F] rounded-xl border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] hover:bg-[#FFF5E6] transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                type="button"
                title="Báo lỗi đề / từ vựng"
              >
                <Flag className="w-4 h-4 text-[#C85A3F] shrink-0" />
              </button>
            </div>
          </div>
        </header>

        {/* BEGIN: MascotSpeechBanner - Only for CAM and IELTS Actual Tests */}
        {isIeltsReadingTopic && (
          <section className="mb-6" data-purpose="mascot-coach-tip">
            <div className="p-4 rounded-2xl bg-[#EFF6EE] border-2 border-[#3D352E] shadow-[3px_4px_0px_#3D352E] flex items-center gap-4">
              <Sparkles className="w-9 h-9 text-[#4D6B53] shrink-0" />
              {/* Speech Text */}
              <div className="flex-1 text-xs md:text-sm text-[#302A24]">
                <span className="font-['Comfortaa',sans-serif] font-bold text-[#4D6B53]">Bé Hổ HiVocab nhắn nhủ:</span>
                <p className="font-medium inline ml-1">
                  "Hôm nay mình đọc thử <strong>{passage1Suggestion}</strong> nhé! Các cấu trúc câu học thuật và từ vựng xuất hiện liên tục trong đề thi thật đấy!"
                </p>
              </div>
              {/* Quick motivate button */}
              <button
                onClick={() => {
                  if (firstPassage) openPassage(firstPassage, currentTest?.name);
                }}
                className="shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl bg-[#4D6B53] text-white border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] hover:bg-emerald-800 transition cursor-pointer"
                type="button"
              >
                Vào học ngay →
              </button>
            </div>
          </section>
        )}

        {/* BEGIN: CourseOverviewCard */}
        <section className="mb-6" data-purpose="course-hero-overview">
          <div className="p-6 relative overflow-hidden bg-gradient-to-r from-white via-white to-[#FDF8F3] border-2 border-[#3D352E] rounded-[20px] shadow-[3px_4px_0px_#3D352E]">
            {/* Decorative Background Crayon Blob */}
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-[#FDE8DF] rounded-full blur-2xl opacity-60 pointer-events-none"></div>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
              {/* Left Info Block */}
              <div className="space-y-3 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 text-xs font-bold text-[#302A24] bg-[#EFE7DA] rounded-full border border-[#3D352E] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#302A24] shrink-0" />
                    <span>{topicCategoryLabel}</span>
                  </span>
                  {isIeltsReadingTopic && (
                    <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-800 rounded-md border border-emerald-300">
                      IELTS Academic Reading
                    </span>
                  )}
                </div>
                <div>
                  {isOwner && isEditingTitle ? (
                    <form onSubmit={submitEditingTitle} className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') cancelEditingTitle();
                        }}
                        maxLength={120}
                        autoFocus
                        disabled={isRenamingTopic}
                        aria-label="Tên chủ đề mới"
                        placeholder="Nhập tên chủ đề..."
                        className="w-full sm:w-80 xl:w-96 px-3.5 py-1.5 text-lg xl:text-xl font-['Comfortaa',sans-serif] font-bold text-[#3D352E] bg-[#FFFDF9] border-2 border-[#3D352E] rounded-xl shadow-[2px_2px_0px_#3D352E] focus:outline-none focus:ring-2 focus:ring-[#4D6B53]"
                      />
                      <button
                        type="submit"
                        disabled={isRenamingTopic || !draftTitle.trim()}
                        title="Lưu tên mới"
                        aria-label="Lưu tên mới"
                        className="w-9 h-9 rounded-xl bg-[#4D6B53] hover:bg-[#3D5642] text-white border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditingTitle}
                        disabled={isRenamingTopic}
                        title="Hủy"
                        aria-label="Hủy đổi tên"
                        className="w-9 h-9 rounded-xl bg-white hover:bg-[#EFE7DA] text-[#786F66] border border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </form>
                  ) : (
                    <h2 className="text-2xl xl:text-3xl font-['Comfortaa',sans-serif] font-bold text-[#3D352E] tracking-tight flex flex-wrap items-center gap-2.5">
                      <span>{topicName}</span>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={startEditingTitle}
                          title="Đổi tên chủ đề"
                          aria-label="Đổi tên chủ đề"
                          className="w-7 h-7 rounded-lg bg-[#FFFDF9] hover:bg-[#EFE7DA] text-[#786F66] hover:text-[#3D352E] border border-[#3D352E]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="text-xs xl:text-sm font-sans px-2.5 py-0.5 bg-[#FFF2DE] text-amber-900 border border-[#3D352E] rounded-lg font-bold whitespace-nowrap">
                        {totalWords} từ vựng
                      </span>
                    </h2>
                  )}
                </div>
              </div>

              {/* Right Progress & Overall Metrics */}
              <div className="w-full lg:w-80 p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] space-y-3">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="text-[#302A24]">Tổng tiến độ ghi nhớ khóa</span>
                  <span className="text-[#4D6B53] text-sm font-['Comfortaa',sans-serif] font-bold">{overallProgress}% hoàn thành</span>
                </div>
                {/* Progress bar styled like crayon fill */}
                <div className="w-full h-3.5 bg-[#EAE2D5] rounded-full border border-[#3D352E] overflow-hidden p-0.5">
                  <div
                    className="h-full bg-gradient-to-r from-[#4D6B53] to-[#6AA173] rounded-full border-r border-[#3D352E] transition-all duration-500"
                    style={{ width: `${overallProgress}%` }}
                  ></div>
                </div>
                <div className="flex justify-between items-center text-[11px] font-semibold text-[#786F66]">
                  <span>Đã nạp: <strong className="text-[#302A24]">{learnedCount} / {totalWords}</strong> từ</span>
                  <span>SRS đang ôn: <strong className="text-[#C85A3F]">{dueOrLearningCount} từ</strong></span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BEGIN: TestSelectorSection */}
        {isCambridge && camHierarchy?.tests && camHierarchy.tests.length > 0 && (
          <section className="mb-6" data-purpose="test-selector-tabs">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
              {/* Section Heading */}
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-6 h-6 text-[#C85A3F] shrink-0" />
                <div>
                  <h3 className="text-base font-['Comfortaa',sans-serif] font-bold text-[#3D352E] tracking-wide uppercase">
                    Chọn Bài Test Đọc
                  </h3>
                  <p className="text-xs text-[#786F66]">Mỗi Test gồm các Passages chuẩn cấu trúc đề thi Academic</p>
                </div>
              </div>
              {/* Filter / Summary indicator */}
              <span className="text-xs font-bold text-[#786F66] bg-white px-3 py-1 rounded-xl border border-[#3D352E] shadow-[2px_2px_0px_#3D352E]">
                Đang xem: <strong className="text-[#302A24]">{currentTest?.name || `Test ${currentTestIndex + 1}`} ({currentPassages.length} bài đọc)</strong>
              </span>
            </div>

            {/* 4 Test Selector Pills */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
              {camHierarchy.tests.map((test, index) => {
                const isActive = index === currentTestIndex;
                const testWords = test.passages?.reduce((sum, p) => sum + (p.totalWords || p.wordsCount || 0), 0) || 0;
                const testLearned = test.passages?.reduce((sum, p) => sum + (p.learnedWords || 0), 0) || 0;
                const testPct = testWords > 0 ? Math.round((testLearned / testWords) * 100) : 0;

                return (
                  <button
                    key={test.id || index}
                    onClick={() => setCurrentTestIndex(index)}
                    className={`p-3 rounded-2xl border-2 border-[#3D352E] flex items-center justify-between text-left transition-transform cursor-pointer ${
                      isActive
                        ? 'bg-[#302A24] text-white shadow-[3px_4px_0px_#3D352E] scale-[1.01]'
                        : 'bg-white hover:bg-[#FAF4EC] text-[#302A24] shadow-[2px_2px_0px_#3D352E]'
                    }`}
                    type="button"
                  >
                    <div>
                      <div className={`text-xs uppercase tracking-wider font-bold ${isActive ? 'text-amber-300' : 'text-[#786F66]'}`}>
                        {isActive ? 'Đang học' : 'Chưa học'}
                      </div>
                      <div className="text-sm font-['Comfortaa',sans-serif] font-bold">{test.name || `Test ${index + 1}`}</div>
                    </div>
                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                        isActive ? 'bg-[#473E36] text-white border-[#5C5147]' : 'bg-[#EFE7DA] text-[#302A24] border-[#3D352E]/30'
                      }`}>
                        {testWords} từ
                      </span>
                      {isActive && (
                        <div className="text-[10px] text-emerald-300 font-bold mt-0.5">{testPct}% xong</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* BEGIN: PassagesThreeColumnGrid */}
        <section className="mb-8" data-purpose="passages-grid">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#C85A3F] border border-[#3D352E] inline-block"></span>
              <h4 className="font-['Comfortaa',sans-serif] font-bold text-[#3D352E] text-base">
                {isCambridge
                  ? `Danh Sách Bài Đọc Trong ${currentTest?.name || `Test ${currentTestIndex + 1}`}`
                  : 'Danh Sách Bài Học'}
              </h4>
            </div>
            {isIeltsReadingTopic && (
              <span className="text-xs font-semibold text-[#786F66]">
                Tip: Click vào thẻ để đọc bài song ngữ và tra từ bấm chọn trực tiếp
              </span>
            )}
            {canToggleLessonSplit && (
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E]">
                <div className="text-right">
                  <div className="text-xs font-black text-[#302A24] leading-tight">Chia lesson</div>
                  <div className="text-[11px] font-semibold text-[#786F66] leading-tight">
                    {isUpdatingLessons
                      ? 'Đang cập nhật...'
                      : isLessonSplitOn
                      ? `${lessons.length} lesson (${currentPerLesson} từ) · tắt để gộp`
                      : `Gộp ${totalWords} từ vào 1 lesson`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openSplitSettings}
                  disabled={isUpdatingLessons}
                  title="Cài đặt số từ mỗi lesson"
                  aria-label="Cài đặt số từ mỗi lesson"
                  className="w-7 h-7 rounded-full bg-[#FAF5EC] hover:bg-[#EFE5D5] border-[1.5px] border-[#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer active:scale-95 transition-all disabled:opacity-50 shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isLessonSplitOn}
                  aria-label="Chia lesson"
                  disabled={isUpdatingLessons}
                  onClick={() => toggleSplitLessons(!isLessonSplitOn, currentPerLesson)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-[#3D352E] transition-colors cursor-pointer disabled:opacity-60 ${
                    isLessonSplitOn ? 'bg-[#557A46]' : 'bg-[#E5DCD0]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white border-2 border-[#3D352E] shadow-xs transition-transform ${
                      isLessonSplitOn ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* 3-Column Passage Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {isCambridge ? (
              currentPassages.map((passage, pIdx) => {
                const pNum = passage.passageNumber || pIdx + 1;
                const pTitle = passage.title || `Passage ${pNum}`;
                const pWords = passage.totalWords || passage.wordsCount || 0;
                const pProg = passage.progress || 0;
                const pLearned = Math.round((pProg * pWords) / 100);
                const colorTheme = passageBadgeColors[pIdx % passageBadgeColors.length];
                const isLocked = Boolean(passage.isPro) && !effectiveIsPro;

                return (
                  <article
                    key={passage.id || pIdx}
                    className="p-5 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 group bg-white border-2 border-[#3D352E] rounded-[20px] shadow-[3px_4px_0px_#3D352E]"
                  >
                    <div>
                      {/* Top Badge Row */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-3 py-1 text-xs font-['Comfortaa',sans-serif] font-bold text-[#302A24] ${colorTheme.badgeBg} rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center gap-1.5`}>
                            <FileText className="w-3.5 h-3.5 text-[#302A24] shrink-0" />
                            <span>Passage {pNum}</span>
                          </span>
                          {isLocked && (
                            <span className="px-2.5 py-0.5 text-xs font-black bg-[#FFE8C2] text-[#8C5311] border-2 border-[#3D352E] rounded-full shadow-[1.5px_1.5px_0px_#3D352E] flex items-center gap-1">
                              <Lock className="w-3 h-3 text-[#8C5311] shrink-0" />
                              <span>Gói PRO</span>
                            </span>
                          )}
                        </div>
                        <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${colorTheme.progBg}`}>
                          {pProg}% hoàn thành
                        </span>
                      </div>

                      {/* Passage Title & Topic */}
                      <h5
                        onClick={() => (isLocked ? handleOpenProModal(passage) : openPassage(passage, currentTest?.name))}
                        className="font-['Playfair_Display',serif] font-bold text-xl text-[#302A24] tracking-tight leading-snug group-hover:text-[#C85A3F] transition-colors cursor-pointer uppercase"
                      >
                        {pTitle}
                      </h5>
                      <p className="text-xs font-semibold text-[#786F66] mt-1 line-clamp-1">
                        {passage.topicLabel || 'History, Architecture, Water Management'}
                      </p>

                      {/* Progress bar miniature */}
                      <div className="mt-3 w-full h-2 bg-[#EFE8DD] rounded-full border border-[#3D352E] overflow-hidden">
                        <div className={`h-full ${colorTheme.barColor} rounded-full transition-all duration-300`} style={{ width: `${pProg}%` }}></div>
                      </div>

                      {/* Passage Snippet Preview in Handcrafted Paper Box */}
                      <div className="mt-4 p-3.5 bg-[#FAF7F0] rounded-xl border border-dashed border-[#C4B9AA] text-xs text-[#302A24]/90 leading-relaxed font-['Playfair_Display',serif] italic relative">
                        <span className="text-lg font-['Playfair_Display',serif] text-[#C85A3F] font-bold absolute -top-1 left-2">“</span>
                        <p className="pl-3.5 line-clamp-3">
                          {isLocked
                            ? 'Nội dung bài đọc học thuật IELTS này thuộc gói PRO. Vui lòng mở khóa để đọc toàn bộ bài đọc và luyện tập từ vựng ngữ cảnh.'
                            : (passage.contentEn
                            ? passage.contentEn.slice(0, 160) + '...'
                            : 'During the sixth and seventh centuries, the inhabitants of the northwestern regions of India developed a method of gaining access to clean, fresh groundwater...')}
                        </p>
                      </div>

                      {/* Vocabulary Stats Details */}
                      <div className="mt-4 flex items-center justify-between text-xs py-2 border-y border-[#EBE4D8]">
                        <div className="flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4 text-[#3D352E] shrink-0" />
                          <span className="font-bold text-[#3D352E]">{pWords} từ vựng</span>
                        </div>
                        <div className="text-[11px] text-[#786F66]">
                          Đã thuộc: <span className="font-bold text-[#4D6B53]">{pLearned}/{pWords}</span>
                        </div>
                      </div>
                    </div>

                    {/* Card Bottom Actions */}
                    <div className="mt-5 space-y-2.5">
                      {isLocked ? (
                        <button
                          onClick={() => handleOpenProModal(passage)}
                          className="w-full py-2.5 px-4 text-xs font-['Comfortaa',sans-serif] font-bold text-white bg-[#D96C4D] hover:bg-[#C85A3F] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                          type="button"
                        >
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>Mở khóa PRO</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => openPassage(passage, currentTest?.name)}
                          className="w-full py-2.5 px-4 text-xs font-['Comfortaa',sans-serif] font-bold text-white bg-[#4D6B53] hover:bg-[#3D5642] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 transition-all cursor-pointer"
                          type="button"
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span>Học bài ngay</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            ) : (
              lessons.map((lesson, lIdx) => {
                const lWords = lesson.totalWords || lesson.wordsCount || 0;
                const lProg = lesson.progress || 0;
                const lLearned = typeof lesson.learnedWords === 'number'
                  ? lesson.learnedWords
                  : (typeof lesson.masteredCount === 'number' ? lesson.masteredCount : Math.round((lProg * lWords) / 100));
                const lRemaining = Math.max(0, lWords - lLearned);

                return (
                  <article
                    key={lesson.id || lIdx}
                    className="p-5 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 group bg-white border-2 border-[#3D352E] rounded-[20px] shadow-[3px_4px_0px_#3D352E]"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="px-3 py-1 text-xs font-['Comfortaa',sans-serif] font-bold text-[#302A24] bg-[#FFF5E6] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center gap-1.5">
                          Lesson {lIdx + 1}
                        </span>
                        <span className="px-2.5 py-0.5 text-xs font-bold text-emerald-800 bg-[#E0F2E9] rounded-full border border-emerald-400">
                          {lProg}% ghi nhớ
                        </span>
                      </div>

                      <h5
                        onClick={() => openLesson(lesson)}
                        className="font-bold text-xl text-[#302A24] tracking-tight leading-snug group-hover:text-[#C85A3F] transition-colors cursor-pointer"
                      >
                        {lesson.name || lesson.title}
                      </h5>

                      <div className="mt-3 w-full h-2 bg-[#EFE8DD] rounded-full border border-[#3D352E] overflow-hidden">
                        <div className="h-full bg-[#4D6B53] rounded-full" style={{ width: `${lProg}%` }}></div>
                      </div>

                      <div className="mt-4 flex items-center justify-between text-xs py-2 border-y border-[#EBE4D8]">
                        <span className="font-bold text-[#3D352E] flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
                          <span>{lWords} từ vựng</span>
                        </span>
                        <span className="text-[#786F66]">Đã học: <strong className="text-[#4D6B53]">{lLearned}/{lWords}</strong></span>
                      </div>
                    </div>

                    <div className="mt-5">
                      <button
                        onClick={() => openLesson(lesson)}
                        className="w-full py-2.5 px-4 text-xs font-['Comfortaa',sans-serif] font-bold text-white bg-[#4D6B53] hover:bg-[#3D5642] rounded-xl border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>{lLearned > 0 && lRemaining > 0 ? `Học tiếp (còn ${lRemaining} từ)` : 'Học bài ngay'}</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* BEGIN: BottomHelpBanner */}
        <section className="mt-auto pt-2 pb-6" data-purpose="quick-tips-footer">
          <div className="p-4 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Lightbulb className="w-6 h-6 text-[#4D6B53] shrink-0" />
              <div className="text-xs text-[#302A24]">
                <span className="font-bold">Phương pháp học hiệu quả: </span>
                <span className="text-[#786F66]">
                  Nên đọc lướt qua bài đọc một lần để hiểu ngữ cảnh chung, sau đó sử dụng tính năng <strong>Tra từ nhanh</strong> rồi ôn lại bằng <strong>Flashcard Spaced Repetition</strong>.
                </span>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <a className="text-xs font-bold text-[#4D6B53] hover:underline cursor-pointer">Xem cẩm nang đọc IELTS</a>
              <a
                onClick={() => openModal('bugReport', {
                  initialType: 'bug',
                  feature: 'Chi tiết chủ đề',
                  title: `Báo lỗi chủ đề: ${topicName}`,
                })}
                className="text-xs font-bold text-[#C85A3F] hover:underline cursor-pointer"
              >
                Báo lỗi đề / từ vựng
              </a>
            </div>
          </div>
        </section>

        {/* BEGIN: PageFooter */}
        <footer className="w-full bg-[#FAF5EC] border-t border-[#E8DEC8] py-4 px-2 text-xs text-[#786F66] rounded-xl mb-4" data-purpose="page-footer">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              © 2026 <strong>HiVocab!</strong> - Ứng dụng ghi nhớ từ vựng thông minh cho học sinh Việt Nam. Thiết kế phong cách Sổ tay Crayon.
            </div>
            <div className="flex items-center gap-4">
              <a className="hover:text-[#302A24] transition cursor-pointer">Điều khoản</a>
              <span>•</span>
              <a className="hover:text-[#302A24] transition cursor-pointer">Cẩm nang ôn thi</a>
              <span>•</span>
              <a className="hover:text-[#302A24] transition flex items-center gap-1 cursor-pointer">Hỗ trợ bé Hổ</a>
            </div>
          </div>
        </footer>
        </main>
      </div>

      {/* Floating Action Button (Mobile only - Desktop uses header action bar) */}
      <button
        onClick={() => openModal('bugReport')}
        className="lg:hidden fixed bottom-20 right-4 z-40 w-11 h-11 rounded-full bg-white border-2 border-[#3D352E] shadow-[3px_4px_0px_#3D352E] flex items-center justify-center hover:scale-105 hover:bg-[#FFF5E6] transition-all cursor-pointer group"
        title="Báo lỗi đề / từ vựng"
        aria-label="Báo lỗi đề / từ vựng"
      >
        <Flag className="w-5 h-5 text-[#C85A3F] group-hover:scale-110 transition-transform" />
      </button>

      {/* Native <dialog> for customizing words per lesson (Modern Web Guidance compliant) */}
      <dialog
        ref={splitDialogRef}
        aria-labelledby={splitTitleId}
        closedby="any"
        onClose={() => {
          if (splitDialogRef.current) splitDialogRef.current.returnValue = '';
        }}
        onPointerDown={(e) => {
          const dlg = splitDialogRef.current;
          if (!dlg) return;
          const r = dlg.getBoundingClientRect();
          pressedOutsideRef.current =
            e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        }}
        onPointerUp={(e) => {
          const dlg = splitDialogRef.current;
          if (!dlg || !pressedOutsideRef.current) return;
          const r = dlg.getBoundingClientRect();
          const stillOutside =
            e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
          pressedOutsideRef.current = false;
          if (stillOutside) closeSplitSettings();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border-2 border-[#3D352E] bg-[#FAF5EC] p-5 text-[#302A24] shadow-[0_6px_0_#3D352E,0_20px_40px_rgba(30,22,18,0.3)]"
      >
        <form onSubmit={handleApplyPerLesson} className="space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E5DCCF]">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-white border-[1.5px] border-[#3D352E] flex items-center justify-center text-[#4D6B53]">
                <Settings className="w-4 h-4" />
              </span>
              <h1 id={splitTitleId} className="text-base font-black text-[#302A24] font-['Comfortaa',sans-serif]">
                Số từ mỗi lesson
              </h1>
            </div>
            <button
              type="button"
              onClick={closeSplitSettings}
              aria-label="Đóng cài đặt"
              className="w-8 h-8 rounded-full bg-white hover:bg-[#FFF0EE] border-[1.5px] border-[#3D352E] text-[#302A24] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <label htmlFor={splitInputId} className="block text-xs font-bold text-[#5C534A]">
              Chọn nhanh hoặc nhập số từ mong muốn cho 1 lesson (tối thiểu 5 từ):
            </label>

            <div className="grid grid-cols-4 gap-1.5">
              {[15, 20, 30, 50].map((preset) => {
                const active = Number(draftPerLesson) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftPerLesson(String(preset))}
                    className={`py-1.5 rounded-xl border-[1.5px] text-xs font-black cursor-pointer transition-all ${
                      active
                        ? 'bg-[#4D6B53] text-white border-[#3D352E] shadow-[0_2px_0_#3D352E]'
                        : 'bg-white text-[#302A24] border-[#3D352E]/40 hover:bg-[#FFF5E6]'
                    }`}
                  >
                    {preset} từ
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                id={splitInputId}
                type="number"
                min={5}
                max={Math.max(50, totalWords || 500)}
                step={1}
                autoFocus
                value={draftPerLesson}
                onChange={(e) => setDraftPerLesson(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-xl bg-white border-2 border-[#3D352E] text-sm font-black text-[#302A24] focus:outline-none focus:ring-2 focus:ring-[#4D6B53]"
              />
              <span className="text-xs font-bold text-[#786F66] shrink-0">từ / lesson</span>
            </div>

            <div className="px-3 py-2 rounded-xl bg-white border border-[#D8CEC0] text-xs font-semibold text-[#5C534A]">
              {(() => {
                const n = Math.floor(Number(draftPerLesson) || 0);
                if (!Number.isFinite(n) || n < 5) {
                  return 'Vui lòng nhập từ 5 trở lên.';
                }
                if (totalWords > 0 && n >= totalWords) {
                  return `Sẽ gộp toàn bộ ${totalWords} từ thành 1 lesson · giữ nguyên tiến độ đã học.`;
                }
                const estLessons = totalWords > 0 ? Math.ceil(totalWords / n) : 1;
                return `Chủ đề ${totalWords} từ sẽ chia thành ${estLessons} lesson (${n} từ/lesson) · giữ nguyên tiến độ.`;
              })()}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeSplitSettings}
              className="px-4 py-2 rounded-xl bg-white hover:bg-[#EFE7DA] border-2 border-[#3D352E] text-xs font-extrabold text-[#302A24] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isUpdatingLessons || Math.floor(Number(draftPerLesson) || 0) < 5}
              className="px-4 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3D5642] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
            >
              {isUpdatingLessons ? 'Đang chia...' : 'Áp dụng'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

export default PageTopicDetail;
