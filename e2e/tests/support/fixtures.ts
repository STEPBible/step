import { test as base, expect, type Locator, type Page } from '@playwright/test';

/**
 * Migrate messages that are tolerated. These APIs are deprecated in jQuery 3 but still work in 3.7 (they are removed
 * in jQuery 4), and STEP uses them in many places (`.click(fn)`, `$.trim`, `.bind` ...). The page is also in quirks
 * mode today because of a malformed doctype. Anything else, such as an API jQuery 3 removed and Migrate restores,
 * fails the test. Shrink this list as the code is modernised; do not add to it.
 */
const TOLERATED_MIGRATE = /Quirks Mode|is deprecated(?!.*removed)|event shorthand is deprecated|Number-typed values are deprecated/;
const isMigrateProblem = (text: string) =>
  text.includes('JQMIGRATE') && !text.includes('Migrate is installed') && !TOLERATED_MIGRATE.test(text);

/**
 * Shared fixtures for STEP browser tests.
 *
 * Every test fails if the page throws an uncaught JavaScript error. During a
 * refactor that is often the first sign something broke, before any visible
 * behaviour changes.
 *
 * Every test also fails on a jQuery Migrate warning (`JQMIGRATE: ...` in the console), which means the page
 * called an API that jQuery 3 removed (deprecations that still work in 3.7 are tolerated, see below). Migrate is
 * loaded by `start.jsp` only in `?debug` mode, so run the suite with `STEP_DEBUG=1` to check the main app. The
 * minified page and the standalone pages (which load their own jQuery) do not ship it, so this check is a no-op there.
 */
export const test = base.extend<{ pageErrors: Error[]; migrateWarnings: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: Error[] = [];
      page.on('pageerror', (e) => errors.push(e));
      await use(errors);
      expect(errors.map((e) => e.message), 'uncaught page errors').toEqual([]);
    },
    { auto: true },
  ],
  migrateWarnings: [
    async ({ page }, use) => {
      const warnings: string[] = [];
      page.on('console', (m) => {
        if (isMigrateProblem(m.text())) warnings.push(m.text());
      });
      await use(warnings);
      expect(warnings, 'jQuery Migrate warnings (a removed or deprecated jQuery API was used)').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export interface PassageQuery {
  versions: string[];
  reference: string;
  /** STEP display option letters, e.g. "HVGUNC". */
  options?: string;
  /** e.g. "INTERLINEAR", "INTERLEAVED", "COLUMN" */
  display?: string;
}

export function passageUrl({ versions, reference, options = 'HVGUNC', display }: PassageQuery): string {
  const q = [...versions.map((v) => `version=${v}`), `reference=${reference}`].join('@');
  let url = `/?q=${q}&options=${options}&skipwelcome`;
  if (display) url += `&display=${display}`;
  // STEP_DEBUG=1 makes start.jsp load the individual, unminified JS files
  // instead of the minified bundle (which also renames object properties).
  if (process.env.STEP_DEBUG) url += '&debug';
  return url;
}

/**
 * URL for an arbitrary `?q=` query, e.g. `version=KJV@reference=John.3` or
 * `version=KJV@text=love`. Honours STEP_DEBUG like passageUrl.
 */
export function queryUrl(q: string): string {
  let url = `/?skipwelcome&q=${q}`;
  if (process.env.STEP_DEBUG) url += '&debug';
  return url;
}

/** The first (left-most) passage panel. */
export const firstPanel = (page: Page) => page.locator('.passageContainer[passage-id="0"]');

/** Verses rendered in the first panel. */
export const verses = (page: Page) => firstPanel(page).locator('.verse');

/** Opens a passage and waits until its words (with Strong's tags) are rendered. */
export async function openPassage(page: Page, query: PassageQuery): Promise<Locator> {
  await page.goto(passageUrl(query));
  const passage = page.locator('.passageContainer[passage-id="0"] .passageContentHolder');
  await expect(passage.locator('[strong]').first()).toBeVisible();
  return passage;
}

/**
 * Words in the passage tagged with a given Strong's number. The `strong`
 * attribute is a space-separated list, e.g. "G3588 G3056 lemma.TR:ο lemma.TR:λογος",
 * so `~=` matches a whole token.
 */
export function wordsWithStrong(passage: Locator, strong: string): Locator {
  return passage.locator(`[strong~="${strong}"]`);
}

/** Elements in the passage that currently carry a CSS class. */
export function withClass(passage: Locator, cls: string): Locator {
  return passage.locator(`.${cls}`);
}

/** Strong's attribute values of every element that has `cls`. */
export async function strongsWithClass(passage: Locator, cls: string): Promise<string[]> {
  return withClass(passage, cls).evaluateAll((els) => els.map((e) => e.getAttribute('strong') ?? ''));
}

/** The "previous chapter" / "next chapter" arrows (identified by their tooltips). */
export const previousChapter = (page: Page) => page.getByTitle('Displays the previous chapter');
export const nextChapter = (page: Page) => page.getByTitle('Displays the next chapter');

/** The passage-picker button; its label shows the current reference, e.g. "Psa 119:147". */
export const referenceButton = (page: Page) => page.getByTitle('Select a new passage');

export const quickLexicon = (page: Page) => page.locator('#quickLexicon');

/** Mouse-hover delay before the quick lexicon opens (MOUSE_PAUSE in step_constants.js). */
export const MOUSE_PAUSE_MS = 450;
