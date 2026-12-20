import { test, expect, queryUrl, verses } from './support/fixtures';
import { openSearchDialog, searchBox } from './support/search';

/**
 * Text typed by a user is sent to the server inside the URL. Characters such as `[`, `#` and `%` used to break
 * the request: Tomcat answered 400, or the text after `#` was silently dropped.
 */

const TRICKY = ['a[b', 'a#b', '50%', '100%zz', 'a]b', 'a?b'];

test.describe('typed text in server requests', () => {
  for (const text of TRICKY) {
    test(`search dialog sends "${text}" to the server intact`, async ({ page }) => {
      await openSearchDialog(page);
      const suggest = page.waitForResponse((r) => r.url().includes('/rest/search/suggest/'));
      const box = searchBox(page);
      await box.fill(text);
      await box.press('Enter');
      const reply = await suggest;
      expect(reply.status()).toBe(200);
      // The first path segment after /suggest/ is the typed text plus the wildcard the dialog appends.
      const sent = decodeURIComponent(new URL(reply.url()).pathname.split('/rest/search/suggest/')[1].split('/')[0]);
      expect(sent).toBe(text.replace(/\s/g, ' ') + '*');
    });
  }

  // The cross-reference links the server writes (`?q=version=ESV|reference=Job.38.4`) carry a raw '|'. Tomcat 9
  // answers 400 for it unless the connector allows it (STEPTomcatServer), as it did when the link was first used.
  test('a link with a raw | in its query opens the passage', async ({ page }) => {
    const response = await page.goto('/?q=version=KJV|reference=John.3.16');
    expect(response?.status()).toBe(200);
    await expect(verses(page).first()).toBeVisible();
    expect(await page.locator('.passageContentHolder').first().innerText()).toContain('For God so loved the world');
  });

  test('getSafe encodes unsafe characters in its arguments', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.3'));
    await expect(verses(page).first()).toBeVisible();
    const reply = page.waitForResponse((r) => r.url().includes('/rest/search/getExactForms/'));
    await page.evaluate(() => {
      (window as any).$.getSafe((window as any).SEARCH_SUGGESTIONS, ['a[b#c%d', 'false'], () => {});
    });
    const response = await reply;
    expect(response.status()).toBe(200);
    expect(response.url()).toContain('/getExactForms/a%5Bb%23c%25d/false');
  });

  test('getSafe does not encode an argument twice', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.3'));
    await expect(verses(page).first()).toBeVisible();
    const requested = page.waitForRequest((r) => r.url().includes('/rest/search/getExactForms/'));
    await page.evaluate(() => {
      (window as any).$.getSafe((window as any).SEARCH_SUGGESTIONS, ['two%20words', 'false'], () => {});
    });
    const url = (await requested).url();
    expect(url).toContain('/getExactForms/two%20words/false');
  });
});
