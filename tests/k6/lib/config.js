// Shared configuration, profiles, realistic browser headers, and SLO thresholds for HiVocab k6 suite.

export const BASE_URL = (__ENV.BASE_URL || 'https://hivocab.site').replace(/\/+$/, '');
export const STUDIO_URL = (__ENV.STUDIO_URL || 'https://duong2009vg--hivocab-peakfour-studio-fastapi-app.modal.run').replace(/\/+$/, '');
export const SUPABASE_URL = (__ENV.SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = __ENV.SUPABASE_ANON_KEY || '';

export const PROFILE = (__ENV.PROFILE || 'smoke').toLowerCase();
export const SKIP_AUTH = __ENV.SKIP_AUTH === '1' || __ENV.SKIP_AUTH === 'true';
export const SKIP_BATTLE = __ENV.SKIP_BATTLE === '1' || __ENV.SKIP_BATTLE === 'true';
export const ENABLE_MODAL_TTS = __ENV.ENABLE_MODAL_TTS === '1' || __ENV.ENABLE_MODAL_TTS === 'true';
export const ENABLE_AI_EXAMPLE = __ENV.ENABLE_AI_EXAMPLE === '1' || __ENV.ENABLE_AI_EXAMPLE === 'true';
export const ALLOW_RATE_LIMIT_429 = __ENV.ALLOW_RATE_LIMIT_429 === '1' || __ENV.ALLOW_RATE_LIMIT_429 === 'true';
export const LOADTEST_BYPASS_SECRET = (__ENV.LOADTEST_BYPASS_SECRET || '').trim();
export const DISCARD_BODIES =
  __ENV.DISCARD_BODIES === '1' ||
  __ENV.DISCARD_BODIES === 'true' ||
  PROFILE === 'scale_1k' ||
  PROFILE === 'scale_5k';

export function browserHeaders(extra = {}) {
  const base = {
    Origin: BASE_URL,
    Referer: `${BASE_URL}/app`,
    'Sec-Fetch-Site': 'same-origin',
    'User-Agent': 'HiVocab-K6-LoadRunner/1.0 (Windows NT 10.0; Win64; x64)',
  };
  if (LOADTEST_BYPASS_SECRET) {
    base['X-Loadtest-Bypass'] = LOADTEST_BYPASS_SECRET;
  }
  return Object.assign(base, extra);
}

// Scenario mix: Guest/Corpus, Study/TTS, Dictionary, Studio (capped at scale), Battle WS
export function buildScenarios(profile = PROFILE) {
  switch (profile) {
    case 'load':
      return {
        browser_guest_corpus: {
          executor: 'ramping-vus',
          exec: 'guestCorpusFlow',
          startVUs: 2,
          stages: [
            { duration: '1m', target: 12 },
            { duration: '5m', target: 12 },
            { duration: '1m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        learner_study_tts: {
          executor: 'ramping-vus',
          exec: 'learnerStudyFlow',
          startVUs: 1,
          stages: [
            { duration: '1m', target: 9 },
            { duration: '5m', target: 9 },
            { duration: '1m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        dictionary_ai_lookup: {
          executor: 'ramping-vus',
          exec: 'dictionaryFlow',
          startVUs: 1,
          stages: [
            { duration: '1m', target: 5 },
            { duration: '5m', target: 5 },
            { duration: '1m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        studio_peakfour: {
          executor: 'ramping-vus',
          exec: 'studioFlow',
          startVUs: 1,
          stages: [
            { duration: '1m', target: 3 },
            { duration: '5m', target: 3 },
            { duration: '1m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        battle_arena_ws: {
          executor: 'ramping-vus',
          exec: 'battleWsFlow',
          startVUs: 0,
          stages: [
            { duration: '1m', target: 2 },
            { duration: '5m', target: 2 },
            { duration: '1m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
      };

    case 'stress':
      return {
        browser_guest_corpus: {
          executor: 'ramping-vus',
          exec: 'guestCorpusFlow',
          startVUs: 5,
          stages: [
            { duration: '2m', target: 24 },
            { duration: '3m', target: 48 },
            { duration: '3m', target: 48 },
            { duration: '2m', target: 0 },
          ],
        },
        learner_study_tts: {
          executor: 'ramping-vus',
          exec: 'learnerStudyFlow',
          startVUs: 3,
          stages: [
            { duration: '2m', target: 18 },
            { duration: '3m', target: 36 },
            { duration: '3m', target: 36 },
            { duration: '2m', target: 0 },
          ],
        },
        dictionary_ai_lookup: {
          executor: 'ramping-vus',
          exec: 'dictionaryFlow',
          startVUs: 2,
          stages: [
            { duration: '2m', target: 9 },
            { duration: '3m', target: 18 },
            { duration: '3m', target: 18 },
            { duration: '2m', target: 0 },
          ],
        },
        studio_peakfour: {
          executor: 'ramping-vus',
          exec: 'studioFlow',
          startVUs: 1,
          stages: [
            { duration: '2m', target: 6 },
            { duration: '3m', target: 12 },
            { duration: '3m', target: 12 },
            { duration: '2m', target: 0 },
          ],
        },
        battle_arena_ws: {
          executor: 'ramping-vus',
          exec: 'battleWsFlow',
          startVUs: 1,
          stages: [
            { duration: '2m', target: 3 },
            { duration: '3m', target: 6 },
            { duration: '3m', target: 6 },
            { duration: '2m', target: 0 },
          ],
        },
      };

    case 'spike':
      return {
        browser_guest_corpus: {
          executor: 'ramping-vus',
          exec: 'guestCorpusFlow',
          startVUs: 4,
          stages: [
            { duration: '30s', target: 4 },
            { duration: '20s', target: 60 },
            { duration: '2m', target: 60 },
            { duration: '40s', target: 4 },
            { duration: '30s', target: 0 },
          ],
        },
        learner_study_tts: {
          executor: 'ramping-vus',
          exec: 'learnerStudyFlow',
          startVUs: 3,
          stages: [
            { duration: '30s', target: 3 },
            { duration: '20s', target: 45 },
            { duration: '2m', target: 45 },
            { duration: '40s', target: 3 },
            { duration: '30s', target: 0 },
          ],
        },
        dictionary_ai_lookup: {
          executor: 'ramping-vus',
          exec: 'dictionaryFlow',
          startVUs: 2,
          stages: [
            { duration: '30s', target: 2 },
            { duration: '20s', target: 22 },
            { duration: '2m', target: 22 },
            { duration: '40s', target: 2 },
            { duration: '30s', target: 0 },
          ],
        },
        studio_peakfour: {
          executor: 'ramping-vus',
          exec: 'studioFlow',
          startVUs: 1,
          stages: [
            { duration: '30s', target: 1 },
            { duration: '20s', target: 15 },
            { duration: '2m', target: 15 },
            { duration: '40s', target: 1 },
            { duration: '30s', target: 0 },
          ],
        },
        battle_arena_ws: {
          executor: 'ramping-vus',
          exec: 'battleWsFlow',
          startVUs: 1,
          stages: [
            { duration: '30s', target: 1 },
            { duration: '20s', target: 8 },
            { duration: '2m', target: 8 },
            { duration: '40s', target: 1 },
            { duration: '30s', target: 0 },
          ],
        },
      };

    // Peak 1,000 VUs (450 + 350 + 130 + 20 + 50 = 1000)
    case 'scale_1k':
      return {
        browser_guest_corpus: {
          executor: 'ramping-vus',
          exec: 'guestCorpusFlow',
          startVUs: 20,
          stages: [
            { duration: '1m30s', target: 225 },
            { duration: '1m30s', target: 450 },
            { duration: '3m', target: 450 },
            { duration: '1m30s', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        learner_study_tts: {
          executor: 'ramping-vus',
          exec: 'learnerStudyFlow',
          startVUs: 15,
          stages: [
            { duration: '1m30s', target: 175 },
            { duration: '1m30s', target: 350 },
            { duration: '3m', target: 350 },
            { duration: '1m30s', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        dictionary_ai_lookup: {
          executor: 'ramping-vus',
          exec: 'dictionaryFlow',
          startVUs: 5,
          stages: [
            { duration: '1m30s', target: 65 },
            { duration: '1m30s', target: 130 },
            { duration: '3m', target: 130 },
            { duration: '1m30s', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        studio_peakfour: {
          executor: 'ramping-vus',
          exec: 'studioFlow',
          startVUs: 2,
          stages: [
            { duration: '1m30s', target: 10 },
            { duration: '1m30s', target: 20 },
            { duration: '3m', target: 20 },
            { duration: '1m30s', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        battle_arena_ws: {
          executor: 'ramping-vus',
          exec: 'battleWsFlow',
          startVUs: 2,
          stages: [
            { duration: '1m30s', target: 25 },
            { duration: '1m30s', target: 50 },
            { duration: '3m', target: 50 },
            { duration: '1m30s', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
      };

    // Peak 5,000 VUs (2250 + 1750 + 700 + 30 + 270 = 5000); split across 5 nodes with --execution-segment
    case 'scale_5k':
      return {
        browser_guest_corpus: {
          executor: 'ramping-vus',
          exec: 'guestCorpusFlow',
          startVUs: 100,
          stages: [
            { duration: '2m', target: 1000 },
            { duration: '2m', target: 2250 },
            { duration: '4m', target: 2250 },
            { duration: '2m', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        learner_study_tts: {
          executor: 'ramping-vus',
          exec: 'learnerStudyFlow',
          startVUs: 80,
          stages: [
            { duration: '2m', target: 800 },
            { duration: '2m', target: 1750 },
            { duration: '4m', target: 1750 },
            { duration: '2m', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        dictionary_ai_lookup: {
          executor: 'ramping-vus',
          exec: 'dictionaryFlow',
          startVUs: 30,
          stages: [
            { duration: '2m', target: 300 },
            { duration: '2m', target: 700 },
            { duration: '4m', target: 700 },
            { duration: '2m', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
        studio_peakfour: {
          executor: 'ramping-vus',
          exec: 'studioFlow',
          startVUs: 5,
          stages: [
            { duration: '2m', target: 15 },
            { duration: '2m', target: 30 },
            { duration: '4m', target: 30 },
            { duration: '2m', target: 0 },
          ],
          gracefulRampDown: '20s',
        },
        battle_arena_ws: {
          executor: 'ramping-vus',
          exec: 'battleWsFlow',
          startVUs: 10,
          stages: [
            { duration: '2m', target: 120 },
            { duration: '2m', target: 270 },
            { duration: '4m', target: 270 },
            { duration: '2m', target: 0 },
          ],
          gracefulRampDown: '30s',
        },
      };

    case 'smoke':
    default: {
      const smokeScenarios = {
        browser_guest_corpus: {
          executor: 'per-vu-iterations',
          exec: 'guestCorpusFlow',
          vus: 1,
          iterations: 2,
          maxDuration: '60s',
        },
        learner_study_tts: {
          executor: 'per-vu-iterations',
          exec: 'learnerStudyFlow',
          vus: 1,
          iterations: 2,
          maxDuration: '60s',
        },
        dictionary_ai_lookup: {
          executor: 'per-vu-iterations',
          exec: 'dictionaryFlow',
          vus: 1,
          iterations: 2,
          maxDuration: '60s',
        },
        studio_peakfour: {
          executor: 'per-vu-iterations',
          exec: 'studioFlow',
          vus: 1,
          iterations: 2,
          maxDuration: '60s',
        },
      };
      if (!SKIP_BATTLE) {
        smokeScenarios.battle_arena_ws = {
          executor: 'per-vu-iterations',
          exec: 'battleWsFlow',
          vus: 1,
          iterations: 1,
          maxDuration: '60s',
        };
      }
      return smokeScenarios;
    }
  }
}

export function buildThresholds(profile = PROFILE) {
  const isSmoke = profile === 'smoke';
  const isHeavyScale = profile === 'scale_1k' || profile === 'scale_5k';
  const base = {
    hivocab_unexpected_5xx: [isHeavyScale ? 'rate<0.01' : 'rate<0.005'],
    // Cold TLS in 2-iteration smoke allows slightly higher p95 than sustained load.
    'http_req_duration{tier:edge_static}': [isSmoke ? 'p(95)<900' : 'p(95)<400', 'p(99)<950'],
    'http_req_duration{tier:api_corpus}': [isHeavyScale ? 'p(95)<900' : 'p(95)<600'],
    'http_req_duration{tier:api_dict}': [isHeavyScale ? 'p(95)<1200' : 'p(95)<700'],
    'http_req_duration{tier:supabase_rest}': [isHeavyScale || isSmoke ? 'p(95)<1500' : 'p(95)<800'],
    'http_req_duration{tier:api_battle}': [isHeavyScale ? 'p(95)<1200' : 'p(95)<700'],
    // Modal cold-start takes ~3-5s on first container wake-up during smoke.
    'http_req_duration{tier:modal_health}': [isSmoke ? 'p(95)<3500' : 'p(95)<2500'],
    hivocab_ws_rtt_ms: [isHeavyScale ? 'p(95)<500' : 'p(95)<250'],
  };

  if (isSmoke && !ALLOW_RATE_LIMIT_429) {
    base.hivocab_429_rate = ['rate<0.05'];
  }
  return base;
}
