// src/hooks/useTopicDetail.js
// Reactive Hook for Topic Detail & Lessons/Passages Management in pure React
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  getTopicDetailBundle,
  clearTopicDetailCache,
  checkProAccess,
  getCachedTopics,
  reorganizeTopicLessons,
  renameTopic,
} from '../services/db.js';
import { supabase } from '../lib/supabaseClient.js';
import { useRoute } from '../router/RouteContext.jsx';

export function useTopicDetail() {
  const [topicId, setTopicId] = useState(() => (typeof window !== 'undefined' ? window._currentTopicId : null));
  const [topicName, setTopicName] = useState(() => (typeof window !== 'undefined' ? window._currentTopicName || '—' : '—'));
  const [category, setCategory] = useState(() => (typeof window !== 'undefined' ? window._currentCategory || 'general' : 'general'));

  const [camHierarchy, setCamHierarchy] = useState(() => {
    if (typeof window !== 'undefined' && window._camHierarchy && window._currentTopicId === window._camHierarchy.topicId) {
      return window._camHierarchy;
    }
    return null;
  });
  const [currentTestIndex, setCurrentTestIndex] = useState(0);
  const [lessons, setLessons] = useState(() => {
    if (typeof window !== 'undefined' && window._lessonsCache && window._currentTopicId && window._lessonsCache[window._currentTopicId]) {
      return window._lessonsCache[window._currentTopicId];
    }
    return [];
  });
  const [loading, setLoading] = useState(() => {
    const hasCam = typeof window !== 'undefined' && window._camHierarchy && window._currentTopicId === window._camHierarchy.topicId;
    const hasLessons = typeof window !== 'undefined' && window._lessonsCache && window._currentTopicId && window._lessonsCache[window._currentTopicId]?.length > 0;
    return !hasCam && !hasLessons;
  });
  const [error, setError] = useState(null);
  const [isUserPro, setIsUserPro] = useState(() => (typeof window !== 'undefined' ? Boolean(window._isUserPro) : false));
  const [isOwner, setIsOwner] = useState(false);
  const [hasExplicitMergedLesson, setHasExplicitMergedLesson] = useState(false);
  const [isUpdatingLessons, setIsUpdatingLessons] = useState(false);
  const [isRenamingTopic, setIsRenamingTopic] = useState(false);

  const { navigateTo } = useRoute();

  // Restore topicId and category from sessionStorage if refreshed
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('hi_current_lesson_state') || '{}');
        if (!topicId && saved.topicId) {
          setTopicId(saved.topicId);
          setTopicName(saved.topicName || '—');
          if (saved.category) setCategory(saved.category);
          window._currentTopicId = saved.topicId;
          window._currentTopicName = saved.topicName;
          if (saved.category) window._currentCategory = saved.category;
        } else if (topicId && saved.topicId === topicId && saved.category) {
          setCategory(saved.category);
          window._currentCategory = saved.category;
        }
      } catch (_) {}
    }
  }, [topicId]);

  const loadTopicData = useCallback(async (force = false) => {
    if (!topicId) {
      setLoading(false);
      return;
    }
    if (!camHierarchy && lessons.length === 0) {
      setLoading(true);
    }
    setError(null);

    try {
      const cachedTopic = getCachedTopics()?.find((t) => t.id === topicId);
      if (cachedTopic) {
        if (cachedTopic.category) {
          setCategory(cachedTopic.category);
          if (typeof window !== 'undefined') window._currentCategory = cachedTopic.category;
        }
        if (cachedTopic.name) {
          setTopicName(cachedTopic.name);
          if (typeof window !== 'undefined') window._currentTopicName = cachedTopic.name;
        }
      }

      const bundle = await getTopicDetailBundle(topicId, { force });
      if (bundle?.topic) {
        if (bundle.topic.category) {
          setCategory(bundle.topic.category);
          if (typeof window !== 'undefined') window._currentCategory = bundle.topic.category;
        }
        if (bundle.topic.name) {
          setTopicName(bundle.topic.name);
          if (typeof window !== 'undefined') window._currentTopicName = bundle.topic.name;
        }
      }

      const proStatus = Boolean(bundle?.isProUser);
      setIsUserPro(proStatus);
      if (typeof window !== 'undefined') {
        window._isUserPro = proStatus;
      }

      // Check whether the signed-in user owns this topic (enables merge/split lesson toggle).
      // NOTE: get_topic_summaries RPC omits user_id (cachedTopic.user_id is null), so always
      // verify directly against public.topics when cachedTopic.user_id is falsy.
      try {
        const { data: authData } = await supabase.auth.getUser();
        const uid = authData?.user?.id || null;
        if (!uid) {
          setIsOwner(false);
          setHasExplicitMergedLesson(false);
        } else {
          let ownerId = cachedTopic?.user_id || null;
          let isPublicTopic = Boolean(cachedTopic?.is_public);
          if (!ownerId || cachedTopic?.is_public === undefined) {
            const { data: ownerRow } = await supabase
              .from('topics')
              .select('user_id, is_public')
              .eq('id', topicId)
              .maybeSingle();
            ownerId = ownerRow?.user_id || null;
            isPublicTopic = Boolean(ownerRow?.is_public);
          }
          const owned = Boolean(ownerId) && String(ownerId) === String(uid) && !isPublicTopic;
          setIsOwner(owned);

          if (owned && !bundle?.isCambridge) {
            const bundleLessonCount = Array.isArray(bundle?.lessons) ? bundle.lessons.length : 0;
            const { data: sampleWords } = await supabase
              .from('topic_words')
              .select('lesson_order, lesson_name')
              .eq('topic_id', topicId)
              .limit(1);
            const sample = sampleWords?.[0] || null;
            const isExplicitMerge =
              bundleLessonCount <= 1 &&
              Boolean(sample && sample.lesson_order === 0 && sample.lesson_name && !/^Lesson\s+\d+$/i.test(sample.lesson_name));
            setHasExplicitMergedLesson(isExplicitMerge);
          } else {
            setHasExplicitMergedLesson(false);
          }
        }
      } catch (_) {
        setIsOwner(false);
        setHasExplicitMergedLesson(false);
      }

      if (bundle?.isCambridge && bundle?.camHierarchy?.tests?.length > 0) {
        setCamHierarchy(bundle.camHierarchy);
        setLessons([]);
      } else {
        setCamHierarchy(null);
        setLessons(Array.isArray(bundle?.lessons) ? bundle.lessons : []);
      }
    } catch (err) {
      console.error('[useTopicDetail] Error loading topic details:', err);
      setError(err?.message || 'Không thể tải nội dung bài học.');
    } finally {
      setLoading(false);
    }
  }, [topicId]);

  useEffect(() => {
    loadTopicData();

    const handleRefresh = (e) => {
      if (e?.detail?.topicId && String(e.detail.topicId) !== String(topicId)) return;
      clearTopicDetailCache(topicId);
      loadTopicData(true);
    };

    // Invalidate cache & re-fetch progress when user completes a study session or word review
    const handleProgressUpdate = () => {
      clearTopicDetailCache(topicId);
      loadTopicData(true);
    };

    window.addEventListener('hi:topics-updated', handleRefresh);
    window.addEventListener('hivocab:words-bulk-added', handleRefresh);
    window.addEventListener('hivocab:study-session-completed', handleProgressUpdate);
    window.addEventListener('hivocab:word-reviewed', handleProgressUpdate);
    return () => {
      window.removeEventListener('hi:topics-updated', handleRefresh);
      window.removeEventListener('hivocab:words-bulk-added', handleRefresh);
      window.removeEventListener('hivocab:study-session-completed', handleProgressUpdate);
      window.removeEventListener('hivocab:word-reviewed', handleProgressUpdate);
    };
  }, [loadTopicData, topicId]);

  const isCambridge = Boolean(camHierarchy && camHierarchy.tests && camHierarchy.tests.length > 0);

  // Cambridge Stats
  const camStats = useMemo(() => {
    if (!camHierarchy || !camHierarchy.tests) {
      return { totalTests: 0, totalPassages: 0, totalWords: 0 };
    }
    const totalTests = camHierarchy.tests.length;
    const totalPassages = camHierarchy.tests.reduce((sum, t) => sum + (t.passages?.length || 0), 0);
    const totalWords = camHierarchy.totalWords || 0;
    return { totalTests, totalPassages, totalWords };
  }, [camHierarchy]);

  // Passages in active test
  const currentPassages = useMemo(() => {
    if (!isCambridge) return [];
    const test = camHierarchy.tests[currentTestIndex] || camHierarchy.tests[0];
    return test?.passages || [];
  }, [isCambridge, camHierarchy, currentTestIndex]);

  // Non-CAM Stats
  const nonCamTotalWords = useMemo(() => {
    return lessons.reduce((sum, l) => sum + (l.totalWords || 0), 0);
  }, [lessons]);

  // Actions
  const openPassage = useCallback(async (passage, testName) => {
    const hasAccess = await checkProAccess({ topicId, passageId: passage.id });
    if (!hasAccess) return;

    if (typeof window !== 'undefined') {
      const activeTest = camHierarchy?.tests[currentTestIndex];
      window._currentTopicId = topicId;
      window._currentPassageId = passage.id;
      window._currentTestId = activeTest?.id || null;
      window._currentTestName = testName || activeTest?.name || 'Test';
      window._currentPassageNumber = passage.passageNumber;
      window._currentPassageTitle = passage.title;
      window._currentTopicLabel = passage.topicLabel;
      window._currentLessonIndex = null;
      window._currentLessonName = `Passage ${passage.passageNumber}: ${passage.title}`;
      window._currentLessonWords = [];
      window._currentLessonWordsKey = null;

      try {
        sessionStorage.setItem('hi_current_lesson_state', JSON.stringify({
          topicId,
          passageId: passage.id,
          testId: activeTest?.id,
          passageNumber: passage.passageNumber,
          passageTitle: passage.title,
          topicLabel: passage.topicLabel,
          testName: testName || activeTest?.name,
          topicName,
          lessonName: window._currentLessonName,
        }));
      } catch (_) {}
    }

    navigateTo('lesson-detail');
  }, [camHierarchy, currentTestIndex, topicId, topicName, navigateTo]);

  const openUnlinkedWords = useCallback(async () => {
    const hasAccess = await checkProAccess({ topicId });
    if (!hasAccess) return;

    if (typeof window !== 'undefined') {
      window._currentTopicId = topicId;
      window._currentPassageId = '__unlinked__';
      window._currentTestId = null;
      window._currentTestName = null;
      window._currentPassageNumber = null;
      window._currentPassageTitle = 'Từ vựng tự thêm / Bổ sung';
      window._currentTopicLabel = 'Từ người dùng tự lưu';
      window._currentLessonIndex = null;
      window._currentLessonName = 'Từ vựng tự thêm / Bổ sung';
      window._currentLessonWords = [];
      window._currentLessonWordsKey = null;

      try {
        sessionStorage.setItem('hi_current_lesson_state', JSON.stringify({
          topicId,
          passageId: '__unlinked__',
          testId: null,
          passageNumber: null,
          passageTitle: 'Từ vựng tự thêm / Bổ sung',
          topicLabel: 'Từ người dùng tự lưu',
          testName: null,
          topicName,
          lessonName: window._currentLessonName,
        }));
      } catch (_) {}
    }

    navigateTo('lesson-detail');
  }, [topicId, topicName, navigateTo]);

  const openLesson = useCallback(async (lessonOrId) => {
    const hasAccess = await checkProAccess({ topicId });
    if (!hasAccess) return;

    let lesson = null;
    if (typeof lessonOrId === 'object' && lessonOrId !== null) {
      lesson = lessonOrId;
    } else if (typeof lessonOrId === 'string') {
      lesson = lessons.find((l) => l.id === lessonOrId);
      if (!lesson) {
        const parts = lessonOrId.split('-');
        const lastPart = parts[parts.length - 1];
        const parsedIdx = parseInt(lastPart, 10);
        if (!isNaN(parsedIdx)) {
          lesson = { index: parsedIdx, name: `Lesson ${parsedIdx + 1}`, progress: 0 };
        }
      }
    }

    if (!lesson) {
      lesson = { index: 0, name: 'Lesson 1', progress: 0 };
    }

    const idx = typeof lesson.index === 'number' ? lesson.index : 0;
    const name = lesson.name || `Lesson ${idx + 1}`;
    const prog = Math.round(lesson.progress || 0);

    if (typeof window !== 'undefined') {
      window._currentTopicId = topicId;
      window._currentPassageId = null;
      window._currentTestId = null;
      window._currentTestName = null;
      window._currentPassageNumber = null;
      window._currentPassageTitle = null;
      window._currentTopicLabel = null;
      window._currentLessonIndex = idx;
      window._currentLessonName = name;
      window._currentLessonProgress = prog;
      window._currentLessonWords = [];
      window._currentLessonWordsKey = null;

      try {
        sessionStorage.setItem('hi_current_lesson_state', JSON.stringify({
          topicId,
          passageId: null,
          testId: null,
          passageNumber: null,
          passageTitle: null,
          topicLabel: null,
          testName: null,
          topicName,
          lessonName: name,
          lessonIndex: idx,
          lessonProgress: prog,
        }));
      } catch (_) {}
    }

    navigateTo('lesson-detail');
  }, [topicId, topicName, lessons, navigateTo]);

  const startPractice = useCallback((modeIndex) => {
    if (typeof window !== 'undefined' && typeof window.startSinglePractice === 'function') {
      window.startSinglePractice(modeIndex);
    }
  }, []);

  const startReading = useCallback((passageId) => {
    // Set passageId context for React's useBilingualReading hook to pick up
    if (passageId && typeof window !== 'undefined') {
      window._bilingualEntryOrigin = 'topic';
      window._currentPassageId = passageId;
    }
    // Navigate via React router (safe for React DOM) instead of legacy window fn
    navigateTo('bilingual-reading');
  }, [navigateTo]);


  const toggleSplitLessons = useCallback(async (nextSplit, wordsPerLesson = 50) => {
    if (!topicId || isUpdatingLessons) return;
    const safePerLesson = Math.max(5, Math.min(500, Math.floor(Number(wordsPerLesson) || 50)));
    setIsUpdatingLessons(true);
    try {
      await reorganizeTopicLessons(topicId, {
        splitIntoLessons: Boolean(nextSplit),
        wordsPerLesson: safePerLesson,
        mergedLessonName: topicName || 'Toàn bộ chủ đề',
      });
      if (nextSplit && typeof window !== 'undefined') {
        try {
          localStorage.setItem(`hivocab_words_per_lesson:${topicId}`, String(safePerLesson));
        } catch (_) {}
      }
      await loadTopicData(true);
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast(
          nextSplit
            ? `Đã chia lại từ vựng (${safePerLesson} từ / lesson).`
            : 'Đã gộp toàn bộ từ vựng vào 1 lesson duy nhất (giữ nguyên tiến độ học).',
          'success'
        );
      }
    } catch (err) {
      console.error('[useTopicDetail] toggleSplitLessons error:', err);
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast(err?.message || 'Không thể thay đổi cách chia lesson.', 'error');
      }
    } finally {
      setIsUpdatingLessons(false);
    }
  }, [topicId, topicName, isUpdatingLessons, loadTopicData]);

  const renameCurrentTopic = useCallback(async (nextName) => {
    const trimmed = String(nextName || '').trim();
    if (!topicId || isRenamingTopic) return false;
    if (!trimmed) {
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast('Tên chủ đề không được để trống.', 'error');
      }
      return false;
    }
    if (trimmed === String(topicName || '').trim()) {
      return true;
    }

    setIsRenamingTopic(true);
    try {
      await renameTopic(topicId, trimmed);
      setTopicName(trimmed);
      if (typeof window !== 'undefined') {
        window._currentTopicName = trimmed;
        try {
          const saved = JSON.parse(sessionStorage.getItem('hi_current_lesson_state') || '{}');
          if (saved && (!saved.topicId || String(saved.topicId) === String(topicId))) {
            sessionStorage.setItem('hi_current_lesson_state', JSON.stringify({
              ...saved,
              topicId,
              topicName: trimmed,
            }));
          }
        } catch (_) {}
        if (typeof window.showHiToast === 'function') {
          window.showHiToast('Đã đổi tên chủ đề thành công.', 'success');
        }
      }
      return true;
    } catch (err) {
      console.error('[useTopicDetail] renameCurrentTopic error:', err);
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast(err?.message || 'Không thể đổi tên chủ đề.', 'error');
      }
      return false;
    } finally {
      setIsRenamingTopic(false);
    }
  }, [topicId, topicName, isRenamingTopic]);

  return {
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
    openUnlinkedWords,
    openLesson,
    toggleSplitLessons,
    renameCurrentTopic,
    startPractice,
    startReading,
    refresh: loadTopicData,
  };
}

export default useTopicDetail;
