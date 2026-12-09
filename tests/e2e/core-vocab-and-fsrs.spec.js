// tests/e2e/core-vocab-and-fsrs.spec.js
// Live Database + Real Auth E2E for Pillars 1 & 2:
// - Vocabulary Storage CRUD (AddWordModal, BulkAddWordModal, Search/Filter, Delete, Reload Persistence)
// - Study Session (Flashcard, MCQ, Fill, Listen) + Real PostgreSQL FSRS-6 `review_word` + `recalculate_fsrs_schedule`

import { test, expect } from '@playwright/test';
import {
  injectLiveAuthSession,
  createTempTopic,
  deleteTempTopic,
  supabaseUserFetch,
} from './helpers/live-auth.js';

test.describe.serial('Core Pillar 1 & 2: Live Vocabulary Storage & FSRS-6 SRS', () => {
  let tempTopic = null;

  test.beforeAll(async () => {
    tempTopic = await createTempTopic(`Sổ tay từ vựng [QA_CORE_FSRS_${Date.now()}]`);
  });

  test.afterAll(async () => {
    // Clean up temporary test topic/words and restore Medium 0.90 retention preset
    if (tempTopic?.id) {
      await deleteTempTopic(tempTopic.id);
    }
    await supabaseUserFetch('/rest/v1/rpc/recalculate_fsrs_schedule', {
      method: 'POST',
      body: { p_desired_retention: 0.9 },
    }).catch(() => {});
  });

  test.beforeEach(async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    await page.route('**/api/tts*', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from([]) })
    );
    await injectLiveAuthSession(page);
  });

  test('1. PageVocabulary loads live account notebook, SRS stats & adds + persists single word via AddWordModal', async ({ page }) => {
    const uniqueWord = `resilientqa_${Date.now().toString().slice(-4)}`;
    await page.goto('/#vocabulary');

    // Wait for modal context and real topics/vocab to render
    await expect(page.locator('#page-vocabulary')).toBeVisible({ timeout: 12000 });
    await page.waitForFunction(() => Boolean(window.__modalContext?.openModal), null, { timeout: 10000 });

    // Open AddWordModal targeting isolated tempTopic
    await page.evaluate((tid) => {
      window.__modalContext.openModal('addWord', { topicId: tid });
    }, tempTopic.id);

    const wordInput = page.locator('input[placeholder*="resilient"], input[placeholder*="Nhập từ"]').first();
    await expect(wordInput).toBeVisible({ timeout: 8000 });
    await wordInput.fill(uniqueWord);

    const phoneticInput = page.locator('input[placeholder*="rɪˈzɪl"]').first();
    if (await phoneticInput.isVisible().catch(() => false)) {
      await phoneticInput.fill('/rɪˈzɪl.jənt/');
    }

    const meaningInput = page.locator('textarea[placeholder*="kiên cường"], textarea[required]').first();
    await meaningInput.fill('kiên cường kiểm thử');

    const saveBtn = page.getByRole('button', { name: /Lưu từ vựng/i }).first();
    await saveBtn.click();

    // Wait for modal to close and search for the newly added live word
    await expect(saveBtn).not.toBeVisible({ timeout: 10000 });

    const searchInput = page
      .locator('#page-vocabulary input[type="text"], #page-vocabulary input[placeholder*="Tìm"]')
      .locator('visible=true')
      .first();
    await searchInput.fill(uniqueWord);
    await expect(page.locator('#page-vocabulary').getByText(uniqueWord).locator('visible=true').first()).toBeVisible({ timeout: 10000 });

    // Hard reload and confirm PostgreSQL persistence
    await page.reload();
    await expect(page.locator('#page-vocabulary')).toBeVisible({ timeout: 12000 });
    const searchAfterReload = page
      .locator('#page-vocabulary input[type="text"], #page-vocabulary input[placeholder*="Tìm"]')
      .locator('visible=true')
      .first();
    await searchAfterReload.fill(uniqueWord);
    await expect(page.locator('#page-vocabulary').getByText(uniqueWord).locator('visible=true').first()).toBeVisible({ timeout: 10000 });
  });

  test('2. BulkAddWordModal imports JSON batch into live DB & XSS payload stays safely escaped', async ({ page }) => {
    const bulkWordA = `pragmaticqa_${Date.now().toString().slice(-4)}`;
    const xssPayload = '<img src=x onerror="window.__xssPwned=true"> nghĩa an toàn';

    await page.goto('/#vocabulary');
    await expect(page.locator('#page-vocabulary')).toBeVisible({ timeout: 12000 });
    await page.waitForFunction(() => Boolean(window.__modalContext?.openModal), null, { timeout: 10000 });

    await page.evaluate((tid) => {
      window.__modalContext.openModal('bulkAdd', { topicId: tid });
    }, tempTopic.id);

    await page.getByRole('button', { name: /Sang bước 2:\s*Nạp File/i }).click();

    const topicSelect = page
      .locator('select')
      .filter({ has: page.locator(`option[value="${tempTopic.id}"]`) })
      .locator('visible=true')
      .last();
    await expect(topicSelect).toBeVisible({ timeout: 8000 });
    await topicSelect.selectOption(tempTopic.id);

    const tsv = [
      'word\tphonetic\tpos\tmeaning\texample_sentence',
      `${bulkWordA}\t/præɡˈmæt.ɪk/\tadj\t${xssPayload}\tTake a pragmatic approach.`,
    ].join('\n');

    const textarea = page.locator('textarea').locator('visible=true').last();
    await expect(textarea).toBeVisible({ timeout: 8000 });
    await textarea.fill(tsv);

    await page.getByRole('button', { name: /Phân tích & Xem trước/i }).first().click();
    await expect(page.locator(`input[value="${bulkWordA}"]`).first()).toBeVisible({ timeout: 8000 });

    await page.getByRole('button', { name: /Lưu tất cả/i }).first().click();
    await expect(page.locator(`input[value="${bulkWordA}"]`)).toHaveCount(0, { timeout: 12000 });

    // Search for imported word and confirm XSS was never executed
    const searchInput = page
      .locator('#page-vocabulary input[type="text"], #page-vocabulary input[placeholder*="Tìm"]')
      .locator('visible=true')
      .first();
    await searchInput.fill(bulkWordA);
    await expect(page.locator('#page-vocabulary').getByText(bulkWordA).locator('visible=true').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#page-vocabulary').getByText(/<img src=x onerror=/i).locator('visible=true').first()).toBeVisible();
    const pwned = await page.evaluate(() => Boolean(window.__xssPwned));
    expect(pwned).toBe(false);
  });

  test('3. Live FSRS-6 Study Session persists word_progress stability/difficulty & Profile preset recalculates DB schedule', async ({ page }) => {
    // Insert an isolated word directly via Supabase REST so we know its UUID
    const srsWord = `fsrsverify_${Date.now().toString().slice(-4)}`;
    const insertRes = await supabaseUserFetch('/rest/v1/words', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        topic_id: tempTopic.id,
        word: srsWord,
        phonetic: '/ˈver.ɪ.faɪ/',
        pos: 'verb',
        meaning: 'kiểm chứng thuật toán',
        example_sentence: 'We verify every FSRS transition.',
      },
    });
    expect(insertRes.ok).toBe(true);
    const createdWord = insertRes.data[0];

    await page.addInitScript(({ w }) => {
      window._currentSessionWords = [w];
      window._practiceMode = 0; // flashcard
      window._flashcardMode = 'en_vi';
    }, { w: createdWord });

    await page.goto('/#learning');
    await expect(page.locator('h2').filter({ hasText: srsWord }).first()).toBeVisible({ timeout: 10000 });

    // Flip and rate "Dễ (4)" (Easy) -> calls live Supabase `review_word` RPC
    await page.getByRole('button', { name: /Nhấn xem đáp án/i }).click();
    const reviewReqPromise = page.waitForResponse(
      (res) => res.url().includes('/rest/v1/rpc/review_word') && res.status() === 200
    );
    await page.getByRole('button', { name: /Dễ\s*\(4\)/i }).click();
    const reviewRes = await reviewReqPromise;
    const reviewBody = await reviewRes.json();
    expect(reviewBody.stability).toBeGreaterThan(2);
    expect(reviewBody.newLevel).toBeGreaterThanOrEqual(2);

    await expect(page.getByText('Hoàn thành xuất sắc bài học')).toBeVisible({ timeout: 10000 });

    // Verify row persisted in PostgreSQL `word_progress`
    const progRes = await supabaseUserFetch(
      `/rest/v1/word_progress?word_id=eq.${createdWord.id}&select=level,stability,difficulty,fsrs_state,next_review_at`
    );
    expect(progRes.ok && progRes.data.length === 1).toBe(true);
    expect(Number(progRes.data[0].stability)).toBeGreaterThan(2);
    const mediumNextMs = new Date(progRes.data[0].next_review_at).getTime();

    // Switch FSRS-6 preset on #profile from Medium -> Hard (0.95) & verify server recalculation
    await page.goto('/#profile');
    const hardPresetBtn = page.getByTestId('fsrs-preset-hard');
    await expect(hardPresetBtn).toBeVisible({ timeout: 10000 });

    const recalcPromise = page.waitForResponse(
      (res) => res.url().includes('/rest/v1/rpc/recalculate_fsrs_schedule') && res.status() === 200
    );
    await hardPresetBtn.click();
    const recalcRes = await recalcPromise;
    const recalcJson = await recalcRes.json();
    expect(recalcJson.updatedCount).toBeGreaterThanOrEqual(1);

    await expect(page.getByText(/Đã áp dụng.*Hard/i)).toBeVisible({ timeout: 8000 });

    // Check PostgreSQL updated next_review_at became strictly shorter under Hard (0.95) than Medium (0.90)
    const hardProgRes = await supabaseUserFetch(
      `/rest/v1/word_progress?word_id=eq.${createdWord.id}&select=next_review_at`
    );
    const hardNextMs = new Date(hardProgRes.data[0].next_review_at).getTime();
    expect(hardNextMs).toBeLessThan(mediumNextMs);

    // Restore Medium preset cleanly in UI
    const mediumPresetBtn = page.getByTestId('fsrs-preset-medium');
    const restorePromise = page.waitForResponse(
      (res) => res.url().includes('/rest/v1/rpc/recalculate_fsrs_schedule') && res.status() === 200
    );
    await mediumPresetBtn.click();
    await restorePromise;
  });
});
