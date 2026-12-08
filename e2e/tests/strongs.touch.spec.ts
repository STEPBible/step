import type { Locator, Page } from '@playwright/test';
import { test, expect, openPassage, wordsWithStrong, withClass, quickLexicon } from './support/fixtures';

/**
 * Touch behaviour of Strong's-tagged words (mobile-chromium project only).
 *
 * STEP ignores touches shorter than TOUCH_DURATION (50ms, step_constants.js) so
 * that scrolling doesn't trigger the lexicon. Playwright's tap() is instant, so
 * these tests send real touch events through the Chrome DevTools protocol and
 * hold them for a set time.
 */
const JOHN_1 = { versions: ['KJV'], reference: 'John.1' };
const HOVER_CLASS = 'primaryLightBg';

async function touch(page: Page, target: Locator, holdMs: number) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('touch target has no bounding box');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await page.waitForTimeout(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test.describe("Strong's touch", () => {
  test('STEP detects the device as touch', async ({ page }) => {
    await openPassage(page, JOHN_1);
    expect(await page.evaluate(() => (window as any).step.touchDevice)).toBe(true);
  });

  test('a held touch opens the quick lexicon and highlights matching words', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    const and = wordsWithStrong(passage, 'G2532');

    await touch(page, and.nth(2), 200);

    await expect(quickLexicon(page)).toBeVisible();
    await expect(quickLexicon(page)).toContainText('and (kai');
    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(await and.count());
  });

  test('a very short touch (likely the start of a scroll) does nothing', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);

    await touch(page, wordsWithStrong(passage, 'G2316').first(), 5);

    await page.waitForTimeout(1500);
    await expect(quickLexicon(page)).toHaveCount(0);
    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(0);
  });

  test('mouse hover handlers stay inactive on touch devices', async ({ page }) => {
    // addStrongHandlers' hover() returns early when step.touchDevice is true,
    // so a synthetic mouseover must not open anything.
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().dispatchEvent('mouseover');
    await wordsWithStrong(passage, 'G2532').first().dispatchEvent('mouseenter');

    await page.waitForTimeout(1500);
    await expect(quickLexicon(page)).toHaveCount(0);
  });
});
