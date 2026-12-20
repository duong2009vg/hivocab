// src/services/wordCraftStorage.js
// Guest-first localStorage persistence + authenticated HiVocab FSRS-6 vocabulary save bridge.

const STORAGE_KEY = 'hivocab_wordcraft_progress_v1';

const DEFAULT_PROGRESS = {
  completedLevels: {},
  discoveredRuleIds: [],
  trapMistakes: {},
  dailyHistory: {},
  totalCrafts: 0,
  bestCombo: 0,
  savedWords: [],
};

export function loadWordCraftProgress() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PROGRESS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      completedLevels: parsed?.completedLevels && typeof parsed.completedLevels === 'object' ? parsed.completedLevels : {},
      discoveredRuleIds: Array.isArray(parsed?.discoveredRuleIds) ? parsed.discoveredRuleIds : [],
      trapMistakes: parsed?.trapMistakes && typeof parsed.trapMistakes === 'object' ? parsed.trapMistakes : {},
      dailyHistory: parsed?.dailyHistory && typeof parsed.dailyHistory === 'object' ? parsed.dailyHistory : {},
      savedWords: Array.isArray(parsed?.savedWords) ? parsed.savedWords : [],
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveWordCraftProgress(next) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota/private mode storage errors cleanly
  }
}

export function recordDiscovery(progress, ruleId, combo = 1) {
  const discoveredSet = new Set(progress.discoveredRuleIds || []);
  discoveredSet.add(ruleId);
  const next = {
    ...progress,
    discoveredRuleIds: [...discoveredSet],
    totalCrafts: (progress.totalCrafts || 0) + 1,
    bestCombo: Math.max(progress.bestCombo || 0, combo),
  };
  saveWordCraftProgress(next);
  return next;
}

export function recordTrapMistake(progress, trapKey) {
  const nextTraps = { ...(progress.trapMistakes || {}) };
  nextTraps[trapKey] = (nextTraps[trapKey] || 0) + 1;
  const next = { ...progress, trapMistakes: nextTraps };
  saveWordCraftProgress(next);
  return next;
}

export function recordLevelCompletion(progress, levelId, { mistakes = 0, bonusCount = 0 } = {}) {
  const prev = progress.completedLevels?.[levelId];
  const next = {
    ...progress,
    completedLevels: {
      ...(progress.completedLevels || {}),
      [levelId]: {
        bestMistakes: prev ? Math.min(prev.bestMistakes, mistakes) : mistakes,
        bonusCount: Math.max(prev?.bonusCount || 0, bonusCount),
        completedAt: new Date().toISOString(),
      },
    },
  };
  saveWordCraftProgress(next);
  return next;
}

export function recordDailyCompletion(progress, dateKey, summary) {
  const next = {
    ...progress,
    dailyHistory: {
      ...(progress.dailyHistory || {}),
      [dateKey]: {
        ...summary,
        completedAt: new Date().toISOString(),
      },
    },
  };
  saveWordCraftProgress(next);
  return next;
}

/**
 * Lightweight Web Audio wood-tile snap & soft thud synth (0KB external asset, respects sound mute).
 */
let _wcAudioCtx = null;

function isMuted() {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem('hivocab_sound_muted') === 'true';
  } catch {
    return false;
  }
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!_wcAudioCtx) {
    _wcAudioCtx = new AudioCtx();
  }
  if (_wcAudioCtx.state === 'suspended') {
    _wcAudioCtx.resume().catch(() => {});
  }
  return _wcAudioCtx;
}

export function playTileSfx(kind = 'tap') {
  if (isMuted()) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'tap') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (kind === 'snap') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.06); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.12); // G5
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.29);
    } else if (kind === 'reject') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }
  } catch {
    // Audio playback is best-effort only
  }
}
