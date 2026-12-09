import { expect, queryUrl, verses, firstPanel, type Page, type Locator } from './fixtures';

/**
 * Helpers for the "Search the Bible" dialog (toolbar magnifier). The dialog
 * suggests ways to search once a word is entered and Enter is pressed:
 * exact word, words starting with it, related words, topics, and so on.
 */

export const searchBox = (page: Page): Locator => page.getByPlaceholder('Enter search word');

/** Opens a passage in KJV, then the search dialog. */
export async function openSearchDialog(page: Page, reference = 'John.3'): Promise<Locator> {
  await page.goto(queryUrl(`version=KJV@reference=${reference}`));
  await expect(verses(page).first()).toBeVisible();
  await page.getByTitle('Search the Bible').click();
  await expect(searchBox(page)).toBeVisible();
  return searchBox(page);
}

/** Types into the search box and presses Enter, which asks the server for suggestions. */
export async function submitSearch(page: Page, text: string): Promise<void> {
  const box = searchBox(page);
  await box.fill('');
  await box.pressSequentially(text, { delay: 30 });
  const reply = page.waitForResponse((r) => r.url().includes('/rest/search/suggest/'));
  await box.press('Enter');
  await reply;
}

/** The search dialog's tabs for the language being searched. */
export const languageTab = (page: Page, name: 'English' | 'Hebrew' | 'Greek') =>
  page.getByText(name, { exact: true }).first();

/** The "exact word" suggestion for a word or phrase, e.g. `"love"` (the link, not its count). */
export const exactWordLink = (page: Page, text: string) => page.getByText(`"${text}"`, { exact: true });

/** Results area of the first panel once a search has run. */
export const results = (page: Page) => firstPanel(page);
