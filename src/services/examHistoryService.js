// src/services/examHistoryService.js
// Lưu trữ, đồng bộ lịch sử làm bài, chấm thi server-side (RPC) & đồng bộ bản nháp đa thiết bị
import { supabase } from '../lib/supabaseClient.js';

const BEST_SCORES_KEY = 'thpt_best_scores';
const ATTEMPT_HISTORY_KEY = 'thpt_attempt_history_v1';
const ACTIVE_SESSION_KEY = 'hv_thpt_active_session_v1';
const MAX_LOCAL_ATTEMPTS_PER_EXAM = 25;

function readJsonMap(key) {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonMap(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
}

// ─── Active Session Persistence (F5 / Reload safe) ──────────────────────────
export function saveActiveExamStartConfig(config) {
  if (typeof window === 'undefined' || !config) return;
  try {
    window._thptStartConfig = config;
    // Strip huge nested objects if any, keep essentials to recover cleanly on F5
    const serializable = {
      examId: config.examId,
      minutes: config.minutes,
      isCustomTime: Boolean(config.isCustomTime),
      isExercise: Boolean(config.isExercise),
      exerciseId: config.exerciseId || null,
      exerciseTitle: config.exerciseTitle || null,
      practiceTest: config.practiceTest || null,
      isPro: Boolean(config.isPro || config.is_pro),
      reviewAttempt: config.reviewAttempt
        ? {
            id: config.reviewAttempt.id,
            examId: config.reviewAttempt.examId,
            title: config.reviewAttempt.title,
            isExercise: Boolean(config.reviewAttempt.isExercise),
            score: config.reviewAttempt.score,
            correct: config.reviewAttempt.correct,
            total: config.reviewAttempt.total,
            percentage: config.reviewAttempt.percentage,
            timeSpentSeconds: config.reviewAttempt.timeSpentSeconds,
            durationMinutes: config.reviewAttempt.durationMinutes,
            submittedAt: config.reviewAttempt.submittedAt,
            details: config.reviewAttempt.details || null,
          }
        : null,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(serializable));
  } catch (_) {}
}

export function loadActiveExamStartConfig() {
  if (typeof window === 'undefined') return null;
  if (window._thptStartConfig) return window._thptStartConfig;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.examId) {
        window._thptStartConfig = parsed;
        return parsed;
      }
    }
  } catch (_) {}

  // Fallback: recover from URL hash query (#thpt-room?exam=...)
  try {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx !== -1) {
      const params = new URLSearchParams(hash.slice(qIdx + 1));
      const examId = params.get('exam');
      if (examId) {
        const mins = Number(params.get('m'));
        const cfg = {
          examId,
          minutes: Number.isFinite(mins) && mins >= 0 ? mins : 50,
          isExercise: examId.startsWith('c0000000-'),
        };
        window._thptStartConfig = cfg;
        return cfg;
      }
    }
  } catch (_) {}
  return null;
}

export function clearActiveExamStartConfig() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch (_) {}
}

// ─── Attempt Normalization & Local Cache ────────────────────────────────────
function normalizeAttempt(row) {
  if (!row || typeof row !== 'object') return null;
  const submittedAt = row.submitted_at || row.submittedAt || new Date().toISOString();
  const ts = typeof submittedAt === 'number' ? submittedAt : new Date(submittedAt).getTime();
  return {
    id: row.id || `local-${ts}-${Math.random().toString(36).slice(2, 7)}`,
    examId: row.exam_id || row.examId || '',
    title: row.exam_title || row.title || '',
    isExercise: Boolean(row.is_exercise ?? row.isExercise),
    score: Number(row.score || 0),
    correct: Number(row.correct_count ?? row.correct ?? 0),
    total: Number(row.total_questions ?? row.total ?? 0),
    percentage: Number(row.percentage || 0),
    timeSpentSeconds: Number(row.time_spent_seconds ?? row.timeSpentSeconds ?? 0),
    durationMinutes: Number(row.duration_minutes ?? row.durationMinutes ?? 50),
    details: row.details || null,
    hasDetails: Boolean(row.details || row.hasDetails || (row.id && !String(row.id).startsWith('local-'))),
    submittedAt: Number.isFinite(ts) ? ts : Date.now(),
  };
}

function cacheAttemptLocally(att) {
  if (!att || !att.examId) return;
  try {
    const historyMap = getLocalExamHistoryMap();
    const prevList = Array.isArray(historyMap[att.examId]) ? historyMap[att.examId] : [];
    const deduped = prevList.filter((item) => item.id !== att.id);
    historyMap[att.examId] = [att, ...deduped].slice(0, MAX_LOCAL_ATTEMPTS_PER_EXAM);
    writeJsonMap(ATTEMPT_HISTORY_KEY, historyMap);

    const best = readJsonMap(BEST_SCORES_KEY);
    const prevBest = best[att.examId];
    if (!prevBest || att.score >= prevBest.score) {
      best[att.examId] = {
        score: att.score,
        correct: att.correct,
        total: att.total,
        percentage: att.percentage,
        date: att.submittedAt,
      };
      writeJsonMap(BEST_SCORES_KEY, best);
    }
  } catch (_) {}
}

export function getLocalExamHistoryMap() {
  const raw = readJsonMap(ATTEMPT_HISTORY_KEY);
  const out = {};
  for (const [examId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    out[examId] = list
      .map(normalizeAttempt)
      .filter(Boolean)
      .sort((a, b) => b.submittedAt - a.submittedAt);
  }
  return out;
}

export function getLocalBestScoresMap() {
  const best = readJsonMap(BEST_SCORES_KEY);
  const historyMap = getLocalExamHistoryMap();
  const merged = { ...best };
  for (const [examId, list] of Object.entries(historyMap)) {
    for (const att of list) {
      const prev = merged[examId];
      if (!prev || att.score > prev.score) {
        merged[examId] = {
          score: att.score,
          correct: att.correct,
          total: att.total,
          percentage: att.percentage,
          date: att.submittedAt,
        };
      }
    }
  }
  return merged;
}

// ─── Secure Server-Side THPT Exam RPCs ──────────────────────────────────────
export async function fetchThptExamForTaking(examId) {
  const { data, error } = await supabase.rpc('get_thpt_exam_for_taking', {
    p_exam_id: examId,
  });

  if (error) {
    const msg = String(error.message || '');
    if (msg.includes('PRO_REQUIRED')) {
      const err = new Error('Đề thi này dành riêng cho tài khoản PRO. Vui lòng nâng cấp để mở khóa.');
      err.code = 'PRO_REQUIRED';
      throw err;
    }
    if (msg.includes('EXAM_NOT_FOUND')) {
      const err = new Error(`Không tìm được nội dung câu hỏi cho đề thi id: ${examId}`);
      err.code = 'EXAM_NOT_FOUND';
      throw err;
    }
    throw new Error(error.message || 'Không tải được đề thi từ máy chủ.');
  }

  if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error(`Không tìm được nội dung câu hỏi cho đề thi id: ${examId}`);
  }
  return data;
}

export async function submitThptExamServer({ examId, answers, timeSpentSeconds, durationMinutes }) {
  const { data, error } = await supabase.rpc('submit_thpt_exam', {
    p_exam_id: examId,
    p_answers: answers || {},
    p_time_spent_seconds: Math.max(0, Math.round(Number(timeSpentSeconds || 0))),
    p_duration_minutes: Math.max(0, Math.round(Number(durationMinutes || 50))),
  });

  if (error) {
    throw new Error(error.message || 'Không thể chấm bài thi trên máy chủ.');
  }

  const res = {
    id: data.attemptId || `local-${data.submittedAt || Date.now()}`,
    attemptId: data.attemptId || null,
    examId: data.examId || examId,
    title: data.title || '',
    isExercise: false,
    score: Number(data.score || 0),
    correct: Number(data.correct || 0),
    wrong: Number(data.wrong || 0),
    unanswered: Number(data.unanswered || 0),
    total: Number(data.total || 40),
    percentage: Number(data.percentage || 0),
    timeSpentSeconds: Number(data.timeSpentSeconds || 0),
    durationMinutes: Number(data.durationMinutes || durationMinutes || 50),
    submittedAt: Number(data.submittedAt || Date.now()),
    details: data.details || {},
    solutions: data.solutions || {},
  };

  cacheAttemptLocally(normalizeAttempt(res));
  return res;
}

export async function fetchThptExamReview(examId, attemptId = null) {
  const isUuid =
    typeof attemptId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId);

  const { data, error } = await supabase.rpc('get_thpt_exam_review', {
    p_exam_id: examId,
    p_attempt_id: isUuid ? attemptId : null,
  });

  if (error) {
    throw new Error(error.message || 'Không tải được dữ liệu xem lại bài thi.');
  }
  return data;
}

// ─── Exercise / Local Attempt Recorder ──────────────────────────────────────
export async function recordExamAttempt(attemptInput) {
  const att = normalizeAttempt({
    ...attemptInput,
    submittedAt: attemptInput?.submittedAt || Date.now(),
  });
  if (!att || !att.examId) return null;

  cacheAttemptLocally(att);

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.id) {
      const { error } = await supabase.from('user_exam_attempts').insert({
        user_id: user.id,
        exam_id: att.examId,
        exam_title: att.title || att.examId,
        is_exercise: att.isExercise,
        score: att.score,
        correct_count: att.correct,
        total_questions: att.total,
        percentage: att.percentage,
        time_spent_seconds: att.timeSpentSeconds,
        duration_minutes: att.durationMinutes,
        details: att.details || null,
        submitted_at: new Date(att.submittedAt).toISOString(),
      });
      if (error) {
        console.warn('[examHistoryService] Supabase insert warning:', error.message);
      }
    }
  } catch (_) {}

  return att;
}

// ─── Attempt Summaries (Slim by default, lazy-load details on review) ───────
export async function fetchUserExamAttempts(examId = null, { includeDetails = false } = {}) {
  const localMap = getLocalExamHistoryMap();
  const localBest = getLocalBestScoresMap();

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.id) {
      return {
        authenticated: false,
        historyMap: examId ? { [examId]: localMap[examId] || [] } : localMap,
        bestScores: localBest,
      };
    }

    const cols = includeDetails
      ? 'id, exam_id, exam_title, is_exercise, score, correct_count, total_questions, percentage, time_spent_seconds, duration_minutes, details, submitted_at'
      : 'id, exam_id, exam_title, is_exercise, score, correct_count, total_questions, percentage, time_spent_seconds, duration_minutes, submitted_at';

    let query = supabase
      .from('user_exam_attempts')
      .select(cols)
      .eq('user_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(examId ? 50 : 300);

    if (examId) {
      query = query.eq('exam_id', examId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const cloudMap = {};
    const cloudBest = { ...localBest };

    for (const row of data || []) {
      const att = normalizeAttempt({ ...row, hasDetails: true });
      if (!att || !att.examId) continue;
      if (!cloudMap[att.examId]) cloudMap[att.examId] = [];
      cloudMap[att.examId].push(att);

      const prevBest = cloudBest[att.examId];
      if (!prevBest || att.score > prevBest.score) {
        cloudBest[att.examId] = {
          score: att.score,
          correct: att.correct,
          total: att.total,
          percentage: att.percentage,
          date: att.submittedAt,
        };
      }
    }

    const mergedMap = { ...cloudMap };
    const sourceLocal = examId ? { [examId]: localMap[examId] || [] } : localMap;
    for (const [eid, list] of Object.entries(sourceLocal)) {
      const existing = mergedMap[eid] || [];
      for (const localAtt of list) {
        const dup = existing.some(
          (c) => Math.abs(c.submittedAt - localAtt.submittedAt) < 5000 && c.score === localAtt.score
        );
        if (!dup) existing.push(localAtt);
      }
      existing.sort((a, b) => b.submittedAt - a.submittedAt);
      if (existing.length > 0) mergedMap[eid] = existing;
    }

    return {
      authenticated: true,
      historyMap: mergedMap,
      bestScores: cloudBest,
    };
  } catch (_) {
    return {
      authenticated: false,
      historyMap: examId ? { [examId]: localMap[examId] || [] } : localMap,
      bestScores: localBest,
    };
  }
}

export async function fetchExamAttemptDetail(attemptId) {
  if (!attemptId || String(attemptId).startsWith('local-')) return null;
  try {
    const { data, error } = await supabase
      .from('user_exam_attempts')
      .select('id, exam_id, exam_title, is_exercise, score, correct_count, total_questions, percentage, time_spent_seconds, duration_minutes, details, submitted_at')
      .eq('id', attemptId)
      .maybeSingle();
    if (error || !data) return null;
    return normalizeAttempt(data);
  } catch {
    return null;
  }
}

// ─── Cross-Device Cloud Draft Sync (user_exam_drafts) ───────────────────────
function normalizeDraft(row) {
  if (!row || !row.exam_id && !row.examId) return null;
  const examId = row.exam_id || row.examId;
  const updatedRaw = row.updated_at || row.savedAt || Date.now();
  const updatedAt = typeof updatedRaw === 'number' ? updatedRaw : new Date(updatedRaw).getTime();
  const answers = row.answers && typeof row.answers === 'object' ? row.answers : {};
  const durationMinutes = Number(row.duration_minutes ?? Math.round((row.initialSeconds || 3000) / 60) ?? 50);
  const secondsLeft = Number(row.seconds_left ?? row.timeRemaining ?? durationMinutes * 60);
  return {
    examId,
    examTitle: row.exam_title || row.examTitle || '',
    isExercise: Boolean(row.is_exercise ?? row.isExercise),
    answers,
    answeredCount: Object.keys(answers).length,
    flags: row.flags && typeof row.flags === 'object' ? row.flags : {},
    eliminated: row.eliminated && typeof row.eliminated === 'object' ? row.eliminated : {},
    questionTimes: row.question_times || row.questionTimes || {},
    secondsLeft: Math.max(0, Number.isFinite(secondsLeft) ? secondsLeft : 0),
    timeRemaining: Math.max(0, Number.isFinite(secondsLeft) ? secondsLeft : 0),
    durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : 50,
    initialSeconds: (Number.isFinite(durationMinutes) ? durationMinutes : 50) * 60,
    currentQIndex: Math.max(0, Number(row.current_q_index ?? row.currentQIndex ?? 0)),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    savedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    submitted: false,
  };
}

export function getLocalExamDrafts() {
  if (typeof window === 'undefined') return [];
  const drafts = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith('thpt_progress_')) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.submitted) continue;
      const examId = parsed.examId || k.slice('thpt_progress_'.length);
      if (!examId) continue;
      const draft = normalizeDraft({ ...parsed, examId });
      if (
        draft &&
        (draft.answeredCount > 0 ||
          Object.keys(draft.flags).length > 0 ||
          draft.currentQIndex > 0 ||
          (draft.initialSeconds > 0 && draft.secondsLeft < draft.initialSeconds))
      ) {
        drafts.push(draft);
      }
    }
  } catch (_) {}
  return drafts.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveCloudExamDraft(draft) {
  if (!draft?.examId) return false;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) return false;

    const { error } = await supabase.from('user_exam_drafts').upsert(
      {
        user_id: user.id,
        exam_id: draft.examId,
        exam_title: draft.examTitle || '',
        is_exercise: Boolean(draft.isExercise),
        answers: draft.answers || {},
        flags: draft.flags || {},
        eliminated: draft.eliminated || {},
        question_times: draft.questionTimes || {},
        seconds_left: Math.max(0, Math.round(Number(draft.secondsLeft ?? draft.timeRemaining ?? 0))),
        duration_minutes: Math.max(0, Math.round(Number(draft.durationMinutes ?? 50))),
        current_q_index: Math.max(0, Math.round(Number(draft.currentQIndex ?? 0))),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,exam_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudExamDraft(examId) {
  if (!examId) return null;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) return null;

    const { data, error } = await supabase
      .from('user_exam_drafts')
      .select('*')
      .eq('user_id', user.id)
      .eq('exam_id', examId)
      .maybeSingle();

    if (error || !data) return null;
    return normalizeDraft(data);
  } catch {
    return null;
  }
}

export async function deleteCloudExamDraft(examId) {
  if (!examId) return;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('thpt_progress_' + examId);
    }
  } catch (_) {}

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) return;
    await supabase
      .from('user_exam_drafts')
      .delete()
      .eq('user_id', user.id)
      .eq('exam_id', examId);
  } catch (_) {}
}

export async function fetchAllExamDrafts() {
  const localDrafts = getLocalExamDrafts();
  const merged = new Map();
  for (const d of localDrafts) {
    merged.set(d.examId, d);
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.id) {
      const { data, error } = await supabase
        .from('user_exam_drafts')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(20);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const cloudDraft = normalizeDraft(row);
          if (!cloudDraft) continue;
          const prev = merged.get(cloudDraft.examId);
          if (!prev || cloudDraft.updatedAt >= prev.updatedAt) {
            merged.set(cloudDraft.examId, cloudDraft);
          }
        }
      }
    }
  } catch (_) {}

  return Array.from(merged.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}
