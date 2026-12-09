# STEP frontend upgrade plan

Status: **draft, 2026-12-08**. D1, D2, D5 and D6 decided 2026-12-08; the rest are open (see [Decisions](#decisions)).
Builds on `docs/ux/ROADMAP.md` (branch `claude/ux-improvement-exploration-ff13d3`),
the agent setup on `claude/agentic-dev-setup-bf17b4`, and the Playwright harness on
`claude/e2e-playwright-harness`.

## Starting point (measured on `master`, 26.12.2)

| Area | Today |
|---|---|
| Code | ~44k lines of hand-written ES5 in `step-web/src/main/webapp/js`. `step.util.js` alone is 5,883 lines. State lives in `step.*` globals and Backbone models persisted to `localStorage` (99 call sites). |
| Libraries | jQuery 1.10.2, Bootstrap 3.1.1, Backbone 1.0.0, underscore 1.4, RequireJS 2.1.9, select2 3.4.5 (34 call sites), qTip2 2.0.1 (15), intro.js 3.3.1 (28), spectrum, html2canvas, d3 v7, json2/html5shiv/respond (IE8 shims), TinyMCE (unused: only the dead `view_display_notes.js` references it, and nothing loads that file). |
| Build | Maven only. `sass-maven-plugin` 3.5.3 and `minify-maven-plugin` (YUI Compressor, ES5 only), plus ~600 lines of `replacer` regex rewrites of identifiers in `step-web/pom.xml`. Every JS file is listed by hand in `start.jsp` (debug) and `pom.xml` (minified). |
| Pages | `start.jsp` is the app. 23 standalone pages in `html/` and `J_Apps/` load their own copies of jQuery, Bootstrap and underscore. |
| Mobile | 97 `step.touchDevice` / `touchWideDevice` checks instead of a responsive layout. No manifest, no service worker. |
| Weight | ~1.2 MB JS+CSS uncompressed on first load (210 KB JS + 40 KB CSS gzipped, with the gzip fix on the UX branch). |
| Tests | Java unit tests in CI. Playwright tests for Strong's hover/touch exist on a branch but aren't merged. No JS unit tests, no visual tests, no frontend CI. |
| Licences | STEP is BSD-3. **intro.js 3.x is AGPL-3.0 or commercial**: verify, and plan to replace it regardless. |

Hard constraints (unchanged, plus contributor platforms): contributors build and test on
macOS **and Windows** (see [Contributor platforms](#contributor-platforms-macos-and-windows));
the server keeps returning HTML; Java 8 server; all
assets ship inside the WAR; one `mvn` command builds the desktop installer; fast on
poor networks; no runtime CDNs; `?q=…` URLs and users' stored settings/bookmarks are
public contracts that must keep working.

## Principles for decades-long choices

1. **Bet on the platform, not on frameworks.** Native `<dialog>`, the Popover API,
   CSS custom properties, container queries, `:has()`, anchor positioning, View
   Transitions, ES modules and Custom Elements will outlive any library. Where a
   library is needed, prefer one that is a thin layer over a standard.
2. **Every third-party library sits behind our own module.** Call sites import
   `ui/popover.ts`, never `@floating-ui/dom` or qtip directly. Swapping a library
   then means changing one adapter, and its tests, not 30 call sites.
3. **Tests describe behaviour, not implementation.** Playwright selects by role,
   label and `data-testid`, never by library class names (`.qtip-*`, `.select2-*`),
   so the suite stays valid when the library under it is swapped.
4. **Own the design system.** Tokens + a small set of our own components. No
   off-the-shelf component library as the visual foundation (Bootstrap 3 shows what
   that costs after 10 years).
5. **Boring, widely used, standards-based tooling**, configured minimally so the
   tool itself can be replaced: TypeScript, Vite, Vitest, Playwright, ESLint, npm.
6. **Plain TypeScript for logic, no UI framework in shared code.** Search parsing,
   reference handling, morphology, highlight rules and settings live in
   framework-free modules that the web app, a native shell and tests all import.

## Recommended stack

| Concern | Choice | Why it should last / how it's contained |
|---|---|---|
| Language | **TypeScript** for new modules; `// @ts-check` on legacy files as they're touched | De facto standard; compiles to plain JS, so it can be dropped later at low cost. |
| Bundler | **Vite**, run from Maven with `frontend-maven-plugin` (pinned Node + npm, downloaded by Maven) | Output is plain ES modules with hashed filenames; config stays tiny so swapping to esbuild/Rolldown is cheap. Replaces YUI, the per-file lists and the `replacer` hacks. Desktop build stays one `mvn` command. |
| Package manager | **npm** with a lockfile | Ships with Node; longest support horizon. One `package.json` for the web frontend (location: see decision D7). |
| Contributor tool versions | **mise** (`mise.toml`: JDK 8, Maven, Node) | One file pins every tool on macOS, Windows and Linux; replaces per-OS install instructions. Optional: the Maven build still downloads its own Node, so `mvn` alone keeps working. |
| CSS | **Sass → plain CSS with custom properties** (keep `tokens.scss`), modern CSS, logical properties for RTL | Already in use. Drop Bootstrap's CSS per component as the redesign replaces it. |
| Interactive components | **Custom Elements**, authored with **Lit** where templating helps (decision D2) | Custom Elements work inside server-rendered HTML, in any future framework and in a Capacitor shell. Lit is ~5 KB and maintained by Google; if it dies the elements still run. |
| Popovers / tooltips | Native Popover API + `@floating-ui/dom` behind `ui/popover.ts` (CSS anchor positioning when the browser baseline allows) | Replaces qTip2 and Bootstrap popovers. |
| Dialogs / sheets | Native `<dialog>` wrapped in our own `step-dialog` / `step-sheet` | Replaces 27 Bootstrap modals; bottom sheet for mobile. |
| Select / autocomplete | Our own accessible combobox element (WAI-ARIA pattern) | Replaces select2 3.4 (select2 4 is a rewrite, so don't upgrade). |
| Onboarding | Our own small coach-mark component | Removes the intro.js licence question. |
| Icons | Lucide SVG sprite (already on UX branch) | ISC licence; static SVG, no runtime. |
| State & routing | Plain TS modules + URL; a settings module that reads the existing Backbone `localStorage` keys and migrates them once | Backbone retired view by view. |
| Native app shell | **Capacitor** (decision D1) | Wraps the same web build for iOS/Android; plugins for share, storage, haptics. |
| Unit tests | **Vitest** | Same config as Vite. |
| Browser tests | **Playwright** (behaviour, touch, mobile viewports) + `@axe-core/playwright` | Already started. |
| Visual tests | Playwright `toHaveScreenshot`, run in a pinned Docker image in CI | Screenshots only match on one OS image. |
| Server contract | Java snapshot tests of the HTML/JSON the JS depends on | Catches XSLT changes that would break the JS. |
| Budgets | `size-limit` (JS/CSS gzipped per entry) + Lighthouse CI on a throttled profile | Turns "fast on poor networks" into a failing check. |
| Dependency hygiene | Dependabot (npm + Maven) and `npm audit --omit=dev` in CI | Vulnerabilities show up as PRs, not surprises. |

What I'd **not** choose: a full SPA framework rewrite (React/Vue/Svelte owning the
page), Bootstrap 5, a third-party web-component kit (Shoelace/Web Awesome) as the
design foundation, Tailwind, or htmx (the API returns JSON that wraps HTML, not
HTML fragments, so it doesn't fit without backend changes).

## Workstreams

Four workstreams, which merge in different ways.

```
            M0      M1         M2            M3                M4
A Foundation ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  small PRs → master, continuously
B1 In place                       ━━━━ restyle + library swaps, released to all ━━━━
B2 Structure ┄┄┄ design work (Figma / prototype) ┄┄┄ ━━━━ new entry point, opt-in ━━━━ flip default
C PWA                       ━━ manifest + SW ━━                   ━━ offline reading ━━
D Native app                                                 ┄┄ spike ┄┄ ━━ Capacitor app ━━
```

### A. Foundation — small PRs straight to `master`, starting now

Each item is one PR that leaves the app working and shippable. No user-visible
change unless noted.

**A0. Agent setup and docs** (done 2026-12-08: #441, #434)
- Merge `claude/agentic-dev-setup-bf17b4` (AGENTS.md, skills, run scripts) and the
  Playwright harness (#434).
- Check this plan in as `docs/frontend/UPGRADE_PLAN.md` with a status table that
  agents update as items land.

**A1. Safety net**
1. Server contract snapshots: record the HTML/JSON of a fixed set of requests
   (passages with interlinear, notes, cross-refs, RTL, search results, lexicon) using
   freely licensed modules only (KJV, OSHB, SBLGNT…), so CI doesn't need ESV.
2. Browser tests, one PR per area: chapter navigation & URLs, search box flow, Bible
   picker, passage picker, display options menu, notes/cross-ref popups, interlinear
   hover, sidebar/lexicon, bookmarks/history persistence, copy, two-panel layout,
   the 23 standalone pages (smoke: loads with no console errors).
3. A "user data survives" test: seed `localStorage` with settings/bookmarks from the
   current release, load the new build, assert they still work. Keep fixtures from
   every release that changes storage.
4. Visual baselines of key screens at 1440×900 and 375×812, generated in a pinned
   Playwright Docker image. Store them in `e2e/snapshots/` via `snapshotPathTemplate`
   in `playwright.config.ts` (one tree, not `*-snapshots/` folders next to each
   spec), and mark them binary in `.gitattributes`. Contributors without Docker
   (common on Windows) update baselines through a manually triggered CI workflow
   that regenerates them and commits to the PR branch.
5. CI workflow: build WAR, start embedded server with the free modules, run
   Playwright, upload traces/screenshots on failure. Required check on PRs.
6. (PR #443; scenarios in #442) Remove the dead 2012 test suites: `step-test` (Selenium 2 on Sauce Labs),
   `step-web-test` (Selenium 2/4-alpha) and `step-web/src/test/javascript`
   (QUnit on jsTestDriver). None is built, run or runnable, and they target UI that
   no longer exists, yet their Selenium dependencies still draw security-alert
   bumps. First copy their scenarios into the Playwright backlog: autocomplete
   reference cases (`Mar` → Mark, Mark 1–3; `Jn`, `Jon`, `Ob`; Romans drill-down),
   prev/next navigation, display options, bookmarks, timeline opens, top menu with
   cookies disabled.

**A2. Security quick wins** (behind A1's tests)
1. Delete TinyMCE and the dead `view_display_notes.js`; delete json2, html5shiv,
   respond.
2. underscore 1.4 → 1.13; Bootstrap 3.1.1 → 3.4.1 (XSS fixes, drop-in). Security
   patch only: Bootstrap is being removed, not upgraded further.
3. jQuery 1.10 → 3.7 with `jquery-migrate` logging in debug/test, fixing what it
   reports; tests fail on migrate warnings. Remove migrate when clean.
4. Fix `getSafe` URL encoding (`[`, `#`, `%`).
5. Land the UX branch's phase-0 commit (gzip in embedded Tomcat, tokens, icon
   sprite, mobile header fix) — it's invisible or a pure fix.
6. Remove the obsolete `_escaped_fragment_` crawler support: `HashBangFragmentFilter`
   (registered in `StepServletConfig`) and `step-web/src/main/webapp/snapshots/`.
   It implements Google's 2009 AJAX-crawling scheme, which Google deprecated in
   2015. Its passage branch already forwards to a `snapshots/passage.jsp` that
   doesn't exist, and `definition.jsp` hard-codes ESV. Check production access logs
   for `_escaped_fragment_` traffic first; if any crawler still sends it, redirect
   to the normal URL instead. A server change, so its own PR. (Unrelated to the
   test snapshots, despite the name.)

**A3. Build tooling**
1. Add `frontend-maven-plugin` + Vite. First step builds the *existing* files in the
   same order into the same output names, so nothing else changes. Source maps on.
2. Remove the `replacer` identifier rewrites (Vite's minifier doesn't need them;
   inline the `C_*` constants as real `const`s).
3. Generate `start.jsp`'s script/style tags from the Vite manifest; `?debug` becomes
   "unminified with source maps" or the Vite dev server proxying the Java server.
4. ESLint (flat config), Prettier only on new/touched TS files, `tsc --noEmit`,
   Vitest, `size-limit`. All in CI.
5. Set the browser baseline (decision D4) in one place (`browserslist`).

**A4. Make the HTML contract explicit, then fix behaviour wiring**
1. Document every attribute/class the JS reads (`strong`, `morph`, `var`, `.verse`,
   `.verseNumber`, `.interlinear`, `.note`…) in `docs/frontend/html-contract.md`;
   move to `data-*` in the XSLT gradually, snapshot tests showing each change.
2. One delegated pointer/click listener per passage container instead of per-element
   hover/click/touch bindings; CSS-rule highlighting (`[data-strong~="G3056"]`).
3. Split `step.util.js` into ES modules by area (lexicon, Strong's, touch, layout,
   settings, url). `step.*` globals remain as a thin compatibility layer.
4. Extract framework-free logic into TS with Vitest coverage: search-query parsing,
   reference parsing, morphology conversion, highlight rules, settings migration.
5. Retire RequireJS once lazy bundles are Vite dynamic imports.

**A5. Performance** (measured with Lighthouse CI on a slow-3G profile)
- Hashed filenames + long-lived `Cache-Control` for assets; short for HTML.
- Code-split rarely used features (colour grammar ~4.4k lines, copy, timeline,
  genealogy/chronology apps, advanced search) into lazy chunks.
- Font subsetting and `font-display: swap` for Cardo; preload the passage font.
- Budget targets to agree: e.g. initial JS ≤ 120 KB gz, CSS ≤ 35 KB gz.

### B. Design system and redesign — two lanes, both on `master`

No long-lived branch: in the last 12 months master had 119 commits to the webapp
JS/SCSS/`start.jsp`, about 10 a month (48 to `step.util.js` alone), so a redesign
branch would conflict constantly. Instead the redesign is split by **how much it
changes what users already know**:

**Lane B1: in-place improvements, shipped to everyone.** Changes that keep every
feature where users expect it and work the same way: tokens, reading typography
and contrast, the icon set, restyled buttons/menus/dialogs/sidebar, motion,
mobile fixes, performance, replacing a library with our component behind the same
behaviour (dialog → Bootstrap modal, popover → qtip, combobox → select2,
coach marks → intro.js). These merge to master and go out in normal releases,
gated by the [release safety](#protecting-normal-users) checks. Each one is
shippable on its own, so users get improvements months earlier.

**Lane B2: structural changes, opt-in until proven.** Changes that move or
rename things users rely on: the omnibox command bar, the consolidated header
(Tools / Library / Display), one word-study surface, the mobile bottom bar and
sheets, new onboarding. These live in a **separate entry point on master**
(`start-next.jsp`, served for `?ui=next` or a "Try the new STEP" setting) with its
own layout code, sharing only the modules beneath the UI (REST calls, passage HTML,
the TypeScript logic modules, stored settings). The classic `start.jsp` is frozen
(D5) and gets bug fixes only; there are no `if (newUI)` checks scattered through
shared code. Testers use it on dev/staging/feature deploys first, then production
users opt in. **Flip the default** once it covers what the classic UI does (or the
gaps are accepted); keep the opt-out for one release; then delete the old page.

Rule of thumb for an agent or reviewer deciding the lane: *would a regular user
need to relearn anything?* No → B1. Yes → B2.

Shared rules:
- **Now, in parallel with A:** design work (Figma or the HTML prototype), decisions
  on structure (three verbs: Read / Study / Organise), token values, component
  inventory, mobile layout. Prototypes may live on a design branch; production code
  doesn't.
- **Implementation starts when A1 (tests), A3 (Vite) and A4.2 (delegated events)
  have landed.** Before that, every new component would be written twice: once in
  ES5/jQuery for the old build, then again.
- **Order:** tokens and base typography → component library (button, icon button,
  menu, popover, dialog, sheet, combobox, chip, toast, segmented control) in a
  living style guide page → B1 restyle and library swaps in the classic UI → B2 app
  shell (header, panel command bar, sidebar) designed mobile-first → pickers →
  study surface (lexicon) → settings/library → onboarding.
- Components are written once and used by both lanes. Bootstrap CSS shrinks module
  by module until it can be deleted.

### Protecting normal users

What stands between a change and a regular user:

1. **Required PR checks:** browser tests, visual snapshots of the classic UI
   (any pixel change must be approved in the PR), server contract snapshots, the
   "user data survives" test, accessibility, size budgets, unit tests. A B1 PR that
   changes visuals updates baselines on purpose and shows before/after images.
2. **Deploy ladder:** dev → staging (the release candidate, with the full licensed
   module set and real-world URLs) → production. Feature deploys host B2 for
   testers before production opt-in.
3. **Production smoke tests:** a small Playwright suite run against staging before
   release and against production right after (read a passage, search, open a
   word, switch Bible, bookmark), plus a check that the console has no errors.
4. **Client error reporting** (a small `window.onerror` / `unhandledrejection` beacon
   to a server endpoint, no third-party service) so a breakage that tests missed
   shows up within hours, with the release version attached.
5. **Rollback:** releases stay small enough to revert in one deploy. B2 has a
   server-side switch to stop serving `start-next.jsp`. The service worker (C2) has
   a kill switch.
6. **Stored data:** never rewrite users' `localStorage` keys in place; read old
   formats, write new ones alongside, until a release proves the migration.

Where the visual redesign sits: design **now**, build **after the foundation's
first three milestones**, and treat the redesign and the library replacement as
the same work. Upgrading Bootstrap 3 → 5 or adding select2 4 first would be thrown
away.

What the redesign must decide early because the code depends on it: token names
(colour roles, spacing, type scale, motion), the component list, the mobile
navigation model (bottom bar vs top bar), whether two-panel/parallel layouts exist
on phones, and whether the classic UI survives (D5).

### C. PWA — small, can ship early (on `master`)

1. Web app manifest, icons, theme colour (web build). Small PR any time after A3.
2. Service worker built by Vite (Workbox or a ~100-line hand-written one), web build
   only at first: app-shell caching keyed by `project.version`, a kill-switch
   (`/sw-reset`), and a test that a new version takes over.
3. Offline reading: cache recently read chapters and the user's chosen Bibles'
   recent passages; offline indicator. Lexicon/search stay online-only unless D1
   says otherwise.
4. Decide whether the desktop build (localhost:8989) registers the SW (probably
   not: it's already local).

### D. Native mobile app from the same codebase — separate track, starts after B2's app shell

- Capacitor project (new directory or repo, decision D7) that packages the Vite
  build of the B2 entry point and points API calls at stepbible.org (online-first), with native share,
  storage and status-bar plugins.
- Offline scope is decided (D1): online-first, with the chapters a user has read cached on the device. For background on a possible later offline backend: The server renders HTML
  with JSword + XSLT, which can't run on a phone. Full offline needs either
  (a) caching only what the user has read/downloaded, or (b) an on-device
  implementation of the passage/lexicon/search endpoints (e.g. TypeScript over
  BibleEngine SQLite, as stepmobile does) that emits the same HTML contract as the
  XSLT. (b) is a large, permanent second renderer; the HTML-contract document and
  snapshot tests from A4 would be its spec.
- stepmobile keeps running until the Capacitor app reaches parity on what users
  rely on, then is retired or frozen.

## Contributor platforms (macOS and Windows)

Many contributors are on Windows, so every workflow in this plan must work there
without WSL, and CI proves it.

- **Tool versions with mise:** a committed `mise.toml` pins JDK 8 (Zulu), Maven and
  Node; `mise install` sets up a new machine on macOS, Windows or Linux. Pick
  backends that support Windows natively (mise's core `java` and `node`; check
  Maven's) and confirm each on a Windows machine before relying on it. mise is the
  recommended path, not a requirement: `docs/development/setup.md` keeps manual
  instructions, and the Maven build keeps downloading its own pinned Node via
  `frontend-maven-plugin`. A CI check fails if the Node version in `mise.toml` and
  in `step-web/pom.xml` drift apart.
- **No shell-only workflows:** `scripts/run-local.sh` and `scripts/sync-webapp.sh`
  are bash. Replace them with cross-platform equivalents (Node scripts run via
  npm, or `mise` tasks) once Node is in the toolchain (A3); until then, add
  PowerShell versions or document the manual steps. npm scripts must not use
  bash syntax (`&&` chains of Unix tools, `rm -rf`, `VAR=x cmd`); use Node or
  small cross-platform packages.
- **Line endings:** add `.gitattributes` (`* text=auto`, `*.sh text eol=lf`,
  images and snapshot PNGs `binary`) before Windows contributors start writing
  tests, so snapshots and scripts don't churn.
- **Paths:** test and build code uses `path.join`/`URL`, never hard-coded `/`;
  Java tests use `File`/`Path`. Bible data locations already differ per OS
  (`%APPDATA%\Sword`), and tests must find them the same way the app does.
- **CI matrix:** run the Maven build, unit tests and Vitest on `windows-latest` as
  well as `ubuntu-latest`. Playwright behaviour tests may run on Linux only;
  visual baselines run only in the pinned Docker image, on any OS.
- **Agent skills** (`run-step`, `frontend-change`, the planned `frontend-test`)
  give commands that work on both platforms, or both variants.

## How agents work through this

- Every item above becomes one PR with: scope, the tests it adds or relies on, and
  acceptance criteria. Agents pick the next unblocked item from the status table.
- Update agent guidance as rules change, in the same PR as the change:
  - `frontend-change` skill: "register JS in three places", the ES5 rule and the
    `replacer` warning all go away with A3; replace with the Vite workflow.
  - New skills, added when the first PR needing them lands:
    `frontend-test` (writing Playwright/visual/contract tests and updating
    baselines), `library-swap` (adapter + behaviour-test checklist),
    `ui-component` (token use, a11y, RTL, mobile, style-guide entry),
    `perf-check` (budgets, Lighthouse, reading a bundle report).
  - AGENTS.md "Rules that are easy to get wrong" is kept current per milestone.
- Guardrails CI enforces so agents can't regress silently: Playwright + visual +
  contract + unit tests, axe, size budgets, `npm audit`, `tsc`, ESLint, a check that
  no new file imports a vendor library outside `ui/adapters/`.

## Milestones

| | Contents | Merges |
|---|---|---|
| M0 | A0, A1.1–A1.3 | master |
| M1 | A1.4–A1.5, A2 (security fixed) | master |
| M2 | A3 (Vite, TS, lint, budgets), C1 | master |
| M3 | A4, A5; components; B1 restyle and library swaps; B2 app shell; C2–C3 | master (B1 released to all; B2 opt-in) |
| M4 | B2 screens complete, default flipped; Capacitor app (online-first) | master; app stores |

## Decisions

| # | Decision | Status |
|---|---|---|
| D1 | How offline the native app is | **Decided:** online-first with cached reading. A separate offline backend may come later and is out of scope here; the HTML contract (A4.1) and snapshot tests are what would let it plug in. |
| D2 | Component approach | **Decided:** Custom Elements + Lit. Supersedes the UX roadmap's "plain CSS + jQuery" for components. |
| D3 | Open: maintainer buy-in for Node/npm in the Maven build and CI | Required before A3. |
| D4 | Open: browser baseline (desktop opens the system browser; old Windows machines?) | "Baseline widely available" (~last 2.5 years of evergreen browsers), based on analytics. |
| D5 | Classic UI | **Decided:** freeze now (no new work); remove when the new UI is the default. |
| D6 | Redesign rollout | **Decided:** all on master, no long-lived branch. Non-breaking improvements (B1) ship to everyone in normal releases; structural changes (B2) live in a separate entry point, tested on dev/staging/feature deploys, then opt-in in production until the default flips. |
| D7 | Open: where the frontend `package.json` and the Capacitor project live | `step-web/frontend/` in this repo; Capacitor in this repo too, so one change updates both. |
| D8 | Open: standalone `html/` and `J_Apps/` pages: migrate, or leave on old libraries with smoke tests? | Smoke-test now, migrate last. |
| D9 | Open: confirm mise works for the whole toolchain on Windows (JDK 8, Maven, Node), or choose another version manager | mise, if a Windows contributor confirms it |
