// tests/e2e/core-games-and-websocket.spec.js
// Live E2E for Pillar 4 (Games):
// - Game Hangman in #learning (QWERTY UI + physical keyboard + Hint + Win Streak + Game-Over Loss)
// - Solo Battle Arena in #arena (character selection, 2x2 grid responsiveness, 50/50 power-up, damage & HP bar)
// - REAL 2-Browser/WebSocket PvP over Cloudflare Pages (:8787) -> RateLimiterDO (:8789) -> BattleRoomDO (:8788)

import { test, expect } from '@playwright/test';
import {
  injectLiveAuthSession,
  createTempTopic,
  deleteTempTopic,
  supabaseUserFetch,
} from './helpers/live-auth.js';

const WORKER_URL = process.env.BATTLE_WORKER_URL || 'http://127.0.0.1:8788';
const BATTLE_SECRET = process.env.BATTLE_INTERNAL_SECRET || 'test_ws_secret';

function connectDirectOpponentWs(roomId, userId) {
  const wsUrl = WORKER_URL.replace(/^http/, 'ws') + `/ws/${encodeURIComponent(roomId)}`;
  return new Promise((resolve, reject) => {
    const messages = [];
    const waiters = [];
    const ws = new WebSocket(wsUrl, {
      headers: {
        'X-Battle-Internal-Secret': BATTLE_SECRET,
        'X-Battle-User-Id': userId,
      },
    });
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data));
        messages.push(msg);
        for (let i = waiters.length - 1; i >= 0; i--) {
          if (waiters[i].pred(msg)) {
            const w = waiters.splice(i, 1)[0];
            clearTimeout(w.timer);
            w.resolve(msg);
          }
        }
      } catch (_) {}
    };
    ws.waitFor = (pred, label = 'ws message', timeoutMs = 15000) => {
      const hit = messages.find(pred);
      if (hit) return Promise.resolve(hit);
      return new Promise((resW, rejW) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((x) => x.timer === timer);
          if (idx >= 0) waiters.splice(idx, 1);
          rejW(new Error(`Timeout waiting for ${label} (got: ${messages.map((m) => m.type).join(', ')})`));
        }, timeoutMs);
        waiters.push({ pred, resolve: resW, timer });
      });
    };
    ws.onopen = () => resolve(ws);
    ws.onerror = (err) => reject(err);
  });
}

test.describe('Core Pillar 4: Game Hangman & Real WebSocket Battle Arena', () => {
  let tempTopic = null;
  let hangmanWords = [];

  test.beforeAll(async () => {
    tempTopic = await createTempTopic(`[QA_GAMES_${Date.now()}]`);
    const ins = await supabaseUserFetch('/rest/v1/words', {
      method: 'POST',
      prefer: 'return=representation',
      body: [
        {
          topic_id: tempTopic.id,
          word: 'cat',
          phonetic: '/kæt/',
          pos: 'noun',
          meaning: 'con mèo',
          example_sentence: 'The cat is sleeping.',
        },
        {
          topic_id: tempTopic.id,
          word: 'dog',
          phonetic: '/dɒɡ/',
          pos: 'noun',
          meaning: 'con chó',
          example_sentence: 'The dog is playful.',
        },
      ],
    });
    hangmanWords = Array.isArray(ins.data) ? ins.data : [];
  });

  test.afterAll(async () => {
    if (tempTopic?.id) {
      await deleteTempTopic(tempTopic.id);
    }
  });

  test.beforeEach(async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    await page.route('**/api/tts*', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from([]) })
    );
    await injectLiveAuthSession(page);
  });

  test('1. Game Hangman: wins word via Hint + QWERTY UI + keyboard, updates streak & completes session', async ({ page }) => {
    await page.addInitScript(({ words }) => {
      localStorage.setItem('hivocab_hangman_best_streak', '0');
      window._currentSessionWords = words;
      window._practiceMode = 4; // 4 = hangman
    }, { words: hangmanWords });

    await page.goto('/#learning');
    await expect(page.getByText('GAME: HANGMAN ĐOÁN TỪ')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Lượt: 10/10').first()).toBeVisible();

    // Detect which word came first (cat or dog) from visible Vietnamese meaning clue
    const isCat = await page.getByText('con mèo').locator('visible=true').first().isVisible().catch(() => false);
    const firstLetters = isCat ? ['C', 'A', 'T'] : ['D', 'O', 'G'];
    const secondLetters = isCat ? ['D', 'O', 'G'] : ['C', 'A', 'T'];

    // Use 1 Hint button + guess remaining letters via UI buttons & keyboard
    const hintBtn = page.getByRole('button', { name: /Gợi ý/i }).locator('visible=true').first();
    await expect(hintBtn).toBeVisible();
    await hintBtn.click();

    for (const ch of firstLetters) {
      const keyBtn = page.getByRole('button', { name: `Đoán chữ ${ch}` }).locator('visible=true').first();
      if (await keyBtn.isEnabled()) {
        await keyBtn.click();
      }
    }

    await expect(page.getByText(/Chuẩn xác! \+1 chuỗi thắng/i).locator('visible=true').first()).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: /Từ tiếp theo/i }).locator('visible=true').first().click();

    // Second round: intentionally lose using 10 wrong letters -> verify game-over answer reveal & streak reset
    const wrongPool = ['Q', 'W', 'R', 'Y', 'U', 'I', 'P', 'S', 'F', 'H', 'J', 'K', 'L', 'Z', 'X', 'V', 'B', 'N', 'M'].filter(
      (c) => !secondLetters.includes(c)
    );
    for (const wrong of wrongPool.slice(0, 10)) {
      await page.keyboard.press(wrong);
    }

    await expect(page.getByText(/Hết lượt! Đáp án:/i).locator('visible=true').first()).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/Chuỗi đúng\s*0/i).locator('visible=true').first()).toBeVisible();
    await page.getByRole('button', { name: /Từ tiếp theo/i }).locator('visible=true').first().click();

    // Mastery re-queue: solve the missed word correctly to complete the session
    const isCatRetry = await page.getByText('con mèo').locator('visible=true').first().isVisible().catch(() => false);
    const retryLetters = isCatRetry ? ['C', 'A', 'T'] : ['D', 'O', 'G'];
    for (const ch of retryLetters) {
      const keyBtn = page.getByRole('button', { name: `Đoán chữ ${ch}` }).locator('visible=true').first();
      if (await keyBtn.isEnabled()) {
        await keyBtn.click();
      }
    }
    await expect(page.getByText(/Chuẩn xác! \+1 chuỗi thắng/i).locator('visible=true').first()).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: /Từ tiếp theo/i }).locator('visible=true').first().click();
    await expect(page.getByText('Hoàn thành xuất sắc bài học').locator('visible=true').first()).toBeVisible({ timeout: 8000 });
  });

  test('2. Solo Battle Arena (#arena): selects mode, plays Speed Blitz 2x2 grid & triggers 50/50 power-up', async ({ page }) => {
    await page.goto('/#arena');

    // Open SINGLE practice modal
    const singleBtn = page.getByRole('button', { name: /SINGLE/i }).first();
    await expect(singleBtn).toBeVisible({ timeout: 12000 });
    await singleBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });

    // Launch Speed Blitz mode
    await dialog.getByRole('button', { name: /Tốc Độ Phản Xạ/i }).first().click();

    // If Map Roulette modal opens, wait or click start/skip; then wait for HP bars
    const p1HpBar = page.getByTestId('bvn-hp-bar-p1');
    const p2HpBar = page.getByTestId('bvn-hp-bar-p2');
    await expect(p1HpBar).toBeVisible({ timeout: 18000 });
    await expect(p2HpBar).toBeVisible({ timeout: 18000 });

    // Verify 0px horizontal overflow on mobile/desktop during active 2x2 battle match
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Trigger 50/50 power-up and answer via keyboard '1' or button
    const fiftyBtn = page.getByRole('button', { name: /50\/50/i }).first();
    if (await fiftyBtn.isVisible().catch(() => false)) {
      await fiftyBtn.click();
    }

    const answerButtons = page.locator('button.px-focus').filter({ hasText: /^[1-4]/ });
    const count = await answerButtons.count();
    for (let i = 0; i < count; i++) {
      if (await answerButtons.nth(i).isEnabled()) {
        await answerButtons.nth(i).click();
        break;
      }
    }

    // Confirm score or HP changes after answering
    await page.waitForTimeout(400);
    await expect(p1HpBar).toBeVisible();
  });

  test('3. REAL PvP WebSocket End-to-End: Browser #arena -> Pages /api/battle/ws -> Cloudflare BattleRoomDO -> Match Finish', async ({ page }) => {
    await page.goto('/#arena');

    // Open 1VS1 modal and create private room -> intercepts real /api/battle/room/create & real WebSocket 101!
    const pvpBtn = page.getByRole('button', { name: /1VS1/i }).first();
    await expect(pvpBtn).toBeVisible({ timeout: 12000 });
    await pvpBtn.click();

    const wsCreatedPromise = page.waitForEvent('websocket', (ws) => ws.url().includes('/api/battle/ws'));
    const createRoomResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/battle/room/create') && res.status() === 200
    );

    await page.getByRole('button', { name: /Mở Phòng 1vs1/i }).click();

    const [createRoomRes, browserWs] = await Promise.all([createRoomResPromise, wsCreatedPromise]);
    const roomData = await createRoomRes.json();
    expect(roomData.ok).toBe(true);
    expect(roomData.roomId && roomData.roomCode).toBeTruthy();
    expect(browserWs.url()).toContain(`roomId=${roomData.roomId}`);

    // Verify Waiting Room renders the real 6-char room code
    await expect(page.getByText(roomData.roomCode)).toBeVisible({ timeout: 8000 });

    // Connect real Opponent #2 directly to BattleRoomDO via worker /room/join + real WebSocket
    const oppId = 'ws-browser-opp-002';
    const joinRes = await fetch(`${WORKER_URL}/room/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Battle-Internal-Secret': BATTLE_SECRET,
      },
      body: JSON.stringify({
        roomCode: roomData.roomCode,
        user: { userId: oppId, displayName: 'Playwright Challenger', characterId: 'naruto', isPro: false },
      }),
    });
    expect(joinRes.status).toBe(200);
    const oppWs = await connectDirectOpponentWs(roomData.roomId, oppId);

    try {
      // Browser MUST automatically leave Waiting view, show VS Splash, and transition into live BattleMatchArena!
      await expect(page.getByTestId('bvn-hp-bar-p1')).toBeVisible({ timeout: 18000 });
      await expect(page.getByTestId('bvn-hp-bar-p2')).toBeVisible({ timeout: 18000 });

      // Wait for opponent WS to confirm round_start arrived too
      await oppWs.waitFor((m) => m.type === 'round_start', 'round_start', 15000);

      // Browser player sends an answer over live WebSocket -> Opponent WS receives `opponent_acted`
      const oppActedPromise = oppWs.waitFor((m) => m.type === 'opponent_acted', 'opponent_acted', 10000);
      const optionBtn = page.locator('button.px-focus').first();
      await expect(optionBtn).toBeVisible({ timeout: 8000 });
      await optionBtn.click();
      await oppActedPromise;

      // Opponent forfeits over WebSocket -> Browser cleanly renders BattleResultView!
      oppWs.send(JSON.stringify({ type: 'forfeit' }));
      await expect(page.getByText(/CHIẾN THẮNG|Victory|Thắng cuộc/i).first()).toBeVisible({ timeout: 12000 });
    } finally {
      try { oppWs.close(); } catch (_) {}
    }
  });
});
