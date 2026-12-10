---
name: frontend-change
description: Checklist for changing STEP's web UI (JS, CSS/SCSS, JSP, i18n strings). Covers the debug vs minified build, registering new JS files, identifier rewriting, translations, and verification. Use for any edit under step-web/src/main/webapp or to *Bundle.properties.
---

# Changing STEP's front end

STEP's UI is server-rendered `start.jsp` plus jQuery 3.7, Backbone and
RequireJS, on Bootstrap 3. Production pages load **minified bundles built by
Maven**, and `?debug` loads the source files. Most front-end bugs that ship
come from a change that works in one mode and not the other.

Background: `docs/development/architecture.md` (front-end section) and
`docs/development/making-changes.md`.

## Before editing

- Find the code: views in `js/backbone/views/`, models in `js/backbone/models/`,
  router in `js/backbone/step_router.js`, helpers in `js/step.util.js`, styles
  in `scss/` (compiled) and `css/` (plain).
- Have a server from this checkout running (the `run-step` skill).

## While editing

- **New JS file?** Register it in three places, in dependency order:
  1. the `?debug` `<script>` list in `step-web/src/main/webapp/start.jsp`
  2. a `minify-maven-plugin` execution in `step-web/pom.xml`
     (`minify-all-step-resources` for core code, or the matching lazy bundle)
  3. for RequireJS-loaded groups, both `js/require_config.js` and
     `js/require_config_dev.js`
- **Naming:** check the `remove-const` and `remove-const2` replacer lists in
  `step-web/pom.xml`. Names matching those regexes (`goToPassage(`, `doFonts(`,
  `_buildBookTable(`, `C_*`, …) are rewritten in `*.min.js` only.
- **Strings:** add keys to the English base bundle only
  (`step-core/src/main/resources/InteractiveBundle.properties` for JS, read as
  `__s.key`; `HtmlBundle.properties` for JSPs). Never edit `*_xx.properties`,
  which come from Crowdin.
- **Server calls:** use `$.getSafe(STEP_SERVER_BASE_URL + "controller/method/" + args, cb)`.
- **Dependencies:** vendor them into `libs/`. No CDNs, because the desktop app
  is offline. Keep size small, since many users are on poor networks.
- **Syntax:** write ES5 (`var`, `function`, no arrow functions, `let`/`const`,
  classes or template literals). The existing bundled code is ES5. The
  minifier is minify-maven-plugin 1.6's default YUI Compressor, which predates
  ES2015. Match the surrounding file's style.
- **jQuery 3.7:** `?debug` also loads jquery-migrate, which logs a `JQMIGRATE`
  console warning for each old API. The Playwright fixtures fail a test on a
  warning for something jQuery 3 **removed** (`jqXHR.error`, `.size()`, …).
  Deprecations that still work (`.click(fn)`, `.bind`, `$.trim`, …) are
  tolerated for now and go away in jQuery 4. Don't add new ones: use `.fail`,
  `.on`, `.length`. Migrate is not loaded in production.
  - `$(fn)` / `$(document).ready(fn)` run **asynchronously** even when the DOM
    is ready, so inline `<script>` in a dialog must not rely on it.
  - Write `<div></div>`, never `<div/>`, in HTML strings. jQuery 3.5+ no longer
    expands self-closing tags, so the next markup lands inside the element.

## Seeing changes

| Changed | Do |
|---|---|
| `js/`, `css/`, `libs/`, `images/` | `scripts/sync-webapp.sh`, then reload `/?debug` |
| SCSS, JSP, `html/`, bundles, Java | `mvn install -DskipTests` (`-pl step-web` if only step-web changed; full build if step-core changed), then restart the server |

## Before you call it done

1. Run a full `mvn install -DskipTests`. It must succeed, since the minifier
   fails on some syntax errors that the browser tolerates.
2. Load `/?debug` with no console errors, and exercise the change.
3. Load `/` (minified) with no console errors, and exercise the change again.
4. Check a narrow viewport (about 375px) and, if text layout changed, an RTL
   passage (for example `?q=version=OHB|reference=Gen.1`).
5. Check that the diff contains no `target/` files.
