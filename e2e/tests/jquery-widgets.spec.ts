import { test, expect, queryUrl, firstPanel, type Page } from './support/fixtures';
import { openVersions, openOptions, menuEntry } from './support/display';

/**
 * Dialogs, hints and standalone pages that are built with jQuery and Bootstrap/intro.js
 * plugins and had no browser test when jQuery went from 1.10 to 3.7: the About modal,
 * the feedback form, the first-use hint, and the genealogy and chronology viewers.
 */

test.describe('About dialog', () => {
  test('opens from the More menu, shows the version, and closes with OK', async ({ page }) => {
    await openVersions(page, 'KJV', 'John.1');
    await page.getByText('More', { exact: true }).click();
    await page.getByText('About...').click();

    const about = page.locator('#aboutModal');
    await expect(about).toBeVisible();
    await expect(about).toContainText('Scripture Tools for Every Person');
    await expect(about).toContainText(/\d+\.\d+\.\d+/);

    await about.locator('.closeModal').click();
    await expect(about).toBeHidden();
    // the page behind it is usable again (the dialog stops background scrolling while open)
    await expect(firstPanel(page)).toContainText('In the beginning was the Word');
  });
});

test.describe('feedback form', () => {
  // The toolbar button is only rendered on non-local servers, but the form is always built.
  const open = async (page: Page) => {
    await openVersions(page, 'KJV', 'John.1');
    await page.evaluate(() => (window as any).$('#raiseSupport').modal('show'));
    await expect(page.locator('#raiseSupport')).toBeVisible();
  };

  test('submitting an empty form flags the required fields and sends nothing', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => r.method() === 'POST' && sent.push(r.url()));
    await open(page);

    await page.locator('#raiseSupport .sendFeedback').click();
    const errors = page.locator('#raiseSupport .form-group.has-error');
    await expect(errors).toHaveCount(3); // email, summary, description (type has a default)
    expect(sent).toEqual([]);
  });

  test('an invalid email address is flagged until it is fixed', async ({ page }) => {
    await open(page);
    const dialog = page.locator('#raiseSupport');
    await dialog.locator('#feedbackEmail').fill('not-an-email');
    await dialog.locator('#feedbackSummary').fill('Summary');
    await dialog.locator('#feedbackDescription').fill('Description');
    await dialog.locator('.sendFeedback').click();
    await expect(dialog.locator('.form-group.has-error')).toHaveCount(1);

    await dialog.locator('#feedbackEmail').fill('someone@example.com');
    await dialog.locator('.sendFeedback').click();
    await expect(dialog.locator('.form-group.has-error')).toHaveCount(0);
  });

  test('Cancel closes the form and reopening it starts blank', async ({ page }) => {
    await open(page);
    const dialog = page.locator('#raiseSupport');
    await dialog.locator('#feedbackSummary').fill('Something');
    await dialog.locator('.cancelFeedback').click();
    await expect(dialog).toBeHidden();

    await page.evaluate(() => (window as any).$('#raiseSupport').modal('show'));
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#feedbackSummary')).toHaveValue('');
  });
});

test.describe('first-use hint (intro.js)', () => {
  test('the interlinear word-order hint appears once and Done dismisses it', async ({ page }) => {
    // not openVersions()/chooseView(): they click hints away
    await page.goto(queryUrl('version=KJV@version=OSHB@reference=Gen.1'));
    await expect(firstPanel(page).getByText(/beginning/).first()).toBeVisible();
    await openOptions(page);
    await menuEntry(page, 'Interlinear').click();
    const hint = page.locator('.introjs-tooltip');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('first Bible determines the word order');

    await page.getByRole('button', { name: 'Done' }).click();
    await expect(hint).toHaveCount(0);
    await expect(page.locator('.introjs-overlay')).toHaveCount(0);
  });
});

test.describe('genealogy viewer', () => {
  test('shows a person and their relatives, and a relative link moves to that person', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Genealogy/j_genealogy.html');
    await expect(page.getByText('High Priest', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Elisheba').first()).toBeVisible();

    await page.getByRole('button', { name: 'Moses' }).first().click();
    await expect(page.getByText('Aaron was the older brother').first()).toBeHidden();
    await expect(page.getByRole('button', { name: 'Aaron' }).first()).toBeVisible(); // now a sibling
  });
});

test.describe('chronology viewer', () => {
  test('shows an event with its description, and clicking another event shows that one', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Chronology/j_chronology.html');
    await expect(page.getByText('Jesus born; taken to temple').first()).toBeVisible();
    await expect(page.getByText('Luk.2.1-40').first()).toBeVisible();

    await page.getByText('Visit of the Magi; flight to Egypt').click();
    await expect(page.getByText('Mat.2', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Luk.2.1-40')).toHaveCount(0);
  });
});
