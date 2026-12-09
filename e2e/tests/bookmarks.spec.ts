import { test, expect, firstPanel, nextChapter, queryUrl, referenceButton, verses } from './support/fixtures';
import type { Page } from '@playwright/test';

/**
 * Bookmarks and recent texts (top menu → Bookmarks). Passages you move to
 * inside the app are listed under "Recent"; pinning one moves it to "Pinned".
 * Everything is kept in the browser's localStorage, so each test starts with
 * empty storage (a new browser context) and nothing leaks between tests.
 *
 * Note: only in-app moves are recorded (chapter arrows, pickers). A passage
 * that is simply loaded from a URL is not added to Recent.
 */

const sidebar = (page: Page) => page.locator('#sidebar');
const item = (page: Page, text: string) => sidebar(page).getByRole('listitem').filter({ hasText: text });
const pin = (page: Page, text: string) => item(page, text).getByTitle('Save for future use and send to top');
const unpin = (page: Page, text: string) => item(page, text).getByTitle('Remove from pinned items');

/** Open John 3, then step to John 4 and John 5 with the chapter arrow. */
async function visitThreeChapters(page: Page) {
  await page.goto(queryUrl('version=KJV@reference=John.3'));
  await expect(verses(page).first()).toBeVisible();
  for (const ref of ['Joh 4', 'Joh 5']) {
    await nextChapter(page).first().click();
    await expect(page.getByRole('button', { name: new RegExp(`^${ref}`) })).toBeVisible();
  }
}

async function openBookmarks(page: Page) {
  await page.getByTitle('Bookmarks and recent texts').click();
  await expect(sidebar(page)).toContainText('Pinned bookmarks');
}

test.describe('bookmarks and recent texts', () => {
  test('is empty when nothing has been visited', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.3'));
    await openBookmarks(page);
    await expect(sidebar(page)).toContainText('Recent');
    await expect(sidebar(page).getByRole('listitem').filter({ hasText: 'KJV' })).toHaveCount(0);
  });

  test('lists passages visited in the app, newest first', async ({ page }) => {
    await visitThreeChapters(page);
    await openBookmarks(page);

    const entries = sidebar(page).getByRole('listitem').filter({ hasText: 'KJV' });
    await expect(entries.first()).toContainText('Joh 5');
    await expect(entries.nth(1)).toContainText('Joh 4');
  });

  test('pinning an item moves it under Pinned, unpinning moves it back', async ({ page }) => {
    await visitThreeChapters(page);
    await openBookmarks(page);

    await pin(page, 'Joh 4').click();
    await expect(unpin(page, 'Joh 4')).toBeVisible();
    // pinned items are listed above the recent ones
    await expect(sidebar(page).getByRole('listitem').filter({ hasText: 'KJV' }).first()).toContainText('Joh 4');

    await unpin(page, 'Joh 4').click();
    await expect(pin(page, 'Joh 4')).toBeVisible();
  });

  test('an item can be removed from the list', async ({ page }) => {
    await visitThreeChapters(page);
    await openBookmarks(page);

    await item(page, 'Joh 4').getByTitle('Remove item from list').click();
    await expect(item(page, 'Joh 4')).toHaveCount(0);
    await expect(item(page, 'Joh 5')).toBeVisible();
  });

  test('clicking an item shows that passage again', async ({ page }) => {
    await visitThreeChapters(page);
    await openBookmarks(page);

    await item(page, 'Joh 4').getByText('Joh 4').click();
    // (the address bar still shows the previous chapter after this; not asserted)
    await expect(firstPanel(page)).toContainText('CHAPTER 4.');
    await expect(firstPanel(page)).toContainText('Samaria');
  });

  test('pinned and recent items are still there after a reload', async ({ page }) => {
    await visitThreeChapters(page);
    await openBookmarks(page);
    await pin(page, 'Joh 4').click();
    await expect(unpin(page, 'Joh 4')).toBeVisible();
    await page.waitForLoadState('networkidle');

    await page.reload();
    await openBookmarks(page);
    await expect(unpin(page, 'Joh 4')).toBeVisible();
    await expect(item(page, 'Joh 5')).toBeVisible();
  });
});
