// src/services/db.js
// Centralized ES Module Data Service — uses native Supabase JS client directly.
// React-owned pages bypass window.HiDB entirely for maximum performance.
// Legacy pages (sessionUI, bilingualReading, thptExam) still use window.HiDB.

import { supabase } from '../lib/supabaseClient.js';
import { isProOrHigher } from '../config/plans.js';
import {
  FSRS6_DEFAULT_WEIGHTS,
  FSRS_DEFAULT_RETENTION,
  FSRS_RATING,
  FSRS_STATE,
  clamp,
  normalizeFSRSRating,
  calculateRetrievability,
  calculateNextIntervalDays,
  stabilityToMemoryLevel,
  migrateSM2ToFSRSState,
  formatFSRSIntervalLabel,
  normalizeFSRSCard,
  scheduleFSRSReview,
  recalculateFSRSCardForRetention,
  previewFSRSIntervals,
  getWordRetrievability,
} from '../utils/fsrs.js';

function isMissingRpcError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return code === '42883' || code === 'PGRST202' || message.includes('could not find the function');
}

function throwRpcError(error, operation) {
  if (!error) return;
  const wrapped = new Error(`${operation}: ${error.message || 'Supabase RPC failed'}`, {
    cause: error,
  });
  wrapped.code = error.code;
  throw wrapped;
}

export const PROTECTED_PUBLIC_FOLDERS = new Set([
  'học sinh giỏi',
  '9+ thpt quốc gia 2027',
  'thpt/đgnl',
  'thpt-qg',
  'cam',
  'ielts actual tests',
  'destination c1-c2',
  'ielts',
  'cefr',
  'sat',
  'sat 3500',
  'toeic',
  'common words',
  'từ vựng của tôi',
  'personal',
  'general',
]);

export function isProtectedPublicFolder(categoryName) {
  const key = String(categoryName || '').trim().toLowerCase();
  if (!key) return true;
  return PROTECTED_PUBLIC_FOLDERS.has(key);
}

// ─── In-memory cache ────────────────────────────────────────────────────────
const MEM = {
  topics: null,       // Array | null
  topicsAt: 0,        // timestamp ms of last successful fetch
  topicsUid: null,    // uid (or null for guest) that owns the cached topics
  wordCounts: null,   // Map<topicId, count>
  progress: null,     // Map<topicId, pct>
  progressUid: null,  // uid that progress belongs to
  isPro: null,
  isProUid: null,
  isProAt: 0,
  isProPromise: null,
  isProPromiseUid: null,
  topicDetailBundles: new Map(),
  topicDetailRequests: new Map(),
  lessonWords: new Map(),
  lessonWordsRequests: new Map(),
  dashboardNextReviewAt: undefined,
  dashboardStatsUid: null,
  dashboardStatsAt: 0,
};
const TOPICS_TTL_MS = 5 * 60 * 1000; // 5 min memory cache
const TOPICS_MAX_CACHE_AGE_MS = 24 * 60 * 60 * 1000;
const IS_PRO_TTL_MS = 60 * 1000;
const TOPIC_DETAIL_TTL_MS = 60 * 1000;
const LESSON_WORDS_TTL_MS = 60 * 1000;
const LS_KEY_PREFIX = 'hi_topics_v2';
let topicsRequest = null;
let topicsRequestUid = null;

export function clearProCache() {
  MEM.isPro = null;
  MEM.isProUid = null;
  MEM.isProAt = 0;
  MEM.isProPromise = null;
  MEM.isProPromiseUid = null;
}

export function clearLessonWordsCache(topicId = null) {
  if (!topicId) {
    MEM.lessonWords.clear();
    MEM.lessonWordsRequests.clear();
    return;
  }
  const prefix = `lesson:${topicId}:`;
  for (const key of MEM.lessonWords.keys()) {
    if (key.startsWith(prefix) || key.startsWith('passage:')) MEM.lessonWords.delete(key);
  }
  for (const key of MEM.lessonWordsRequests.keys()) {
    if (key.startsWith(prefix) || key.startsWith('passage:')) MEM.lessonWordsRequests.delete(key);
  }
}

export function clearTopicDetailCache(topicId = null) {
  if (!topicId) {
    MEM.topicDetailBundles.clear();
    MEM.topicDetailRequests.clear();
    if (typeof window !== 'undefined') {
      window._camHierarchy = null;
      window._lessonsCache = {};
    }
    return;
  }
  const prefix = `${topicId}:`;
  for (const key of MEM.topicDetailBundles.keys()) {
    if (key.startsWith(prefix)) MEM.topicDetailBundles.delete(key);
  }
  for (const key of MEM.topicDetailRequests.keys()) {
    if (key.startsWith(prefix)) MEM.topicDetailRequests.delete(key);
  }
  if (typeof window !== 'undefined') {
    if (window._camHierarchy?.topicId === topicId) window._camHierarchy = null;
    if (window._lessonsCache) delete window._lessonsCache[topicId];
  }
}

if (typeof window !== 'undefined' && typeof supabase?.auth?.onAuthStateChange === 'function') {
  supabase.auth.onAuthStateChange(() => {
    clearProCache();
    clearTopicDetailCache();
    clearLessonWordsCache();
    MEM.dashboardNextReviewAt = undefined;
    MEM.dashboardStatsAt = 0;
    MEM.dashboardStatsUid = null;
  });
}

function getStoredAuthUid() {
  if (typeof window === 'undefined') return null;
  try {
    if (typeof localStorage === 'undefined') return null;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const uid = parsed?.user?.id;
      if (uid) return String(uid);
    }
  } catch (_) {}
  return null;
}

function getTopicsStorageKey(uid = getStoredAuthUid()) {
  return `${LS_KEY_PREFIX}:${uid || 'guest'}`;
}

// ─── localStorage helpers ───────────────────────────────────────────────────
function lsGet(uid = getStoredAuthUid()) {
  try {
    const raw = localStorage.getItem(getTopicsStorageKey(uid));
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    return { data, ts };
  } catch { return null; }
}

function lsSet(topics, uid = getStoredAuthUid()) {
  try {
    localStorage.setItem(getTopicsStorageKey(uid), JSON.stringify({ data: topics, ts: Date.now() }));
  } catch { /* quota full — ignore */ }
}

function invalidateTopicsProgressCache(uid = getStoredAuthUid()) {
  topicsRequest = null;
  topicsRequestUid = null;
  MEM.topics = null;
  MEM.topicsAt = 0;
  MEM.progress = null;
  MEM.progressUid = null;
  try {
    localStorage.removeItem(getTopicsStorageKey(uid));
    localStorage.removeItem(LS_KEY_PREFIX);
  } catch (_) {}
}

export function clearTopicCache(uid = getStoredAuthUid()) {
  topicsRequest = null;
  topicsRequestUid = null;
  MEM.topics = null;
  MEM.topicsAt = 0;
  MEM.topicsUid = null;
  MEM.progress = null;
  MEM.progressUid = null;
  clearTopicDetailCache();
  clearLessonWordsCache();
  if (typeof window !== 'undefined') {
    window._allTopics = null;
    window._topicsCacheUid = null;
  }
  try {
    localStorage.removeItem(getTopicsStorageKey(uid));
    // Remove the pre-user-scoped cache key from older builds.
    localStorage.removeItem(LS_KEY_PREFIX);
  } catch (_) {}
  if (typeof window !== 'undefined') {
    window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { timestamp: Date.now() } }, window.location.origin);
  }
}

// ─── Core fast query ─────────────────────────────────────────────────────────
/**
 * Fetches topics with word counts & user progress.
 * Uses get_topic_summaries RPC with 2.0s timeout (< 150ms execution).
 * Falls back immediately to direct topics query without looping 66,000 words.
 */
async function fetchTopicsFromSupabase() {
  const { data: { user } } = await supabase.auth.getUser();
  const uid = user?.id ?? null;

  // 1. Try RPC get_topic_summaries with 2.0s timeout (server-side aggregation)
  let rpcData = null;
  let rpcError = null;
  let ownedTopicIds = new Set();
  const ownedPublicMap = new Map();
  try {
    const timeoutSignal = AbortSignal.timeout(2000);
    const ownedPromise = uid
      ? supabase
          .from('topics')
          .select('id, is_public')
          .eq('user_id', uid)
          .abortSignal(timeoutSignal)
          .then((res) => res?.data || [])
          .catch(() => [])
      : Promise.resolve([]);

    const [rpcRes, ownedRows] = await Promise.all([
      supabase.rpc('get_topic_summaries').abortSignal(timeoutSignal),
      ownedPromise,
    ]);
    rpcData = rpcRes.data;
    rpcError = rpcRes.error;
    if (Array.isArray(ownedRows) && ownedRows.length > 0) {
      ownedTopicIds = new Set(ownedRows.map((row) => String(row.id)));
      ownedRows.forEach((row) => ownedPublicMap.set(String(row.id), Boolean(row.is_public)));
    }
  } catch (err) {
    rpcError = err;
  }

  if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
    const topics = rpcData.map((t) => {
      const total = Number(t.total_words ?? t.totalWords ?? 0);
      const hasReviewedCount =
        t.reviewed_words !== undefined || t.reviewedWords !== undefined || t.learned_words !== undefined || t.learnedWords !== undefined;
      const reviewed = Number(t.reviewed_words ?? t.reviewedWords ?? t.learned_words ?? t.learnedWords ?? 0);
      const progress =
        hasReviewedCount && total > 0
          ? Math.round((reviewed / total) * 100)
          : Number(t.progress ?? 0);
      const resolvedUserId = t.user_id || (uid && ownedTopicIds.has(String(t.id)) ? uid : null);
      return {
        id: t.id,
        name: t.name,
        icon: t.icon || 'folder',
        category: t.category || 'general',
        is_pro: Boolean(t.is_pro),
        is_public: Boolean(t.is_public ?? ownedPublicMap.get(String(t.id))),
        description: t.description || null,
        user_id: resolvedUserId,
        totalWords: total,
        progress: Math.min(100, Math.max(0, progress)),
        created_at: t.created_at || null,
      };
    });

    topics.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));

    // Cache to memory + localStorage
    MEM.topics = topics;
    MEM.topicsAt = Date.now();
    MEM.topicsUid = uid;
    if (uid !== MEM.progressUid) {
      MEM.progress = null;
      MEM.progressUid = uid;
    }
    lsSet(topics, uid);

    if (typeof window !== 'undefined') {
      window._allTopics = topics;
      window._topicsCacheUid = uid;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: topics }));
      window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { count: topics.length, timestamp: Date.now() } }, window.location.origin);
    }
    return topics;
  }

  // 2. Fast Fallback: Direct query on topics table (< 150ms, no 66,000 words loop)
  let query = supabase
    .from('topics')
    .select('id, name, icon, category, is_pro, is_public, description, user_id, created_at, word_count')
    .order('category')
    .order('name');

  if (uid) {
    query = query.or(`user_id.eq.${uid},user_id.is.null`);
  }

  const { data: topicsRaw, error: topicsError } = await query;
  if (topicsError || !topicsRaw) {
    throw new Error(topicsError?.message || 'Failed to fetch topics');
  }

  // Preserve any known word counts from existing cache
  const existingMap = new Map((MEM.topics || []).map(t => [t.id, t.totalWords]));

  // Fetch user progress per topic if logged in
  let progressMap = new Map();
  if (uid) {
    try {
      const { data: userProgs } = await supabase
        .from('word_progress')
        .select('word_id, topic_words!inner(topic_id)')
        .eq('user_id', uid)
        .gt('level', 0)
        .limit(50000);
      if (userProgs) {
        userProgs.forEach((up) => {
          const tid = up.topic_words?.topic_id;
          if (tid) progressMap.set(tid, (progressMap.get(tid) || 0) + 1);
        });
      }
    } catch (_) {}
  }

  const topics = topicsRaw.map((t) => {
    const total = t.word_count ?? existingMap.get(t.id) ?? 0;
    const reviewed = progressMap.get(t.id) || 0;
    const progress = total > 0 ? Math.min(100, Math.round((reviewed / total) * 100)) : 0;
    return {
      ...t,
      icon: t.icon || 'folder',
      category: t.category || 'general',
      is_pro: Boolean(t.is_pro),
      totalWords: total,
      progress,
    };
  });

  topics.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));

  // Cache to memory + localStorage
  MEM.topics = topics;
  MEM.topicsAt = Date.now();
  MEM.topicsUid = uid;
  if (uid !== MEM.progressUid) {
    MEM.progress = null;
    MEM.progressUid = uid;
  }
  lsSet(topics, uid);

  if (typeof window !== 'undefined') {
    window._allTopics = topics;
    window._topicsCacheUid = uid;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: topics }));
    window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { count: topics.length, timestamp: Date.now() } }, window.location.origin);
  }

  return topics;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Synchronously return whatever is cached — never blocks. */
export function getCachedTopics() {
  const uid = getStoredAuthUid();
  if (MEM.topicsUid !== uid) {
    MEM.topics = null;
    MEM.topicsAt = 0;
    MEM.topicsUid = uid;
  }
  if (MEM.topics && MEM.topics.length > 0) return MEM.topics;
  // Try window cache (set by dataLayer.js)
  if (typeof window !== 'undefined' && window._topicsCacheUid === uid && Array.isArray(window._allTopics) && window._allTopics.length > 0) {
    MEM.topics = window._allTopics;
    return MEM.topics;
  }
  // Try localStorage
  const cached = lsGet(uid);
  if (cached?.data?.length > 0) {
    MEM.topics = cached.data;
    MEM.topicsAt = Number(cached.ts) || 0;
    MEM.topicsUid = uid;
    if (typeof window !== 'undefined') {
      window._allTopics = cached.data;
      window._topicsCacheUid = uid;
    }
    return MEM.topics;
  }
  return [];
}

function refreshTopics(uid) {
  if (topicsRequest && topicsRequestUid === uid) return topicsRequest;

  topicsRequestUid = uid;
  topicsRequest = fetchTopicsFromSupabase().finally(() => {
    if (topicsRequestUid === uid) {
      topicsRequest = null;
      topicsRequestUid = null;
    }
  });

  return topicsRequest;
}

/** SWR-style: return cache immediately, revalidate in background. */
export async function getTopics(force = false) {
  const uid = getStoredAuthUid();
  if (MEM.topicsUid !== uid) {
    MEM.topics = null;
    MEM.topicsAt = 0;
    MEM.topicsUid = uid;
  }
  const now = Date.now();
  const memFresh = MEM.topics && MEM.topics.length > 0 && (now - MEM.topicsAt) < TOPICS_TTL_MS;

  if (!force && memFresh) {
    // Still fresh in memory — return immediately, revalidate silently
    queueMicrotask(() => refreshTopics(uid).catch(() => {}));
    return MEM.topics;
  }

  // Try localStorage as instant response while fetching fresh data
  const lsCached = lsGet(uid);
  const lsAge = lsCached?.ts ? Math.max(0, now - Number(lsCached.ts)) : Number.POSITIVE_INFINITY;
  const lsFresh = lsCached?.data?.length > 0 && lsAge < TOPICS_MAX_CACHE_AGE_MS;

  if (!force && lsFresh) {
    // Return stale-while-revalidate from localStorage
    MEM.topics = lsCached.data;
    MEM.topicsUid = uid;
    MEM.topicsAt = Number(lsCached.ts) || now;
    if (typeof window !== 'undefined') {
      window._allTopics = lsCached.data;
      window._topicsCacheUid = uid;
    }
    // Fetch fresh in background
    refreshTopics(uid).catch(() => {});
    return MEM.topics;
  }

  // No cache at all — must wait for fresh data (first ever load)
  return refreshTopics(uid);
}

// ─── Auth helpers (thin wrappers for React components) ───────────────────────

export async function getCurrentUser() {
  if (typeof supabase?.auth?.getSession === 'function') {
    try {
      const { data } = await supabase.auth.getSession();
      if (data && 'session' in data) {
        return data.session?.user ?? null;
      }
    } catch (_) {}
  }
  const { data: { user } } = await supabase.auth.getUser();
  return user ?? null;
}

export async function isUserPro() {
  if (typeof window !== 'undefined' && window._hivocabGlobalFree) {
    return true;
  }
  const user = await getCurrentUser();
  if (!user) return false;

  const now = Date.now();
  if (MEM.isPro !== null && MEM.isProUid === user.id && now - MEM.isProAt < IS_PRO_TTL_MS) {
    return MEM.isPro;
  }
  if (MEM.isProPromise && MEM.isProPromiseUid === user.id) {
    return MEM.isProPromise;
  }

  MEM.isProPromiseUid = user.id;
  MEM.isProPromise = (async () => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('role, tier, subscription_plan, subscription_status, subscription_expires_at')
        .eq('id', user.id)
        .maybeSingle();
      MEM.isPro = data ? isProOrHigher(data) : false;
      MEM.isProUid = user.id;
      MEM.isProAt = Date.now();
      return MEM.isPro;
    } finally {
      if (MEM.isProPromiseUid === user.id) {
        MEM.isProPromise = null;
        MEM.isProPromiseUid = null;
      }
    }
  })();

  return MEM.isProPromise;
}

// ─── Native Supabase Mutations & Domain Queries ──────────────────────────────

export async function createTopic(name, icon = 'folder', category = 'general') {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Vui lòng đăng nhập để tạo chủ đề.');
  
  const { data, error } = await supabase
    .from('topics')
    .insert({
      user_id: user.id,
      name: String(name || '').trim(),
      icon: icon || 'folder',
      category: category || 'general',
      is_public: false,
    })
    .select()
    .single();

  if (error) throw error;
  clearTopicCache(user.id); // Invalidate cache after creating a topic
  return data;
}

export async function deleteTopicCascade(topicId) {
  if (!topicId) return false;
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Vui lòng đăng nhập để xóa chủ đề.');
  }

  // Strictly refuse deleting public/system topics or topics owned by another user
  const { data: topicRow, error: fetchErr } = await supabase
    .from('topics')
    .select('id, user_id, is_public, category')
    .eq('id', topicId)
    .maybeSingle();

  if (fetchErr) {
    throwRpcError(fetchErr, 'Không thể xác minh quyền sở hữu chủ đề.');
  }
  if (
    !topicRow ||
    !topicRow.user_id ||
    String(topicRow.user_id) !== String(user.id) ||
    topicRow.is_public === true
  ) {
    throw new Error('Không thể xóa chủ đề công khai hoặc chủ đề bạn không tạo.');
  }

  const { data, error } = await supabase.rpc('delete_topic_cascade', {
    p_topic_id: topicId,
  });
  if (error) {
    if (!isMissingRpcError(error)) {
      throwRpcError(error, 'Không thể xoá chủ đề');
    }
    // Fallback when delete_topic_cascade RPC is absent in schema cache (PGRST202):
    // delete child records under strict user ownership before removing the topic.
    const { data: topicWords } = await supabase
      .from('topic_words')
      .select('id')
      .eq('topic_id', topicId);
    const wordIds = (topicWords || []).map((w) => w.id).filter(Boolean);
    if (wordIds.length > 0) {
      await supabase.from('word_progress').delete().in('word_id', wordIds);
    }
    const { error: wErr } = await supabase.from('topic_words').delete().eq('topic_id', topicId);
    if (wErr) throwRpcError(wErr, 'Không thể xoá từ vựng trong chủ đề');
    await supabase.from('passages').delete().eq('topic_id', topicId);
    await supabase.from('tests').delete().eq('topic_id', topicId);
    const { error: tErr } = await supabase
      .from('topics')
      .delete()
      .eq('id', topicId)
      .eq('user_id', user.id);
    if (tErr) throwRpcError(tErr, 'Không thể xoá chủ đề');
    clearTopicCache(user.id);
    return true;
  }
  clearTopicCache(user.id);
  return data === true;
}

export async function deleteTopic(topicId) {
  return deleteTopicCascade(topicId);
}

export async function deleteFolderCascade(categoryName) {
  const cat = String(categoryName || '').trim();
  if (!cat) return false;
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Vui lòng đăng nhập để xóa thư mục.');
  }
  if (isProtectedPublicFolder(cat)) {
    throw new Error('Không thể xóa thư mục công khai hoặc mặc định của hệ thống.');
  }

  // Verify no public or other-user topics exist inside this category before removing it
  const { data: topics, error: fetchErr } = await supabase
    .from('topics')
    .select('id, user_id, is_public, category')
    .ilike('category', cat);

  if (fetchErr) throw fetchErr;

  const hasNonOwnedOrPublic = (topics || []).some(
    (t) => !t.user_id || String(t.user_id) !== String(user.id) || t.is_public === true
  );
  if (hasNonOwnedOrPublic) {
    throw new Error('Không thể xóa thư mục đang chứa chủ đề công khai của hệ thống.');
  }

  const topicIds = (topics || []).map((t) => t.id);
  for (const tId of topicIds) {
    await deleteTopicCascade(tId);
  }

  // Clear only user custom folder list entry (never mark public folders as deleted)
  try {
    if (typeof window !== 'undefined') {
      const key = cat.toLowerCase();
      let userFolders = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
      if (Array.isArray(userFolders)) {
        userFolders = userFolders.filter((f) => (f?.name || '').trim().toLowerCase() !== key);
        localStorage.setItem('hivocab_user_folders', JSON.stringify(userFolders));
      }

      window.dispatchEvent(new CustomEvent('hi:topics-updated'));
    }
  } catch (err) {
    console.warn('[deleteFolderCascade] LocalStorage cleanup:', err);
  }

  clearTopicCache(user.id);
  return true;
}

/**
 * Rename a single topic in Supabase and broadcast cache invalidation.
 */
export async function renameTopic(topicId, newName) {
  const trimmed = String(newName || '').trim();
  if (!topicId) throw new Error('Thiếu ID chủ đề cần đổi tên.');
  if (!trimmed) throw new Error('Tên chủ đề không được để trống.');
  const user = await getCurrentUser();
  if (!user) throw new Error('Vui lòng đăng nhập để đổi tên chủ đề.');

  const { data: topicRow, error: fetchErr } = await supabase
    .from('topics')
    .select('id, user_id, is_public')
    .eq('id', topicId)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!topicRow || !topicRow.user_id || String(topicRow.user_id) !== String(user.id) || topicRow.is_public === true) {
    throw new Error('Không thể đổi tên chủ đề công khai hoặc chủ đề bạn không tạo.');
  }

  const { data, error } = await supabase
    .from('topics')
    .update({ name: trimmed })
    .eq('id', topicId)
    .eq('user_id', user.id)
    .select('id, name, category')
    .single();

  if (error) throw error;

  clearTopicCache();
  clearTopicDetailCache(topicId);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: { topicId, name: trimmed } }));
  }
  return data;
}

/**
 * Rename all topics belonging to a folder (category) in Supabase and sync local caches.
 */
export async function renameFolder(oldCategoryName, newCategoryName) {
  const oldTrimmed = String(oldCategoryName || '').trim();
  const newTrimmed = String(newCategoryName || '').trim();
  if (!oldTrimmed) throw new Error('Thiếu tên thư mục hiện tại.');
  if (!newTrimmed) throw new Error('Tên thư mục mới không được để trống.');
  if (oldTrimmed === newTrimmed) {
    return { updatedCount: 0, oldName: oldTrimmed, newName: newTrimmed };
  }

  const { data: allTopics, error: fetchErr } = await supabase
    .from('topics')
    .select('id, category');

  if (fetchErr) throw fetchErr;

  const oldLower = oldTrimmed.toLowerCase();
  const exactMatches = (allTopics || []).filter(
    (t) => String(t.category || '').trim() === oldTrimmed
  );
  const matched =
    exactMatches.length > 0
      ? exactMatches
      : (allTopics || []).filter(
          (t) => String(t.category || '').trim().toLowerCase() === oldLower
        );

  const topicIds = matched.map((t) => t.id);
  if (topicIds.length > 0) {
    const { error: updErr } = await supabase
      .from('topics')
      .update({ category: newTrimmed })
      .in('id', topicIds);
    if (updErr) throw updErr;
  }

  try {
    if (typeof window !== 'undefined') {
      const newLower = newTrimmed.toLowerCase();
      let userFolders = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
      if (Array.isArray(userFolders)) {
        userFolders = userFolders.map((f) => {
          if (f && String(f.name || '').trim().toLowerCase() === oldLower) {
            return { ...f, name: newTrimmed };
          }
          return f;
        });
        localStorage.setItem('hivocab_user_folders', JSON.stringify(userFolders));
      }

      let deletedFolders = JSON.parse(localStorage.getItem('hivocab_deleted_folders') || '[]');
      if (Array.isArray(deletedFolders) && deletedFolders.includes(newLower)) {
        deletedFolders = deletedFolders.filter((k) => k !== newLower);
        localStorage.setItem('hivocab_deleted_folders', JSON.stringify(deletedFolders));
      }

      window.dispatchEvent(new CustomEvent('hi:topics-updated'));
    }
  } catch (err) {
    console.warn('[renameFolder] LocalStorage sync:', err);
  }

  clearTopicCache();
  return { updatedCount: topicIds.length, oldName: oldTrimmed, newName: newTrimmed };
}

async function getCamHierarchyLegacy(topicId) {
  try {
    const { data: testsData, error: testsErr } = await supabase
      .from('tests')
      .select('id, name, test_order, is_pro')
      .eq('topic_id', topicId)
      .order('test_order', { ascending: true });

    if (testsErr || !testsData || testsData.length === 0) return null;

    const { data: passagesData, error: passagesErr } = await supabase
      .from('passages')
      .select('id, test_id, passage_number, title, title_vi, topic_label, content_en, content_vi, is_pro')
      .eq('topic_id', topicId)
      .order('passage_number', { ascending: true });

    if (passagesErr || !passagesData) return null;

    // Fetch exact word counts for all passages in parallel (bypasses 1000-row PostgREST limit)
    const [countResults, topicCountRes, user] = await Promise.all([
      Promise.all(
        passagesData.map(async (p) => {
          const { count } = await supabase
            .from('topic_words')
            .select('*', { count: 'exact', head: true })
            .eq('passage_id', p.id);
          return [p.id, count || 0];
        })
      ),
      supabase
        .from('topic_words')
        .select('*', { count: 'exact', head: true })
        .eq('topic_id', topicId),
      getCurrentUser().catch(() => null),
    ]);

    const wordCountByPassage = new Map(countResults);

    // Fetch user progress if logged in
    let learnedByPassage = new Map();
    let totalLearnedWords = 0;
    if (user) {
      try {
        const { data: progData } = await supabase
          .from('word_progress')
          .select('word_id, level')
          .eq('user_id', user.id)
          .gt('level', 0)
          .limit(2000);

        if (progData && progData.length > 0) {
          const learnedWordIds = progData.map((p) => p.word_id);
          const { data: learnedWordsData } = await supabase
            .from('topic_words')
            .select('id, passage_id')
            .eq('topic_id', topicId)
            .in('id', learnedWordIds);

          if (learnedWordsData) {
            totalLearnedWords = learnedWordsData.length;
            learnedWordsData.forEach((w) => {
              if (w.passage_id) {
                learnedByPassage.set(w.passage_id, (learnedByPassage.get(w.passage_id) || 0) + 1);
              }
            });
          }
        }
      } catch (e) {
        console.warn('[db.getCamHierarchy] progress error:', e);
      }
    }

    const passagesByTest = new Map();
    let grandTotalWords = 0;
    passagesData.forEach((p) => {
      if (!passagesByTest.has(p.test_id)) passagesByTest.set(p.test_id, []);
      const pWords = wordCountByPassage.get(p.id) || 0;
      const pLearned = learnedByPassage.get(p.id) || 0;
      const pProg = pWords > 0 ? Math.round((pLearned / pWords) * 100) : 0;
      grandTotalWords += pWords;
      passagesByTest.get(p.test_id).push({
        id: p.id,
        testId: p.test_id,
        passageNumber: p.passage_number,
        title: p.title || `Passage ${p.passage_number}`,
        titleVi: p.title_vi || null,
        topicLabel: p.topic_label,
        contentEn: p.content_en,
        contentVi: p.content_vi,
        isPro: Boolean(p.is_pro),
        totalWords: pWords,
        learnedWords: pLearned,
        progress: pProg,
      });
    });

    const tests = testsData.map((t) => ({
      id: t.id,
      name: t.name,
      testOrder: t.test_order,
      isPro: Boolean(t.is_pro),
      passages: passagesByTest.get(t.id) || [],
    }));

    const totalWords = topicCountRes?.count || grandTotalWords;
    const progress = totalWords > 0 ? Math.round((totalLearnedWords / totalWords) * 100) : 0;

    return {
      tests,
      unlinkedWords: [],
      totalWords,
      learnedWords: totalLearnedWords,
      progress,
    };
  } catch (err) {
    console.warn('[db.getCamHierarchy] error:', err);
    return null;
  }
}

export async function getCamHierarchy(topicId) {
  const { data, error } = await supabase.rpc('get_cam_hierarchy', {
    p_topic_id: topicId,
  });

  if (!error) return data;
  if (!isMissingRpcError(error)) {
    throwRpcError(error, 'Không thể tải cấu trúc chủ đề');
  }

  // Temporary rollout fallback: remove after the migration has been applied
  // in every environment. The production path is the single aggregate RPC.
  return getCamHierarchyLegacy(topicId);
}

async function getLessonsInTopicLegacy(topicId) {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('topic_words')
      .select('id, lesson_name, lesson_order, word_order, created_at')
      .eq('topic_id', topicId)
      .order('lesson_order', { ascending: true, nullsFirst: false })
      .order('word_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (error || !data || data.length === 0) return [];

    // Fetch all word_progress for this topic's words in one query
    let progressMap = {};
    if (user && data.length > 0) {
      const allWordIds = data.map((w) => w.id);
      const { data: progData } = await supabase
        .from('word_progress')
        .select('word_id, level')
        .eq('user_id', user.id)
        .in('word_id', allWordIds);
      if (progData) {
        progData.forEach((p) => { progressMap[p.word_id] = p.level ?? 0; });
      }
    }

    const calcLessonProgress = (wordIds) => {
      if (!wordIds || wordIds.length === 0) return { progress: 0, learnedWords: 0, masteredCount: 0 };
      const totalLevel = wordIds.reduce((sum, id) => sum + (progressMap[id] || 0), 0);
      const learnedWords = wordIds.filter((id) => (progressMap[id] || 0) > 0).length;
      const masteredCount = wordIds.filter((id) => (progressMap[id] || 0) >= 4).length;
      const progress = Math.round((totalLevel / (wordIds.length * 5)) * 100);
      return { progress, learnedWords, masteredCount };
    };

    const LESSON_SIZE = 50;
    const namedLessons = data.filter((w) => w.lesson_name && w.lesson_order !== null);
    const unassignedWords = data.filter((w) => !w.lesson_name || w.lesson_order === null);

    if (namedLessons.length > 0) {
      const groups = new Map();
      for (const w of namedLessons) {
        const order = Number(w.lesson_order);
        if (!groups.has(order)) groups.set(order, { name: w.lesson_name, words: [] });
        groups.get(order).words.push(w);
      }
      const result = Array.from(groups.entries())
        .sort(([a], [b]) => a - b)
        .map(([order, g]) => {
          const wordIds = g.words.map((w) => w.id);
          const { progress, learnedWords, masteredCount } = calcLessonProgress(wordIds);
          return {
            id: `lesson-${topicId}-${order}`,
            topicId,
            index: order,
            name: g.name,
            totalWords: g.words.length,
            progress,
            learnedWords,
            masteredCount,
            wordIds,
          };
        });

      if (unassignedWords.length > 0) {
        const nextOrder = result.length > 0 ? Math.max(...result.map((r) => r.index)) + 1 : 0;
        const wordIds = unassignedWords.map((w) => w.id);
        const { progress, learnedWords, masteredCount } = calcLessonProgress(wordIds);
        result.push({
          id: `lesson-${topicId}-${nextOrder}`,
          topicId,
          index: nextOrder,
          name: 'Từ vựng tự thêm / Bổ sung',
          totalWords: unassignedWords.length,
          progress,
          learnedWords,
          masteredCount,
          wordIds,
        });
      }

      return result;
    }

    const lessons = [];
    for (let i = 0; i < data.length; i += LESSON_SIZE) {
      const chunk = data.slice(i, i + LESSON_SIZE);
      const idx = Math.floor(i / LESSON_SIZE);
      const wordIds = chunk.map((w) => w.id);
      const { progress, learnedWords, masteredCount } = calcLessonProgress(wordIds);
      lessons.push({
        id: `lesson-${topicId}-${idx}`,
        topicId,
        index: idx,
        name: `Lesson ${idx + 1}`,
        totalWords: chunk.length,
        progress,
        learnedWords,
        masteredCount,
        wordIds,
      });
    }
    return lessons;
  } catch (err) {
    console.warn('[db.getLessonsInTopic]', err);
    return [];
  }
}

export async function getLessonsInTopic(topicId) {
  if (!topicId) return [];
  const { data, error } = await supabase.rpc('get_lessons_in_topic', {
    p_topic_id: topicId,
  });

  if (!error) {
    return Array.isArray(data) ? data : [];
  }
  if (!isMissingRpcError(error)) {
    console.warn('[db.getLessonsInTopic] RPC fallback:', error.message || error);
  }
  return getLessonsInTopicLegacy(topicId);
}

export async function getTopicDetailBundle(topicId, { force = false } = {}) {
  if (!topicId) return null;
  const uid = getStoredAuthUid() || 'guest';
  const cacheKey = `${topicId}:${uid}`;
  const now = Date.now();

  if (!force) {
    const cached = MEM.topicDetailBundles.get(cacheKey);
    if (cached && now - cached.ts < TOPIC_DETAIL_TTL_MS) {
      return cached.data;
    }
    if (MEM.topicDetailRequests.has(cacheKey)) {
      return MEM.topicDetailRequests.get(cacheKey);
    }
  }

  const syncGlobals = (bundle) => {
    if (typeof window === 'undefined' || !bundle) return;
    window._isUserPro = Boolean(bundle.isProUser || window._hivocabGlobalFree);
    if (bundle.isCambridge && bundle.camHierarchy) {
      window._camHierarchy = { topicId, ...bundle.camHierarchy };
    } else {
      window._lessonsCache = window._lessonsCache || {};
      window._lessonsCache[topicId] = Array.isArray(bundle.lessons) ? bundle.lessons : [];
    }
  };

  const promise = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_topic_detail_bundle', {
        p_topic_id: topicId,
      });

      let bundle = null;
      if (!error && data) {
        const isProEffective = Boolean(data.isProUser || (typeof window !== 'undefined' && window._hivocabGlobalFree));
        bundle = {
          topic: data.topic || null,
          isProUser: isProEffective,
          isCambridge: Boolean(data.isCambridge && data.camHierarchy?.tests?.length > 0),
          camHierarchy: data.camHierarchy ? { topicId, ...data.camHierarchy } : null,
          lessons: Array.isArray(data.lessons) ? data.lessons : [],
        };
      } else if (error && isMissingRpcError(error)) {
        const [proStatus, hier] = await Promise.all([
          isUserPro().catch(() => false),
          getCamHierarchy(topicId).catch(() => null),
        ]);
        const isCam = Boolean(hier && hier.tests && hier.tests.length > 0);
        const nonCamLessons = isCam ? [] : await getLessonsInTopic(topicId);
        bundle = {
          topic: getCachedTopics()?.find((t) => t.id === topicId) || null,
          isProUser: proStatus,
          isCambridge: isCam,
          camHierarchy: isCam ? { topicId, ...hier } : null,
          lessons: nonCamLessons,
        };
      } else if (error) {
        throwRpcError(error, 'Không thể tải nội dung chủ đề');
      }

      if (bundle) {
        MEM.topicDetailBundles.set(cacheKey, { data: bundle, ts: Date.now() });
        syncGlobals(bundle);
      }
      return bundle;
    } finally {
      if (MEM.topicDetailRequests.get(cacheKey) === promise) {
        MEM.topicDetailRequests.delete(cacheKey);
      }
    }
  })();

  MEM.topicDetailRequests.set(cacheKey, promise);
  return promise;
}

export function prefetchTopicDetail(topicId) {
  if (!topicId) return;
  getTopicDetailBundle(topicId).catch(() => {});
}

/**
 * Reorganizes a user-owned topic's words between:
 * - splitIntoLessons = false: merges all words into 1 single lesson (lesson_order = 0)
 * - splitIntoLessons = true & wordsPerLesson = 50: resets lesson_order/lesson_name to NULL (default 50 words/lesson)
 * - splitIntoLessons = true & custom wordsPerLesson: groups ordered words into chunks of `wordsPerLesson`
 * Preserves 100% of word_progress (FSRS-6) because words.id rows are never recreated.
 */
export async function reorganizeTopicLessons(
  topicId,
  { splitIntoLessons = true, wordsPerLesson = 50, mergedLessonName = '' } = {}
) {
  if (!topicId) throw new Error('Thiếu mã chủ đề.');
  const user = await getCurrentUser();
  if (!user) throw new Error('Vui lòng đăng nhập để thay đổi bố cục bài học.');

  const { data: topicRow, error: topicErr } = await supabase
    .from('topics')
    .select('id, name, user_id')
    .eq('id', topicId)
    .maybeSingle();

  if (topicErr) throw topicErr;
  if (!topicRow || String(topicRow.user_id || '') !== String(user.id)) {
    throw new Error('Chỉ có thể thay đổi cách chia lesson cho chủ đề cá nhân do bạn tạo.');
  }

  const safePerLesson = Math.max(5, Math.min(500, Math.floor(Number(wordsPerLesson) || 50)));

  if (!splitIntoLessons) {
    const rawMergedName = String(mergedLessonName || topicRow.name || 'Toàn bộ chủ đề').trim() || 'Toàn bộ chủ đề';
    const safeMergedName = /^Lesson\s+\d+$/i.test(rawMergedName) ? `${rawMergedName} (Gộp)` : rawMergedName;
    const { error: updateErr } = await supabase
      .from('topic_words')
      .update({
        lesson_order: 0,
        lesson_name: safeMergedName,
        word_order: null,
      })
      .eq('topic_id', topicId);
    if (updateErr) throw updateErr;
  } else if (safePerLesson === 50) {
    const { error: updateErr } = await supabase
      .from('topic_words')
      .update({ lesson_order: null, lesson_name: null })
      .eq('topic_id', topicId);
    if (updateErr) throw updateErr;
  } else {
    const { data: allWords, error: fetchErr } = await supabase
      .from('topic_words')
      .select('id')
      .eq('topic_id', topicId)
      .order('lesson_order', { ascending: true, nullsFirst: false })
      .order('word_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .limit(5000);

    if (fetchErr) throw fetchErr;
    const wordList = Array.isArray(allWords) ? allWords : [];

    for (let i = 0; i < wordList.length; i += safePerLesson) {
      const chunkIds = wordList.slice(i, i + safePerLesson).map((w) => w.id);
      const lessonIdx = Math.floor(i / safePerLesson);
      const { error: chunkErr } = await supabase
        .from('topic_words')
        .update({
          lesson_order: lessonIdx,
          lesson_name: `Lesson ${lessonIdx + 1}`,
          word_order: null,
        })
        .eq('topic_id', topicId)
        .in('id', chunkIds);
      if (chunkErr) throw chunkErr;
    }
  }

  clearTopicDetailCache(topicId);
  clearLessonWordsCache(topicId);

  return {
    ok: true,
    topicId,
    splitIntoLessons: Boolean(splitIntoLessons),
    wordsPerLesson: safePerLesson,
  };
}

function mapWordRowsWithProgress(rows) {
  const now = Date.now();
  return (rows || []).map((row) => {
    const level = Number(row.level ?? 0);
    const hasProgress = Boolean(row.last_reviewed_at || row.next_review_at || level > 0 || (row.review_count || 0) > 0);
    const wordItem = {
      ...row,
      englishMeaning: row.english_meaning || '',
      exampleSentence: row.example_sentence || '',
      imageUrl: row.image_url || '',
      level,
      nextReviewAt: row.next_review_at ?? null,
      lastReviewedAt: row.last_reviewed_at ?? null,
      reviewCount: Number(row.review_count ?? 0),
      stability: row.stability ?? null,
      difficulty: row.difficulty ?? null,
      fsrsState: row.fsrs_state ?? 0,
      lapses: Number(row.lapses ?? 0),
      isDue: !row.next_review_at || new Date(row.next_review_at).getTime() <= now,
    };
    wordItem.retrievability = hasProgress ? getWordRetrievability(wordItem) : 0;
    return wordItem;
  });
}

async function getWordsInLessonLegacy(topicId, safeIndex) {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('words')
      .select('id, word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, lesson_order, word_order, created_at')
      .eq('topic_id', topicId)
      .eq('lesson_order', safeIndex)
      .order('word_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    let wordsList = (!error && data && data.length > 0) ? data : [];

    if (wordsList.length === 0) {
      const { data: namedCheck } = await supabase
        .from('topic_words')
        .select('id')
        .eq('topic_id', topicId)
        .not('lesson_name', 'is', null)
        .not('lesson_order', 'is', null)
        .limit(1);

      if (namedCheck && namedCheck.length > 0) {
        const { data: unassignedData } = await supabase
          .from('words')
          .select('id, word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at')
          .eq('topic_id', topicId)
          .or('lesson_name.is.null,lesson_order.is.null')
          .order('created_at', { ascending: true });
        wordsList = unassignedData || [];
      } else {
        const LESSON_SIZE = 50;
        const { data: fbData } = await supabase
          .from('words')
          .select('id, word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at')
          .eq('topic_id', topicId)
          .order('created_at', { ascending: true })
          .range(safeIndex * LESSON_SIZE, (safeIndex + 1) * LESSON_SIZE - 1);
        wordsList = fbData || [];
      }
    }

    let progressMap = {};
    if (user && wordsList.length > 0) {
      const wordIds = wordsList.map((w) => w.id);
      const { data: progData } = await supabase
        .from('word_progress')
        .select('word_id, level, next_review_at, last_reviewed_at, review_count, stability, difficulty, fsrs_state, lapses')
        .eq('user_id', user.id)
        .in('word_id', wordIds);
      if (progData) {
        progData.forEach((p) => { progressMap[p.word_id] = p; });
      }
    }

    return mapWordRowsWithProgress(
      wordsList.map((w) => ({
        ...w,
        ...(progressMap[w.id] || {}),
      }))
    );
  } catch (err) {
    console.warn('[db.getWordsInLesson]', err);
    return [];
  }
}

export async function getWordsInLesson(topicId, lessonIndex) {
  if (!topicId) return [];
  const safeIndex = typeof lessonIndex === 'number' ? lessonIndex : 0;
  const uid = getStoredAuthUid() || 'guest';
  const cacheKey = `lesson:${topicId}:${safeIndex}:${uid}`;
  const cached = MEM.lessonWords.get(cacheKey);
  if (cached && Date.now() - cached.ts < LESSON_WORDS_TTL_MS) {
    return cached.data;
  }
  if (MEM.lessonWordsRequests.has(cacheKey)) {
    return MEM.lessonWordsRequests.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_words_in_lesson', {
        p_topic_id: topicId,
        p_lesson_index: safeIndex,
      });

      const list = !error
        ? mapWordRowsWithProgress(data || [])
        : isMissingRpcError(error)
        ? await getWordsInLessonLegacy(topicId, safeIndex)
        : (console.warn('[db.getWordsInLesson] RPC error:', error), []);

      MEM.lessonWords.set(cacheKey, { data: list, ts: Date.now() });
      return list;
    } finally {
      if (MEM.lessonWordsRequests.get(cacheKey) === promise) {
        MEM.lessonWordsRequests.delete(cacheKey);
      }
    }
  })();

  MEM.lessonWordsRequests.set(cacheKey, promise);
  return promise;
}

async function getWordsInPassageLegacy(passageId) {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('words')
      .select('id, word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, passage_id, word_order, created_at')
      .eq('passage_id', passageId)
      .order('word_order', { ascending: true, nullsFirst: false });
    if (error) throw error;
    const wordsList = data || [];

    let progressMap = {};
    if (user && wordsList.length > 0) {
      const wordIds = wordsList.map((w) => w.id);
      const { data: progData } = await supabase
        .from('word_progress')
        .select('word_id, level, next_review_at, last_reviewed_at, review_count, stability, difficulty, fsrs_state, lapses')
        .eq('user_id', user.id)
        .in('word_id', wordIds);
      if (progData) {
        progData.forEach((p) => { progressMap[p.word_id] = p; });
      }
    }

    return mapWordRowsWithProgress(
      wordsList.map((w) => ({
        ...w,
        ...(progressMap[w.id] || {}),
      }))
    );
  } catch (err) {
    console.warn('[db.getWordsInPassage]', err);
    return [];
  }
}

export async function getWordsInPassage(passageId) {
  if (!passageId) return [];
  const uid = getStoredAuthUid() || 'guest';
  const cacheKey = `passage:${passageId}:${uid}`;
  const cached = MEM.lessonWords.get(cacheKey);
  if (cached && Date.now() - cached.ts < LESSON_WORDS_TTL_MS) {
    return cached.data;
  }
  if (MEM.lessonWordsRequests.has(cacheKey)) {
    return MEM.lessonWordsRequests.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_words_in_passage', {
        p_passage_id: passageId,
      });

      const list = !error
        ? mapWordRowsWithProgress(data || [])
        : isMissingRpcError(error)
        ? await getWordsInPassageLegacy(passageId)
        : (console.warn('[db.getWordsInPassage] RPC error:', error), []);

      MEM.lessonWords.set(cacheKey, { data: list, ts: Date.now() });
      return list;
    } finally {
      if (MEM.lessonWordsRequests.get(cacheKey) === promise) {
        MEM.lessonWordsRequests.delete(cacheKey);
      }
    }
  })();

  MEM.lessonWordsRequests.set(cacheKey, promise);
  return promise;
}

export async function getPassage(passageId) {
  try {
    const { data, error } = await supabase
      .from('passages')
      .select('id, test_id, topic_id, passage_number, title, title_vi, topic_label, content_en, content_vi')
      .eq('id', passageId)
      .single();
    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('[db.getPassage]', err);
    return null;
  }
}

export const FREE_WORD_LIMIT = 1000;

export async function getUserSavedWordsCount() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) return 0;

  try {
    const { data: ownTopics } = await supabase
      .from('topics')
      .select('id')
      .eq('user_id', user.id);

    const topicIds = (ownTopics || []).map((t) => t.id).filter(Boolean);
    if (!topicIds.length) return 0;

    const { count, error } = await supabase
      .from('topic_words')
      .select('id', { count: 'exact', head: true })
      .in('topic_id', topicIds);

    if (!error && typeof count === 'number') {
      return count;
    }
  } catch (_) {}
  return 0;
}

export async function checkFreeWordQuota(incomingCount = 1) {
  const paid = await isUserPro();
  if (paid) {
    return { allowed: true, used: 0, limit: null };
  }
  const used = await getUserSavedWordsCount();
  const allowed = used + Math.max(1, Number(incomingCount) || 1) <= FREE_WORD_LIMIT;
  return {
    allowed,
    used,
    limit: FREE_WORD_LIMIT,
    remaining: Math.max(0, FREE_WORD_LIMIT - used),
  };
}

export async function addWord(topicIdOrObj, options = {}) {
  let topicId = topicIdOrObj;
  let opts = options || {};
  if (typeof topicIdOrObj === 'object' && topicIdOrObj !== null) {
    topicId = topicIdOrObj.topic_id || topicIdOrObj.topicId;
    opts = topicIdOrObj;
  }

  // Client-side pre-check for Free 1,000 personal word limit (mirrors DB trigger)
  const quota = await checkFreeWordQuota(1);
  if (!quota.allowed) {
    const limitErr = new Error(
      `Tài khoản Miễn phí giới hạn tối đa ${FREE_WORD_LIMIT.toLocaleString('vi-VN')} từ vựng cá nhân (bạn đã lưu ${quota.used.toLocaleString('vi-VN')}/${FREE_WORD_LIMIT.toLocaleString('vi-VN')} từ). Nâng cấp HiVocab Pro để lưu từ không giới hạn!`
    );
    limitErr.code = 'FREE_WORD_LIMIT_REACHED';
    limitErr.quota = quota;
    throw limitErr;
  }

  const enMeaning = String(opts.englishMeaning || opts.english_meaning || '').trim();
  const passageId = opts.passageId || opts.passage_id || null;

  const { data: rpcRows, error } = await supabase.rpc('upsert_topic_word', {
    p_topic_id: topicId,
    p_word: String(opts.word || '').trim(),
    p_meaning: String(opts.meaning || '').trim(),
    p_pos: String(opts.pos || '').trim() || null,
    p_phonetic: String(opts.phonetic || '').trim() || null,
    p_english_meaning: enMeaning || null,
    p_example_sentence: String(opts.exampleSentence || opts.example_sentence || '').trim() || null,
    p_passage_id: passageId,
  });
  const data = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  if (error) {
    if (String(error.message || '').includes('FREE_WORD_LIMIT_REACHED')) {
      const limitErr = new Error(
        `Tài khoản Miễn phí giới hạn tối đa ${FREE_WORD_LIMIT.toLocaleString('vi-VN')} từ vựng cá nhân. Nâng cấp HiVocab Pro để lưu từ không giới hạn!`
      );
      limitErr.code = 'FREE_WORD_LIMIT_REACHED';
      throw limitErr;
    }
    throw error;
  }

  // Xóa cache bài học và danh sách từ của topic để giao diện tải lại từ mới ngay lập tức
  if (typeof window !== 'undefined') {
    if (window._lessonsCache) {
      delete window._lessonsCache[topicId];
    }
    window._currentLessonWords = [];
    window._currentLessonWordsKey = null;
    window._allTopics = null;
    window._topicsCacheUid = null;
  }
  clearTopicCache();
  MEM.topicsAt = 0;

  if (data?.id) {
    import('./xpService.js')
      .then(({ awardActivityXp }) =>
        awardActivityXp({
          source: 'vocab_save',
          amount: 3,
          sourceRef: data.id,
          meta: { word: data.word },
          silentToast: true,
        })
      )
      .catch(() => {});
  }

  return data;
}

export async function deleteWord(wordId) {
  const { error } = await supabase
    .from('topic_words')
    .delete()
    .eq('id', wordId);
  if (error) throw error;
  clearTopicDetailCache();
  clearLessonWordsCache();
  return true;
}

export async function updatePassageTitle(passageId, title) {
  const { error } = await supabase
    .from('passages')
    .update({ title })
    .eq('id', passageId);
  if (error) throw error;
  return true;
}

export async function clonePublicTopic(topicId) {
  const { data, error } = await supabase.rpc('clone_public_topic', {
    target_topic_id: topicId,
  });
  if (error) {
    throwRpcError(error, 'Không thể sao chép bộ từ');
  }
  if (!data) throw new Error('Supabase không trả về chủ đề mới.');
  clearTopicCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hi:topics-updated'));
  }
  return data;
}

export async function checkProAccess({ topicId, passageId, showModal = true } = {}) {
  const isPro = await isUserPro();
  if (isPro) return true;

  if (topicId) {
    const cachedTopic = getCachedTopics()?.find((t) => t.id === topicId);
    let topicIsPro = cachedTopic ? Boolean(cachedTopic.is_pro) : null;
    if (topicIsPro === null) {
      const { data } = await supabase
        .from('topics')
        .select('is_pro')
        .eq('id', topicId)
        .maybeSingle();
      topicIsPro = Boolean(data?.is_pro);
    }
    if (topicIsPro) {
      if (showModal && typeof window !== 'undefined' && window.__modalContext?.openModal) {
        window.__modalContext.openModal('pricingModal');
      }
      return false;
    }
  }

  if (passageId) {
    let passageIsPro = null;
    if (typeof window !== 'undefined' && window._camHierarchy?.tests) {
      for (const test of window._camHierarchy.tests) {
        const hit = (test.passages || []).find((p) => p.id === passageId);
        if (hit) {
          passageIsPro = Boolean(hit.isPro || hit.is_pro || test.isPro || test.is_pro);
          break;
        }
      }
    }
    if (passageIsPro === null) {
      const { data } = await supabase
        .from('passages')
        .select('is_pro')
        .eq('id', passageId)
        .maybeSingle();
      passageIsPro = Boolean(data?.is_pro);
    }
    if (passageIsPro) {
      if (showModal && typeof window !== 'undefined' && window.__modalContext?.openModal) {
        window.__modalContext.openModal('pricingModal');
      }
      return false;
    }
  }

  return true;
}

// ─── Vocabulary Notebook & FSRS-6 Spaced Repetition Engine ───────────────────

export function getFSRSDesiredRetention() {
  if (typeof window === 'undefined') return FSRS_DEFAULT_RETENTION;
  try {
    if (typeof localStorage === 'undefined') return FSRS_DEFAULT_RETENTION;
    const raw = localStorage.getItem('hi_fsrs_desired_retention');
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0.7 && parsed <= 0.97) {
        return parsed;
      }
    }
  } catch (_) {}
  return FSRS_DEFAULT_RETENTION;
}

export function setFSRSDesiredRetention(retention) {
  const safeRetention = clamp(Number(retention) || FSRS_DEFAULT_RETENTION, 0.7, 0.97);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('hi_fsrs_desired_retention', String(safeRetention));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('hivocab:fsrs-retention-changed', {
          detail: { desiredRetention: safeRetention },
        })
      );
    }
  } catch (_) {}
  return safeRetention;
}

export async function syncFSRSDesiredRetentionFromProfile() {
  const user = await getCurrentUser();
  if (!user?.id) return getFSRSDesiredRetention();
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('fsrs_desired_retention')
      .eq('id', user.id)
      .maybeSingle();
    if (!error && data?.fsrs_desired_retention) {
      const val = Number(data.fsrs_desired_retention);
      if (Number.isFinite(val) && val >= 0.7 && val <= 0.97) {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('hi_fsrs_desired_retention', String(val));
        }
        return val;
      }
    }
  } catch (_) {}
  return getFSRSDesiredRetention();
}

export async function applyFSRSDesiredRetention(retention) {
  const safeRetention = setFSRSDesiredRetention(retention);
  const user = await getCurrentUser();
  let updatedCount = 0;
  let dueNowCount = 0;

  if (!user) {
    try {
      const nowMs = Date.now();
      const guestProgress = JSON.parse(localStorage.getItem('hi_guest_word_progress') || '{}');
      Object.keys(guestProgress).forEach((wId) => {
        const entry = guestProgress[wId];
        if (!entry) return;
        const recalc = recalculateFSRSCardForRetention(entry, safeRetention, { now: nowMs });
        if (!recalc.nextReviewAt) return;
        guestProgress[wId] = {
          ...entry,
          level: recalc.newLevel,
          stability: recalc.stability,
          scheduled_days: recalc.scheduledDays,
          next_review_at: recalc.nextReviewAt.toISOString(),
        };
        updatedCount += 1;
        if (recalc.nextReviewAt.getTime() <= nowMs) {
          dueNowCount += 1;
        }
      });
      localStorage.setItem('hi_guest_word_progress', JSON.stringify(guestProgress));
    } catch (_) {}
  } else {
    const { data, error } = await supabase.rpc('recalculate_fsrs_schedule', {
      p_desired_retention: safeRetention,
    });
    if (error) {
      throwRpcError(error, 'Không thể đồng bộ lịch ôn tập mới');
    }
    updatedCount = Number(data?.updatedCount) || 0;
    dueNowCount = Number(data?.dueNowCount) || 0;
  }

  clearTopicDetailCache();
  clearLessonWordsCache();
  invalidateTopicsProgressCache();
  MEM.dashboardStatsAt = 0;
  MEM.dashboardNextReviewAt = undefined;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('hivocab:fsrs-retention-changed', {
        detail: { desiredRetention: safeRetention, updatedCount, dueNowCount },
      })
    );
    window.dispatchEvent(
      new CustomEvent('hivocab:word-reviewed', {
        detail: { recalculated: true, desiredRetention: safeRetention, updatedCount, dueNowCount },
      })
    );
  }

  return {
    desiredRetention: safeRetention,
    updatedCount,
    dueNowCount,
  };
}

export function getIntervalMs(level) {
  const HOUR = 60 * 60 * 1000;
  const DAY  = 24 * HOUR;

  switch (level) {
    case 0: return 5 * HOUR;
    case 1: return DAY;
    case 2: return 3.5 * DAY;
    case 3: return 8 * DAY;
    case 4: return 18 * DAY;
    case 5: return 35 * DAY;
    default: return DAY;
  }
}

export function calculateNextReview(currentLevelOrCard, rating, options = {}) {
  const desiredRetention = options.desiredRetention ?? getFSRSDesiredRetention();
  return scheduleFSRSReview(currentLevelOrCard, rating, {
    ...options,
    desiredRetention,
  });
}

export function getIntervalLabel(level) {
  switch (level) {
    case 1: return '1 giờ';
    case 2: return '8 giờ';
    case 3: return '24 giờ';
    case 4: return '5–7 ngày';
    case 5: return '15–30 ngày';
    default: return 'N/A';
  }
}

function getLocalDateString(d = new Date()) {
  const y  = d.getFullYear();
  const m  = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export async function logStudySession(wordsReviewedCount = 1) {
  const user = await getCurrentUser();
  const today = getLocalDateString();

  // 1. Always record in local storage for instant UI reflection & guest resilience
  try {
    const localSessions = JSON.parse(localStorage.getItem('hi_study_sessions') || '{}');
    localSessions[today] = (localSessions[today] || 0) + (wordsReviewedCount || 1);
    localStorage.setItem('hi_study_sessions', JSON.stringify(localSessions));
  } catch (err) {
    console.warn('[db.logStudySession local cache error]:', err);
  }

  // 2. If guest, dispatch event and return gracefully without throwing
  if (!user) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('hivocab:study-session-logged', {
          detail: { date: today, guest: true, count: wordsReviewedCount },
        })
      );
    }
    return { success: true, guest: true, date: today };
  }

  // 3. Authenticated user: sync with Supabase RPC
  try {
    const { error } = await supabase.rpc('increment_session', {
      p_user_id: user.id,
      p_date: today,
    });
    if (error) {
      console.warn('[db.logStudySession RPC warning]:', error.message || error);
    }
  } catch (err) {
    console.warn('[db.logStudySession network/RPC error]:', err);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('hivocab:study-session-logged', {
        detail: { date: today, guest: false, userId: user.id },
      })
    );
  }

  return { success: true, guest: false, date: today };
}

export async function reviewWord(wordId, rating) {
  const user = await getCurrentUser();
  const desiredRetention = getFSRSDesiredRetention();

  // ── Guest fallback: Save FSRS-6 progress in localStorage without throwing ──
  if (!user) {
    const today = getLocalDateString();
    let guestProgress = {};
    try {
      guestProgress = JSON.parse(localStorage.getItem('hi_guest_word_progress') || '{}');
    } catch (_) {}

    const existing = guestProgress[wordId] || { level: 0, review_count: 0 };
    const fsrsResult = scheduleFSRSReview(existing, rating, { desiredRetention });
    const newLevel = fsrsResult.newLevel;
    const nextReviewAt = fsrsResult.nextReviewAt;

    guestProgress[wordId] = {
      wordId,
      level: newLevel,
      stability: fsrsResult.stability,
      difficulty: fsrsResult.difficulty,
      fsrs_state: fsrsResult.state,
      lapses: fsrsResult.lapses,
      elapsed_days: fsrsResult.elapsedDays,
      scheduled_days: fsrsResult.scheduledDays,
      last_reviewed_at: new Date().toISOString(),
      next_review_at: nextReviewAt.toISOString(),
      review_count: fsrsResult.reps,
    };

    try {
      localStorage.setItem('hi_guest_word_progress', JSON.stringify(guestProgress));

      // Increment words_reviewed for today in hi_study_sessions
      const localSessions = JSON.parse(localStorage.getItem('hi_study_sessions') || '{}');
      localSessions[today] = (localSessions[today] || 0) + 1;
      localStorage.setItem('hi_study_sessions', JSON.stringify(localSessions));
    } catch (_) {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('hivocab:word-reviewed', {
          detail: {
            wordId,
            newLevel,
            stability: fsrsResult.stability,
            difficulty: fsrsResult.difficulty,
            retrievability: fsrsResult.retrievability,
            guest: true,
          },
        })
      );
    }

    return {
      newLevel,
      nextReviewAt,
      stability: fsrsResult.stability,
      difficulty: fsrsResult.difficulty,
      retrievability: fsrsResult.retrievability,
      state: fsrsResult.state,
      lapses: fsrsResult.lapses,
      intervalLabel: fsrsResult.intervalLabel,
      guest: true,
    };
  }

  // ── Authenticated user: Proceed with Supabase FSRS-6 RPC ──
  const { data, error } = await supabase.rpc('review_word', {
    p_word_id: wordId,
    p_rating: String(rating),
    p_session_date: getLocalDateString(),
    p_desired_retention: desiredRetention,
  });
  if (error) throwRpcError(error, 'Không thể lưu kết quả ôn tập');
  const newLevel = Number(data?.newLevel);
  const nextReviewAt = new Date(data?.nextReviewAt);
  if (!Number.isFinite(newLevel) || Number.isNaN(nextReviewAt.getTime())) {
    throw new Error('Supabase trả về kết quả ôn tập không hợp lệ.');
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('hivocab:word-reviewed', {
        detail: {
          wordId,
          newLevel,
          stability: Number(data?.stability) || null,
          difficulty: Number(data?.difficulty) || null,
          retrievability: Number(data?.retrievability) || null,
        },
      })
    );
  }

  clearTopicDetailCache();
  clearLessonWordsCache();
  invalidateTopicsProgressCache();
  MEM.dashboardStatsAt = 0;

  return {
    newLevel,
    nextReviewAt,
    stability: Number(data?.stability) || null,
    difficulty: Number(data?.difficulty) || null,
    retrievability: Number(data?.retrievability) || null,
    state: Number(data?.state) || 2,
    lapses: Number(data?.lapses) || 0,
    intervalLabel: data?.intervalLabel || getIntervalLabel(newLevel),
  };
}

export async function reviewWordToLevel(wordId, targetLevel) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Chưa đăng nhập');

  const { data, error } = await supabase.rpc('review_word_to_level', {
    p_word_id: wordId,
    p_target_level: targetLevel,
    p_session_date: getLocalDateString(),
  });
  if (error) throwRpcError(error, 'Không thể cập nhật cấp độ từ');
  const newLevel = Number(data?.newLevel);
  const nextReviewAt = new Date(data?.nextReviewAt);
  if (!Number.isFinite(newLevel) || Number.isNaN(nextReviewAt.getTime())) {
    throw new Error('Supabase trả về kết quả cấp độ không hợp lệ.');
  }

  clearTopicDetailCache();
  clearLessonWordsCache();
  invalidateTopicsProgressCache();
  MEM.dashboardStatsAt = 0;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hivocab:word-reviewed', { detail: { wordId, newLevel } }));
  }

  return {
    newLevel,
    nextReviewAt,
    intervalLabel: data?.intervalLabel || getIntervalLabel(newLevel),
  };
}

function flattenTopicWordRow(tw) {
  if (!tw?.id) return null;
  const l = tw.lexicon || {};
  return {
    id: tw.id,
    topic_id: tw.topic_id,
    word: l.word,
    pos: l.pos,
    phonetic: l.phonetic,
    meaning: tw.custom_meaning || l.meaning,
    english_meaning: l.english_meaning,
    example_sentence: tw.custom_example || l.example_sentence,
    image_url: tw.custom_image_url || l.image_url,
    topics: tw.topics || null,
  };
}

const TW_LEX_SEL =
  'id,topic_id,custom_meaning,custom_example,custom_image_url,lexicon!inner(word,pos,phonetic,meaning,english_meaning,example_sentence,image_url)';

async function getVocabularyPageLegacy(page = 1, pageSize = 20, search = '', levelFilter = null, topicIdFilter = null) {
  const user = await getCurrentUser();
  if (!user) return { words: [], total: 0, page: 1, pageSize };

  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
  const safeSearch = String(search || '').trim();
  const safeLevel = (levelFilter !== undefined && levelFilter !== null && levelFilter !== '') ? Number(levelFilter) : null;
  const safeTopicId = topicIdFilter ? String(topicIdFilter).trim() : null;

  const start = (safePage - 1) * safePageSize;

  let query = supabase
    .from('word_progress')
    .select(
      `level,next_review_at,last_reviewed_at,review_count,stability,difficulty,fsrs_state,lapses,user_id,topic_words!inner(${TW_LEX_SEL},topics(id,name))`,
      { count: 'exact' }
    )
    .eq('user_id', user.id);

  if (safeTopicId) {
    query = query.eq('topic_words.topic_id', safeTopicId);
  }

  if (safeLevel !== null && !isNaN(safeLevel)) {
    if (safeLevel === -1) {
      query = query.lte('next_review_at', new Date().toISOString());
    } else {
      query = query.eq('level', safeLevel);
    }
  }

  if (safeSearch) {
    const escaped = safeSearch.replace(/[,%_()]/g, ' ').trim();
    query = query.or(`word.ilike.%${escaped}%,meaning.ilike.%${escaped}%,english_meaning.ilike.%${escaped}%`, { foreignTable: 'topic_words.lexicon' });
  }

  query = query
    .order('last_reviewed_at', { ascending: false, nullsFirst: false })
    .range(start, start + safePageSize - 1);

  const { data, error, count } = await query;
  if (error) {
    console.error('[db.getVocabularyPage error]:', error);
    throw error;
  }

  const words = (data || []).map((row) => {
    const w = flattenTopicWordRow(row.topic_words) || {};
    const wordObj = {
      id: w.id,
      wordId: w.id,
      topicId: w.topic_id,
      word: w.word,
      pos: w.pos || '',
      phonetic: w.phonetic,
      meaning: w.meaning || '',
      englishMeaning: w.english_meaning || '',
      english_meaning: w.english_meaning || '',
      exampleSentence: w.example_sentence || '',
      imageUrl: w.image_url || null,
      topicName: w.topics?.name || '',
      level: Number(row.level) || 0,
      nextReviewAt: row.next_review_at,
      lastReviewedAt: row.last_reviewed_at,
      reviewCount: row.review_count || 0,
      stability: row.stability ?? null,
      difficulty: row.difficulty ?? null,
      fsrsState: row.fsrs_state ?? 0,
      lapses: row.lapses ?? 0,
      isDue: !row.next_review_at || new Date(row.next_review_at) <= new Date(),
    };
    wordObj.retrievability = getWordRetrievability(wordObj);
    return wordObj;
  });

  return {
    words,
    total: count || 0,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function getVocabularyPage(page = 1, pageSize = 20, search = '', levelFilter = null, topicIdFilter = null) {
  const user = await getCurrentUser();
  if (!user) return { words: [], total: 0, page: 1, pageSize };

  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
  const safeLevel = (levelFilter !== undefined && levelFilter !== null && levelFilter !== '')
    ? Number(levelFilter)
    : null;

  const rpcParams = {
    p_page: safePage,
    p_page_size: safePageSize,
    p_search: String(search || '').trim(),
    p_level_filter: Number.isNaN(safeLevel) ? null : safeLevel,
    p_topic_id: topicIdFilter ? String(topicIdFilter).trim() : null,
  };
  const { data, error } = await supabase.rpc('get_vocabulary_page_v3', rpcParams);

  if (!error) {
    const rows = Array.isArray(data) ? data : [];
    return {
      words: rows.map((row) => {
        const migrated = migrateSM2ToFSRSState(Number(row.level) || 0, Number(row.review_count) || 0);
        const wordObj = {
          id: row.id,
          wordId: row.id,
          topicId: row.topic_id,
          word: row.word,
          pos: row.pos || '',
          phonetic: row.phonetic,
          meaning: row.meaning,
          englishMeaning: row.english_meaning || '',
          english_meaning: row.english_meaning || '',
          exampleSentence: row.example_sentence || '',
          imageUrl: null,
          topicName: row.topic_name || '',
          level: Number(row.level) || 0,
          nextReviewAt: row.next_review_at,
          lastReviewedAt: row.last_reviewed_at,
          reviewCount: Number(row.review_count) || 0,
          stability: row.stability ?? migrated.stability,
          difficulty: row.difficulty ?? migrated.difficulty,
          fsrsState: row.fsrs_state ?? migrated.state,
          lapses: Number(row.lapses) || 0,
          isDue: !row.next_review_at || new Date(row.next_review_at) <= new Date(),
        };
        wordObj.retrievability = wordObj.level > 0 ? getWordRetrievability(wordObj) : 0;
        return wordObj;
      }),
      total: Number(rows[0]?.total_count) || 0,
      page: safePage,
      pageSize: safePageSize,
    };
  }

  if (!isMissingRpcError(error)) {
    throwRpcError(error, 'Không thể tải sổ từ');
  }

  // Temporary rollout fallback until the migration exists in every environment.
  return getVocabularyPageLegacy(page, pageSize, search, levelFilter, topicIdFilter);
}

async function getLearnedVocabStatsLegacy() {
  const user = await getCurrentUser();
  if (!user) {
    return { total: 0, due: 0, learning: 0, mastered: 0, memoryLevels: { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 } };
  }

  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('word_progress')
    .select('level, next_review_at')
    .eq('user_id', user.id);

  if (error || !data) {
    return { total: 0, due: 0, learning: 0, mastered: 0, memoryLevels: { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 } };
  }

  let due = 0;
  let learning = 0;
  let mastered = 0;
  const memoryLevels = { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 };

  data.forEach((item) => {
    const lv = Number(item.level) || 0;
    if (lv >= 0 && lv <= 5) {
      memoryLevels[`lv${lv}`] = (memoryLevels[`lv${lv}`] || 0) + 1;
    } else {
      memoryLevels.lv0++;
    }
    if (item.next_review_at && item.next_review_at <= now) {
      due++;
    }
    if (lv >= 4) {
      mastered++;
    } else {
      learning++;
    }
  });

  return {
    total: data.length,
    due,
    learning,
    mastered,
    memoryLevels,
  };
}

export async function getLearnedVocabStats() {
  const user = await getCurrentUser();
  const empty = {
    total: 0,
    due: 0,
    learning: 0,
    mastered: 0,
    memoryLevels: { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 },
  };
  if (!user) return empty;

  const { data, error } = await supabase.rpc('get_learned_vocab_stats');
  if (!error) {
    return {
      ...empty,
      ...data,
      total: Number(data?.total) || 0,
      due: Number(data?.due) || 0,
      learning: Number(data?.learning) || 0,
      mastered: Number(data?.mastered) || 0,
      memoryLevels: { ...empty.memoryLevels, ...(data?.memoryLevels || {}) },
    };
  }

  if (!isMissingRpcError(error)) {
    throwRpcError(error, 'Không thể tải thống kê sổ từ');
  }

  return getLearnedVocabStatsLegacy();
}

export async function getUserWordCount() {
  const user = await getCurrentUser();
  if (!user) return 0;

  const { data: topics, error: topicsError } = await supabase
    .from('topics')
    .select('id')
    .eq('user_id', user.id);

  if (topicsError || !topics?.length) return 0;

  const { count, error } = await supabase
    .from('topic_words')
    .select('id', { count: 'exact', head: true })
    .in('topic_id', topics.map((topic) => topic.id));

  return error || count === null ? 0 : count;
}

export async function getAccountProgressStats() {
  const user = await getCurrentUser();
  if (!user) return { streak: 0, wordCount: 0, masteredCount: 0 };

  const [dashboardStats, wordCount] = await Promise.all([
    getDashboardStats(),
    getUserWordCount(),
  ]);
  const memoryLevels = dashboardStats?.memoryLevels || {};

  return {
    streak: Number(dashboardStats?.streak) || 0,
    wordCount: Number(wordCount) || 0,
    masteredCount: (Number(memoryLevels.lv4) || 0) + (Number(memoryLevels.lv5) || 0),
  };
}

const DASHBOARD_CACHE_PREFIX = 'hi_dashboard_stats_v1_';

export function getCachedDashboardStats(userId) {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(`${DASHBOARD_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.memoryLevels) return null;
    return parsed;
  } catch {
    return null;
  }
}

function setCachedDashboardStats(userId, payload) {
  if (typeof window === 'undefined' || !userId || !payload) return;
  try {
    localStorage.setItem(`${DASHBOARD_CACHE_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function invalidateDashboardStatsCache() {
  MEM.dashboardStatsAt = 0;
  MEM.dashboardNextReviewAt = undefined;
}

export async function getWordsDueForReview(limit = 50) {
  const user = await getCurrentUser();
  if (!user) return [];

  let dueWords = null;

  // Prefer server-clock RPC so due list matches get_dashboard_stats() 1:1 with zero client clock skew
  try {
    const { data: rpcRows, error: rpcErr } = await supabase.rpc('get_words_due_for_review', {
      p_limit: limit,
    });
    if (!rpcErr && Array.isArray(rpcRows)) {
      dueWords = rpcRows;
    } else if (rpcErr && !isMissingRpcError(rpcErr)) {
      console.warn('[db.getWordsDueForReview] RPC error:', rpcErr);
    }
  } catch (e) {
    console.warn('[db.getWordsDueForReview] RPC exception:', e);
  }

  if (!dueWords) {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('word_progress')
      .select(
        `level,next_review_at,last_reviewed_at,review_count,stability,difficulty,fsrs_state,lapses,topic_words!inner(${TW_LEX_SEL},topics(id,name,icon))`
      )
      .eq('user_id', user.id)
      .or(`next_review_at.is.null,next_review_at.lte.${now}`)
      .order('next_review_at', { ascending: true })
      .limit(limit);

    if (error) {
      console.warn('[db.getWordsDueForReview] query error:', error);
      return [];
    }
    dueWords = (data || []).map((row) => ({
      ...row,
      words: flattenTopicWordRow(row.topic_words),
    }));
  }

  return (dueWords || [])
    .filter(p => p && p.words)
    .map(p => {
      const wordObj = {
        wordId:          p.words.id,
        id:              p.words.id,
        topicId:         p.words.topic_id,
        word:            p.words.word,
        pos:             p.words.pos || '',
        phonetic:        p.words.phonetic || '',
        meaning:         p.words.meaning || '',
        englishMeaning:  p.words.english_meaning || '',
        english_meaning: p.words.english_meaning || '',
        exampleSentence: p.words.example_sentence || '',
        imageUrl:        p.words.image_url || null,
        level:           p.level,
        nextReviewAt:    p.next_review_at,
        lastReviewedAt:  p.last_reviewed_at || null,
        reviewCount:     p.review_count || 0,
        stability:       p.stability ?? null,
        difficulty:      p.difficulty ?? null,
        fsrsState:       p.fsrs_state ?? 2,
        lapses:          p.lapses ?? 0,
        topic:           p.words.topics,
      };
      wordObj.retrievability = getWordRetrievability(wordObj);
      return wordObj;
    });
}

function calculateStreakFromSessions(sessions) {
  if (!sessions || !sessions.length) return 0;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const todayStr = getLocalDateString(today);
  const yesterdayStr = getLocalDateString(yesterday);

  const firstStr = typeof sessions[0].session_date === 'string'
    ? sessions[0].session_date.split('T')[0]
    : getLocalDateString(new Date(sessions[0].session_date));

  if (firstStr < yesterdayStr) return 0;

  let streak = 1;
  const prev = new Date(firstStr + 'T00:00:00');
  prev.setDate(prev.getDate() - 1);

  for (let i = 1; i < sessions.length; i++) {
    const sd = typeof sessions[i].session_date === 'string'
      ? sessions[i].session_date.split('T')[0]
      : getLocalDateString(new Date(sessions[i].session_date));
    if (sd === getLocalDateString(prev)) {
      streak++;
      prev.setDate(prev.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export async function getDashboardStats() {
  const user = await getCurrentUser();
  if (!user) {
    let guestStreak = 0;
    try {
      const localSessions = JSON.parse(localStorage.getItem('hi_study_sessions') || '{}');
      const sessionList = Object.keys(localSessions)
        .sort((a, b) => b.localeCompare(a))
        .map((dateStr) => ({ session_date: dateStr }));
      guestStreak = calculateStreakFromSessions(sessionList);
    } catch (_) {}

    const memoryLevels = { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 };
    let wordsDueCount = 0;
    let earliestFutureMs = Infinity;
    try {
      const guestProgress = JSON.parse(localStorage.getItem('hi_guest_word_progress') || '{}');
      const now = new Date();
      Object.values(guestProgress).forEach((p) => {
        const lv = Number(p?.level) || 0;
        if (lv >= 0 && lv <= 5) {
          memoryLevels[`lv${lv}`] = (memoryLevels[`lv${lv}`] || 0) + 1;
        }
        if (p?.next_review_at) {
          const t = new Date(p.next_review_at).getTime();
          if (Number.isFinite(t)) {
            if (t <= now.getTime()) {
              wordsDueCount++;
            } else if (t < earliestFutureMs) {
              earliestFutureMs = t;
            }
          }
        }
      });
    } catch (_) {}

    return {
      wordsDueCount,
      streak: guestStreak,
      memoryLevels,
      nextReviewAt: Number.isFinite(earliestFutureMs) ? new Date(earliestFutureMs).toISOString() : null,
      serverNow: new Date().toISOString(),
    };
  }

  try {
    const { data, error } = await supabase.rpc('get_dashboard_stats');
    if (!error && data) {
      const mem = data.memoryLevels || {};
      const sessionDates = Array.isArray(data.sessionDates) ? data.sessionDates : [];
      const streak = calculateStreakFromSessions(sessionDates.map((d) => ({ session_date: d })));
      MEM.dashboardNextReviewAt = data.nextReviewAt ? new Date(data.nextReviewAt) : null;
      MEM.dashboardStatsUid = user.id;
      MEM.dashboardStatsAt = Date.now();
      const resolved = {
        wordsDueCount: Number(data.wordsDueCount) || 0,
        streak,
        nextReviewAt: data.nextReviewAt || null,
        serverNow: data.serverNow || null,
        memoryLevels: {
          lv0: Number(mem.lv0) || 0,
          lv1: Number(mem.lv1) || 0,
          lv2: Number(mem.lv2) || 0,
          lv3: Number(mem.lv3) || 0,
          lv4: Number(mem.lv4) || 0,
          lv5: Number(mem.lv5) || 0,
        },
      };
      setCachedDashboardStats(user.id, resolved);
      return resolved;
    }
    if (error && !isMissingRpcError(error)) {
      console.warn('[db.getDashboardStats RPC error]:', error);
    }
  } catch (e) {
    console.warn('[db.getDashboardStats RPC exception]:', e);
  }

  const now = new Date().toISOString();

  let wordsDueCount = 0;
  let hadProgressError = false;
  try {
    const { count, error } = await supabase
      .from('word_progress')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .lte('next_review_at', now);
    if (error) hadProgressError = true;
    else if (count !== null) wordsDueCount = count;
  } catch (e) {
    hadProgressError = true;
    console.warn('[db.getDashboardStats wordsDueCount error]:', e);
  }

  const memoryLevels = { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 };
  try {
    const { data: progressData, error: progressErr } = await supabase
      .from('word_progress')
      .select('level')
      .eq('user_id', user.id);

    if (progressErr) {
      hadProgressError = true;
    } else if (progressData) {
      progressData.forEach(p => {
        const parsedLevel = Number(p.level);
        const lv = Number.isFinite(parsedLevel) ? parsedLevel : 0;
        if (lv >= 0 && lv <= 5) {
          memoryLevels[`lv${lv}`] = (memoryLevels[`lv${lv}`] || 0) + 1;
        } else {
          memoryLevels.lv0 = (memoryLevels.lv0 || 0) + 1;
        }
      });
    }
  } catch (e) {
    hadProgressError = true;
    console.warn('[db.getDashboardStats memoryLevels error]:', e);
  }

  if (hadProgressError) {
    throw new Error('Không thể tải dữ liệu trí nhớ từ máy chủ.');
  }

  let streak = 0;
  try {
    const { data: sessions } = await supabase
      .from('study_sessions')
      .select('session_date')
      .eq('user_id', user.id)
      .order('session_date', { ascending: false })
      .limit(365);

    if (sessions && sessions.length > 0) {
      streak = calculateStreakFromSessions(sessions);
    }
  } catch (e) {
    console.warn('[db.getDashboardStats streak error]:', e);
  }

  const fallbackResolved = {
    wordsDueCount,
    streak,
    memoryLevels,
  };
  setCachedDashboardStats(user.id, fallbackResolved);
  return fallbackResolved;
}

export async function getNextReviewTime() {
  const user = await getCurrentUser();
  if (!user) {
    try {
      const guestProgress = JSON.parse(localStorage.getItem('hi_guest_word_progress') || '{}');
      const nowMs = Date.now();
      let earliest = Infinity;
      Object.values(guestProgress).forEach((p) => {
        if (!p?.next_review_at) return;
        const t = new Date(p.next_review_at).getTime();
        if (Number.isFinite(t) && t > nowMs && t < earliest) {
          earliest = t;
        }
      });
      return Number.isFinite(earliest) ? new Date(earliest) : null;
    } catch (_) {
      return null;
    }
  }
  if (
    MEM.dashboardStatsUid === user.id &&
    Date.now() - MEM.dashboardStatsAt < 15000 &&
    MEM.dashboardNextReviewAt !== undefined &&
    (MEM.dashboardNextReviewAt === null || MEM.dashboardNextReviewAt.getTime() > Date.now())
  ) {
    return MEM.dashboardNextReviewAt;
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('word_progress')
    .select('next_review_at')
    .eq('user_id', user.id)
    .gt('next_review_at', now)
    .order('next_review_at', { ascending: true })
    .limit(1);

  if (error || !data || data.length === 0) return null;
  return new Date(data[0].next_review_at);
}

export async function getMonthlyStudySessions(year, month) {
  const user = await getCurrentUser();
  const result = {};

  try {
    const localData = JSON.parse(localStorage.getItem('hi_study_sessions') || '{}');
    Object.assign(result, localData);
  } catch (_) {}

  if (!user) return result;

  const startMonthStr = String(month).padStart(2, '0');
  const startDateStr = `${year}-${startMonthStr}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDateStr = `${year}-${startMonthStr}-${String(lastDay).padStart(2, '0')}`;

  try {
    const { data, error } = await supabase
      .from('study_sessions')
      .select('session_date, words_reviewed')
      .eq('user_id', user.id)
      .gte('session_date', startDateStr)
      .lte('session_date', endDateStr);

    if (!error && data) {
      data.forEach((row) => {
        const dateKey = typeof row.session_date === 'string'
          ? row.session_date.split('T')[0]
          : row.session_date;
        result[dateKey] = Number(row.words_reviewed || 0);
      });
    }
  } catch (err) {
    console.warn('[db.getMonthlyStudySessions error]:', err);
  }

  return result;
}

export async function getIELTSGoal() {
  const user = await getCurrentUser();
  let goal = null;

  try {
    const raw = localStorage.getItem('hi_ielts_goal');
    if (raw) goal = JSON.parse(raw);
  } catch (_) {}

  if (user) {
    // IELTS goal fields are not part of the current `profiles` schema.
    // Keep the data in Supabase Auth metadata instead of querying missing
    // columns and generating a 400 on every profile/dashboard load.
    const remoteGoal = user.user_metadata?.hivocab_ielts_goal;
    if (remoteGoal && typeof remoteGoal === 'object') {
      goal = { ...goal, ...remoteGoal };
    }
  }
  return goal;
}

export async function saveIELTSGoal(goalData) {
  const user = await getCurrentUser();
  try {
    localStorage.setItem('hi_ielts_goal', JSON.stringify(goalData));
  } catch (_) {}

  if (user) {
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          ...(user.user_metadata || {}),
          hivocab_ielts_goal: goalData,
        },
      });
      if (error) console.warn('[db.saveIELTSGoal] Auth metadata update:', error.message);
    } catch (_) {}
  }
  return true;
}

export const db = {
  getCurrentUser,
  isUserPro,
  getCachedTopics,
  clearTopicCache,
  clearTopicDetailCache,
  clearLessonWordsCache,
  clearProCache,
  getTopics,
  createTopic,
  deleteTopic,
  deleteTopicCascade,
  deleteFolderCascade,
  getCamHierarchy,
  getLessonsInTopic,
  getTopicDetailBundle,
  prefetchTopicDetail,
  getWordsInLesson,
  getWordsInPassage,
  getPassage,
  addWord,
  deleteWord,
  updatePassageTitle,
  clonePublicTopic,
  checkProAccess,
  // Vocabulary & FSRS-6
  getVocabularyPage,
  getLearnedVocabStats,
  getUserWordCount,
  getAccountProgressStats,
  getWordsDueForReview,
  getDashboardStats,
  invalidateDashboardStatsCache,
  getNextReviewTime,
  getMonthlyStudySessions,
  getIELTSGoal,
  saveIELTSGoal,
  getFSRSDesiredRetention,
  setFSRSDesiredRetention,
  syncFSRSDesiredRetentionFromProfile,
  applyFSRSDesiredRetention,
  getIntervalMs,
  calculateNextReview,
  getIntervalLabel,
  reviewWord,
  reviewWordToLevel,
  logStudySession,
  // Direct FSRS-6 DSR exports
  FSRS6_DEFAULT_WEIGHTS,
  FSRS_DEFAULT_RETENTION,
  FSRS_RATING,
  FSRS_STATE,
  normalizeFSRSRating,
  calculateRetrievability,
  calculateNextIntervalDays,
  stabilityToMemoryLevel,
  migrateSM2ToFSRSState,
  formatFSRSIntervalLabel,
  normalizeFSRSCard,
  scheduleFSRSReview,
  previewFSRSIntervals,
  getWordRetrievability,
};

// Expose HiDB globally for any remaining non-React call
if (typeof window !== 'undefined') {
  window.HiDB = db;
  window.checkProAccess = checkProAccess;
}

export default db;
