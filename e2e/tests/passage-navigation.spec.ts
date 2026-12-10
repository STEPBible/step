import {
  test,
  expect,
  queryUrl,
  firstPanel,
  verses,
  previousChapter,
  nextChapter,
  referenceButton,
} from './support/fixtures';

/**
 * Opening passages from `?q=` URLs and moving between chapters.
 *
 * Uses KJV (public domain). Counts below are verse counts of the KJV text,
 * which never changes.
 *
 * Covers the "passage navigation" scenarios from STEPBible/step#442. That
 * issue also mentions "continuous scroll loads the following chapter"; STEP
 * does not do that any more. Scrolling a long chapter instead keeps the
 * passage button in sync with the verse at the top (tested below).
 */

/** Waits for the first panel to show verses, then returns its heading text. */
async function openQuery(page: import('@playwright/test').Page, q: string) {
  await page.goto(queryUrl(q));
  await expect(verses(page).first()).toBeVisible();
}

const heading = (page: import('@playwright/test').Page) => firstPanel(page).locator('h2').first();

test.describe('?q= URLs open the right passage', () => {
  test('a chapter shows all its verses, with the reference in the tab title', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=John.3');
    await expect(heading(page)).toContainText('John 3');
    await expect(verses(page)).toHaveCount(36);
    await expect(page).toHaveTitle(/Joh 3 \| KJV \| STEP/);
  });

  test('a verse range shows only those verses', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=Ps.23.1-3');
    await expect(heading(page)).toContainText('Psalms 23:1-3');
    await expect(verses(page)).toHaveCount(3);
    await expect(firstPanel(page)).toContainText('The Lord is my shepherd');
  });

  test('a single verse shows just that verse', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=John.3.16');
    await expect(verses(page)).toHaveCount(1);
    await expect(firstPanel(page)).toContainText('For God so loved the world');
    await expect(page).toHaveTitle(/Joh 3:16 \| KJV/);
  });

  test('two versions in one query are shown together', async ({ page }) => {
    await openQuery(page, 'version=KJV@version=OSHB@reference=Gen.1.1');
    const panel = firstPanel(page);
    await expect(panel).toContainText('In the beginning God created');
    // the Hebrew text is marked with its language, and laid out right to left
    await expect(panel.locator('[lang="hbo"]').first()).toBeVisible();
    await expect(panel.locator('[dir="rtl"]').first()).toBeAttached();
  });

  test('reloading the page keeps the passage', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=John.3');
    await page.reload();
    await expect(verses(page)).toHaveCount(36);
    await expect(heading(page)).toContainText('John 3');
  });

  test('a text search URL opens search results', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@text=love'));
    await expect(page).toHaveTitle(/love/);
    await expect(firstPanel(page).getByText('love').first()).toBeVisible();
  });

  test('a Strong’s search URL opens that word’s results', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@strong=G0025@reference=1John.4'));
    await expect(page).toHaveTitle(/agap/);
    // 1 John 4:8, one of the verses that use this word
    await expect(firstPanel(page)).toContainText('God is love');
  });

  test('an unknown reference does not break the page', async ({ page }) => {
    // STEP falls back to its default passage rather than showing an error.
    await openQuery(page, 'version=KJV@reference=Foo.99');
    expect(await verses(page).count()).toBeGreaterThan(0);
  });
});

test.describe('chapter arrows', () => {
  test('next and previous change the passage text', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=John.3');
    await expect(firstPanel(page)).toContainText('Nicodemus');

    await nextChapter(page).click();
    await expect(heading(page)).toContainText('John 4');
    await expect(page).toHaveTitle(/Joh 4 \| KJV/);
    await expect(page).toHaveURL(/reference=John\.4/);
    await expect(firstPanel(page)).not.toContainText('Nicodemus');

    await previousChapter(page).click();
    await expect(heading(page)).toContainText('John 3');
    await expect(page).toHaveURL(/reference=John\.3/);
    await expect(firstPanel(page)).toContainText('Nicodemus');
    await expect(verses(page)).toHaveCount(36);
  });

  test('the browser back and forward buttons follow chapter changes', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=John.3');
    await nextChapter(page).click();
    await expect(heading(page)).toContainText('John 4');

    await page.goBack();
    await expect(heading(page)).toContainText('John 3');
    await expect(page).toHaveTitle(/Joh 3 \| KJV/);

    await page.goForward();
    await expect(heading(page)).toContainText('John 4');
  });

  test('arrows cross book boundaries', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=Gen.50');
    await nextChapter(page).click();
    await expect(heading(page)).toContainText('Exodus 1');

    await previousChapter(page).click();
    await expect(heading(page)).toContainText('Genesis 50');
  });

  test('next from a verse range goes to the following chapter', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=Ps.23.1-3');
    await nextChapter(page).click();
    await expect(heading(page)).toContainText('Psalms 24');
  });

  test('the first and last chapters of the Bible stay put', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=Gen.1');
    await previousChapter(page).click();
    await expect(heading(page)).toContainText('Genesis 1');

    await openQuery(page, 'version=KJV@reference=Rev.22');
    await nextChapter(page).click();
    await expect(heading(page)).toContainText('Revelation of John 22');
  });
});

test.describe('scrolling a long chapter', () => {
  test('the passage button follows the verse at the top', async ({ page }) => {
    await openQuery(page, 'version=KJV@reference=Ps.119');
    await expect(verses(page)).toHaveCount(176);
    await expect(referenceButton(page)).toHaveText('Psa 119');

    await firstPanel(page).locator('.passageContentHolder').hover();
    await page.mouse.wheel(0, 4000);
    await expect(referenceButton(page)).toHaveText(/^Psa 119:\d+$/);
    // Wheel scrolling can be smoothed or throttled (WebKit on Linux in CI only got to
    // verse 8 at first), so wheel again until the button has moved well into the chapter.
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, 1000);
          return Number((await referenceButton(page).innerText()).split(':')[1]);
        },
        { timeout: 20_000 },
      )
      .toBeGreaterThan(50);

    await page.mouse.wheel(0, -10000);
    await expect(referenceButton(page)).toHaveText('Psa 119:1');
  });
});
