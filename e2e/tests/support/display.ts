import { expect, Page, queryUrl, firstPanel } from './fixtures';

/** Click through the first-use hints ("Done") that appear when several versions or interlinear are shown. */
export async function dismissHints(page: Page) {
  for (let i = 0; i < 3; i++) {
    const clicked = await page
      .getByRole('button', { name: 'Done' })
      .click({ timeout: 1500 })
      .then(() => true, () => false);
    if (!clicked) return;
  }
}

/** Open the page with these versions (e.g. 'KJV@version=OSHB') and optional extra URL parameters. */
export async function openVersions(page: Page, versions: string, reference = 'Gen.1', extra = '') {
  await page.goto(queryUrl(`version=${versions}@reference=${reference}`) + extra);
  await expect(firstPanel(page).getByText(/beginning|multitudes/).first()).toBeVisible();
  await dismissHints(page);
}

/** The gear button of the first panel ("Options" menu). */
export const optionsButton = (page: Page) => page.getByTitle('Options').first();

/** The menu stays open after choosing an entry, so only click the gear when it is closed. */
export async function openOptions(page: Page) {
  if (!(await page.getByText('Display options').isVisible())) await optionsButton(page).click();
  await expect(page.getByText('Display options')).toBeVisible();
}

/** Choose a display option (e.g. "Headings") and wait for the passage to be redrawn. */
export async function toggleOption(page: Page, name: string) {
  await openOptions(page);
  await menuEntry(page, name).click();
}

/** An entry in the options menu, e.g. "Column view" or "Headings". */
export const menuEntry = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) }); // names can carry a check mark after the text

export async function chooseView(page: Page, name: 'Interleaved' | 'Interlinear' | 'Column view') {
  await openOptions(page);
  await menuEntry(page, name).click();
  await dismissHints(page);
}
