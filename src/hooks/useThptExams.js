// src/hooks/useThptExams.js
// Fetch, cache (Stale-While-Revalidate), search, best scores & in-progress drafts cho danh sách đề thi THPT

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import {
  getLocalBestScoresMap,
  getLocalExamHistoryMap,
  getLocalExamDrafts,
  fetchUserExamAttempts,
  fetchAllExamDrafts,
  deleteCloudExamDraft,
} from '../services/examHistoryService.js';

const EXAMS_CACHE_KEY = 'thpt_exams_summaries_v20261229';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 phút SWR

function removeAccents(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function readCachedSummaries() {
  try {
    const raw = sessionStorage.getItem(EXAMS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.data) && parsed.data.length > 0) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

export function useThptExams() {
  const [exams, setExams] = useState(() => readCachedSummaries()?.data || []);
  const [loading, setLoading] = useState(() => !readCachedSummaries());
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [bestScores, setBestScores] = useState(() => getLocalBestScoresMap());
  const [attemptHistoryMap, setAttemptHistoryMap] = useState(() => getLocalExamHistoryMap());
  const [activeDrafts, setActiveDrafts] = useState(() => getLocalExamDrafts());

  const refreshBestScores = useCallback(async () => {
    setBestScores(getLocalBestScoresMap());
    setAttemptHistoryMap(getLocalExamHistoryMap());
    setActiveDrafts(getLocalExamDrafts());
    const [synced, drafts] = await Promise.all([
      fetchUserExamAttempts(null, { includeDetails: false }),
      fetchAllExamDrafts(),
    ]);
    if (synced) {
      setBestScores(synced.bestScores || {});
      setAttemptHistoryMap(synced.historyMap || {});
    }
    if (Array.isArray(drafts)) {
      setActiveDrafts(drafts);
    }
  }, []);

  const discardDraft = useCallback(async (examId) => {
    if (!examId) return;
    setActiveDrafts((prev) => prev.filter((d) => d.examId !== examId));
    await deleteCloudExamDraft(examId);
  }, []);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      const [synced, drafts] = await Promise.all([
        fetchUserExamAttempts(null, { includeDetails: false }),
        fetchAllExamDrafts(),
      ]);
      if (!active) return;
      if (synced) {
        setBestScores(synced.bestScores || {});
        setAttemptHistoryMap(synced.historyMap || {});
      }
      if (Array.isArray(drafts)) {
        setActiveDrafts(drafts);
      }
    };
    sync();
    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      sync();
    });
    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Fetch exams list via RPC get_thpt_exam_summaries (Stale-While-Revalidate)
  useEffect(() => {
    let cancelled = false;

    async function fetchExams() {
      const cached = readCachedSummaries();
      const isFresh = cached && Date.now() - (cached.cachedAt || 0) < CACHE_TTL_MS;

      if (cached && !cancelled) {
        setExams(cached.data);
        setLoading(false);
        if (isFresh) return;
      }

      try {
        if (!cached) setLoading(true);
        setError(null);

        const { data: supaData, error: supaErr } = await supabase.rpc('get_thpt_exam_summaries');

        if (!supaErr && Array.isArray(supaData) && supaData.length > 0) {
          if (!cancelled) {
            const normalizedData = supaData.map((e) => ({
              ...e,
              difficulty: e.difficulty || 'medium',
              duration_minutes: e.duration_minutes || e.time_limit || 50,
              time_limit: e.duration_minutes || e.time_limit || 50,
              is_pro: Boolean(e.is_pro),
            }));

            setExams(normalizedData);
            setLoading(false);
            try {
              sessionStorage.setItem(
                EXAMS_CACHE_KEY,
                JSON.stringify({ data: normalizedData, cachedAt: Date.now() })
              );
            } catch (_) {}
            return;
          }
        }

        if (supaErr) {
          throw new Error(supaErr.message || 'Không tải được danh sách đề thi từ máy chủ');
        }
        if (!cancelled) {
          setExams([]);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setError(err.message || 'Không tải được danh sách đề thi');
          setLoading(false);
        }
      }
    }

    fetchExams();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredExams = useMemo(() => {
    if (!searchQuery.trim()) return exams;
    const q = removeAccents(searchQuery.trim());
    return exams.filter(
      (exam) =>
        removeAccents(exam.title || '').includes(q) ||
        removeAccents(String(exam.id || '')).includes(q)
    );
  }, [exams, searchQuery]);

  const draftByExamId = useMemo(() => {
    const map = {};
    for (const d of activeDrafts) {
      map[d.examId] = d;
    }
    return map;
  }, [activeDrafts]);

  return {
    exams: filteredExams,
    allExams: exams,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    bestScores,
    attemptHistoryMap,
    activeDrafts,
    draftByExamId,
    discardDraft,
    refreshBestScores,
  };
}

export default useThptExams;
