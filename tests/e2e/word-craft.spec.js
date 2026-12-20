// tests/e2e/word-craft.spec.js
// Playwright E2E verification across Mobile (360x640, 390x844) & PC (1280x720):
// - Full-screen dotted tabletop & tight center root clustering
// - Yellow chainable merged block ("creative") pops beside root, drags freely, and chains into "creatively"
// - Finalized non-chainable words ("creation", "creatively") stack neatly in the Right-Side CompletedTray (PC) / Tray Modal (Mobile)
// - Enlarged fill-in-the-blank clue card in sentence_gap levels + THPT trap rejection + viewport-fitting modals
import { test, expect } from '@playwright/test';

async function assertModalFitsViewport(page, modalTestId) {
  const dialog = page.locator(`[data-testid="${modalTestId}"] > div`);
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const vp = page.viewportSize();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 2);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 2);

  const closeBtn = page.getByTestId(`${modalTestId}-close`);
  await expect(closeBtn).toBeVisible();
  const closeBox = await closeBtn.boundingBox();
  expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(vp.height + 2);
  await closeBtn.click();
  await expect(dialog).toBeHidden();
}

for (const vp of [
  { name: 'Mobile-SE-360x640', width: 360, height: 640 },
  { name: 'Mobile-390x844', width: 390, height: 844 },
  { name: 'PC-1280x720', width: 1280, height: 720 },
]) {
  test(`3D Tabletop, Right CompletedTray, Chainable Block & Fill Clue (${vp.name})`, async ({ page }) => {
    const isDesktop = vp.width >= 768;
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/#word-craft', { waitUntil: 'domcontentloaded' });

    // 1. Full-screen tabletop + top-left Exit & Circular Hub button
    const tabletop = page.getByTestId('wc-tabletop');
    await expect(tabletop).toBeVisible();
    await expect(page.getByTestId('wc-exit-btn')).toBeVisible();
    await expect(page.getByTestId('wc-hub-btn')).toBeVisible();

    // 2. Finalized word (create + -ion -> creation) goes straight to CompletedTray (not blocking tabletop!)
    await page.locator('[data-tile-id="root:create"]').first().click();
    await page.locator('[data-tile-id="suf:-ion"]').first().click();

    if (isDesktop) {
      const tray = page.getByTestId('wc-completed-tray');
      await expect(tray).toBeVisible();
      await expect(tray.locator('[data-word="creation"]')).toBeVisible();
    } else {
      const mobileTrayBtn = page.getByTestId('wc-completed-tray-mobile-btn');
      await expect(mobileTrayBtn).toContainText('1');
    }

    // 3. Chainable merge (create + -ive -> yellow "creative") pops right beside root & is freely draggable!
    await page.locator('[data-tile-id="root:create"]').first().click();
    await page.locator('[data-tile-id="suf:-ive"]').first().click();
    const yellowCreative = page.locator('[data-merged="true"][data-tile-id="root:creative"]').first();
    await expect(yellowCreative).toBeVisible();

    // Drag yellow chainable block cleanly on the tabletop
    const beforeDrag = await yellowCreative.boundingBox();
    const sx = beforeDrag.x + beforeDrag.width / 2;
    const sy = beforeDrag.y + beforeDrag.height / 2;
    const targetX = sx > vp.width * 0.55 ? sx - 42 : sx + 42;
    const targetY = sy > 220 ? sy - 28 : sy + 28;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(targetX, targetY, { steps: 6 });
    await page.mouse.up();
    const afterDrag = await yellowCreative.boundingBox();
    expect(Math.hypot(afterDrag.x - beforeDrag.x, afterDrag.y - beforeDrag.y)).toBeGreaterThan(15);

    // Chain yellow "creative" + "-ly" -> finalized "creatively" moves straight into CompletedTray!
    await yellowCreative.click();
    await page.locator('[data-tile-id="suf:-ly"]').first().click();

    if (isDesktop) {
      const tray = page.getByTestId('wc-completed-tray');
      await expect(tray.locator('[data-word="creatively"]')).toBeVisible();
      await expect(tray.locator('[data-testid="wc-completed-word"]')).toHaveCount(2);
    } else {
      const mobileTrayBtn = page.getByTestId('wc-completed-tray-mobile-btn');
      await expect(mobileTrayBtn).toContainText('2');
      await mobileTrayBtn.click();
      await expect(page.locator('[data-testid="wc-completed-tray-modal"] [data-word="creatively"]')).toBeVisible();
      await assertModalFitsViewport(page, 'wc-completed-tray-modal');
    }

    // 4. Open Circular Hub Pop-up, verify 3 separate folders, switch to Chapter 3 Level 1 (fill-in-the-blank sentence!)
    await page.getByTestId('wc-hub-btn').click();
    await expect(page.locator('[data-testid="wc-hub-modal"] > div')).toBeVisible();
    await expect(page.getByTestId('wc-folder-thpt')).toBeVisible();
    await expect(page.getByTestId('wc-folder-thpt-9plus')).toBeVisible();
    await expect(page.getByTestId('wc-folder-ielts')).toBeVisible();
    await page.getByTestId('wc-select-level-lv_3_1').click();

    // Verify enlarged fill-in-the-blank clue pop-up is active and readable
    const clueCard = page.getByTestId('wc-clue-piece');
    await expect(clueCard).toHaveAttribute('data-fill-sentence', 'true');
    await expect(clueCard).toContainText('Students must');

    // 5. Verify THPT trap (do + a decision) rejected cleanly & bottom slide-up feedback fits viewport
    await page.locator('[data-tile-id="colL:do"]').first().click();
    await page.locator('[data-tile-id="colR:a_decision"]').first().click();
    const feedback = page.getByTestId('wc-feedback');
    await expect(feedback).toHaveAttribute('data-status', 'trap');
    await expect(feedback).toContainText('make a decision');
    const fbBox = await feedback.boundingBox();
    expect(fbBox.x).toBeGreaterThanOrEqual(-1);
    expect(fbBox.x + fbBox.width).toBeLessThanOrEqual(vp.width + 2);
    expect(fbBox.y + fbBox.height).toBeLessThanOrEqual(vp.height + 2);
    expect(fbBox.y).toBeGreaterThan(vp.height * 0.45);

    // 6. Fill correct answer (make + a decision) -> verifies answer fills into the gap & holds before advancing!
    await page.locator('[data-tile-id="colL:make"]').first().click();
    await page.locator('[data-tile-id="colR:a_decision"]').first().click();
    await expect(page.getByTestId('wc-filled-gap')).toHaveText('make a decision');
    // After the ~2.2s reveal delay, automatically advances to sentence 2 ("Scientists ...")
    await expect(clueCard).toContainText('Scientists', { timeout: 5000 });

    // 7. Switch to Voca IELTS folder and open an IELTS lesson
    await page.getByTestId('wc-hub-btn').click();
    await page.getByTestId('wc-folder-ielts').click();
    await expect(page.getByTestId('wc-folder-panel-ielts')).toBeVisible();
    await page.getByTestId('wc-select-level-lv_ielts_6').click();
    await expect(clueCard).toContainText('Carbon pricing');

    // 8. Verify all pop-ups fit viewport cleanly
    await page.getByTestId('wc-hub-btn').click();
    await page.getByTestId('wc-open-help').click();
    await assertModalFitsViewport(page, 'wc-help-modal');

    await page.getByTestId('wc-hub-btn').click();
    await page.getByTestId('wc-open-codex').click();
    await assertModalFitsViewport(page, 'wc-codex-modal');
  });
}
