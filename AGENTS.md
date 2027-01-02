# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository. Read this
first, then the docs it links to as needed.

## What this is

STEP (Scripture Tools for Every Person, stepbible.org) is a free Bible study tool.
One codebase ships as:

- **Website:** a WAR on Tomcat, at www.stepbible.org.
- **STEP Desktop:** an install4j installer that runs embedded Tomcat on the
  user's machine and opens their browser at `http://localhost:8989`.

The backend is Java 8 (Guice, Lucene 3, JSword for reading SWORD Bible modules,
XSLT for rendering). The frontend is server-rendered JSP plus jQuery 3.7,
Backbone and RequireJS, on Bootstrap 3. Everything builds with Maven.

## Repo map

| Path | What it is |
|---|---|
| `step-core/` | Most logic: services, JSword wrapper, Lucene search, XSLT, Guice bindings, **all i18n bundles** (`src/main/resources/*Bundle.properties`) |
| `step-core-data/` | Static data files (lexicons, tagging, etc.) that get indexed |
| `step-web/` | WAR: REST controllers (`com.tyndalehouse.step.rest.controllers`), JSPs, and all JS/CSS (`src/main/webapp`) |
| `step-server/` | `STEPTomcatServer`, the embedded Tomcat launcher used by the desktop app and local dev |
| `step-build/` | Shared build config |
| `step-packages`, `step-war-precompiled`, `step-assembly` | Desktop/installer packaging (profile `standalone-install`) |
| `step-tools` | Not in the default build (commented out in root `pom.xml`); legacy |
| `tools/bespoke_osis2mod/` | Vendored C tooling for building modules. Don't touch it unless asked |
| `docs/step-core-docs`, `docs/step-tools-docs` | Generated Javadoc. Don't edit by hand |
| `docs/development/` | Developer docs: [setup](docs/development/setup.md), [architecture](docs/development/architecture.md), [making changes](docs/development/making-changes.md) |

## Build, run, test

Prerequisites: **JDK 8** (not newer), Maven, a locally built **JSword**, and
installed **Bible modules**. One-time setup is in
[docs/development/setup.md](docs/development/setup.md).

```bash
# Build everything (about 15s once dependencies are cached). Makes step-web/target/step-web
JAVA_HOME=<jdk8> mvn install -DskipTests

# Run on http://localhost:8989 (finds JDK 8 itself; STEP_PORT=8990 for another port)
scripts/run-local.sh

# Smoke test: should return JSON for John 3
curl -s 'http://localhost:8989/rest/search/masterSearch/version=ESV|reference=John.3' | head -c 200

# Unit tests
mvn test -pl step-core
mvn test -pl step-core -Dtest=SomeClassTest

# Server contract snapshots (passage HTML, search, lexicon JSON that the JS depends on)
mvn test -pl step-web -am -Dtest=ServerContractTest
mvn test -pl step-web -am -Dtest=ServerContractTest -Dstep.snapshots.update=true   # accept an intended change, then review the git diff
```

Notes:

- **CI** (`.github/workflows/java-tests.yml`) builds JSword and runs
  `mvn verify` on every PR, so the unit tests must pass. Tests that need
  installed Bible modules skip themselves when the modules are missing
  (`TestUtils.assumeBiblesInstalled`). If you add one, use that too.
- **Visual baselines** (`e2e/snapshots/`, Playwright `toHaveScreenshot`) are run locally in Docker with
  `npm run test:visual` from `e2e/`, not in CI yet. Update them only for an intended visual change
  (see [e2e/README.md](e2e/README.md#visual-tests)).
- **Browser tests** (`e2e/`, Playwright) run on every PR in `.github/workflows/e2e-tests.yml`
  against a server with only free modules (KJV, OSHB, LXX_th, THOT and a KJV stand-in for
  ESV_th, installed by `e2e/scripts/install-free-modules.mjs`). Failures upload a report and
  the server log as artifacts. Details in [e2e/README.md](e2e/README.md#ci).
- **Server contract snapshots** (`step-web/src/test/java/.../contract/ServerContractTest.java`,
  files in `step-web/src/test/resources/contract/`) replay real REST calls through the
  controllers and diff the JSON. A failure means the server now sends the browser
  something different: confirm that is intended before updating the snapshots.
  They use only freely licensed modules (KJV, OSHB, LXX_th), keep them to a few
  verses, and skip when KJV isn't installed.
- **`mvn test` after `install` can leave `step-web/target/step-web` half-built**
  (the minified bundles still contain `STEP_SERVER_VERSION_TOKEN`). Re-run
  `mvn install -DskipTests` before serving it again.
- **After changing any dependency version, run `mvn clean install`.** The exploded
  WAR otherwise keeps old jars next to the new ones, and REST calls fail with
  `NoSuchMethodError`.

## The front-end dev loop

- Open **`http://localhost:8989/?debug`**. Without `?debug` the page loads the
  minified bundles (`js/step.*.min.js`), which the Maven build makes. With it,
  `start.jsp` loads each source file separately.
- After editing JS or CSS in `step-web/src/main/webapp`, run
  `scripts/sync-webapp.sh` (or `--watch`) and reload. This copies source into the
  served exploded WAR without a rebuild.
- JSP, SCSS, `html/` or Java changes need `mvn install -DskipTests` (add
  `-pl step-web` if only step-web changed) and a server restart.
- The server serves the checkout it was started from. In a git worktree, start
  your own server on another port (`STEP_PORT=8990 scripts/run-local.sh`), or
  your changes won't show.

## Rules that are easy to get wrong

1. **New JS files must be registered twice:** in the `?debug` script list in
   `step-web/src/main/webapp/start.jsp`, and in a `minify-maven-plugin`
   execution in `step-web/pom.xml`. Otherwise production (minified) or debug
   breaks. Lazily loaded modules also go in `js/require_config.js` and
   `js/require_config_dev.js`. See [making changes](docs/development/making-changes.md#adding-a-javascript-file).
2. **Minification renames some identifiers by regex.** `step-web/pom.xml`
   (`replacer` executions `remove-const`, `remove-const2`) rewrites names like
   `goToPassage(`, `doFonts(` and `C_*` constants inside `*.min.js`. Don't add
   identifiers that collide with those tokens, and check any rename against
   that list. Always test without `?debug` before finishing a front-end change.
3. **i18n:** add user-visible strings to the **English base bundle only**
   (`step-core/src/main/resources/InteractiveBundle.properties` for JS,
   `HtmlBundle.properties` for JSPs, `ErrorBundle.properties` for errors).
   Translations (`*_xx.properties`) come from Crowdin, so never edit them by
   hand. JS reads keys as `__s.key_name`.
4. **Java 8 and ES5.** Java code must compile at source level 1.8: no `var`,
   records, `List.of`, text blocks, and so on. The desktop installer bundles a
   Java 8 JRE. Browser JS must be ES5: no arrow functions, `let`/`const`,
   classes or template literals. The build minifies it with YUI Compressor.
   The build doesn't catch built-in methods that are too new, so check those
   yourself: avoid anything missing from early 2020 browsers (Chrome 80,
   Firefox 74, Safari 13.1), such as `replaceAll`, `.at()`, `structuredClone`
   and `Intl.DisplayNames`. Use an older equivalent (`.replace(/x/g, …)`), or a
   feature check with a fallback.
5. **Performance on poor networks matters.** Many users are on slow or metered
   connections. Don't add CDN dependencies, large libraries or web fonts
   casually. Assets must ship inside the WAR, because the desktop app is offline.
6. **Don't bump versions.** `<version>` in the poms is changed by maintainers at
   release time ("Update version …" commits).
7. **Don't commit** `.idea/`, `target/`, or any
   setup password (`-Dstep.setup.password`).
8. **Bible text and module licensing.** Some modules (ESV, NIV, …) are licensed.
   Never commit module files, indexes or copied Bible text beyond short test
   fixtures.

## Making changes

- Branch from `master`. PRs target `master` on `STEPBible/step` and are
  squash-merged with short descriptive titles.
- Keep diffs focused. This is a long-lived codebase with mixed tabs and spaces
  and older styles, so match the surrounding file and don't reformat code you
  aren't changing.
- Verify behaviour in the running app, not just compilation. For UI work, check
  `?debug` and the minified page, and a narrow (mobile) viewport.
- Recipes for common changes (new REST endpoint, new JS file, new string, CSS
  edits) are in [docs/development/making-changes.md](docs/development/making-changes.md).
- Report checks that failed or couldn't run. Don't claim unrun checks passed.
- Commit, push or open PRs only when asked.

## Triggered references

| Before | Read |
|---|---|
| First-time setup, or a build or startup failure | [docs/development/setup.md](docs/development/setup.md) |
| Building, running or checking a change in the app | [.agents/skills/run-step/SKILL.md](.agents/skills/run-step/SKILL.md) |
| Any UI, JS, CSS, JSP or string change | [.agents/skills/frontend-change/SKILL.md](.agents/skills/frontend-change/SKILL.md) |
| Adding a REST endpoint, service or dependency | [docs/development/making-changes.md](docs/development/making-changes.md) |
| Changing module boundaries, rendering or search | [docs/development/architecture.md](docs/development/architecture.md) |

## Agent tooling

This file is the single source of guidance for every agent (Codex, Claude
Code, Cursor, Copilot, and so on). Tool-specific files only point here.

- Skills live in `.agents/skills/` (read by Codex and other tools that follow
  the Agent Skills convention). `.claude/skills` is a symlink to it for Claude
  Code. Tools that don't load skills can use the table above.
- `CLAUDE.md` just imports this file. Put shared guidance here, not there.
- `.claude/launch.json`: Claude Code preview-server configs (`step` on 8989,
  `step-alt-port` on 8990) that wrap `scripts/run-local.sh`.
- Sandboxed agents (for example Codex with network off) can't download Maven
  dependencies, and may not be able to start a server on a port. The first
  build needs network access; after that, `mvn -o install -DskipTests` builds
  offline.

## Where things are

- REST: `GET /rest/<name>/<method>/<arg1>/<arg2>…` calls `<Name>Controller.<method>(arg1, arg2…)`
  in `step-web/.../rest/controllers`. See [architecture](docs/development/architecture.md#request-flow).
- Passage rendering: `step-core/.../service/jsword/impl/JSwordPassageServiceImpl.java`
  plus the XSLTs next to it in `step-core/src/main/resources/com/tyndalehouse/step/core/service/jsword/impl/*.xsl`.
- Search: `step-core/.../service/impl/SearchServiceImpl.java` and `service/search/`.
- Main page: `step-web/src/main/webapp/start.jsp`. Client router:
  `js/backbone/step_router.js`. Views: `js/backbone/views/`.
- Styles: SCSS in `step-web/src/main/webapp/scss/` (compiled into
  `step-template.css` by the build) and plain CSS in `css/`.
- Config: `step-core/src/main/resources/step.core.properties`. Runtime flags
  (`-Dstep.*`) are listed in [setup](docs/development/setup.md#system-properties).
- Bible data on disk: `~/Library/Application Support/{Sword,JSword}` (macOS),
  `~/.sword` and `~/.jsword` (Linux), `%APPDATA%\{Sword,JSword}` (Windows).
