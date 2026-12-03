# Architecture

An overview of how STEP fits together, so you can find where to make a change.
It is based on the current code, plus the parts of the old
[Confluence "Understanding the code base"](https://stepweb.atlassian.net/wiki/spaces/TYNSTEP/pages/5799950)
pages that still hold.

## Big picture

```
Browser (jQuery + Backbone + RequireJS, Bootstrap 3)
   │  GET /rest/<controller>/<method>/<arg>/<arg>…   (JSON)
   │  GET /, /?q=…  → start.jsp (server-rendered first page)
   ▼
step-web   (Guice servlet; FrontController; JSPs; static assets)
   │  Java calls
   ▼
step-core  (services; Lucene "entity" indexes; XSLT rendering)
   │
   ▼
JSword     (STEPBible fork: reads SWORD modules, versification, Bible Lucene indexes)
   │
   ▼
~/…/Sword (modules)   ~/…/JSword (JSword indexes, plus STEP's indexes under step/)
```

The same WAR runs on a public Tomcat (www.stepbible.org) and inside STEP
Desktop, where `step-server`'s `STEPTomcatServer` starts embedded Tomcat on
port 8989 and opens the system browser. Code that only matters online or
offline usually checks `AppManagerService.isLocal()`. It is true when the
`step.jetty` property is set, which `STEPTomcatServer` sets for the desktop app.

## Modules

| Module | Role |
|---|---|
| `step-core-data` | Raw data that gets indexed: lexicons, morphology, Nave's, timelines, geography, augmented Strong's, translation tips, version metadata (`versions/versions.csv`) |
| `step-core` | All business logic, and the i18n bundles |
| `step-web` | The WAR: Guice web config, REST controllers, JSPs, JS/CSS/images |
| `step-server` | Embedded Tomcat launcher (desktop and local dev) |
| `step-build` | Shared build config |
| `step-packages`, `step-war-precompiled`, `step-assembly` | Desktop packaging (Maven profile `standalone-install`), with JSPs precompiled |

## Request flow

1. `web.xml` sets up Guice through `StepServletConfig`, a
   `GuiceServletContextListener`. Its servlet module maps the routes:
   - `/rest/*` to `FrontController`
   - `/` to `SearchPageController`, which renders `start.jsp`
   - `/international/*` to `InternationalJsonController`
   - `/external/*` for the "powered by" embed
2. `FrontController` splits the path
   `/rest/<name>/<method>/<arg1>/<arg2>…`. It finds `<Name>Controller` in
   `com.tyndalehouse.step.rest.controllers` (or `.external` for `/external/…`),
   then calls the public method `<method>` whose parameter count matches,
   passing URL-decoded string arguments in order. Example:
   `/rest/bible/getBibleText/ESV/John.3` calls
   `BibleController.getBibleText("ESV", "John.3")`.
3. Results are serialised to JSON with Jackson (`ObjectMapperProvider`).
   Controller and method lookups are cached (`ControllerCacheKey`), but
   responses are not.
4. Exceptions become `{"errorMessage": …}` through `ClientErrorResolver`.
   Throw `TranslatedException` (key plus args from `ErrorBundle`) for messages
   the user will see.

Controllers are Guice singletons with constructor injection. They should stay
thin. Put logic in a `step-core` service.

The main page is `start.jsp`. It is rendered on the server (for SEO and fast
first paint) from the same services, using the `com.tyndalehouse.step.jsp.*Request`
helper classes, and the client-side app then takes over.

## step-core

Packages under `com.tyndalehouse.step.core`:

| Package | Contents |
|---|---|
| `guice` | `StepCoreModule` binds every service interface to its implementation. `guice.providers` holds hard-coded reference data and config providers. Properties come from `step.core.properties` and are injected with `@Named("app.…")` |
| `service` | Service interfaces, the API that controllers use |
| `service.impl` | Most implementations (`BibleInformationServiceImpl`, `ModuleServiceImpl`, `AppManagerImpl`, …) |
| `service.jsword` (+`.impl`) | The JSword wrapper. `JSwordPassageServiceImpl` (passage lookup and rendering), `JSwordSearchServiceImpl`, `JSwordModuleServiceImpl`, `JSwordVersificationServiceImpl`, `JSwordMetadataServiceImpl` |
| `service.search` (+`.impl`) | `SearchServiceImpl`, the "master search" that parses `q=` tokens and dispatches text, Strong's, subject and other searches |
| `data` | STEP's own Lucene "entity" indexes (lexicon, Nave's, timelines, …). `data.create.Loader` builds them from `step-core-data`. `data.entities` holds index definitions (`EntityManager`, `EntityIndexReader`) |
| `xsl` (+`.impl`) | Java helpers that the XSLTs call back into: interlinear, colour coding, multi-version interleaving, and so on |
| `models` | DTOs returned to the web layer (`OsisWrapper`, `SearchResult`, `BibleVersion`, …) |
| `utils` | String, language and reference helpers |

### Passage rendering

SWORD modules store OSIS XML, compressed verse by verse. JSword reads the OSIS
for a reference, and STEP converts it to HTML with XSLT:

- `src/main/resources/com/tyndalehouse/step/core/service/jsword/impl/default.xsl`
  handles single passages and most display options.
- `interlinear.xsl` handles interlinear display. It calls Java for each `<w>`
  with a Strong's number.
- `commentary.xsl` and `headers-only.xsl`

Display options (headings, verse numbers, red letter, interlinear lines, and so
on) arrive as single letters (`options=HVNG…`) and are mapped to XSLT
parameters. With `-Dstep.development=true`, JSword reloads an XSLT when its
modification time changes.

### Search

`q` is a `|`-separated list of `type=value` tokens, for example
`version=ESV|version=NIV|strong=G0018|reference=Matt`. Token types include
`version`, `reference`, `text`, `strong`, `meanings`, `subject`, `syntax`,
`topicref`, `relatedrefs` and `exactForm`. The first `version=` sets the
versification. `SearchServiceImpl` turns the tokens into JSword Bible-index
queries or STEP entity-index queries.

## step-web front end

Everything lives under `step-web/src/main/webapp`:

| Path | Contents |
|---|---|
| `start.jsp` | The main page. Pre-renders the first passage or search on the server and loads scripts: individual files with `?debug`, minified bundles without |
| `js/step_constants.js`, `js/step.util.js` | Globals and shared helpers (`step.util.*`) |
| `js/backbone/step_router.js` | Client router. URL `?q=…&options=…&display=…` maps to a search |
| `js/backbone/models/` | `passage_model.js` (one per column), settings, history, sidebar, notes |
| `js/backbone/views/` | Views: `view_main_search` (search box), `view_display_passage` / `view_display_search` and its subclasses (columns), `view_sidebar`, `view_quick_lexicon`, `view_pick_bible`, … |
| `js/passage/`, `js/search_selection.js`, `js/passage_selection.js` | Passage and search pickers |
| `js/color_code_*.js` | Colour-coded grammar feature |
| `js/require_config.js` / `require_config_dev.js` | RequireJS paths for lazily loaded modules (minified and debug versions) |
| `libs/` | Third-party JS (jQuery 1.10.2, Backbone, Underscore, Select2 3.4.5, qTip, RequireJS 2.1.9, …), vendored |
| `scss/` | SCSS sources. `step-template.scss` imports the rest and is compiled by the build |
| `css/` | Plain CSS (Bootstrap 3, qTip, select2, passage.css, …) |
| `html/` | Static help and content pages (version token substituted at build) |
| `WEB-INF/web.xml` | Servlet and filter config |

Most newer code talks through Backbone models and events and `step.router`
(created in `js/step_ready.js`). The old `$.shout` / `$.hear` event bus described on the
Confluence pages has been removed. A few leftover calls remain in
`js/step.util.js` and `js/timeline.js`, so don't build on them.

### How JS is built and loaded

- `step-web/pom.xml` uses `minify-maven-plugin` executions to concatenate and
  minify groups of files into `js/step.<group>-<version>.min.js` and
  `css/step.<version>.css`. A file not listed there is **not in
  production**.
- `replacer` executions then:
  - substitute `STEP_SERVER_VERSION_TOKEN`
  - shorten some identifiers with regex replacements (`remove-const`,
    `remove-const2`), which is why some names must not be reused
  - strip leading whitespace from JSPs
- `start.jsp` with `?debug` loads the individual source files in the order
  listed there. Lazily loaded groups (sidebar, quick lexicon, search display, …)
  go through RequireJS names defined in the two `require_config*.js` files.

### Client to server

Use `$.getSafe(url, args, callback)` (defined in `js/step.util.js`) rather than
raw `$.ajax`. It handles errors and encoding. URLs are relative to
`STEP_SERVER_BASE_URL` (`"rest/"`, in `js/step_constants.js`), for example
`STEP_SERVER_BASE_URL + "bible/getBibleText/" + version + "/" + ref`.

### Internationalisation

- Java and JSP: `java.util.ResourceBundle` bundles in
  `step-core/src/main/resources/`:
  - `HtmlBundle` for JSPs
  - `InteractiveBundle` for JS
  - `ErrorBundle` for errors
  - `SetupBundle` for setup and first-run pages
  - `SearchBundle`, `MorphologyBundle`, `LangSpecificBundle`
- JS: `InternationalJsonController` serves `InteractiveBundle` for the user's
  locale as `/international/interactive.js`, which defines `__s`. Use
  `__s.some_key`.
- The locale comes from a request parameter, then a cookie, then the
  `Accept-Language` header (`ClientSessionProvider`).
- Translations are managed in Crowdin and committed in bulk. Edit only the
  English base files.

## Data and indexes

- SWORD modules: `Sword/mods.d/*.conf` plus `Sword/modules/…`.
- JSword Bible indexes: `JSword/lucene/…`.
- STEP entity indexes: `JSword/step/entities/…` (`app.index.path` in
  `step.core.properties`). They are built by `Loader` from `step-core-data`
  during first-time setup, or at startup with `-Dstep.loader=true`.
- `app.versions.stepPrefix.*` in `step.core.properties` maps module initials
  to the short codes shown in the UI.

## URL integration

External sites link into STEP with query parameters:

```
https://www.stepbible.org/?q=version=ESV|version=NIV|strong=G0018|reference=Matt&options=VLGUVN&display=INTERLEAVED
```

- `q`: search tokens (see [Search](#search)).
- `options`: display letters. H headings, V verse numbers, L one verse per
  line, R red letter, E/A/T English, ancient or transliteration interlinear,
  M morphology, C colour-coded grammar, N notes, G Greek accents, U Hebrew
  vowels, P cantillation, D Hebrew segment colours.
- `display`: `NONE`, `INTERLEAVED`, `INTERLEAVED_COMPARE`, `COLUMN`,
  `COLUMN_COMPARE` or `INTERLINEAR`.
- `qFilter` and `sort` refine searches.

Keep these URLs backward compatible. They are linked from many external sites.
