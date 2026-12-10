import { test, expect, openPassage, queryUrl, verses, firstPanel, wordsWithStrong, referenceButton } from '../support/fixtures';
import { dismissHints } from '../support/display';
import { versionButton } from '../support/pickers';
import type { Page } from '@playwright/test';

/**
 * Visual baselines of STEP's key screens, at 1440x900 ("desktop") and 375x812
 * ("mobile"). Free modules only (KJV, OSHB): never commit a screenshot of
 * licensed text. Run through `npm run test:visual` (see README.md).
 *
 * Anything that changes between runs is frozen or masked in `settle()` and
 * `SHOT`; reasons are given next to each.
 */

/**
 * Options for every screenshot. fullPage is off on purpose: the viewport is
 * what a visitor sees first, and a full-page capture of a long chapter would
 * make every verse a baseline.
 *
 * Masked (painted over in a solid colour, in baseline and comparison alike):
 *  - the welcome panel's "© STEPBible - <year>" line, which changes every January;
 */
const shot = (page: Page) => ({
  fullPage: false,
  mask: [
    page.getByText(/©\s*STEPBible/),
  ],
});

const FREEZE_CSS = `*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }`;

// Installed before any page script runs, so animations never start (adding the
// style later let the cookie notice and the dialogs be caught half-way in).
test.beforeEach(async ({ page }) => {
  await page.addInitScript((css) => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
    });
  }, FREEZE_CSS);
});

/**
 * Wait until the page has stopped changing: fonts loaded, network quiet, and
 * every scrollable area at rest. (On a phone STEP scrolls the passage a few
 * pixels while it settles, which moved the text behind dialogs between runs.)
 */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  await page.mouse.move(0, 0); // no stray hover highlight
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const positions = () =>
          Array.from(document.querySelectorAll('*'))
            .filter((e) => e.scrollTop || e.scrollLeft)
            .map((e) => `${e.tagName}${e.className}:${e.scrollTop},${e.scrollLeft}`)
            .concat(`win:${window.scrollY},${window.scrollX}`)
            .join('|');
        let last = positions();
        let stableFor = 0;
        const timer = setInterval(() => {
          const now = positions();
          stableFor = now === last ? stableFor + 100 : 0;
          last = now;
          if (stableFor >= 600) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
      }),
  );
}

async function openKjv(page: Page, reference: string) {
  await page.goto(queryUrl(`version=KJV@reference=${reference}`));
  await expect(verses(page).first()).toBeVisible();
}

test.describe('key screens', () => {
  test('home page with a passage', async ({ page }) => {
    await openKjv(page, 'John.3');
    await settle(page);
    await expect(page).toHaveScreenshot('home-passage.png', shot(page));
  });

  test('passage with interlinear on', async ({ page }) => {
    await page.goto(queryUrl('version=KJV@version=OSHB@reference=Gen.1') + '&display=INTERLINEAR');
    await expect(firstPanel(page).getByText(/beginning/).first()).toBeVisible();
    await dismissHints(page);
    await settle(page);
    await expect(page).toHaveScreenshot('interlinear.png', shot(page));
  });

  test('Bible picker', async ({ page }) => {
    await openKjv(page, 'John.3');
    await versionButton(page).click();
    // The picker lists every module installed on the machine (licensed ones too),
    // so narrow it to the one free module to keep the baseline identical everywhere.
    const search = page.getByPlaceholder('Optionally search');
    await expect(search).toBeVisible();
    await page.locator('label').filter({ hasText: /^All$/ }).click();
    await search.fill('King James');
    await expect(page.getByText('King James Version').first()).toBeVisible();
    // The language group buttons ("English +", "Chinese +"...) and the "Showing N of M"
    // count list whatever modules the machine running the server has installed (licensed
    // ones included), so they are removed rather than masked: a mask would still change
    // size with the number of groups.
    await page.addStyleTag({ content: '.langSpan, .langUL { display: none !important; }' });
    await page.getByText(/^Showing \d+ of \d+/).evaluate((e) => (e.textContent = 'Showing'));
    await settle(page);
    await expect(page).toHaveScreenshot('bible-picker.png', shot(page));
  });

  test('passage picker', async ({ page }) => {
    await openKjv(page, 'John.3');
    await referenceButton(page).click();
    await expect(page.getByPlaceholder(/Optionally type in passage/)).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('passage-picker.png', shot(page));
  });

  test('search dialog', async ({ page }) => {
    await openKjv(page, 'John.3');
    await page.getByTitle('Search the Bible').click();
    await expect(page.getByPlaceholder('Enter search word')).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('search-dialog.png', shot(page));
  });

  test('sidebar with a lexicon entry', async ({ page }) => {
    const passage = await openPassage(page, { versions: ['KJV'], reference: 'John.1' });
    const word = wordsWithStrong(passage, 'G3056').first();
    if (test.info().project.name === 'mobile') {
      // STEP ignores short touches, which is all a plain tap() sends: hold the touch like a finger does.
      const box = (await word.boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await page.waitForTimeout(200);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('#quickLexicon')).toBeVisible();
    } else {
      await word.click();
      await expect(page.locator('#sidebar')).toContainText('Word analysis');
      await expect(page.locator('#sidebar')).toContainText('(G3588)');
    }
    await settle(page);
    await expect(page).toHaveScreenshot('sidebar-lexicon.png', shot(page));
  });
});

/**
 * Pages from the Resources menu. They are plain HTML pages that share STEP's
 * Bootstrap 3 / jQuery / step-template.css, so a restyle or library upgrade
 * changes them, and they differ from each other: a long table with search,
 * a table with a map image and a select, a timeline, an SVG family tree, and
 * a tabbed map viewer. None shows Bible text (only references).
 */
test.describe('resources pages', () => {
  // On a wide screen the table pages redirect into split.html, which puts the
  // whole STEP app (default Bible: a licensed one on most machines) in a
  // left-hand frame. Loaded inside a frame of our own they skip that redirect
  // and show just the table, as on a phone.
  async function openTablePage(page: Page, path: string) {
    // In a build, the pages ask for html/json/<version>/x.json (the version token is replaced at
    // build time), which only a deployed server answers. Map it to the plain path this server has.
    await page.route(/\/html\/json\/[\d.]+\//, (r) =>
      r.continue({ url: r.request().url().replace(/\/json\/[\d.]+\//, '/json/') }),
    );
    await page.goto('/html/keyboard_shortcut.html'); // any same-origin page to host the frame
    await page.evaluate((src) => {
      document.body.innerHTML = `<iframe id="resource" src="${src}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`;
    }, path);
    await expect(page.frameLocator('#resource').locator('tbody tr').nth(20)).toBeAttached();
  }

  test('Harmony of the Gospels (long table with search)', async ({ page }) => {
    await openTablePage(page, '/html/gospel_harmony.html');
    await settle(page);
    await expect(page).toHaveScreenshot('resource-gospel-harmony.png', shot(page));
  });

  test('Biblical locations (table, icons, select)', async ({ page }) => {
    await openTablePage(page, '/html/places.html');
    await settle(page);
    await expect(page).toHaveScreenshot('resource-places.png', shot(page));
  });

  test('Chronology (timeline)', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Chronology/j_chronology.html');
    await expect(page.getByText('Herod the Great').first()).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('resource-chronology.png', shot(page));
  });

  test('Genealogy (family tree drawing)', async ({ page }) => {
    await page.goto('/html/J_AppsHtml/J_Genealogy/j_genealogy.html');
    await expect(page.locator('svg').first()).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('resource-genealogy.png', shot(page));
  });

  test('Maps (tabbed image viewer)', async ({ page }) => {
    await page.goto('/html/multimap.html');
    await expect(page.getByText('Middle East').first()).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('resource-maps.png', shot(page));
  });
});
