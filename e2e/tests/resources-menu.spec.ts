import { test, expect, queryUrl, verses } from './support/fixtures';

/**
 * The Resources menu links to the standalone pages (see standalone-pages.spec.ts
 * for loading each of them). This checks the menu itself: that it lists them
 * and that Chronology (the timeline of events) opens its page.
 */

test.describe('Resources menu', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.3'));
    await expect(verses(page).first()).toBeVisible();
    await page.getByTitle('Resources powered by STEPBible').click();
  });

  test('lists the resource pages', async ({ page }) => {
    for (const name of ['Harmony of the Gospels', 'Miracles in the Bible', 'Names of God', 'Places in the Bible', 'People in the Bible', 'Chronology', 'Reading Plans']) {
      await expect(page.getByRole('link', { name, exact: true }), name).toBeVisible();
    }
  });

  test('Chronology opens the timeline of events', async ({ page }) => {
    // the resource pages open in a new tab
    const popup = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Chronology', exact: true }).click();
    const chronology = await popup;
    await expect(chronology).toHaveURL(/J_Chronology\/j_chronologySplit3\.html/);
    await expect(chronology.locator('iframe').first()).toBeAttached();
  });
});
