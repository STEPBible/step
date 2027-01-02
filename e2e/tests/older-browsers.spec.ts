import { test, expect, openPassage, wordsWithStrong, queryUrl, quickLexicon, verses } from './support/fixtures';
import { openSearchDialog, submitSearch } from './support/search';

/**
 * Features that used String.prototype.replaceAll, run without it. It is missing
 * before Chrome 85, Firefox 77 and Safari 13.1, where each of these used to
 * throw. Every test also fails on an uncaught page error (see fixtures.ts).
 */
test.describe('without String.prototype.replaceAll', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (String.prototype as unknown as Record<string, unknown>).replaceAll;
    });
  });

  test('the search dialog opens and suggests searches', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'love');
    await expect(page.getByText('"love" 281 x')).toBeVisible();
    await expect(page.getByText('(words that start with love) 443 x')).toBeVisible(); // not "love*"
  });

  test('hovering over a word count in the sidebar lists verses with that word', async ({ page }) => {
    // The list always comes from the live site (in the ESV), so answer with one KJV verse instead.
    await page.route('https://www.stepbible.org/rest/search/masterSearch/**', (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          results: [{ preview: '<div class="passageContentHolder"><a name="Joh.1.1">In the beginning was the Word</a><br /></div>' }],
          total: 1,
          pageSize: 60,
          strongHighlights: ['G3056'],
        },
      }),
    );
    const passage = await openPassage(page, { versions: ['KJV'], reference: 'John.1' });
    await wordsWithStrong(passage, 'G3056').first().click();
    const sidebar = page.locator('#sidebar');
    await sidebar.getByText(/^word \(logos/).click();
    await expect(sidebar).toContainText('(G3056)');

    await sidebar.locator('a:visible', { has: page.locator('.strongCount') }).first().hover();
    await expect(quickLexicon(page)).toContainText('In the beginning was the Word');
  });

  test('the chapter summary opens', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.3'));
    await expect(verses(page).first()).toBeVisible();
    await page.getByRole('button', { name: 'Summary' }).first().click();
    await expect(page.locator('#showBookOrChapterSummaryModal')).toContainText('Commentar');
  });

  test('the genealogy viewer shows a person', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Genealogy/j_genealogy.html');
    await expect(page.getByText('Elisheba').first()).toBeVisible();
  });

  test('the chronology viewer shows an event', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Chronology/j_chronology.html');
    await expect(page.getByText('Luk.2.1-40').first()).toBeVisible();
  });
});
