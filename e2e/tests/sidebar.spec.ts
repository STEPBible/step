import { test, expect, openPassage, wordsWithStrong } from './support/fixtures';
import { openVersions, dismissHints } from './support/display';

/**
 * The right-hand sidebar and the other tools in the top menu: word analysis,
 * vocabulary analysis, grammar colours and the font dialog. Bookmarks and
 * history are covered with the bookmark tests.
 */

const sidebar = (page: import('@playwright/test').Page) => page.locator('#sidebar');
const closeSidebar = (page: import('@playwright/test').Page) => page.getByTestId('sidebar-close'); // icon-only, no accessible name

test.describe('sidebar', () => {
  test('clicking a word opens its analysis, and another entry can be opened from the list', async ({ page }) => {
    const passage = await openPassage(page, { versions: ['KJV'], reference: 'John.1' });
    await wordsWithStrong(passage, 'G3056').first().click();

    await expect(sidebar(page)).toContainText('Word analysis');
    await expect(sidebar(page)).toContainText('the/this/who');
    await expect(sidebar(page)).toContainText('(G3588)');

    await sidebar(page).getByText(/^word \(logos/).click();
    await expect(sidebar(page)).toContainText('(G3056)');
    await expect(sidebar(page)).toContainText(/This word occurs about \d+ x/);
  });

  test('the close button hides the sidebar', async ({ page }) => {
    const passage = await openPassage(page, { versions: ['KJV'], reference: 'John.1' });
    await wordsWithStrong(passage, 'G3056').first().click();
    await expect(sidebar(page)).toContainText('Word analysis');

    await closeSidebar(page).click();
    await expect(sidebar(page)).toBeHidden();
  });

  test('Analysis lists the vocabulary of the current chapter', async ({ page }) => {
    await openVersions(page, 'KJV', 'John.1');
    await page.getByTitle('Analysis').click();

    await expect(sidebar(page)).toContainText('Vocabulary analysis');
    await expect(sidebar(page)).toContainText('current chapter(s)');
    await expect(sidebar(page)).toContainText('Joh 1');
  });

  test('Grammar offers colour coding switches', async ({ page }) => {
    await openVersions(page, 'KJV', 'John.1');
    await page.getByTitle('Grammar').click();

    await expect(sidebar(page)).toContainText('Gender & Number');
    await expect(sidebar(page)).toContainText('Greek Verbs');
  });

  test('the Font button opens the font dialog', async ({ page }) => {
    await openVersions(page, 'KJV', 'John.1');
    await page.getByTitle('Font size').click();
    await expect(page.getByText('Update font in all panels')).toBeVisible();
    await expect(page.getByText(/Default font/)).toBeVisible();
  });
});
