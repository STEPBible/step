import { test, expect, firstPanel, quickLexicon, queryUrl, verses } from './support/fixtures';
import { openVersions, toggleOption } from './support/display';

/**
 * Footnote markers (▼) in the passage, and hovering words in Interlinear view.
 * KJV Genesis 1 has study notes; KJV + OSHB gives Interlinear.
 *
 * Cross-reference popups are not covered: none of the free modules (KJV, OSHB,
 * LXX) has cross-references to open, and ESV/NIV can't be used in CI.
 */

const NOTE_TEXT = 'Heb. between the light and between the darkness'; // Gen 1:4

const markers = (page: import('@playwright/test').Page) => firstPanel(page).getByText('▼', { exact: true });

test.describe('notes', () => {
  test('KJV Genesis 1 shows note markers in the text', async ({ page }) => {
    await openVersions(page, 'KJV');
    await expect(markers(page).first()).toBeVisible();
    expect(await markers(page).count()).toBeGreaterThan(5);
  });

  test('hovering a marker shows its note, which goes away when the mouse leaves', async ({ page }) => {
    await openVersions(page, 'KJV');
    await expect(page.getByText(NOTE_TEXT).filter({ visible: true })).toHaveCount(0);

    await markers(page).first().hover();
    const note = page.getByText(NOTE_TEXT).filter({ visible: true }).first();
    await expect(note).toBeVisible();

    await page.mouse.move(1100, 650); // empty area of the right-hand pane
    await expect(page.getByText(NOTE_TEXT).filter({ visible: true })).toHaveCount(0);
  });

  test('"Notes & References" off removes the markers', async ({ page }) => {
    await openVersions(page, 'KJV');
    await expect(markers(page).first()).toBeVisible();

    await toggleOption(page, 'Notes & References');
    await expect(markers(page)).toHaveCount(0);
    await expect(verses(page).first()).toBeVisible();
  });
});

test.describe('Interlinear hover', () => {
  test('hovering a Hebrew word opens the quick lexicon for it', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@version=OSHB@reference=Gen.1') + '&display=INTERLINEAR');
    const word = firstPanel(page).getByText(/^בְּרֵאשִׁית$/).first();
    await expect(word).toBeVisible();

    await word.hover();
    await expect(quickLexicon(page)).toBeVisible();
    await expect(quickLexicon(page)).toContainText('beginning');
  });

  test('hovering an English word in the interlinear opens the same lexicon entry', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@version=OSHB@reference=Gen.1') + '&display=INTERLINEAR');
    await firstPanel(page).getByText('In the beginning').first().hover();
    await expect(quickLexicon(page)).toBeVisible();
    await expect(quickLexicon(page)).toContainText('beginning');
  });

  test('the arrow beside a version lets that Bible define the word order', async ({ page }) => {
    await openVersions(page, 'KJV@version=OSHB', 'Gen.1', '&display=INTERLINEAR');
    await expect(page).toHaveURL(/version=KJV@version=OSHB/);

    await firstPanel(page).getByTitle('Let this Bible define the word ordering.').first().click();
    await expect(page).toHaveURL(/version=OSHB@version=KJV/);
    await expect(page).toHaveURL(/display=INTERLINEAR/);
  });
});
