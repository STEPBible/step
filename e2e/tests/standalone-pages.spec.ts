import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from './support/fixtures';

/**
 * Smoke test for every standalone page shipped under html/ and J_Apps/:
 * the page loads, shows something and makes no failing requests (status 400+) to
 * STEP. Uncaught JavaScript errors already fail every test via the shared
 * fixture. Console messages are not checked: WebKit logs harmless warnings
 * (e.g. a <link rel=preload> without `as`) and the framed pages log
 * cross-origin messages, which would make the test noisy.
 *
 * The list is read from the source tree, so a new page is covered automatically.
 * Left out: html/json/** (HTML fragments the User Guide app loads into itself,
 * not pages), html/cookies_policy_files and html/copyrights (assets of a page).
 */

const WEBAPP = path.join(__dirname, '..', '..', 'step-web', 'src', 'main', 'webapp');
const ROOTS = ['html', 'J_Apps'];
const SKIP_DIRS = ['html/json', 'html/cookies_policy_files', 'html/copyrights'];

function pagesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(WEBAPP, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (SKIP_DIRS.includes(rel)) continue;
    if (entry.isDirectory()) out.push(...pagesUnder(rel));
    else if (/\.html$/.test(entry.name)) out.push(rel);
  }
  return out;
}

/** Pages that need a query string to show anything (taken from the links in the app's menus). */
const QUERY: Record<string, string> = {
  'html/J_AppsHtml/J_Genealogy/j_peopleSplit3.html': '?showBuiltInTrees',
};

/**
 * Pages that are broken today when opened directly. They are marked as
 * expected failures: the test stays in the list, and starts failing (telling
 * you to remove the entry) the day the page is fixed.
 */
const KNOWN_BROKEN: Record<string, string> = {
  'html/add_header_to_color_config.html': 'throws "$ is not defined" (jQuery is not loaded)',
  'html/open_color_code_grammar.html': 'throws "$ is not defined" (jQuery is not loaded)',
  'html/save_color_code_grammar.html': 'throws "$ is not defined" (jQuery is not loaded)',
  'html/additional_examples.html': 'shows nothing and throws a TypeError (needs data it is not given)',
  'html/sort_verb_item.html': 'shows almost nothing and throws a JavaScript error',
  'html/sort_ot_verb_item.html': 'shows almost nothing and throws a JavaScript error',
  'html/biblica_maps.html': 'requests html/static/static.css, which does not exist (404)',
};

/** Broken only in WebKit (WebKit reports it as an uncaught error, Chromium doesn't). */
const KNOWN_BROKEN_WEBKIT: Record<string, string> = {
  'html/split.html': 'posts a message to https://www.stepbible.org, which fails on any other host',
  'html/split3.html': 'posts a message to https://www.stepbible.org, which fails on any other host',
};

const pages = ROOTS.flatMap(pagesUnder).sort();

test.describe('standalone pages', () => {
  test('the list of pages was found', () => {
    expect(pages.length).toBeGreaterThan(30);
  });

  for (const page of pages) {
    test(page, async ({ page: browserPage, browserName }) => {
      test.fail(page in KNOWN_BROKEN, KNOWN_BROKEN[page]);
      test.fail(browserName === 'webkit' && page in KNOWN_BROKEN_WEBKIT, KNOWN_BROKEN_WEBKIT[page]);
      const problems: string[] = [];
      const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost').origin;

      browserPage.on('response', (r) => {
        if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
      });

      await browserPage.goto(`/${page}${QUERY[page] ?? ''}`);
      // Give late requests (and any 404s among them) a chance to show up, but don't
      // insist on a quiet network: pages that embed whole STEP frames (e.g.
      // j_peopleSplit3) keep requesting in WebKit and never go idle.
      await browserPage.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);

      // some pages are graphics or frames with little text
      const text = (await browserPage.locator('body').innerText()).trim().length;
      const graphics = await browserPage.locator('canvas, svg, img, iframe').count();
      expect(text > 5 || graphics > 0, 'page shows text or graphics').toBe(true);
      expect(problems).toEqual([]);
    });
  }
});
