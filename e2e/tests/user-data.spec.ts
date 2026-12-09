import { test, expect, queryUrl, nextChapter, verses } from './support/fixtures';
import { loadStorageFixture, readStorage, seedStorage } from './support/storage';
import type { Page } from '@playwright/test';

/**
 * A returning visitor's saved data must survive. The browser already holds
 * bookmarks, settings and sidebar state written by an earlier session
 * (fixtures/user-data/returning-user.json, in the format STEP writes today);
 * opening the app must show them, and using the app must not lose them.
 *
 * Guards upgrades of the storage layer (Backbone.localStorage) and the code
 * that reads these records.
 */

const sidebar = (page: Page) => page.locator('#sidebar');
const cookieNotice = (page: Page) => page.getByText('Everyone uses cookies');

const HISTORY_IDS = [
  '11111111-1111-4111-8111-111111111111', // pinned: Rom 8
  '22222222-2222-4222-8222-222222222222', // Psa 23
  '33333333-3333-4333-8333-333333333333', // Joh 3
];

test.describe('saved user data', () => {
  test.beforeEach(async ({ page }) => {
    await seedStorage(page, loadStorageFixture('returning-user'));
    await page.goto(queryUrl('version=KJV@reference=Gen.1'));
    await expect(verses(page).first()).toBeVisible();
  });

  test('saved bookmarks are listed: pinned first, then recent', async ({ page }) => {
    await page.getByTitle('Bookmarks and recent texts').click();
    const entries = sidebar(page).getByRole('listitem').filter({ hasText: 'KJV' });
    await expect(entries).toHaveCount(3);
    await expect(entries.nth(0)).toContainText('Rom 8');
    await expect(entries.nth(0).getByTitle('Remove from pinned items')).toBeVisible();
    await expect(entries.nth(1)).toContainText('Psa 23'); // most recently used first
    await expect(entries.nth(2)).toContainText('Joh 3');
  });

  test('a saved bookmark still opens its passage', async ({ page }) => {
    await page.getByTitle('Bookmarks and recent texts').click();
    await sidebar(page).getByRole('listitem').filter({ hasText: 'Rom 8' }).getByText('Rom 8').click();
    await expect(page.locator('.passageContainer[passage-id="0"]')).toContainText('no condemnation');
  });

  test('saved settings are honoured (the cookie notice stays dismissed)', async ({ page }) => {
    await expect(cookieNotice(page)).toBeHidden();
  });

  test('using the app keeps the saved records and adds new ones', async ({ page }) => {
    await nextChapter(page).first().click();
    await expect(page.locator('.passageContainer[passage-id="0"]')).toContainText('CHAPTER 2.');

    await page.getByTitle('Bookmarks and recent texts').click();
    await expect(sidebar(page).getByRole('listitem').filter({ hasText: 'Gen 2' })).toBeVisible();
    for (const text of ['Rom 8', 'Psa 23', 'Joh 3']) {
      await expect(sidebar(page).getByRole('listitem').filter({ hasText: text }), text).toBeVisible();
    }

    const storage = await readStorage(page);
    const index = storage['history-searches'].split(',');
    for (const id of HISTORY_IDS) {
      expect(index, 'saved id still in the index').toContain(id);
      expect(storage[`history-searches-${id}`], 'saved record still stored').toBeTruthy();
    }
    expect(JSON.parse(storage[`history-searches-${HISTORY_IDS[0]}`]).favourite, 'still pinned').toBe(true);
  });

  test('saved records are still there after a reload', async ({ page }) => {
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(verses(page).first()).toBeVisible();
    await page.getByTitle('Bookmarks and recent texts').click();
    await expect(sidebar(page).getByRole('listitem').filter({ hasText: 'Rom 8' })).toBeVisible();
    await expect(cookieNotice(page)).toBeHidden();
  });
});

test('without saved data the cookie notice is shown (control for the settings test)', async ({ page }) => {
  await page.goto(queryUrl('version=KJV@reference=Gen.1'));
  await expect(verses(page).first()).toBeVisible();
  await expect(cookieNotice(page)).toBeVisible();
});
