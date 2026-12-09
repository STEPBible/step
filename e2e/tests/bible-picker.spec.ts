import { test, expect, firstPanel } from './support/fixtures';
import { openBiblePicker, versionButton } from './support/pickers';

/**
 * The Bible picker (the version button in the panel toolbar). Only the free
 * modules are relied on: KJV, and LXX (Septuagint) from the Ancient list. The
 * list itself depends on what is installed, so nothing here counts rows.
 */

test.describe('Bible picker', () => {
  test('opens with the current version ticked and the filters visible', async ({ page }) => {
    await openBiblePicker(page);
    await expect(page.getByText('Currently showing')).toBeVisible();
    await expect(page.getByText('King James Version').first()).toBeVisible();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2); // listed under "Currently showing" and under English
    for (const name of ['Bibles', 'Commentaries', 'All', 'English', 'Ancient']) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
  });

  test('the Ancient filter lists the Septuagint', async ({ page }) => {
    await openBiblePicker(page);
    await page.getByText('Ancient', { exact: true }).click();
    await expect(page.getByText(/Septuagint/).first()).toBeVisible();
  });

  test('typing in the search box finds a module by name', async ({ page }) => {
    await openBiblePicker(page);
    await page.locator('label').filter({ hasText: /^All$/ }).click();
    await page.getByPlaceholder('Optionally search').fill('Septuagint');

    await expect(page.getByText(/Septuagint/).filter({ visible: true }).first()).toBeVisible();
  });

  test('adding the Septuagint shows both versions and updates the URL', async ({ page }) => {
    await openBiblePicker(page, 'Gen.1');
    await page.getByText('Ancient', { exact: true }).click();
    await page.getByText(/Septuagint/).first().click();
    await page.getByRole('button', { name: 'OK' }).click();

    await expect(versionButton(page)).toHaveText('KJV, LXX');
    await expect(page).toHaveURL(/version=KJV@version=LXX@reference=Gen\.1/);
    await expect(firstPanel(page)).toContainText('In the beginning');
    await expect(firstPanel(page)).toContainText('ἀρχῇ');
  });

  test('replacing the version: untick KJV, tick the Septuagint', async ({ page }) => {
    await openBiblePicker(page, 'Gen.1');
    await page.getByText('Ancient', { exact: true }).click();
    await page.getByText(/Septuagint/).first().click();
    await page.getByText('King James Version').first().click(); // un-tick
    await page.getByRole('button', { name: 'OK' }).click();

    await expect(versionButton(page)).toHaveText('LXX');
    await expect(page).toHaveURL(/version=LXX@reference=Gen\.1/);
    await expect(firstPanel(page)).not.toContainText('In the beginning');
  });

  test('the Commentaries tab replaces the list of Bibles', async ({ page }) => {
    await openBiblePicker(page);
    await page.getByText('Commentaries', { exact: true }).click();
    await expect(page.getByText('Currently showing')).toBeHidden();
  });
});
