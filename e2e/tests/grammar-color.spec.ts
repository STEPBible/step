import { test, expect, type Page } from './support/fixtures';
import { openVersions } from './support/display';

/**
 * Grammar colour coding: the sidebar switches, their explanatory tooltips and the
 * "Advanced configuration" dialog. This is the one place STEP uses the spectrum colour
 * picker (jQuery plugin) and qTip with `viewport: $(window)`, both of which broke or
 * were at risk in the jQuery 1 -> 3 upgrade.
 */

const sidebar = (page: Page) => page.locator('#sidebar');
const palette = (page: Page) => page.locator('.sp-container:visible');

/** Opens the Grammar sidebar tab and turns on Gender & Number colouring. */
async function openGrammar(page: Page) {
  await openVersions(page, 'KJV', 'John.1');
  await page.getByTitle('Grammar').click();
  await page.locator('#sideBargenderNumClrs label').first().click();
  await expect(sidebar(page).locator('.sp-replacer:visible')).toHaveCount(3);
}

test.describe('grammar colours', () => {
  test('turning on Gender & Number shows a swatch per gender', async ({ page }) => {
    await openGrammar(page);
    await expect(sidebar(page)).toContainText('Masculine:');
    await expect(sidebar(page)).toContainText('Feminine:');
    await expect(sidebar(page)).toContainText('Neuter:');
  });

  test('hovering an info icon explains the gender, and leaving closes it', async ({ page }) => {
    await openGrammar(page);
    const tip = page.locator('.qtip').filter({ visible: true });
    await expect(tip).toHaveCount(0);
    await sidebar(page).locator('.masc_info').first().hover();
    await expect(tip).toHaveCount(1);
    await expect(tip).toContainText('male or masculine word');
    await page.mouse.move(2, 500);
    await expect(tip).toHaveCount(0);
  });

  test('Greek Verbs shows a tense swatch and info icon for each tense', async ({ page }) => {
    await openGrammar(page);
    await page.locator('#sideBarVerbClrs label').first().click();
    await expect(sidebar(page).locator('[class*="tense_info"]:visible')).toHaveCount(6);
    const tip = page.locator('.qtip').filter({ visible: true });
    await sidebar(page).locator('[class*="tense_info"]').first().hover();
    await expect(tip).toHaveCount(1);
  });

  test('Advanced configuration opens a dialog whose swatches open a colour picker', async ({ page }) => {
    await openGrammar(page);
    await page.locator('#colorAdvancedConfig').click();
    const dialog = page.locator('#grammarClrModal');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Masculine:');

    await expect(palette(page)).toHaveCount(0);
    await dialog.locator('.sp-replacer:visible').first().click();
    await expect(palette(page)).toHaveCount(1);

    // The picker is positioned from the swatch's offset(); it must land inside the window.
    const box = await palette(page).boundingBox();
    const view = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(view.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(view.height);

    await palette(page).getByText('cancel').click();
    await expect(palette(page)).toHaveCount(0);
  });

  test('choosing a colour in the picker updates the swatch', async ({ page }) => {
    await openGrammar(page);
    await page.locator('#colorAdvancedConfig').click();
    const dialog = page.locator('#grammarClrModal');
    const swatch = dialog.locator('.sp-replacer:visible').first();
    const before = await swatch.locator('.sp-preview-inner').evaluate((e) => getComputedStyle(e).backgroundColor);

    await swatch.click();
    const hex = palette(page).locator('.sp-input');
    await hex.fill('#00ff00');
    await palette(page).getByText('choose').click();
    await expect(palette(page)).toHaveCount(0);

    const after = await swatch.locator('.sp-preview-inner').evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(after).toBe('rgb(0, 255, 0)');
    expect(after).not.toBe(before);
  });
});
