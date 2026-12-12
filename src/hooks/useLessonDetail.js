// src/hooks/useLessonDetail.js
// Reactive Hook for Lesson & Passage Words Management in pure React
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  getWordsInLesson,
  getWordsInPassage,
  getCamHierarchy,
  getCachedTopics,
  deleteWord as apiDeleteWord,
  checkProAccess,
  isUserPro as checkPro,
} from '../services/db.js';
import { supabase } from '../lib/supabaseClient.js';
import { playWordAudio } from '../services/sound.js';
import { useRoute } from '../router/RouteContext.jsx';
import {
  isWordLearned,
  buildLessonSessionKey,
  selectLessonWordsToStudy,
  clearLessonResumeCheckpoint,
} from '../utils/lessonProgress.js';

export const SRS_LEVEL_CONFIG = [
  { label: 'Mới', color: 'bg-surface-container text-outline' },
  { label: '< 2.5 ngày', color: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' },
  { label: '2.5–6 ngày', color: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300' },
  { label: '6–15 ngày', color: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
  { label: '15–30 ngày', color: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300' },
  { label: '≥ 30 ngày', color: 'bg-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' },
];

export function useLessonDetail() {
  const [topicId, setTopicId] = useState(() => (typeof window !== 'undefined' ? window._currentTopicId : null));
  const [topicName, setTopicName] = useState(() => (typeof window !== 'undefined' ? window._currentTopicName || '—' : '—'));
  const [passageId, setPassageId] = useState(() => (typeof window !== 'undefined' ? window._currentPassageId : null));
  const [lessonIndex, setLessonIndex] = useState(() => (typeof window !== 'undefined' ? window._currentLessonIndex : null));
  const [lessonName, setLessonName] = useState(() => (typeof window !== 'undefined' ? window._currentLessonName || 'Lesson' : 'Lesson'));

  const [words, setWords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isUserPro, setIsUserPro] = useState(false);
  const [canEditWords, setCanEditWords] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'new', 'learning', 'mastered'

  const { navigateTo } = useRoute();

  // Restore state from sessionStorage if refreshed
  useEffect(() => {
    if ((!topicId || (!passageId && lessonIndex === null)) && typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('hi_current_lesson_state') || '{}');
        if (saved.topicId) {
          setTopicId(saved.topicId);
          setTopicName(saved.topicName || '—');
          setPassageId(saved.passageId);
          setLessonIndex(saved.lessonIndex);
          setLessonName(saved.lessonName || 'Lesson');
          window._currentTopicId = saved.topicId;
          window._currentTopicName = saved.topicName;
          window._currentPassageId = saved.passageId;
          window._currentLessonIndex = saved.lessonIndex;
          window._currentLessonName = saved.lessonName;
        }
      } catch (_) {}
    }
  }, [topicId, passageId, lessonIndex]);

  const loadWords = useCallback(async () => {
    if (!topicId && topicId !== 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const [proStatus, hasAccess, authRes] = await Promise.all([
        checkPro().catch(() => false),
        checkProAccess({ topicId, passageId, showModal: false }).catch(() => true),
        supabase.auth.getUser().catch(() => ({ data: { user: null } })),
      ]);
      setIsUserPro(proStatus);

      const uid = authRes?.data?.user?.id || null;
      if (!uid) {
        setCanEditWords(false);
      } else {
        const cachedTopic = getCachedTopics()?.find((t) => t.id === topicId) || null;
        let ownerId = cachedTopic?.user_id || null;
        let isPublicTopic = Boolean(cachedTopic?.is_public);
        if (!ownerId || cachedTopic?.is_public === undefined) {
          const { data: topicRow } = await supabase
            .from('topics')
            .select('user_id, is_public')
            .eq('id', topicId)
            .maybeSingle();
          ownerId = topicRow?.user_id || null;
          isPublicTopic = Boolean(topicRow?.is_public);
        }
        setCanEditWords(Boolean(ownerId) && String(ownerId) === String(uid) && !isPublicTopic);
      }

      if (!hasAccess) {
        setError('PRO_REQUIRED');
        setLoading(false);
        return;
      }

      let fetched = [];
      if (passageId === '__unlinked__') {
        const hier = await getCamHierarchy(topicId);
        fetched = hier?.unlinkedWords || [];
      } else if (passageId) {
        fetched = await getWordsInPassage(passageId);
      } else {
        fetched = await getWordsInLesson(topicId, lessonIndex ?? 0);
      }

      const list = Array.isArray(fetched) ? fetched : [];
      setWords(list);
      if (typeof window !== 'undefined') {
        window._currentLessonWords = list;
        window._currentLessonWordsKey = passageId ? `passage:${passageId}` : `${topicId}::${lessonIndex ?? 0}`;
      }
    } catch (err) {
      console.error('[useLessonDetail] Error loading words:', err);
      setError(err?.message || 'Không thể tải danh sách từ vựng.');
    } finally {
      setLoading(false);
    }
  }, [topicId, passageId, lessonIndex]);

  useEffect(() => {
    loadWords();

    const handleRefresh = (e) => {
      if (e?.detail?.topicId && String(e.detail.topicId) !== String(topicId)) return;
      loadWords();
    };

    window.addEventListener('hi:topics-updated', handleRefresh);
    window.addEventListener('hivocab:words-bulk-added', handleRefresh);
    window.addEventListener('hivocab:word-reviewed', handleRefresh);
    window.addEventListener('hivocab:study-session-completed', handleRefresh);
    return () => {
      window.removeEventListener('hi:topics-updated', handleRefresh);
      window.removeEventListener('hivocab:words-bulk-added', handleRefresh);
      window.removeEventListener('hivocab:word-reviewed', handleRefresh);
      window.removeEventListener('hivocab:study-session-completed', handleRefresh);
    };
  }, [loadWords, topicId]);

  // Overall Progress (FSRS-6 weighted mastery % + learned count)
  const learnedCount = useMemo(() => {
    if (!words || words.length === 0) return 0;
    return words.filter((w) => isWordLearned(w)).length;
  }, [words]);

  const remainingUnlearnedCount = useMemo(() => {
    return Math.max(0, (words?.length || 0) - learnedCount);
  }, [words, learnedCount]);

  const progressPercent = useMemo(() => {
    if (!words || words.length === 0) return 0;
    const totalLevel = words.reduce((sum, w) => sum + (w.level || 0), 0);
    return Math.round((totalLevel / (words.length * 5)) * 100);
  }, [words]);

  // Filtered words by search and status
  const filteredWords = useMemo(() => {
    let result = words;

    if (statusFilter === 'new') {
      result = result.filter((w) => (w.level || 0) === 0);
    } else if (statusFilter === 'learning') {
      result = result.filter((w) => (w.level || 0) >= 1 && (w.level || 0) <= 3);
    } else if (statusFilter === 'mastered') {
      result = result.filter((w) => (w.level || 0) >= 4);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (w) =>
          (w.word || '').toLowerCase().includes(q) ||
          (w.meaning || '').toLowerCase().includes(q) ||
          (w.phonetic || '').toLowerCase().includes(q) ||
          (w.exampleSentence || '').toLowerCase().includes(q)
      );
    }

    return result;
  }, [words, statusFilter, searchQuery]);

  const handleDeleteWord = useCallback(async (wordId, wordText) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa từ "${wordText || 'này'}" không?`)) {
      return;
    }
    try {
      await apiDeleteWord(wordId);
      setWords((prev) => prev.filter((w) => (w.id || w.wordId) !== wordId));
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast('Đã xóa từ vựng thành công.', 'success');
      }
    } catch (err) {
      alert('Không thể xóa từ: ' + (err?.message || err));
    }
  }, []);

  const handlePlayWord = useCallback((wordText) => {
    playWordAudio(wordText);
  }, []);

  const startPractice = useCallback((modeIndex, flashcardMode, options = {}) => {
    if (typeof window === 'undefined') return;
    const forceAll = Boolean(options?.forceAll);

    const MODE_TYPE_MAP = {
      0: 'flashcard',
      1: 'mcq',
      2: 'fill',
      3: 'listen',
      4: 'hangman',
    };

    let effectiveFlashcardMode = flashcardMode;
    if (!effectiveFlashcardMode && typeof window !== 'undefined') {
      effectiveFlashcardMode = window._flashcardMode;
    }
    if (!effectiveFlashcardMode) {
      try {
        effectiveFlashcardMode = localStorage.getItem('hivocab_flashcard_mode');
      } catch (_) {}
    }
    effectiveFlashcardMode = (effectiveFlashcardMode === 'vi_en' || effectiveFlashcardMode === 'en_vi')
      ? effectiveFlashcardMode
      : 'en_vi';

    // Pass only remaining unfinished words (if resuming midway) + full lesson distractorPool
    if (words && words.length > 0) {
      const lessonKey = buildLessonSessionKey({
        topicId,
        passageId,
        lessonIndex: lessonIndex ?? 0,
        modeIndex: modeIndex ?? null,
      });
      if (forceAll && lessonKey) {
        clearLessonResumeCheckpoint(lessonKey);
      }
      const selection = selectLessonWordsToStudy(words, { lessonKey, forceAll });
      const targetWords = selection.wordsToStudy.length > 0 ? selection.wordsToStudy : words;

      window._currentLessonWords = targetWords;
      window._currentLessonDistractorPool = words;
      window._currentLessonResumeKey = lessonKey;
      window._practiceMode = modeIndex ?? null;
      window._flashcardMode = effectiveFlashcardMode;
      window._currentTopicId = topicId;
      window._currentTopicName = topicName;
      window._currentPassageId = passageId;
      window._currentLessonIndex = lessonIndex;
      window._currentLessonName = lessonName;

      // Persist session config into sessionStorage to survive browser refresh
      try {
        const sessionConfig = {
          modeIndex: modeIndex ?? null,
          allowedType: modeIndex !== null && modeIndex !== undefined ? (MODE_TYPE_MAP[modeIndex] || null) : null,
          flashcardMode: effectiveFlashcardMode,
          words: targetWords,
          distractorPool: words,
          resumeKey: lessonKey,
          lessonTotalCount: words.length,
          resumedFromCount: selection.skippedCount,
          topicId: topicId || null,
          topicName: topicName || null,
          passageId: passageId || null,
          lessonIndex: lessonIndex ?? 0,
          lessonName: lessonName || null,
          timestamp: Date.now(),
        };
        sessionStorage.setItem('hivocab_study_session_config', JSON.stringify(sessionConfig));
      } catch (err) {
        console.warn('[useLessonDetail] Failed to save session config to sessionStorage:', err);
      }

      navigateTo('learning');
    } else if (typeof window.startSinglePractice === 'function') {
      // Fallback to legacy bridge if words not yet loaded
      if (effectiveFlashcardMode) {
        window._flashcardMode = effectiveFlashcardMode;
      }
      window.startSinglePractice(modeIndex);
    }
  }, [words, topicId, topicName, passageId, lessonIndex, lessonName, navigateTo]);

  const startReading = useCallback(() => {
    // Set passageId context for React's useBilingualReading hook to pick up
    if (passageId && typeof window !== 'undefined') {
      window._bilingualEntryOrigin = 'lesson';
      window._currentPassageId = passageId;
    }
    // Navigate via React router (safe for React DOM) instead of legacy window fn
    navigateTo('bilingual-reading');
  }, [passageId, navigateTo]);


  return {
    topicId,
    topicName,
    passageId,
    lessonIndex,
    lessonName,
    words,
    filteredWords,
    loading,
    error,
    isUserPro,
    canEditWords,
    progressPercent,
    learnedCount,
    remainingUnlearnedCount,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    handleDeleteWord,
    handlePlayWord,
    startPractice,
    startReading,
    refresh: loadWords,
    goBack: () => navigateTo('topic-detail'),
  };
}

export default useLessonDetail;
