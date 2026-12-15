// src/utils/exercisePracticeTests.js
// Splits long THPT specialization question sets into focused 25-question Practice Tests
// while preserving shared reading passages & arrangement groups together.

export const PRACTICE_TEST_SIZE = 25;

/**
 * Groups consecutive questions sharing the same non-empty passage, then packs
 * groups cleanly into Practice Tests of up to `chunkSize` questions (default 25).
 */
export function buildExercisePracticeTests(rawQuestions = [], chunkSize = PRACTICE_TEST_SIZE) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) return [];

  // 1. Cluster consecutive questions that share the same non-empty passage
  const clusters = [];
  let activePassageKey = null;
  let activeCluster = null;

  rawQuestions.forEach((q, idx) => {
    const passage = String(q?.passage || q?.context_passage || '').trim();
    const isSharedPassage = passage.length > 0;

    if (isSharedPassage && activeCluster && activePassageKey === passage) {
      activeCluster.items.push({ q, originalIndex: idx });
    } else if (isSharedPassage) {
      activePassageKey = passage;
      activeCluster = { sharedPassage: true, items: [{ q, originalIndex: idx }] };
      clusters.push(activeCluster);
    } else {
      activePassageKey = null;
      activeCluster = null;
      clusters.push({ sharedPassage: false, items: [{ q, originalIndex: idx }] });
    }
  });

  // 2. Pack clusters into tests <= chunkSize
  const buckets = [];
  let current = [];

  for (const cluster of clusters) {
    const clusterLen = cluster.items.length;
    if (
      current.length > 0 &&
      current.length + clusterLen > chunkSize
    ) {
      buckets.push(current);
      current = [];
    }

    // If a single standalone cluster somehow exceeded chunkSize (should not happen for standalone), slice by chunkSize
    if (!cluster.sharedPassage && clusterLen > chunkSize) {
      for (let i = 0; i < clusterLen; i += chunkSize) {
        buckets.push(cluster.items.slice(i, i + chunkSize));
      }
    } else {
      current.push(...cluster.items);
      if (current.length >= chunkSize) {
        buckets.push(current);
        current = [];
      }
    }
  }
  if (current.length > 0) {
    buckets.push(current);
  }

  return buckets.map((bucket, idx) => {
    const testIndex = idx + 1;
    const startQ = bucket[0].originalIndex + 1;
    const endQ = bucket[bucket.length - 1].originalIndex + 1;
    return {
      index: testIndex,
      id: `pt_${testIndex}`,
      title: `Practice Test ${testIndex}`,
      rangeLabel: `Câu ${startQ}–${endQ}`,
      startQ,
      endQ,
      count: bucket.length,
      startOffset: bucket[0].originalIndex,
      endOffset: bucket[bucket.length - 1].originalIndex + 1,
      questions: bucket.map((item) => item.q),
    };
  });
}

export function getPracticeTestExamId(exerciseId, practiceTestIndex) {
  if (!exerciseId || !practiceTestIndex) return String(exerciseId || '');
  return `${exerciseId}::pt_${practiceTestIndex}`;
}

export function readPracticeTestProgress(examId) {
  if (typeof window === 'undefined' || !examId) return null;
  try {
    const raw = window.localStorage.getItem(`thpt_progress_${examId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
