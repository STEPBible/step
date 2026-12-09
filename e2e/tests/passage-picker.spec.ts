import { test, expect, firstPanel, referenceButton, verses } from './support/fixtures';
import { openPassagePicker, passageBox, pickerLink } from './support/pickers';

/**
 * The passage picker (the reference button in the panel toolbar): pick a book,
 * then a chapter, or type a reference. KJV only.
 *
 * These also stand in for #442's reference-autocomplete scenarios (`Mar`, `Ob`,
 * `Rom`): the old search box that used to autocomplete them is hidden, and this
 * is where references are entered today.
 */

test.describe('passage picker', () => {
  test('opens with every book of the Bible to choose from', async ({ page }) => {
    await openPassagePicker(page);
    await expect(page.getByText('Please select a book')).toBeVisible();
    await expect(page.getByText('Old Testament', { exact: true })).toBeVisible();
    await expect(page.getByText('New Testament', { exact: true })).toBeVisible();
    for (const book of ['Gen', 'Obad', 'Mal', 'Matt', 'Rom', 'Rev']) {
      await expect(pickerLink(page, book)).toBeVisible();
    }
  });

  test('choosing a book then a chapter shows that chapter', async ({ page }) => {
    await openPassagePicker(page);
    await pickerLink(page, 'Mark').click();

    await expect(page.getByText('Please select a chapter')).toBeVisible();
    await expect(pickerLink(page, '16')).toBeVisible();
    await expect(pickerLink(page, '17')).toHaveCount(0); // Mark has 16 chapters

    await pickerLink(page, '5').click();
    await expect(passageBox(page)).toBeHidden();
    await expect(referenceButton(page)).toHaveText('Mar 5');
    await expect(page).toHaveURL(/reference=Mark\.5/);
    await expect(firstPanel(page)).toContainText('Gadarenes');
  });

  test('the back arrow returns from chapters to the list of books', async ({ page }) => {
    await openPassagePicker(page);
    await pickerLink(page, 'Mark').click();
    await expect(page.getByText('Please select a chapter')).toBeVisible();

    await page.getByTestId('passage-picker-back').click(); // icon-only button: no accessible name to select by
    await expect(page.getByText('Please select a book')).toBeVisible();
  });

  test('a typed reference is shown when Enter is pressed', async ({ page }) => {
    await openPassagePicker(page);
    await passageBox(page).fill('Rev 21');
    await passageBox(page).press('Enter');

    await expect(referenceButton(page)).toHaveText('Rev 21');
    await expect(page).toHaveURL(/reference=Rev\.21/);
    await expect(verses(page).first()).toBeVisible();
  });

  test('a partial book name still finds the book (the "Mar" case)', async ({ page }) => {
    await openPassagePicker(page);
    await passageBox(page).fill('Mar 2');
    await passageBox(page).press('Enter');

    await expect(referenceButton(page)).toHaveText('Mar 2');
  });

  test('several references can be typed at once', async ({ page }) => {
    await openPassagePicker(page);
    await passageBox(page).fill('John 3:16, Rom 3:23');
    await passageBox(page).press('Enter');

    await expect(firstPanel(page)).toContainText('For God so loved the world');
    await expect(firstPanel(page)).toContainText('all have sinned');
  });

  test('"New panel" shows the chosen passage beside the current one', async ({ page }) => {
    await openPassagePicker(page);
    await page.getByRole('combobox').selectOption({ label: 'New panel' });
    await pickerLink(page, 'Gen').click();
    await pickerLink(page, '1').click();

    await expect(page.locator('.passageContainer')).toHaveCount(2);
    await expect(page.locator('.passageContainer[passage-id="0"]')).toContainText('John 3');
    await expect(page.locator('.passageContainer[passage-id="1"]')).toContainText('In the beginning');
  });

  test('the close button dismisses the picker without changing the passage', async ({ page }) => {
    await openPassagePicker(page);
    await page.getByRole('button', { name: 'X', exact: true }).click();

    await expect(passageBox(page)).toBeHidden();
    await expect(referenceButton(page)).toHaveText('Joh 3');
  });
});
