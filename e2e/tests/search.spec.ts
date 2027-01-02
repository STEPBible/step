import { test, expect, firstPanel, verses } from './support/fixtures';
import { openSearchDialog, searchBox, submitSearch, languageTab, exactWordLink } from './support/search';

/**
 * The "Search the Bible" dialog: suggestions for what was typed, and the
 * results they lead to. KJV only. Counts (e.g. "love" 281 x) are KJV facts.
 *
 * About #442's autocomplete scenarios (`Mar` offers Mark, Mark 1–3…): that
 * reference autocomplete belonged to the old search box, which is still in the
 * page but hidden (#top_input_area has display:none). References are now typed
 * into the passage picker, which is covered with the picker tests. The
 * server's suggestions for those inputs are pinned by the contract snapshots
 * (suggest-mar.json). What this file covers is the word search that replaced it.
 */

test.describe('search dialog', () => {
  // Intl.DisplayNames is missing before Chrome 81 and Safari 14.1. The dialog names the Bible's language
  // with it, so it must fall back (to the name the server sends) instead of failing to render.
  test('opens in a browser without Intl.DisplayNames', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      delete (Intl as unknown as Record<string, unknown>).DisplayNames;
    });
    await openSearchDialog(page);
    await expect(languageTab(page, 'English')).toBeVisible();
    await expect(page.getByText('What you can enter:')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('opens from the toolbar with the box focused and examples shown', async ({ page }) => {
    await openSearchDialog(page);
    await expect(searchBox(page)).toBeFocused();
    await expect(page.getByText('What you can enter:')).toBeVisible();
    await expect(page.getByText('"come to me"', { exact: false }).first()).toBeVisible();
    for (const tab of ['English', 'Hebrew', 'Greek'] as const) {
      await expect(languageTab(page, tab)).toBeVisible();
    }
  });

  test('a word offers exact, prefix, related and topic searches', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'love');

    await expect(page.getByText('Find the exact word(s) :')).toBeVisible();
    await expect(page.getByText('"love" 281 x')).toBeVisible();
    await expect(page.getByText('(words that start with love) 443 x')).toBeVisible();
    await expect(page.getByText('Find related words (words with the same meaning):')).toBeVisible();
    await expect(page.getByText('Find verses on this topic:')).toBeVisible();
  });

  test('a partial word offers words that start with it (the "Mar" case)', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'Mar');
    await expect(page.getByText('"Mar" 6 x')).toBeVisible();
    await expect(page.getByText('(words that start with Mar) 300 x')).toBeVisible();
  });

  test('two words offer "or", "and" and the exact phrase', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'faith hope');
    await expect(page.getByText('faith or hope (words that start with faith hope) 460 x')).toBeVisible();
    await expect(page.getByText('faith and hope (words that start with faith hope) 9 x')).toBeVisible();
    await expect(page.getByText('"faith hope" 1 x')).toBeVisible();
  });

  test('a quoted phrase searches for exactly that phrase', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, '"come to me"');
    await expect(page.getByText('"come to me" 11 x')).toBeVisible();
  });

  test('a word that is not in the Bible says so', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'agape');
    await expect(page.getByText('No result for your search word. Please update your search word.')).toBeVisible();
  });

  test('a Strong’s number finds the Greek word', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'G0025');
    await expect(page.getByText('Greek word (e.g. agape')).toBeVisible();
    await expect(page.locator('body')).toContainText(/agapa\S+\s*146 x/, { useInnerText: true });
  });
});

test.describe('original-language search', () => {
  test('the Greek tab finds words from a transliteration', async ({ page }) => {
    await openSearchDialog(page);
    await languageTab(page, 'Greek').click();
    await expect(page.getByText('Transliteration (type it like it sounds)')).toBeVisible();

    await submitSearch(page, 'agap');
    // transliteration (with accents, which differ between sources), then how often the KJV uses it
    const text = page.locator('body');
    await expect(text).toContainText(/agapa\S+\s*146 x/, { useInnerText: true });
    await expect(text).toContainText(/agap\S+\s*117 x/, { useInnerText: true });
    await expect(text).toContainText(/agap\S+\s*63 x/, { useInnerText: true });
  });

  test('the Hebrew tab finds words from a transliteration', async ({ page }) => {
    await openSearchDialog(page);
    await languageTab(page, 'Hebrew').click();
    await submitSearch(page, 'shalom');
    await expect(page.getByText('Hebrew word (e.g. hesed')).toBeVisible();
    await expect(page.getByText('H7965').first()).toBeVisible();
  });
});

test.describe('search results', () => {
  test('choosing the exact word lists every matching verse', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'love');
    await exactWordLink(page, 'love').click();

    await expect(page).toHaveURL(/q=version=KJV@text=(%22|")love(%22|")/);
    const panel = firstPanel(page);
    await expect(panel).toContainText('Gen 27:4');
    await expect(panel).toContainText('281');
    // results are verse lines, each containing the word
    await expect(verses(page).first()).toContainText(/love/i);
  });

  test('the results URL can be reloaded', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, 'love');
    await exactWordLink(page, 'love').click();
    await expect(firstPanel(page)).toContainText('Gen 27:4');

    // reloading while the page is still fetching lazy scripts aborts them and logs a script error
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(firstPanel(page)).toContainText('Gen 27:4');
    await expect(firstPanel(page)).toContainText('281');
    await page.waitForLoadState('networkidle'); // don't end the test while scripts are still loading
  });

  test('"New panel" opens the results beside the passage', async ({ page }) => {
    await openSearchDialog(page);
    await page.getByLabel('Display result in:').selectOption({ label: 'New panel' });
    await submitSearch(page, 'love');
    await exactWordLink(page, 'love').click();

    await expect(page.locator('.passageContainer')).toHaveCount(2);
    // the passage the search was started from is still open
    await expect(page.locator('.passageContainer').filter({ hasText: 'Nicodemus' })).toHaveCount(1);
  });

  test('searching a phrase from the same dialog shows only that phrase', async ({ page }) => {
    await openSearchDialog(page);
    await submitSearch(page, '"come to me"');
    await exactWordLink(page, 'come to me').click();
    await expect(page).toHaveURL(/text=/);
    await expect(firstPanel(page)).toContainText('come to me', { ignoreCase: true });
  });
});
