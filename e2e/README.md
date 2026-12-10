# STEP browser tests (Playwright)

End-to-end tests that drive a real browser against a running STEP server. They
pin down how the passage view behaves today, so refactors (event delegation,
jQuery upgrades, ES modules, XSLT changes) can be checked against them.

## Running

1. Start STEP locally so it serves on `http://localhost:8989` (build with
   `mvn install -DskipTests`, then run `step-server`'s `STEPTomcatServer`).
   The server needs the **KJV**, **OSHB** and **LXX** modules (STEP Desktop installs them,
   or see [CI](#ci)). Tests use only freely licensed texts.
2. In this folder:

```bash
npm install
npx playwright install chromium webkit   # first time only
npm test
```

Useful variants:

| Command | What it does |
|---|---|
| `npm run test:ui` | Interactive runner: time-travel through each step, re-run on save |
| `npm run test:headed` | Watch the browser while tests run |
| `npm run report` | Open the HTML report from the last run (traces + screenshots of failures) |
| `STEP_URL=https://staging.example.org npm test` | Run against another server |
| `STEP_DEBUG=1 npm test` | Load STEP's unminified JS files (`?debug`) instead of the minified bundle |
| `npx playwright test --project=mobile-chromium` | Only the touch tests |

## CI

`.github/workflows/e2e-tests.yml` runs the whole suite on every pull request and on pushes to
`master` (about 20 minutes). It builds JSword and STEP, installs the free modules, starts the
embedded server, waits for it to answer, indexes the modules, then runs Playwright
(Chromium, WebKit and the mobile project; one retry).

- **Modules:** only freely licensed ones, installed by `npm run install-modules`
  (`scripts/install-free-modules.mjs`): KJV and OSHB from CrossWire, LXX_th and THOT from
  STEP's public package server. ESV, NIV and STEP's ESV_th are licensed and are never
  downloaded or committed. The server refuses to work without a module called `ESV_th`, so the
  script registers a **stand-in** (KJV text under that name) when the real one is missing. Tests
  must not rely on it; name `KJV`, `OSHB` or `LXX` explicitly. A test that truly needs a licensed
  module should call `test.skip(condition, 'reason')`.
- **Server flags:** `-Dstep.loader=true` builds STEP's lexicon and subject indexes at startup;
  `GET /rest/setup/indexAll` then builds the Bible text indexes (search needs them).
- **If a run fails**, open the run on GitHub and download the artifacts:
  `playwright-report` (HTML report, plus traces and screenshots in `test-results/`; unzip
  and run `npx playwright show-report playwright-report`, or open a trace at
  <https://trace.playwright.dev>) and `step-server-log`.
- **Visual snapshot tests** (`toHaveScreenshot`) are not part of this suite yet.

To reproduce CI on your machine (PowerShell and bash alike), after `mvn install -DskipTests`:
`npm run install-modules`, start the server (`STEP_OPTS="-Dstep.loader=true" scripts/run-local.sh` on macOS/Linux; on Windows
start `STEPTomcatServer` with `-Dstep.loader=true -Dstep.skipBookInstallation=true`), call
`http://localhost:8989/rest/setup/indexAll` once, then `npm test`. Back up your
real `Sword`/`JSword` folders first if you have STEP Desktop installed: `install-modules`
only adds what is missing, but `step.loader=true` rebuilds STEP's indexes.

## Recording for pull requests

Every PR that adds browser tests should include a recording of them running:

```bash
npm run record -- <spec name>      # e.g. passage-navigation; omit to record everything
```

To point it (or `npm test`) at another server, set `STEP_URL`: `STEP_URL=http://localhost:8990 npm run record`
on macOS/Linux, `$env:STEP_URL="http://localhost:8990"; npm run record` in PowerShell.

This runs desktop Chromium slowed down (400 ms per action; `STEP_SLOWMO=ms` to change it) with no overlays, and
writes `recording/recording.mp4` (needs `ffmpeg`). GitHub has no API for PR
attachments, so drag the mp4 into the PR description in the browser.

## Visual tests

Screenshot comparisons (`toHaveScreenshot`) of STEP's key screens, so a restyle or library
upgrade shows up as a reviewable image diff. They are **not** part of `npm test` and not run in CI yet
(CI is a later step); you run them locally, in Docker.

Screens (1440x900 `desktop` and 375x812 `mobile`, 22 images in `snapshots/`): home page with a passage,
interlinear, Bible picker, passage picker, search dialog, and the sidebar with a lexicon entry (on the phone,
the quick lexicon that opens instead). Plus five **Resources pages**, chosen to differ from each other: Harmony of
the Gospels (long table with search), Biblical locations (table, icons, select), Chronology (timeline),
Genealogy (SVG family tree) and Maps (tabbed image viewer). Free modules only (KJV, OSHB); the Resources
pages show references, not Bible text.

On a wide screen the table pages redirect into `split.html`, which embeds the whole STEP app in the default Bible
(often a licensed one). The tests open them inside a frame of their own, which skips the redirect, and map the
versioned `html/json/<version>/` path that built pages request to the plain path a dev server serves.

```bash
# STEP must be running on the host (default http://localhost:8989)
npm run test:visual            # compare against the committed baselines
npm run test:visual:update     # regenerate every baseline
npm run test:visual -- -g "search"   # extra arguments go to playwright
```

The same commands work in PowerShell. Another port: `STEP_URL=http://localhost:8990 npm run test:visual`
(`$env:STEP_URL=...` in PowerShell).

- **How it runs:** `scripts/visual.mjs` starts the official `mcr.microsoft.com/playwright:v<version>-noble` image,
  the version taken from `package-lock.json`, so Chromium, fonts and the OS are identical on macOS, Windows and Linux.
  `node_modules` lives in a Docker volume (Linux binaries). The first run downloads the image (about 2 GB).
  The container reaches the server on your machine at `host.docker.internal` (Docker Desktop on macOS and Windows;
  on Linux the script adds `--add-host=host.docker.internal:host-gateway`). A full run takes about 10 seconds.
- **Reviewing a diff:** a failure prints the number of different pixels. Run `npm run report` and open the failed
  test: the report shows *expected*, *actual* and *diff* with a slider and side-by-side views. The PNGs are
  also in `test-results/<test>/` (`*-expected.png`, `*-actual.png`, `*-diff.png`).
- **When updating baselines is right:** only when the change on screen is intended (a redesign, a deliberate
  CSS tweak, new text). Run `npm run test:visual:update`, then look at `git diff --stat e2e/snapshots` and open every
  changed image, and describe the visible change in the PR. An unexpected diff is a bug, not a reason to update.
  Do not update baselines from a server that has different data or modules than the one the baselines came from.
- **Tolerance:** `maxDiffPixelRatio: 0.0005` (about 650 pixels of a desktop screenshot) and a per-pixel `threshold` of
  0.15, set in `playwright.visual.config.ts`. A run of the amd64 image (emulated) matched baselines made on arm64 exactly,
  so the slack is headroom. A single changed button border fails; a one-pixel change in a corner radius does not.
- **What is frozen:** animations and transitions are switched off from page start, carets are hidden, the page waits
  for fonts, network idle and scroll positions to settle, locale/timezone are fixed, and the welcome panel's
  "© STEPBible - year" line is masked. The Bible picker hides the list of languages and the "Showing N of M"
  count, which depend on the modules installed on the machine. If you add a screen that lists installed modules or
  shows a date, freeze it the same way. Never screenshot licensed text (ESV, NIV...): the repository is public.
- **Adding a screen:** add a test to `tests/visual/screens.visual.ts` that ends with
  `await settle(page); await expect(page).toHaveScreenshot('name.png', shot(page));`, run the update command and
  commit the new images (`snapshots/<spec>/<name>-<project>.png`).
- **For CI later:** the job needs Docker or `container: mcr.microsoft.com/playwright:v<version>-noble`, a running STEP
  with the free modules (see [CI](#ci), if present), `STEP_URL` pointing at it, and a Linux runner. Baselines were
  made on arm64 and verified on amd64, so CI should reproduce them.

## Layout

- `playwright.config.ts`: three projects.
  - `desktop-chromium` and `desktop-webkit` run `*.spec.ts` with a mouse.
  - `mobile-chromium` runs `*.touch.spec.ts` on an Android profile. STEP detects
    touch devices from the user agent in `start.jsp`.
- `tests/support/fixtures.ts`:
  - **Shared helpers:** `openPassage`, `wordsWithStrong`, and others.
  - **An automatic check that fails any test with an uncaught JS error.**
- `tests/passage-navigation.spec.ts` (+ `.touch.spec.ts`): `?q=` URLs (chapter,
  range, verse, two versions, search URLs), the chapter arrows, browser
  back/forward, and the passage button following the scroll position.
- `tests/search.spec.ts` (+ `support/search.ts`): the "Search the Bible" dialog:
  suggestions for words, phrases, Strong's numbers and Greek/Hebrew
  transliterations, and the results they open. The reference autocomplete of
  the old search box (`#top_input_area`) is hidden in today's UI; see the note
  at the top of the spec.
- `tests/passage-picker.spec.ts`, `tests/bible-picker.spec.ts` (+ `support/pickers.ts`):
  the reference button (pick a book and chapter, or type `Rev 21`) and the
  version button (tick or untick translations). Free modules only.
- `tests/display-options.spec.ts` (+ `support/display.ts`): the gear menu:
  Interleaved, Column view and Interlinear (KJV + OSHB), and the display toggles
  (headings, verse numbers, verses on separate lines, red letters).
- `tests/notes-and-interlinear-hover.spec.ts`: footnote markers (▼) and their
  hover note, and hovering words in Interlinear view. Cross-reference popups are
  not covered (no free module has cross-references).
- `tests/sidebar.spec.ts`, `tests/copy.spec.ts`, `tests/panels.spec.ts`: the
  sidebar and top-menu tools (word analysis, Analysis, Grammar, Font), the Copy
  dialog (clipboard checks run on Chromium only) and adding/closing panels.
- `tests/bookmarks.spec.ts`, `tests/menu-defaults.spec.ts`: Recent/pinned
  bookmarks (kept in localStorage) and what the options menu shows to a
  first-time visitor. Each test gets a fresh browser context, so storage is empty.
- `tests/standalone-pages.spec.ts`: loads every page under `html/` and `J_Apps/`
  (found by reading the source tree, so new pages are included) and fails on
  uncaught JS errors or requests to STEP that return 400+. Pages that are broken
  today are listed in `KNOWN_BROKEN` and marked as expected failures (when one is
  fixed its test fails, telling you to delete the entry). `tests/resources-menu.spec.ts`
  checks the Resources menu and Chronology.
- `tests/user-data.spec.ts` (+ `support/storage.ts`, `fixtures/user-data/`): a
  returning visitor's saved localStorage (bookmarks, settings, sidebar, in the
  format Backbone.localStorage writes) is shown and survives use and reloads.
  To add a case, put another `<name>.json` (key -> string) in `fixtures/user-data/`
  and load it with `loadStorageFixture`. Keep fixtures small and free of Bible text.
- `tests/url-encoding.spec.ts`: text typed into the search dialog (and passed to `$.getSafe`) containing `[`, `#`, `%`, `?` reaches the
  server intact, and already-encoded arguments are not encoded twice.
- `tests/compression.spec.ts`: the JS bundle and passage JSON are gzipped by the embedded server.
- `tests/strongs-hover.spec.ts`: Strong's hover highlighting, the quick
  lexicon and click-to-focus/sidebar.
- `tests/strongs.touch.spec.ts`: held-touch vs. short-touch behaviour.

## Writing tests

- **Use the helpers in `support/fixtures.ts`:** `queryUrl()`, `firstPanel()`,
  `verses()`, `nextChapter()`, `referenceButton()`… They honour `STEP_DEBUG`.
  Toolbar buttons and arrows have a `title`, not a text label, so select them
  with `getByTitle(...)` (the English tooltip text).
- **Phone tests:** STEP shows a one-off "swipe" intro (a "Done" button) after
  the first chapter change on touch devices. Dismiss it if the test needs the
  arrows afterwards.

- **Assert on behaviour, not implementation.** Check what the user would see
  (which words are highlighted, what the popup says), never which function ran.
  That way the tests still hold when the code underneath is replaced.
- **Prefer transliterations and Strong's numbers over Greek or Hebrew text in
  assertions.** STEP's lexicon data uses polytonic accent codepoints (e.g. U+1F77
  rather than U+03AF), so a Greek string typed on a keyboard often won't match.
- **The `strong` attribute is a space-separated list**
  (`"G3588 G3056 lemma.TR:ο lemma.TR:λογος"`). Use `[strong~="G3056"]` to match
  one number.
- **Touch needs a real held touch.** STEP ignores touches shorter than 50ms
  (`TOUCH_DURATION`), so `locator.tap()` does nothing. Use the `touch()` helper
  in the touch spec, which holds the touch through the DevTools protocol.

- **jQuery Migrate.** With `STEP_DEBUG=1` the page loads jquery-migrate and
  the fixtures fail a test on a `JQMIGRATE` warning for an API jQuery 3 removed.
  Deprecation warnings for things that still work are ignored (see
  `TOLERATED_MIGRATE` in `support/fixtures.ts`).

## Test hooks

Where a control has no accessible name (icon-only buttons), the app carries a
`data-testid`: `passage-picker-back` (the arrow in the passage picker) and `sidebar-close` (the × of the sidebar).

## Known flakes

- In WebKit, under several parallel workers, "the results URL can be reloaded"
  fails about 1 run in 200 with `Script error for: quick_lexicon` (a lazily
  loaded script failing to download). CI retries once.

## Known gaps / open questions

- On a phone-width screen, a second held touch on the same word closes the
  quick lexicon but leaves the highlight, and does not open the sidebar. It
  isn't clear whether that's intended, so it isn't asserted yet.
- No coverage yet for interlinear/interleaved/compare modes, notes and xref
  popups, search, or URL routing.
