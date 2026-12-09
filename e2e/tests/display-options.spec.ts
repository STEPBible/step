import { test, expect, firstPanel } from './support/fixtures';
import { chooseView, menuEntry, openOptions, openVersions, dismissHints, toggleOption } from './support/display';

/**
 * The panel's options menu (gear button): how several versions are shown
 * together (Interleaved, Interlinear, Column view) and the display toggles.
 * Free modules only: KJV, LXX (Greek OT) and OSHB (Hebrew OT, which is what
 * makes Interlinear available).
 */

test.describe('view together as', () => {
  test('a single version offers no choice of view', async ({ page }) => {
    await openVersions(page, 'KJV');
    await openOptions(page);
    await expect(menuEntry(page, 'Column view')).toBeHidden();
    await expect(menuEntry(page, 'Interleaved')).toBeHidden();
    await expect(menuEntry(page, 'Headings')).toBeVisible();
  });

  test('two versions are interleaved verse by verse by default', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await expect(page).not.toHaveURL(/display=/);
    await expect(firstPanel(page)).toContainText('(KJV)');
    await expect(firstPanel(page)).toContainText('(LXX)');
    await expect(firstPanel(page)).toContainText('In the beginning God created');
    await expect(firstPanel(page)).toContainText('ἀρχῇ');
    await expect(page.getByRole('table')).toHaveCount(0);
  });

  test('Column view shows one column per version', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await chooseView(page, 'Column view');

    await expect(page).toHaveURL(/display=COLUMN/);
    const table = page.getByRole('table');
    await expect(table).toHaveCount(1);
    await expect(table.getByRole('columnheader', { name: 'KJV' })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'LXX' })).toBeVisible();
    await expect(table).toContainText('In the beginning God created');
    await expect(table).toContainText('ἀρχῇ');
  });

  test('Column view can be switched back to Interleaved', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX', 'Gen.1', '&display=COLUMN');
    await expect(page.getByRole('table')).toHaveCount(1);

    await chooseView(page, 'Interleaved');
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(firstPanel(page)).toContainText('(LXX)');
  });

  test('Column view comes back after a reload', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await chooseView(page, 'Column view');
    await expect(page.getByRole('table')).toHaveCount(1);
    await page.waitForLoadState('networkidle');

    await page.reload();
    await dismissHints(page);
    await expect(page).toHaveURL(/display=COLUMN/);
    await expect(page.getByRole('table')).toHaveCount(1);
  });

  test('Interlinear needs a version with original-language words (not offered for KJV + LXX)', async ({ page }) => {
    await openVersions(page, 'KJV@version=LXX');
    await openOptions(page);
    await expect(menuEntry(page, 'Interlinear')).toBeHidden();
    await expect(menuEntry(page, 'Column view')).toBeVisible();
  });

  test('Interlinear lines up English words with the Hebrew', async ({ page }) => {
    await openVersions(page, 'KJV@version=OSHB');
    await chooseView(page, 'Interlinear');

    await expect(page).toHaveURL(/display=INTERLINEAR/);
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(firstPanel(page)).toContainText('the heaven');
    await expect(firstPanel(page)).toContainText(/[֐-׿]{3,}/); // Hebrew letters
    await expect(firstPanel(page)).not.toContainText('(OSHB)'); // no per-version line labels
  });

  test('an Interlinear URL opens in Interlinear and can leave it', async ({ page }) => {
    await openVersions(page, 'KJV@version=OSHB', 'Gen.1', '&display=INTERLINEAR');
    await expect(firstPanel(page)).not.toContainText('(OSHB)');

    await chooseView(page, 'Column view');
    await expect(page).toHaveURL(/display=COLUMN/);
    await expect(page.getByRole('table')).toHaveCount(1);
  });
});

test.describe('display options', () => {
  test('Headings can be switched off and on', async ({ page }) => {
    await openVersions(page, 'KJV', 'Matt.5');
    await expect(firstPanel(page)).toContainText('CHAPTER 5.');

    await toggleOption(page, 'Headings');
    await expect(firstPanel(page)).not.toContainText('CHAPTER 5.');
    await expect(page).toHaveURL(/options=(?!\w*H)/);

    await toggleOption(page, 'Headings');
    await expect(firstPanel(page)).toContainText('CHAPTER 5.');
  });

  test('Verse numbers can be switched off', async ({ page }) => {
    await openVersions(page, 'KJV', 'Matt.5');
    await expect(firstPanel(page)).toContainText('1And seeing the multitudes');

    await toggleOption(page, 'Verse numbers');
    await expect(firstPanel(page)).toContainText('And seeing the multitudes');
    await expect(firstPanel(page)).not.toContainText('1And seeing the multitudes');
  });

  test('Verses on separate lines starts each verse on its own line', async ({ page }) => {
    await openVersions(page, 'KJV', 'Matt.5');
    await expect(firstPanel(page)).not.toContainText(/\n2And he opened/, { useInnerText: true });

    await toggleOption(page, 'Verses on separate lines');
    await expect(firstPanel(page)).toContainText(/\n2And he opened/, { useInnerText: true });
  });

  test('Jesus’ words in red adds the option to the URL', async ({ page }) => {
    await openVersions(page, 'KJV', 'Matt.5');
    await toggleOption(page, "Jesus' words in red");
    await expect(page).toHaveURL(/options=[A-Z]*R/);
  });

  test('the chosen options are kept when the page is reloaded', async ({ page }) => {
    await openVersions(page, 'KJV', 'Matt.5');
    await toggleOption(page, 'Headings');
    await expect(firstPanel(page)).not.toContainText('CHAPTER 5.');
    await page.waitForLoadState('networkidle');

    await page.reload();
    await expect(firstPanel(page)).toContainText('Matthew 5');
    await expect(firstPanel(page)).not.toContainText('CHAPTER 5.');
  });
});
