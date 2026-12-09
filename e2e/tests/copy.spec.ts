import { test, expect } from './support/fixtures';
import { openVersions } from './support/display';

/**
 * The Copy dialog (top menu): choose verses of the chapter and copy them to the
 * clipboard with the copyright notice. Reading the clipboard needs a Chromium
 * permission, so the copy tests don't run on WebKit.
 */

const openCopy = async (page: import('@playwright/test').Page) => {
  await openVersions(page, 'KJV', 'John.1');
  await page.getByTitle('Copy').click();
  await expect(page.getByRole('button', { name: /^Copy \d+ to \d+/ })).toBeVisible();
};
const verse = (page: import('@playwright/test').Page, n: number) => page.getByText(String(n), { exact: true }).filter({ visible: true }).first();
const clipboard = (page: import('@playwright/test').Page) => page.evaluate(() => navigator.clipboard.readText());

test.describe('copy', () => {
  test('opens with the whole chapter selected and the options unticked', async ({ page }) => {
    await openCopy(page);
    await expect(page.getByRole('button', { name: 'Copy 1 to 51' })).toBeVisible();
    await expect(page.getByLabel('Include notes')).not.toBeChecked();
    await expect(page.getByLabel('Include cross references')).not.toBeChecked();
  });

  test('choosing verses 3 to 5 updates the button', async ({ page }) => {
    await openCopy(page);
    await verse(page, 3).click();
    await verse(page, 5).click();
    await expect(page.getByRole('button', { name: 'Copy 3 to 5' })).toBeVisible();
  });

  test('copies the chosen verses with the copyright notice', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'clipboard permissions are Chromium-only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openCopy(page);
    await verse(page, 3).click();
    await verse(page, 5).click();
    await page.getByRole('button', { name: 'Copy 3 to 5' }).click();

    await expect.poll(() => clipboard(page)).toContain('All things were made by him');
    const text = await clipboard(page);
    expect(text).toContain('the darkness comprehended it not');
    expect(text).not.toContain('In the beginning was the Word');
    expect(text).toContain('KJV: Copyright notice');
  });

  test('copies the whole chapter by default', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'clipboard permissions are Chromium-only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openCopy(page);
    await page.getByRole('button', { name: 'Copy 1 to 51' }).click();

    await expect.poll(() => clipboard(page)).toContain('In the beginning was the Word');
    expect(await clipboard(page)).toContain('Follow me');
  });
});
