// src/utils/lessonProgress.js
// Helpers for tracking lesson completion progress and resuming unfinished lessons
// without forcing learners to restart already-completed words from scratch.

const RESUME_STORAGE_KEY = 'hivocab_lesson_resume_v1';
const RESUME_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Returns true if a word already has recorded FSRS/study progress.
 */
export function isWordLearned(word) {
  if (!word) return false;
  const level = Number(word.level || 0);
  const reviewCount = Number(word.reviewCount ?? word.review_count ?? 0);
  const lastReviewed = word.lastReviewedAt || word.last_reviewed_at || null;
  return level > 0 || reviewCount > 0 || Boolean(lastReviewed);
}

/**
 * Builds a deterministic resume key for a lesson/passage + study mode.
 */
export function buildLessonSessionKey({
  topicId = null,
  passageId = null,
  lessonIndex = null,
  modeIndex = null,
} = {}) {
  const modeTag = modeIndex !== null && modeIndex !== undefined ? `m${modeIndex}` : 'mix';
  if (passageId) {
    return `passage:${String(passageId)}:${modeTag}`;
  }
  if (topicId !== null && topicId !== undefined && topicId !== '') {
    const idx = typeof lessonIndex === 'number' && !Number.isNaN(lessonIndex) ? lessonIndex : 0;
    return `lesson:${String(topicId)}:${idx}:${modeTag}`;
  }
  return null;
}

function readResumeStore() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(RESUME_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (
        entry &&
        Array.isArray(entry.completedIds) &&
        typeof entry.updatedAt === 'number' &&
        now - entry.updatedAt <= RESUME_TTL_MS
      ) {
        cleaned[key] = entry;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeResumeStore(store) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore storage quota errors */
  }
}

export function getLessonCompletedIds(lessonKey) {
  if (!lessonKey) return new Set();
  const store = readResumeStore();
  const entry = store[lessonKey];
  if (!entry || !Array.isArray(entry.completedIds)) return new Set();
  return new Set(entry.completedIds.map((id) => String(id)));
}

export function markLessonWordCompleted(lessonKey, wordId) {
  if (!lessonKey || wordId === null || wordId === undefined || wordId === '') return;
  const store = readResumeStore();
  const existing = store[lessonKey]?.completedIds || [];
  const strId = String(wordId);
  if (!existing.includes(strId)) {
    store[lessonKey] = {
      completedIds: [...existing, strId],
      updatedAt: Date.now(),
    };
    writeResumeStore(store);
  }
}

export function clearLessonResumeCheckpoint(lessonKey) {
  if (!lessonKey) return;
  const store = readResumeStore();
  if (store[lessonKey]) {
    delete store[lessonKey];
    writeResumeStore(store);
  }
}

/**
 * Selects only the remaining unfinished words in a lesson when the learner
 * previously stopped midway (e.g., completed 25/50 words and exited).
 *
 * Priority:
 * 1. If forceAll=true -> study all words in the lesson.
 * 2. If the lesson has both learned and unlearned words (DB word_progress) ->
 *    resume ONLY the unlearned words (excluding any just-completed local checkpoint IDs).
 * 3. If all words are already learned (or all level 0) AND there is a mid-session
 *    local resume checkpoint for this lesson+mode -> resume ONLY the remaining words.
 * 4. Otherwise -> study all words in the lesson.
 */
export function selectLessonWordsToStudy(allWords = [], { lessonKey = null, forceAll = false } = {}) {
  const list = Array.isArray(allWords) ? allWords : [];
  if (list.length === 0) {
    return {
      wordsToStudy: [],
      remainingCount: 0,
      totalCount: 0,
      skippedCount: 0,
      isResume: false,
    };
  }

  if (forceAll) {
    return {
      wordsToStudy: list,
      remainingCount: list.length,
      totalCount: list.length,
      skippedCount: 0,
      isResume: false,
    };
  }

  const completedIds = lessonKey ? getLessonCompletedIds(lessonKey) : new Set();
  const unlearnedWords = list.filter((w) => !isWordLearned(w));

  // Case 1: Partially learned lesson (e.g., 25 learned in DB, 25 unlearned)
  if (unlearnedWords.length > 0 && unlearnedWords.length < list.length) {
    const remainingUnlearned =
      completedIds.size > 0
        ? unlearnedWords.filter((w) => !completedIds.has(String(w.id || w.wordId || '')))
        : unlearnedWords;
    const wordsToStudy = remainingUnlearned.length > 0 ? remainingUnlearned : unlearnedWords;
    return {
      wordsToStudy,
      remainingCount: wordsToStudy.length,
      totalCount: list.length,
      skippedCount: list.length - wordsToStudy.length,
      isResume: wordsToStudy.length < list.length,
    };
  }

  // Case 2: Mid-session local checkpoint (covers full re-practice exit midway or offline/guest)
  if (completedIds.size > 0) {
    const remaining = list.filter((w) => !completedIds.has(String(w.id || w.wordId || '')));
    if (remaining.length > 0 && remaining.length < list.length) {
      return {
        wordsToStudy: remaining,
        remainingCount: remaining.length,
        totalCount: list.length,
        skippedCount: list.length - remaining.length,
        isResume: true,
      };
    }
  }

  // Case 3: Fresh lesson or already 100% finished -> study all words
  return {
    wordsToStudy: list,
    remainingCount: list.length,
    totalCount: list.length,
    skippedCount: 0,
    isResume: false,
  };
}

export const BULK_LESSON_CHUNK_SIZE = 50;

/**
 * Builds Supabase `words` insert rows honoring the splitIntoLessons toggle:
 * - splitIntoLessons = true: splits imported words into lessons of 50 words each
 * - splitIntoLessons = false: keeps all imported words together inside 1 single lesson
 */
export function buildBulkWordsPayload(
  validWords = [],
  {
    topicId,
    lessonName = '',
    splitIntoLessons = true,
    existingRows = [],
    fallbackLessonName = '',
  } = {}
) {
  const list = Array.isArray(validWords) ? validWords : [];
  if (list.length === 0) return [];

  const existing = Array.isArray(existingRows) ? existingRows : [];
  const existingNamed = existing.filter(
    (r) => r && r.lesson_name && r.lesson_order !== null && r.lesson_order !== undefined
  );
  const maxOrder = existingNamed.length > 0
    ? Math.max(...existingNamed.map((r) => Number(r.lesson_order) || 0))
    : -1;
  const trimmedName = String(lessonName || '').trim();

  if (splitIntoLessons) {
    if (existing.length > 0 && existingNamed.length === 0 && !trimmedName) {
      return list.map((item, idx) => ({
        topic_id: topicId,
        word: item.word.trim(),
        phonetic: item.phonetic?.trim() || null,
        pos: item.pos?.trim() || null,
        meaning: item.meaning.trim(),
        english_meaning: item.english_meaning?.trim() || null,
        example_sentence: item.example_sentence?.trim() || null,
        lesson_name: null,
        lesson_order: null,
        word_order: existing.length + idx + 1,
      }));
    }

    const baseOrder = maxOrder + 1;
    const totalChunks = Math.ceil(list.length / BULK_LESSON_CHUNK_SIZE);
    return list.map((item, idx) => {
      const chunkIdx = Math.floor(idx / BULK_LESSON_CHUNK_SIZE);
      const targetOrder = baseOrder + chunkIdx;
      const targetName = trimmedName
        ? totalChunks > 1
          ? `${trimmedName} (${chunkIdx + 1})`
          : trimmedName
        : `Lesson ${targetOrder + 1}`;

      return {
        topic_id: topicId,
        word: item.word.trim(),
        phonetic: item.phonetic?.trim() || null,
        pos: item.pos?.trim() || null,
        meaning: item.meaning.trim(),
        english_meaning: item.english_meaning?.trim() || null,
        example_sentence: item.example_sentence?.trim() || null,
        lesson_name: targetName,
        lesson_order: targetOrder,
        word_order: (idx % BULK_LESSON_CHUNK_SIZE) + 1,
      };
    });
  }

  let targetOrder = maxOrder + 1;
  let startWordOrder = 1;
  let targetName = trimmedName || String(fallbackLessonName || '').trim() || `Lesson ${targetOrder + 1}`;

  if (trimmedName && existingNamed.length > 0) {
    const matched = existingNamed.filter(
      (r) => String(r.lesson_name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (matched.length > 0) {
      targetOrder = Number(matched[0].lesson_order) || 0;
      targetName = matched[0].lesson_name;
      const maxWordOrder = Math.max(...matched.map((r) => Number(r.word_order) || 0), matched.length);
      startWordOrder = maxWordOrder + 1;
    }
  }

  return list.map((item, idx) => ({
    topic_id: topicId,
    word: item.word.trim(),
    phonetic: item.phonetic?.trim() || null,
    pos: item.pos?.trim() || null,
    meaning: item.meaning.trim(),
    english_meaning: item.english_meaning?.trim() || null,
    example_sentence: item.example_sentence?.trim() || null,
    lesson_name: targetName,
    lesson_order: targetOrder,
    word_order: startWordOrder + idx,
  }));
}
