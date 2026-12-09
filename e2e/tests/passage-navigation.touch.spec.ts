import { test, expect, queryUrl, firstPanel, verses, nextChapter, previousChapter } from './support/fixtures';

/** Chapter arrows on a phone-sized touch device (the mobile-chromium project). */
test('next and previous chapter work on a phone', async ({ page }) => {
  await page.goto(queryUrl('version=KJV@reference=John.3'));
  await expect(verses(page).first()).toBeVisible();
  await expect(nextChapter(page)).toBeVisible();

  await nextChapter(page).click();
  await expect(firstPanel(page).locator('h2').first()).toContainText('John 4');
  await expect(page).toHaveTitle(/Joh 4 \| KJV/);

  // On touch devices STEP explains swiping after the first chapter change; the
  // overlay covers the arrows until it is dismissed.
  await page.getByRole('button', { name: 'Done' }).click({ timeout: 3000 }).catch(() => {});

  await previousChapter(page).click();
  await expect(firstPanel(page).locator('h2').first()).toContainText('John 3');
});
