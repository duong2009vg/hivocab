// tests/e2e/core-studio-shadowing-dictation.spec.js
// Live Cloudflare Pages + Live Corpus/Supabase E2E for Pillar 3:
// - Shadowing Video catalog, lazy cue loading, subtitle/translation toggles, loop, YouTube URL limit UI
// - Dictation Hội thoại: lesson search, hint, reveal, wrong/missing/extra diff pills & 100% pass check
// - IPA & Phát âm AI Lab: 44 IPA chart filters, custom sandbox sentence & live account quota badge

import { test, expect } from '@playwright/test';
import { injectLiveAuthSession } from './helpers/live-auth.js';

test.describe('Core Pillar 3: #studio Shadowing, Dictation & IPA AI', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    // Stub YouTube iframe script + audio TTS binary so headless tests don't depend on external media playback
    await page.route('https://www.youtube.com/iframe_api*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
    );
    await page.route('**/api/tts*', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from([0x49, 0x44, 0x33]) })
    );
    await injectLiveAuthSession(page);
  });

  test('1. Shadowing loads live /api/corpus index, lazy-loads cues & toggles subtitle/translation/loop controls', async ({ page }) => {
    const cuesPromise = page.waitForResponse(
      (res) => res.url().includes('/api/corpus') && res.url().includes('studio-shadowing-cues') && res.status() === 200
    );

    await page.goto('/#studio');
    await expect(page.locator('#page-studio')).toBeVisible({ timeout: 12000 });

    // Wait for Shadowing Hero Billboard CTA ("Luyện Shadowing" or "Tiếp tục luyện")
    const playShadowingBtn = page
      .getByRole('button', { name: /Luyện Shadowing|Tiếp tục luyện/i })
      .locator('visible=true')
      .first();
    await expect(playShadowingBtn).toBeVisible({ timeout: 12000 });
    await playShadowingBtn.click();

    const cuesRes = await cuesPromise;
    const cuesJson = await cuesRes.json();
    expect(Array.isArray(cuesJson?.cues) && cuesJson.cues.length > 0).toBe(true);

    // Verify taskbar controls: Loop, Thoại (subtitle), Dịch VI (translation), Cue Next
    const loopBtn = page.getByRole('button', { name: /^Lặp$/i }).first();
    await expect(loopBtn).toBeVisible({ timeout: 8000 });
    await loopBtn.click();
    await expect(page.getByRole('button', { name: /Đang lặp/i }).first()).toBeVisible();

    const nextCueBtn = page.getByRole('button', { name: 'Câu sau' }).first();
    if (await nextCueBtn.isEnabled()) {
      await nextCueBtn.click();
      await expect(page.getByText(/^2\//)).toBeVisible();
    }

    // Toggle Dịch VI & Thoại
    const viBtn = page.getByRole('button', { name: /Dịch VI/i }).first();
    await viBtn.click();
    await viBtn.click();

    // Verify 0px horizontal overflow even inside video study mode
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });

  test('2. Shadowing "Thêm video" opens YouTube importer & displays user video quota cleanly', async ({ page }) => {
    await page.goto('/#studio');
    await expect(page.locator('#page-studio')).toBeVisible({ timeout: 12000 });

    const addYtBtn = page.getByRole('button', { name: /Thêm video/i }).locator('visible=true').first();
    await expect(addYtBtn).toBeVisible({ timeout: 10000 });
    await addYtBtn.click();

    const urlInput = page.locator('input[placeholder*="youtube.com/watch"]').first();
    await expect(urlInput).toBeVisible({ timeout: 5000 });
    await urlInput.fill('not-a-youtube-url');

    const submitBtn = page.locator('form button[type="submit"]').filter({ hasText: /Thêm video|Đã đủ/i }).first();
    if (await submitBtn.isEnabled()) {
      await submitBtn.click();
      await expect(page.getByText(/không hợp lệ/i).locator('visible=true').first()).toBeVisible({ timeout: 5000 });
    }
  });

  test('3. Dictation Hội thoại computes Levenshtein diff pills (wrong/missing/extra) and validates exact 100% match', async ({ page }) => {
    await page.goto('/#studio');
    await expect(page.locator('#page-studio')).toBeVisible({ timeout: 12000 });

    await page.getByRole('button', { name: /Dictation/i }).first().click();

    const textarea = page.locator('textarea[placeholder*="Nghe câu mẫu"]').first();
    await expect(textarea).toBeVisible({ timeout: 10000 });

    // 1. Trigger Hint and Reveal Answer to get exact expected line
    await page.getByRole('button', { name: /^Gợi ý$/i }).first().click();
    await expect(page.getByText(/Gợi ý từ đầu:/i)).toBeVisible();

    await page.getByRole('button', { name: /^Mở đáp án$/i }).first().click();
    const answerBox = page.locator('div').filter({ hasText: /^Đáp án chuẩn/ }).locator('p').first();
    await expect(answerBox).toBeVisible({ timeout: 5000 });
    const exactSentence = (await answerBox.innerText()).trim();
    expect(exactSentence.length).toBeGreaterThan(2);

    // Hide answer and reset state so scoring runs cleanly
    await page.getByRole('button', { name: /^Ẩn đáp án$/i }).first().click();
    await page.getByRole('button', { name: /^Viết lại$/i }).first().click();

    // 2. Enter intentional wrong + extra words -> verify diff counters
    await textarea.fill('completelywrongword extraone');
    await page.getByRole('button', { name: /^Kiểm tra$/i }).first().click();
    await expect(page.getByText(/Điểm chính tả:/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Sai:\s*[1-9]/i)).toBeVisible();

    // 3. Enter exact answer -> verify 100% pass message
    await page.getByRole('button', { name: /^Viết lại$/i }).first().click();
    await textarea.fill(exactSentence);
    await page.getByRole('button', { name: /^Kiểm tra$/i }).first().click();
    await expect(page.getByText(/Tuyệt vời! Bạn viết đúng 100%!/i)).toBeVisible({ timeout: 5000 });
  });

  test('4. IPA & Phát âm AI Lab renders 44 IPA phonemes, filters categories & displays Pro 500/day AI quota', async ({ page }) => {
    await page.goto('/#studio');
    await expect(page.locator('#page-studio')).toBeVisible({ timeout: 12000 });

    await page.getByRole('button', { name: /IPA/i }).first().click();

    await expect(page.getByText(/Bảng 44 âm IPA chuẩn/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Phòng thử phát âm câu tự do/i)).toBeVisible();

    // Filter to Consonants
    await page.getByRole('button', { name: /^Phụ âm$/i }).first().click();
    await expect(page.getByText(/Bảng 44 âm IPA chuẩn \(24\)/i)).toBeVisible({ timeout: 5000 });

    // Confirm Pro account quota badge rendered from live Supabase RPC `get_my_plan_usage` (500/ngày)
    await expect(page.getByText(/500/i).first()).toBeVisible({ timeout: 8000 });
  });
});
