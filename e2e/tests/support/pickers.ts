import { expect, Page, queryUrl, referenceButton, verses } from './fixtures';

/** The passage picker's text box (placeholder: "Optionally type in passage, e.g.: 'Rev 21' …"). */
export const passageBox = (page: Page) => page.getByPlaceholder(/Optionally type in passage/);

/** A book / chapter / verse link inside the passage picker. Exact match so "John" never matches "1John". */
export const pickerLink = (page: Page, text: string) => page.getByRole('link', { name: text, exact: true });

export async function openPassagePicker(page: Page, reference = 'John.3') {
  await page.goto(queryUrl(`version=KJV@reference=${reference}`));
  await expect(verses(page).first()).toBeVisible();
  await referenceButton(page).click();
  await expect(passageBox(page)).toBeVisible();
}

export const versionButton = (page: Page) => page.getByTitle('Select Bible translations');

export async function openBiblePicker(page: Page, reference = 'John.3') {
  await page.goto(queryUrl(`version=KJV@reference=${reference}`));
  await expect(verses(page).first()).toBeVisible();
  await versionButton(page).click();
  await expect(page.getByPlaceholder('Optionally search')).toBeVisible();
}
