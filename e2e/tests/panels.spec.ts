import { test, expect, queryUrl, verses } from './support/fixtures';
import { dismissHints } from './support/display';

/** Working with more than one panel: add, close, enlarge. */

const panels = (page: import('@playwright/test').Page) => page.locator('.passageContainer[passage-id]'); // the welcome pane has no passage-id

test.describe('panels', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(queryUrl('version=KJV@reference=John.1'));
    await expect(verses(page).first()).toBeVisible();
  });

  test('starts with a single panel', async ({ page }) => {
    await expect(panels(page)).toHaveCount(1);
  });

  test('"New panel" adds a second panel beside the first', async ({ page }) => {
    await page.getByTitle('New panel').first().click();
    await expect(panels(page)).toHaveCount(2);
    await expect(panels(page).first()).toContainText('John 1');
  });

  test('the second panel can show a different passage', async ({ page }) => {
    await page.getByTitle('New panel').first().click();
    await expect(panels(page)).toHaveCount(2);

    await page.getByTitle('Select a new passage').last().click();
    await page.getByRole('link', { name: 'Gen', exact: true }).click();
    await page.getByRole('link', { name: '1', exact: true }).click();

    await expect(panels(page).nth(1)).toContainText('In the beginning God created');
    await expect(panels(page).first()).toContainText('John 1');
  });

  test('closing the second panel leaves the first one', async ({ page }) => {
    await page.getByTitle('New panel').first().click();
    await expect(panels(page)).toHaveCount(2);

    await page.getByTitle('Close').nth(1).click();
    await expect(panels(page)).toHaveCount(1);
    await expect(panels(page).first()).toContainText('John 1');
  });

  test('"Increase size of panel" changes to "Decrease size of panel"', async ({ page }) => {
    await page.getByTitle('Increase size of panel').first().click();
    await expect(page.getByTitle('Decrease size of panel').first()).toBeVisible();
    await expect(page.getByTitle('Increase size of panel')).toHaveCount(0);
  });
});
