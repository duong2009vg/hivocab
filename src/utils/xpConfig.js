// src/utils/xpConfig.js
// Unified EXP configuration, 7-tier Rank system, and pure calculation helpers
// Covers ALL learning activities in HiVocab (excluding Battle Arena / games).

export const RANK_TIERS = Object.freeze([
  {
    id: 'seedling',
    name: 'Mầm Non',
    minXp: 0,
    maxXp: 299,
    color: '#557A46',
    bgClass: 'bg-[#EEF5EC] text-[#3F5F34] border-[#9BB88F]',
    barColor: '#6E9B6A',
    emoji: '🌱',
  },
  {
    id: 'bronze',
    name: 'Đồng',
    minXp: 300,
    maxXp: 999,
    color: '#B87333',
    bgClass: 'bg-[#FDF1E6] text-[#8F531D] border-[#D9A77A]',
    barColor: '#C87E3D',
    emoji: '🥉',
  },
  {
    id: 'silver',
    name: 'Bạc',
    minXp: 1000,
    maxXp: 2499,
    color: '#64748B',
    bgClass: 'bg-[#F1F5F9] text-[#475569] border-[#94A3B8]',
    barColor: '#7A8B99',
    emoji: '🥈',
  },
  {
    id: 'gold',
    name: 'Vàng',
    minXp: 2500,
    maxXp: 5999,
    color: '#D97706',
    bgClass: 'bg-[#FEF6E0] text-[#9A5B06] border-[#E5A13C]',
    barColor: '#E5A13C',
    emoji: '🥇',
  },
  {
    id: 'platinum',
    name: 'Bạch Kim',
    minXp: 6000,
    maxXp: 11999,
    color: '#2A7BA0',
    bgClass: 'bg-[#EAF4FB] text-[#1D5E7C] border-[#7AB5D4]',
    barColor: '#2A7BA0',
    emoji: '💠',
  },
  {
    id: 'diamond',
    name: 'Kim Cương',
    minXp: 12000,
    maxXp: 24999,
    color: '#7C5CBF',
    bgClass: 'bg-[#F3EEFF] text-[#5B3E9E] border-[#B49AE6]',
    barColor: '#7C5CBF',
    emoji: '💎',
  },
  {
    id: 'grandmaster',
    name: 'Huyền Thoại',
    minXp: 25000,
    maxXp: Infinity,
    color: '#DE5D53',
    bgClass: 'bg-[#FDECE9] text-[#A8382E] border-[#E89189]',
    barColor: '#DE5D53',
    emoji: '👑',
  },
]);

export const XP_SOURCES = Object.freeze({
  VOCAB_SESSION: 'vocab_session',
  BILINGUAL_READING: 'bilingual_reading',
  BILINGUAL_GAPFILL: 'bilingual_gapfill',
  STUDIO_SHADOWING: 'studio_shadowing',
  STUDIO_DICTATION: 'studio_dictation',
  STUDIO_IPA: 'studio_ipa',
  THPT_EXAM: 'thpt_exam',
  THPT_EXERCISE: 'thpt_exercise',
  VOCAB_SAVE: 'vocab_save',
  DAILY_QUEST: 'daily_quest',
});

export const XP_SOURCE_LABELS = Object.freeze({
  vocab_session: 'Học & Ôn từ vựng',
  bilingual_reading: 'Đọc song ngữ',
  bilingual_gapfill: 'Điền từ ngữ cảnh',
  studio_shadowing: 'Shadowing Video',
  studio_dictation: 'Dictation Hội thoại',
  studio_ipa: 'Luyện phát âm IPA',
  thpt_exam: 'Đề thi thử THPT',
  thpt_exercise: 'Chuyên đề 9+ THPT',
  vocab_save: 'Lưu từ mới',
  daily_quest: 'Nhiệm vụ hôm nay',
});

export const XP_DAILY_CAPS = Object.freeze({
  vocab_session: 800,
  bilingual_reading: 300,
  bilingual_gapfill: 250,
  studio_shadowing: 500,
  studio_dictation: 500,
  studio_ipa: 120,
  thpt_exam: 500,
  thpt_exercise: 400,
  vocab_save: 60,
  daily_quest: 80,
});

export function getRankTierById(tierId) {
  return RANK_TIERS.find((t) => t.id === tierId) || RANK_TIERS[0];
}

export function getRankTierInfo(totalXp = 0) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let currentIndex = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (xp >= RANK_TIERS[i].minXp) {
      currentIndex = i;
      break;
    }
  }
  const current = RANK_TIERS[currentIndex];
  const next = RANK_TIERS[currentIndex + 1] || null;

  if (!next) {
    return {
      current,
      next: null,
      totalXp: xp,
      progressPct: 100,
      xpToNextTier: 0,
      xpInTier: xp - current.minXp,
      tierSpan: 0,
    };
  }

  const tierSpan = Math.max(1, next.minXp - current.minXp);
  const xpInTier = Math.max(0, xp - current.minXp);
  const progressPct = Math.min(100, Math.round((xpInTier / tierSpan) * 100));
  const xpToNextTier = Math.max(0, next.minXp - xp);

  return {
    current,
    next,
    totalXp: xp,
    progressPct,
    xpToNextTier,
    xpInTier,
    tierSpan,
  };
}

/**
 * Unified vocabulary session EXP formula shared by useStudySession & ExerciseCompleted.
 * +5 EXP per completed word + accuracy bonus (+10 if >= 90%, +5 if >= 70%) + +15 for >= 10 words.
 */
export function calculateVocabSessionXp(completedCount = 0, accuracyPct = 100) {
  const count = Math.max(0, Math.floor(Number(completedCount) || 0));
  if (count === 0) return 0;
  const acc = Math.max(0, Math.min(100, Number(accuracyPct) || 0));
  const base = count * 5;
  const accuracyBonus = acc >= 90 ? 10 : acc >= 70 ? 5 : 0;
  const volumeBonus = count >= 10 ? 15 : 0;
  return Math.min(500, base + accuracyBonus + volumeBonus);
}

export function calculateBilingualGapFillXp(correctCount = 0, totalCount = 0) {
  const correct = Math.max(0, Math.floor(Number(correctCount) || 0));
  const total = Math.max(0, Math.floor(Number(totalCount) || 0));
  if (correct === 0) return 0;
  const completionBonus = total > 0 && correct >= total ? 20 : 0;
  return Math.min(250, correct * 5 + completionBonus);
}

export function calculateStudioScoreXp(mode, score = 0) {
  const s = Number(score) || 0;
  if (mode === 'shadowing') {
    if (s >= 85) return 12;
    if (s >= 60) return 8;
    return 0;
  }
  if (mode === 'dictation') {
    if (s >= 100) return 12;
    if (s >= 80) return 8;
    return 0;
  }
  if (mode === 'ipa') {
    return s >= 70 ? 6 : 0;
  }
  return 0;
}

export function calculateThptXp({ isExercise = false, correct = 0, total = 0, answered = 0, score = 0 } = {}) {
  const c = Math.max(0, Math.floor(Number(correct) || 0));
  const t = Math.max(1, Math.floor(Number(total) || 1));
  const ans = Math.max(c, Math.floor(Number(answered) || c));
  const sc = Number(score) || 0;

  if (isExercise) {
    const pct = (c / t) * 100;
    const bonus = pct >= 70 ? 15 : 0;
    return Math.min(400, c * 3 + bonus);
  }

  const participationBonus = ans / t >= 0.5 ? 30 : 0;
  const highScoreBonus = sc >= 8.0 ? 25 : 0;
  return Math.min(500, c * 2 + participationBonus + highScoreBonus);
}

export function getVietnamDateKey(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export default {
  RANK_TIERS,
  XP_SOURCES,
  XP_SOURCE_LABELS,
  XP_DAILY_CAPS,
  getRankTierById,
  getRankTierInfo,
  calculateVocabSessionXp,
  calculateBilingualGapFillXp,
  calculateStudioScoreXp,
  calculateThptXp,
  getVietnamDateKey,
};
