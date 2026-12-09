// tests/e2e/battle-ws-real.mjs
// Real Cloudflare Durable Objects + WebSocket PvP & Security E2E Test
// Connects real Node WebSocket clients to local `wrangler dev` (workers/battle-arena on :8788)
// and verifies the Pages WebSocket Gateway ticket verification on `:8787`.

import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

const BATTLE_WORKER_URL = process.env.BATTLE_WORKER_URL || 'http://127.0.0.1:8788';
const BATTLE_WORKER_WS = BATTLE_WORKER_URL.replace(/^http/, 'ws');
const PAGES_URL = process.env.PAGES_URL || 'http://127.0.0.1:8787';
const BATTLE_SECRET = process.env.BATTLE_INTERNAL_SECRET || 'test_ws_secret';

const TEST_WORDS = [
  { id: 'w1', word: 'resilient', phonetic: '/rɪˈzɪl.jənt/', meaning: 'kiên cường, phục hồi nhanh', example: 'Communities stayed resilient.' },
  { id: 'w2', word: 'ubiquitous', phonetic: '/juːˈbɪk.wɪ.təs/', meaning: 'có mặt khắp mọi nơi', example: 'Sensors are ubiquitous now.' },
  { id: 'w3', word: 'mitigate', phonetic: '/ˈmɪt.ɪ.ɡeɪt/', meaning: 'giảm nhẹ hậu quả', example: 'Trees mitigate heat.' },
  { id: 'w4', word: 'pragmatic', phonetic: '/præɡˈmæt.ɪk/', meaning: 'thực tế, thiết thực', example: 'Take a pragmatic step.' },
  { id: 'w5', word: 'alleviate', phonetic: '/əˈliː.vi.eɪt/', meaning: 'làm dịu bớt căng thẳng', example: 'Music can alleviate stress.' },
  { id: 'w6', word: 'meticulous', phonetic: '/məˈtɪk.jə.ləs/', meaning: 'tỉ mỉ từng chi tiết', example: 'Keep meticulous notes.' },
];

async function workerPost(path, body) {
  const res = await fetch(`${BATTLE_WORKER_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Battle-Internal-Secret': BATTLE_SECRET,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

function connectBattleWs(roomId, userId) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const waiters = [];
    const ws = new WebSocket(`${BATTLE_WORKER_WS}/ws/${encodeURIComponent(roomId)}`, {
      headers: {
        'X-Battle-Internal-Secret': BATTLE_SECRET,
        'X-Battle-User-Id': userId,
      },
    });

    ws.onmessage = (evt) => {
      let parsed = null;
      try {
        parsed = JSON.parse(String(evt.data));
      } catch {
        return;
      }
      messages.push(parsed);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(parsed)) {
          const w = waiters.splice(i, 1)[0];
          clearTimeout(w.timer);
          w.resolve(parsed);
        }
      }
    };

    ws.waitFor = (pred, label = 'message', timeoutMs = 12000) => {
      const existing = messages.find(pred);
      if (existing) return Promise.resolve(existing);
      return new Promise((resW, rejW) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((x) => x.timer === timer);
          if (idx >= 0) waiters.splice(idx, 1);
          rejW(new Error(`Timeout waiting for WS ${label} (received: ${messages.map((m) => m.type).join(', ')})`));
        }, timeoutMs);
        waiters.push({ pred, resolve: resW, timer });
      });
    };

    ws.clearMessages = () => {
      messages.length = 0;
    };

    ws.onopen = () => resolve(ws);
    ws.onerror = (err) => reject(err);
  });
}

let passed = 0;
let total = 0;
async function check(name, fn) {
  total++;
  try {
    await fn();
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}\n     ${err?.stack || err}`);
    process.exitCode = 1;
  }
}

console.log('===================================================================');
console.log('⚡ REAL CLOUDFLARE DURABLE OBJECT WEBSOCKET BATTLE E2E');
console.log(`🎯 Worker DO: ${BATTLE_WORKER_URL} | Pages Bridge: ${PAGES_URL}`);
console.log('===================================================================\n');

function rawHttpUpgradeCheck(urlStr, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request(
      {
        hostname: u.hostname,
        port: Number(u.port),
        path: `${u.pathname}${u.search}`,
        method: 'GET',
        headers: {
          Host: u.host,
          Upgrade: 'websocket',
          Connection: 'Upgrade',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key,
          ...extraHeaders,
        },
      },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode });
      }
    );
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      resolve({ status: 101 });
    });
    req.on('error', reject);
    req.end();
  });
}

await check('Worker rejects missing/invalid X-Battle-Internal-Secret with HTTP 401', async () => {
  const res = await fetch(`${BATTLE_WORKER_URL}/room/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Battle-Internal-Secret': 'wrong-secret' },
    body: JSON.stringify({ user: { userId: 'attacker' } }),
  });
  assert.equal(res.status, 401);
});

await check('Pages WS Gateway rejects forged/invalid WebSocket ticket before Durable Object upgrade', async () => {
  const res = await rawHttpUpgradeCheck(`${PAGES_URL}/api/battle/ws?roomId=fake-room&ticket=forged.ticket`, {
    Origin: 'http://127.0.0.1:8787',
  });
  assert.equal(res.status, 401);
});

let roomInfo = null;
const p1 = { userId: 'ws-e2e-host-001', displayName: 'Player One', characterId: 'ichigo', isPro: true };
const p2 = { userId: 'ws-e2e-guest-002', displayName: 'Player Two', characterId: 'naruto', isPro: false };

await check('Create private PvP room via MatchmakerDO & initialize BattleRoomDO', async () => {
  const res = await workerPost('/room/create', {
    user: p1,
    mode: 'speed_blitz',
    topicName: 'WS E2E Deck',
    words: TEST_WORDS,
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.ok(res.data.roomId && res.data.roomCode);
  roomInfo = res.data;
});

let ws1 = null;
let ws2 = null;

try {
  await check('Non-participant user is rejected 403 when attempting WebSocket upgrade into room', async () => {
    const outsiderRes = await rawHttpUpgradeCheck(`${BATTLE_WORKER_URL}/ws/${encodeURIComponent(roomInfo.roomId)}`, {
      'X-Battle-Internal-Secret': BATTLE_SECRET,
      'X-Battle-User-Id': 'outsider-999',
    });
    assert.equal(outsiderRes.status, 403);
  });

  await check('Host connects over real WebSocket -> receives waiting room_snapshot & ping/pong heartbeat', async () => {
    ws1 = await connectBattleWs(roomInfo.roomId, p1.userId);
    const snap = await ws1.waitFor((m) => m.type === 'room_snapshot', 'room_snapshot');
    assert.equal(snap.status, 'waiting');
    assert.equal(snap.roomCode, roomInfo.roomCode);

    ws1.send(JSON.stringify({ type: 'ping' }));
    const pong = await ws1.waitFor((m) => m.type === 'pong', 'pong');
    assert.ok(typeof pong.now === 'number');
  });

  await check('Player 2 joins via roomCode -> both WebSockets transition into vs_intro -> round_start with stripped correctAnswer', async () => {
    const joinRes = await workerPost('/room/join', {
      user: p2,
      roomCode: roomInfo.roomCode,
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.data.roomId, roomInfo.roomId);

    ws2 = await connectBattleWs(roomInfo.roomId, p2.userId);
    const snap2 = await ws2.waitFor((m) => m.type === 'room_snapshot', 'guest room_snapshot');
    assert.equal(snap2.status, 'vs_intro');
    assert.equal(snap2.players.length, 2);

    // Wait for Durable Object alarm to automatically fire round_start (VS_INTRO_MS = 4.8s)
    const [r1, r2] = await Promise.all([
      ws1.waitFor((m) => m.type === 'round_start', 'host round_start', 10000),
      ws2.waitFor((m) => m.type === 'round_start', 'guest round_start', 10000),
    ]);

    assert.equal(r1.roundIndex, 0);
    assert.equal(r2.roundIndex, 0);
    assert.equal('correctAnswer' in r1.question, false, 'Server MUST strip correctAnswer before WS broadcast');
    assert.equal(r1.question.options.length, 4);

    // Emote relay between real WebSockets
    ws1.send(JSON.stringify({ type: 'emote', emote: 'fire' }));
    const emoteMsg = await ws2.waitFor((m) => m.type === 'emote', 'emote broadcast');
    assert.equal(emoteMsg.fromUserId, p1.userId);
    assert.equal(emoteMsg.emote, 'fire');

    // Power-up fifty_fifty over real WebSocket eliminates 2 wrong options
    ws1.send(JSON.stringify({ type: 'use_powerup', powerUp: 'fifty_fifty', roundIndex: 0 }));
    const puAck = await ws1.waitFor((m) => m.type === 'powerup_applied', 'fifty_fifty powerup_applied');
    assert.equal(puAck.powerUp, 'fifty_fifty');
    assert.equal(puAck.eliminateOptions.length, 2);

    // Submit real answer over WebSocket -> verify answer_ack, opponent_acted, HP/Mana update & round_reveal
    const expectedWord = TEST_WORDS.find((w) => w.word === r1.question.word || w.meaning === r1.question.meaning);
    const matchingOpt =
      r1.question.options.find(
        (opt) => expectedWord && (opt === expectedWord.word || opt === expectedWord.meaning)
      ) || r1.question.options.find((opt) => !puAck.eliminateOptions.includes(opt));

    ws1.send(JSON.stringify({ type: 'submit_answer', roundIndex: 0, answer: matchingOpt }));
    const ack1 = await ws1.waitFor((m) => m.type === 'answer_ack', 'answer_ack');
    const oppActed2 = await ws2.waitFor((m) => m.type === 'opponent_acted', 'opponent_acted');
    assert.equal(ack1.roundIndex, 0);
    assert.equal(oppActed2.actorUserId, p1.userId);

    const [rev1, rev2] = await Promise.all([
      ws1.waitFor((m) => m.type === 'round_reveal', 'host round_reveal'),
      ws2.waitFor((m) => m.type === 'round_reveal', 'guest round_reveal'),
    ]);
    assert.ok(rev1.correctAnswer && rev2.correctAnswer);

    // Next alarm triggers round 1 automatically; verify forfeiture finishes match & records ELO deltas
    ws2.send(JSON.stringify({ type: 'forfeit' }));
    const [fin1, fin2] = await Promise.all([
      ws1.waitFor((m) => m.type === 'match_finished', 'host match_finished'),
      ws2.waitFor((m) => m.type === 'match_finished', 'guest match_finished'),
    ]);
    assert.equal(fin1.winnerUserId, p1.userId);
    assert.equal(fin2.winnerUserId, p1.userId);
    assert.ok(fin1.players.find((p) => p.userId === p1.userId).eloDelta > 0);
    assert.ok(fin1.players.find((p) => p.userId === p2.userId).eloDelta < 0);
  });
} finally {
  try { ws1?.close(); } catch (_) {}
  try { ws2?.close(); } catch (_) {}
}

await check('Single player room + request_bot spawns Bot Bé Hổ Churbito & starts real WS match', async () => {
  const botRoomRes = await workerPost('/room/create', {
    user: { userId: 'ws-bot-host-003', displayName: 'Solo Challenger', characterId: 'sasuke' },
    mode: 'word_duel',
    words: TEST_WORDS,
  });
  assert.equal(botRoomRes.status, 200);
  const wsBotHost = await connectBattleWs(botRoomRes.data.roomId, 'ws-bot-host-003');
  try {
    await wsBotHost.waitFor((m) => m.type === 'room_snapshot', 'bot room snapshot');
    wsBotHost.send(JSON.stringify({ type: 'request_bot' }));
    const vsMsg = await wsBotHost.waitFor((m) => m.type === 'match_found', 'bot match_found');
    assert.ok(vsMsg.players.some((p) => p.isBot && p.userId === 'bot:churbito'));

    const rStart = await wsBotHost.waitFor((m) => m.type === 'round_start', 'word_duel round_start', 10000);
    assert.equal(rStart.question.kind, 'word_duel');
    assert.equal('word' in rStart.question, false, 'word_duel must hide raw word over WS');
    assert.ok(rStart.question.pattern.includes('_'));

    // Guess a letter over real WebSocket
    wsBotHost.send(JSON.stringify({ type: 'word_duel_letter', roundIndex: 0, letter: 'E' }));
    const letterAck = await wsBotHost.waitFor(
      (m) => m.type === 'word_duel_letter_ack' || m.type === 'answer_ack',
      'word_duel letter ack'
    );
    assert.ok(letterAck);
  } finally {
    wsBotHost.close();
  }
});

console.log('\n===================================================================');
console.log(`📊 REAL WEBSOCKET BATTLE E2E RESULTS: ${passed}/${total} PASSED`);
console.log('===================================================================');
if (passed !== total) process.exit(1);
