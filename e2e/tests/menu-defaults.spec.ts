import { test, expect } from './support/fixtures';
import { chooseView, menuEntry, openOptions, openVersions } from './support/display';

/**
 * What the options menu shows for a first-time visitor (every test runs in a
 * fresh browser context, so localStorage is empty): which display options are
 * ticked, and which single-choice view is selected.
 *
 * Ticks are read from the menu entries: display options carry
 * data-selected="true|false"; the "view together as" entries show a check
 * mark that has the `active` class on the selected one.
 */

const ticked = (page: import('@playwright/test').Page, name: string) => menuEntry(page, name);
const selectedView = (page: import('@playwright/test').Page, name: string) => menuEntry(page, name).locator('.active');

test.describe('options menu defaults with empty storage', () => {
  test('display options start with headings, verse numbers and notes on', async ({ page }) => {
    await openVersions(page, 'KJV');
    await openOptions(page);

    for (const on of ['Headings', 'Verse numbers', 'Notes & References']) {
      await expect(ticked(page, on), on).toHaveAttribute('data-selected', 'true');
    }
    for (const off of ['Version Reference', 'Verses on separate lines', "Jesus' words in red"]) {
      await expect(ticked(page, off), off).toHaveAttribute('data-selected', 'false');
    }
  });

  test('general options start with quick lexicon, verse vocabulary and similar words on', async ({ page }) => {
    await openVersions(page, 'KJV');
    await openOptions(page);

    for (const on of ['Quick lexicon', 'Verse vocabulary', 'Similar word']) {
      await expect(ticked(page, on), on).toHaveAttribute('data-selected', 'true');
    }
  });

  test('several versions start in Interleaved view', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await openOptions(page);

    await expect(selectedView(page, 'Interleaved')).toBeVisible();
    await expect(selectedView(page, 'Column view')).toBeHidden();
  });

  test('choosing a view selects only that one', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await chooseView(page, 'Column view');
    await openOptions(page);

    await expect(selectedView(page, 'Column view')).toBeVisible();
    await expect(selectedView(page, 'Interleaved')).toBeHidden();
  });
});
