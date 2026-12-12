import http from 'k6/http';
import ws from 'k6/ws';
import { check, group, sleep } from 'k6';
import {
  BASE_URL,
  STUDIO_URL,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  PROFILE,
  SKIP_BATTLE,
  ENABLE_MODAL_TTS,
  ENABLE_AI_EXAMPLE,
  ALLOW_RATE_LIMIT_429,
  DISCARD_BODIES,
  browserHeaders,
  buildScenarios,
  buildThresholds,
} from './lib/config.js';
import { bootstrapAuthPool, pickUserForVu } from './lib/auth.js';
import {
  CHUYEN_DE_IDS,
  CORPUS_RESOURCES,
  HOT_DICTIONARY_WORDS,
  TTS_PHRASES,
  BATTLE_MODES,
  mDictCacheHit,
  mWsRttMs,
  mModalTtsMs,
  mBattleMatches,
  randomItem,
  randomSleepSeconds,
  recordResponseHealth,
} from './lib/data.js';

export const options = {
  scenarios: buildScenarios(PROFILE),
  thresholds: buildThresholds(PROFILE),
  discardResponseBodies: DISCARD_BODIES,
  noConnectionReuse: false,
  userAgent: 'HiVocab-K6-LoadRunner/1.0',
};

function isAcceptableHttpStatus(res, allowedStatuses = [200]) {
  if (allowedStatuses.includes(res.status)) return true;
  if (ALLOW_RATE_LIMIT_429 && res.status === 429) return true;
  return false;
}

export function setup() {
  const auth = bootstrapAuthPool();
  // Best-effort Modal container warmup so cold-start (~12-18s) doesn't distort warm SLOs
  const modalWarm = http.get(`${STUDIO_URL}/health`, {
    timeout: '35s',
    tags: { tier: 'modal_warmup', name: 'Modal /health warmup' },
  });
  console.log(
    `[HiVocab K6] profile=${PROFILE} base=${BASE_URL} studio=${STUDIO_URL} modal_warmup=${modalWarm.status}(${Math.round(
      modalWarm.timings.duration
    )}ms) auth=${auth.enabled ? `ready(${auth.users.length} users)` : `disabled(${auth.reason})`}`
  );
  return { auth };
}

// -----------------------------------------------------------------------------
// Persona 1 (40%): Guest landing + SPA shell + SFX assets + Public Corpus reading
// -----------------------------------------------------------------------------
export function guestCorpusFlow() {
  group('persona1_guest_corpus', () => {
    const landing = http.get(`${BASE_URL}/`, {
      headers: browserHeaders({ Accept: 'text/html' }),
      tags: { tier: 'edge_static', name: 'GET /' },
    });
    recordResponseHealth(landing);
    check(landing, {
      'landing 200': (r) => r.status === 200,
    });

    const appShell = http.get(`${BASE_URL}/app`, {
      headers: browserHeaders({ Accept: 'text/html' }),
      tags: { tier: 'edge_static', name: 'GET /app' },
    });
    recordResponseHealth(appShell);
    check(appShell, {
      'app shell 200': (r) => r.status === 200,
    });

    // Real browsers cache immutable CSS/WAV after first visit; fetch on VU first iteration or 10% cold visits
    if (__ITER === 0 || Math.random() < 0.1) {
      const batchStatic = http.batch([
        [
          'GET',
          `${BASE_URL}/css/hivocab.min.css`,
          null,
          { headers: browserHeaders(), tags: { tier: 'edge_static', name: 'GET css' } },
        ],
        [
          'GET',
          `${BASE_URL}/data/sound/mech-key-1.wav`,
          null,
          { headers: browserHeaders(), tags: { tier: 'edge_static', name: 'GET mech wav' } },
        ],
      ]);
      batchStatic.forEach((r) => {
        recordResponseHealth(r);
        check(r, { 'static asset 200': (x) => x.status === 200 });
      });
    }

    sleep(randomSleepSeconds(1.0, 2.5));

    const resource = randomItem(CORPUS_RESOURCES);
    const corpusRes = http.get(`${BASE_URL}/api/corpus?name=${encodeURIComponent(resource)}`, {
      headers: browserHeaders({ Accept: 'application/json' }),
      tags: { tier: 'api_corpus', name: `corpus:${resource}` },
    });
    recordResponseHealth(corpusRes);
    check(corpusRes, {
      'corpus list 200 (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });

    const exId = randomItem(CHUYEN_DE_IDS);
    const theoryRes = http.get(
      `${BASE_URL}/api/corpus?name=chuyen-de-theory&exercise_id=${encodeURIComponent(exId)}`,
      {
        headers: browserHeaders({ Accept: 'application/json' }),
        tags: { tier: 'api_corpus', name: 'corpus:chuyen-de-theory' },
      }
    );
    recordResponseHealth(theoryRes);
    check(theoryRes, {
      'corpus theory 200 (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });
  });

  sleep(randomSleepSeconds(3.0, 7.0));
}

// -----------------------------------------------------------------------------
// Persona 2 (30%): Authenticated Learner — Topics + Supabase words + TTS listen
// -----------------------------------------------------------------------------
export function learnerStudyFlow(data) {
  const user = pickUserForVu(data?.auth, __VU);

  group('persona2_learner_study', () => {
    if (user) {
      const topicsRes = http.get(`${BASE_URL}/api/topics`, {
        headers: browserHeaders({
          Authorization: `Bearer ${user.accessToken}`,
          Accept: 'application/json',
        }),
        tags: { tier: 'api_topics', name: 'GET /api/topics' },
      });
      recordResponseHealth(topicsRes);
      check(topicsRes, {
        'topics 200 (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
      });

      if (SUPABASE_URL && SUPABASE_ANON_KEY) {
        const sbRes = http.get(
          `${SUPABASE_URL}/rest/v1/topics?select=id,name,word_count&limit=20`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${user.accessToken}`,
            },
            tags: { tier: 'supabase_rest', name: 'supabase:topics' },
          }
        );
        recordResponseHealth(sbRes);
        check(sbRes, {
          'supabase topics 200': (r) => r.status === 200,
        });
      }
    }

    sleep(randomSleepSeconds(1.5, 3.0));

    // Simulate playing pronunciation audio during Fill/Listen exercise
    const phrase = randomItem(TTS_PHRASES);
    const ttsRes = http.get(
      `${BASE_URL}/api/tts?text=${encodeURIComponent(phrase)}&tl=en`,
      {
        headers: browserHeaders({ Accept: 'audio/mpeg,*/*' }),
        tags: { tier: 'api_tts', name: 'GET /api/tts' },
      }
    );
    recordResponseHealth(ttsRes);
    check(ttsRes, {
      'tts audio ok (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });
  });

  // Realistic human typing speed + result modal view
  sleep(randomSleepSeconds(4.0, 9.0));
}

// -----------------------------------------------------------------------------
// Persona 3 (15%): Dictionary Lookup (Cache-hit warm pool) + optional AI Example
// -----------------------------------------------------------------------------
export function dictionaryFlow(data) {
  const user = pickUserForVu(data?.auth, __VU);
  if (!user) {
    sleep(randomSleepSeconds(3.0, 6.0));
    return;
  }

  group('persona3_dictionary_ai', () => {
    const word = randomItem(HOT_DICTIONARY_WORDS);
    const dictRes = http.get(
      `${BASE_URL}/api/dictionary?word=${encodeURIComponent(word)}`,
      {
        headers: browserHeaders({
          Authorization: `Bearer ${user.accessToken}`,
          Accept: 'application/json',
        }),
        tags: { tier: 'api_dict', name: 'GET /api/dictionary' },
      }
    );
    recordResponseHealth(dictRes);
    check(dictRes, {
      'dictionary 200 (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });
    if (dictRes.status === 200) {
      const source = dictRes.headers['X-Cache-Layer'] || '';
      mDictCacheHit.add(String(source).toLowerCase().includes('hit') || dictRes.timings.duration < 450 ? 1 : 0);
    }

    if (ENABLE_AI_EXAMPLE && Math.random() < 0.1) {
      const exRes = http.post(
        `${BASE_URL}/api/example`,
        JSON.stringify({ term: word, isPhrase: false }),
        {
          headers: browserHeaders({
            Authorization: `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json',
          }),
          tags: { tier: 'api_ai', name: 'POST /api/example' },
        }
      );
      recordResponseHealth(exRes);
      check(exRes, {
        'example ai ok (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
      });
    }
  });

  sleep(randomSleepSeconds(3.0, 7.0));
}

// -----------------------------------------------------------------------------
// Persona 4 (10%): Speaking Studio / PeakFour Modal AI container
// -----------------------------------------------------------------------------
export function studioFlow() {
  group('persona4_studio_peakfour', () => {
    const voicesCorpus = http.get(`${BASE_URL}/api/corpus?name=studio-voices`, {
      headers: browserHeaders({ Accept: 'application/json' }),
      tags: { tier: 'api_corpus', name: 'corpus:studio-voices' },
    });
    recordResponseHealth(voicesCorpus);
    check(voicesCorpus, {
      'studio voices corpus 200 (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });

    const health = http.get(`${STUDIO_URL}/health`, {
      tags: { tier: 'modal_health', name: 'Modal /health' },
      timeout: '30s',
    });
    recordResponseHealth(health);
    check(health, {
      'modal health 200': (r) => r.status === 200,
    });

    if (ENABLE_MODAL_TTS) {
      const payload = {
        text: 'Patience is her characteristic.',
        lang: 'en',
        voice: 'af_heart',
      };
      const tts = http.post(`${STUDIO_URL}/tts`, payload, {
        tags: { tier: 'modal_tts', name: 'Modal /tts' },
        timeout: '45s',
      });
      recordResponseHealth(tts);
      mModalTtsMs.add(tts.timings.duration);
      check(tts, {
        'modal kokoro tts 200': (r) => r.status === 200,
      });
    }
  });

  sleep(randomSleepSeconds(5.0, 11.0));
}

// -----------------------------------------------------------------------------
// Persona 5 (5%): Battle Arena — Leaderboard + Queue Ticket + WebSocket Room
// -----------------------------------------------------------------------------
export function battleWsFlow(data) {
  if (SKIP_BATTLE) {
    sleep(5);
    return;
  }
  const user = pickUserForVu(data?.auth, __VU);
  if (!user) {
    sleep(randomSleepSeconds(4.0, 8.0));
    return;
  }

  group('persona5_battle_ws', () => {
    const authHeaders = browserHeaders({
      Authorization: `Bearer ${user.accessToken}`,
      'Content-Type': 'application/json',
    });

    const lb = http.get(`${BASE_URL}/api/battle/leaderboard`, {
      headers: authHeaders,
      tags: { tier: 'api_battle', name: 'GET /api/battle/leaderboard' },
    });
    recordResponseHealth(lb);
    check(lb, {
      'battle leaderboard ok (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });

    const createRes = http.post(
      `${BASE_URL}/api/battle/room/create`,
      JSON.stringify({ mode: randomItem(BATTLE_MODES) }),
      {
        headers: authHeaders,
        responseType: 'text',
        tags: { tier: 'api_battle', name: 'POST /api/battle/room/create' },
      }
    );
    recordResponseHealth(createRes);
    const createdOk = check(createRes, {
      'battle room created (or allowed 429)': (r) => isAcceptableHttpStatus(r, [200]),
    });

    if (!createdOk || createRes.status !== 200) {
      sleep(randomSleepSeconds(3.0, 5.0));
      return;
    }

    const roomId = createRes.json('roomId');
    const ticket = createRes.json('ticket');
    if (!roomId || !ticket) return;

    const wsBase = BASE_URL.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
    const wsUrl = `${wsBase}/api/battle/ws?ticket=${encodeURIComponent(ticket)}&roomId=${encodeURIComponent(roomId)}`;

    const wsRes = ws.connect(
      wsUrl,
      {
        headers: {
          Origin: BASE_URL,
          'User-Agent': 'HiVocab-K6-LoadRunner/1.0',
        },
        tags: { tier: 'battle_ws', name: 'WS /api/battle/ws' },
      },
      (socket) => {
        mBattleMatches.add(1);
        let pingSentAt = 0;

        socket.on('open', () => {
          pingSentAt = Date.now();
          socket.send(JSON.stringify({ type: 'ping' }));
          // Spawn AI opponent so room completes its lifecycle cleanly
          socket.send(JSON.stringify({ type: 'request_bot' }));
        });

        socket.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw);
            if (msg && msg.type === 'pong' && pingSentAt > 0) {
              mWsRttMs.add(Date.now() - pingSentAt);
              pingSentAt = 0;
            }
          } catch (_) {
            // Ignore non-JSON frame
          }
        });

        socket.setTimeout(() => {
          socket.send(JSON.stringify({ type: 'ping' }));
          pingSentAt = Date.now();
        }, 3000);

        // Leave cleanly to avoid leaking open BattleRoomDO instances
        socket.setTimeout(() => {
          try {
            socket.send(JSON.stringify({ type: 'forfeit' }));
          } catch (_) {}
          socket.close();
        }, 8000);
      }
    );

    check(wsRes, {
      'battle websocket 101 Switching Protocols': (r) => r && r.status === 101,
    });
  });

  sleep(randomSleepSeconds(4.0, 8.0));
}
