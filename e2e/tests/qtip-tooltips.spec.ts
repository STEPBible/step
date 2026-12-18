import { test, expect, openPassage } from './support/fixtures';
import { openSearchDialog, submitSearch } from './support/search';

/**
 * Tooltips drawn by qTip (`js/jquery-extensions/jquery-qtip.js`, loaded lazily as the `qtip` module).
 *
 * qTip is an old, locally patched copy, so a jQuery upgrade can break it without anything else noticing: the
 * jQuery 3 upgrade made `.offset()` throw on `$(window)`, which qTip calls for every tooltip created with
 * `viewport: $(window)`. The tooltip then never appeared, but only in the minified page. Nothing else covers it:
 * the quick lexicon and the Strong's hover have their own code.
 *
 * Run these on the minified page (the default). The test fixture fails any test on an uncaught page error.
 */

const JOHN_1 = { versions: ['KJV'], reference: 'John.1' };

test.describe('qTip tooltips', () => {
  test('hovering a verse number opens the verse vocabulary popup, which closes when the mouse leaves', async ({
    page,
  }) => {
    const passage = await openPassage(page, JOHN_1);
    const popup = page.locator('.qtip.versePopup');
    await expect(popup.filter({ visible: true })).toHaveCount(0);

    await passage.locator('.verseNumber').first().hover();

    await expect(popup.filter({ visible: true })).toHaveCount(1);
    // The popup lists the verse's Strong's entries, so it must have real content, not an empty frame.
    await expect(popup.filter({ visible: true })).toContainText('G');

    await page.mouse.move(2, 500);
    await expect(popup.filter({ visible: true })).toHaveCount(0);
  });

  test('the popup is placed inside the window', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await passage.locator('.verseNumber').first().hover();

    const popup = page.locator('.qtip.versePopup').filter({ visible: true });
    await expect(popup).toHaveCount(1);
    const box = await popup.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  });

  test('hovering a heading in the search dialog explains that kind of search', async ({ page }) => {
    // search_selection.js attaches these with `viewport: $(window)`, the option that broke on jQuery 3.
    await openSearchDialog(page);
    await submitSearch(page, 'love');

    const popup = page.locator('.qtip.xrefPopup').filter({ visible: true });
    await expect(popup).toHaveCount(0);

    await page.locator('[class*="search_type_title_"]').filter({ visible: true }).first().hover();

    await expect(popup).toHaveCount(1);
    await expect(popup).toContainText('Search the exact word(s) in the selected Bible translation');

    await page.mouse.move(2, 500);
    await expect(popup).toHaveCount(0);
  });
});
