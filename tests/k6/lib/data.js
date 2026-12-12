// Realistic domain data pools and custom k6 metrics matching HiVocab production routes.
import { Rate, Trend, Counter } from 'k6/metrics';

export const mRateLimit429 = new Rate('hivocab_429_rate');
export const mUnexpected5xx = new Rate('hivocab_unexpected_5xx');
export const mDictCacheHit = new Rate('hivocab_dict_cache_hit');
export const mWsRttMs = new Trend('hivocab_ws_rtt_ms', true);
export const mModalTtsMs = new Trend('hivocab_modal_tts_ms', true);
export const mBattleMatches = new Counter('hivocab_battle_ws_sessions');

// Real Chuyên đề exercise IDs in functions/_data/hivocab_29_chuyen_de_exercises.js
export const CHUYEN_DE_IDS = [
  'c0000000-0000-0000-0000-000000000001',
  'c0000000-0000-0000-0000-000000000002',
  'c0000000-0000-0000-0000-000000000003',
  'c0000000-0000-0000-0000-000000000004',
  'c0000000-0000-0000-0000-000000000005',
  'c0000000-0000-0000-0000-000000000006',
];

export const CORPUS_RESOURCES = [
  'studio-voices',
  'studio-shadowing-index',
  'studio-dictation',
  'studio-phoneme',
  'studio-minimal-pairs',
  'chuyen-de-exercises',
];

// Hot common vocabulary so /api/dictionary hits Edge Cache -> KV -> dictionary_ai_cache
// without unnecessarily burning paid CKEY AI upstream during load tests.
export const HOT_DICTIONARY_WORDS = [
  'corroborate',
  'resilient',
  'ubiquitous',
  'pragmatic',
  'mitigate',
  'ephemeral',
  'eloquent',
  'ambiguous',
  'meticulous',
  'alleviate',
  'profound',
  'sustainable',
];

// Short fixed phrases (< 185 chars) to exercise Cloudflare Edge TTS caching cleanly.
export const TTS_PHRASES = [
  'corroborate',
  'resilient',
  'on the contrary',
  'break a leg',
  'take into account',
  'make a decision',
  'pay attention to',
  'in addition to',
];

export const BATTLE_MODES = ['speed_blitz', 'audio_sniper', 'word_duel', 'flash_match'];

export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomSleepSeconds(minSec, maxSec) {
  return minSec + Math.random() * (maxSec - minSec);
}

export function recordResponseHealth(res, label = '') {
  const status = res ? res.status : 0;
  mRateLimit429.add(status === 429 ? 1 : 0);
  mUnexpected5xx.add(status >= 500 || status === 0 ? 1 : 0);
  if ((__ENV.PROFILE || 'smoke').toLowerCase() === 'smoke' && (status >= 500 || status === 0)) {
    const snippet = typeof res?.body === 'string' ? res.body.slice(0, 220) : '';
    console.error(`[k6 5xx] ${label || res?.url || 'unknown'} -> HTTP ${status} ${snippet}`);
  }
}
