import {
  test,
  expect,
  openPassage,
  wordsWithStrong,
  withClass,
  strongsWithClass,
  quickLexicon,
  MOUSE_PAUSE_MS,
} from './support/fixtures';

/**
 * Mouse behaviour of Strong's-tagged words in a passage, as wired up by
 * step.util.ui.addStrongHandlers and step.passage.higlightStrongs.
 *
 * KJV John 1 is used because it is public domain and has Strong's tags.
 *   G2532 "and"   – 58 occurrences, single Strong's per word
 *   G0846 "him"   – one Strong's, many inflected forms (αυτου, αυτω, αυτον…)
 *   G3056 "Word"  – always tagged together with the article: "G3588 G3056 …"
 */
const JOHN_1 = { versions: ['KJV'], reference: 'John.1' };

const HOVER_CLASS = 'primaryLightBg';
const FOCUS_CLASS = 'lexiconFocus';

test.describe("Strong's hover", () => {
  test('hovering a word highlights every word with the same Strong’s number', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    const and = wordsWithStrong(passage, 'G2532');
    const total = await and.count();
    expect(total).toBeGreaterThan(50);

    await and.nth(3).hover();

    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(total);
    for (const strong of await strongsWithClass(passage, HOVER_CLASS)) {
      expect(strong.split(' ')).toContain('G2532');
    }
  });

  test('highlighting matches the Strong’s number across different inflected forms', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    const him = wordsWithStrong(passage, 'G0846');
    const total = await him.count();

    const forms = new Set(await him.evaluateAll((els) => els.map((e) => e.getAttribute('strong'))));
    expect(forms.size, 'test data should contain several forms of G0846').toBeGreaterThan(3);

    await him.first().hover();
    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(total);
  });

  test('the article G3588 is not highlighted when hovering "the Word"', async ({ page }) => {
    // "the Word" is tagged "G3588 G3056". G3588 (the) is blacklisted in
    // step.passage.blacklistedStrongs, so only G3056 occurrences light up,
    // not every "the" in the chapter.
    const passage = await openPassage(page, JOHN_1);
    const word = wordsWithStrong(passage, 'G3056');
    const wordCount = await word.count();
    expect(await wordsWithStrong(passage, 'G3588').count()).toBeGreaterThan(wordCount);

    await word.first().hover();
    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(wordCount);
  });

  test('moving the mouse away removes the highlight', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().hover();
    await expect(withClass(passage, HOVER_CLASS).first()).toBeVisible();

    await page.mouse.move(2, 500);

    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(0);
  });

  test('hovering a different word moves the highlight', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().hover();
    await expect(withClass(passage, HOVER_CLASS).first()).toBeVisible();

    const god = wordsWithStrong(passage, 'G2316');
    await god.first().hover();

    await expect(withClass(passage, HOVER_CLASS)).toHaveCount(await god.count());
    for (const strong of await strongsWithClass(passage, HOVER_CLASS)) {
      expect(strong.split(' ')).toContain('G2316');
    }
  });
});

test.describe('Quick lexicon (hover)', () => {
  test('opens after a short pause and shows the word’s lexicon entry', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().hover();

    await expect(quickLexicon(page)).toBeVisible();
    // Assert on the transliteration, not the Greek: STEP's lexicon data uses
    // polytonic accent codepoints that differ from what you'd type.
    await expect(quickLexicon(page)).toContainText('and (kai');
  });

  test('does not open if the mouse leaves before the pause ends', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().hover();
    await page.mouse.move(2, 500);

    await page.waitForTimeout(MOUSE_PAUSE_MS * 3);
    await expect(quickLexicon(page)).toHaveCount(0);
  });

  test('closes when the mouse leaves the word', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().hover();
    await expect(quickLexicon(page)).toBeVisible();

    await page.mouse.move(2, 500);

    await expect(quickLexicon(page)).toHaveCount(0);
  });
});

test.describe("Strong's click", () => {
  test('clicking a word focuses all its occurrences and opens word analysis in the sidebar', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    const and = wordsWithStrong(passage, 'G2532');

    await and.nth(1).click();

    await expect(withClass(passage, FOCUS_CLASS)).toHaveCount(await and.count());
    const sidebar = page.locator('#sidebar');
    await expect(sidebar).toContainText('Word analysis');
    await expect(sidebar).toContainText('(G2532)');
  });

  test('clicking another word moves the focus', async ({ page }) => {
    const passage = await openPassage(page, JOHN_1);
    await wordsWithStrong(passage, 'G2532').first().click();
    await expect(withClass(passage, FOCUS_CLASS).first()).toBeVisible();

    const god = wordsWithStrong(passage, 'G2316');
    await god.first().click();

    await expect(withClass(passage, FOCUS_CLASS)).toHaveCount(await god.count());
    await expect(page.locator('#sidebar')).toContainText('(G2316)');
  });
});
