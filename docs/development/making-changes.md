# Making changes

Recipes for common kinds of change. They assume you've done the
[setup](setup.md) and have a server running with `scripts/run-local.sh`.

## Workflow

1. Branch from an up-to-date `master`.
2. Make the change. Keep the diff focused, and match the style of the file
   you're in (tabs and spaces vary by file). Don't reformat code you aren't
   changing.
3. Build and verify:
   - Java, JSP or SCSS: `mvn install -DskipTests`, then restart the server.
   - JS or CSS only: `scripts/sync-webapp.sh` and reload `/?debug`.
   - Run the unit tests for the module you touched (`mvn test -pl step-core`).
     If something fails that you didn't touch, see
     [AGENTS.md](../../AGENTS.md#build-run-test).
4. Check it in the browser:
   - `http://localhost:8989/?debug` (source JS)
   - `http://localhost:8989/` after a full `mvn install` (minified JS, which is
     what users get)
   - a narrow viewport (about 375px wide), since many users are on phones
5. Open a PR against `STEPBible/step` `master` with a short descriptive title.
   PRs are squash-merged. Don't bump `<version>` in the poms; maintainers do
   that at release time.

## Adding a REST endpoint

1. Add the logic to a service in `step-core`. Use an existing interface in
   `com.tyndalehouse.step.core.service`, or add a new interface plus an
   implementation in `service.impl` and bind it in `guice/StepCoreModule.java`:

   ```java
   bind(MyService.class).to(MyServiceImpl.class);
   ```

   Use constructor injection (`@Inject`), and `@Named("app.some.property")`
   for values from `step.core.properties`.
2. Expose it from a controller in `step-web/src/main/java/com/tyndalehouse/step/rest/controllers/`.
   A public method on `FooController` is reachable at `/rest/foo/methodName/arg1/arg2`.
   - All parameters are `String`, and the call is matched by name and argument
     count. Overloads with different argument counts are fine, and are used for
     optional trailing arguments.
   - Return a POJO, which is serialised by Jackson.
   - For a new controller, create `XyzController` annotated `@Singleton` with
     an `@Inject` constructor. `FrontController` finds it by name, so no
     registration is needed.
3. Throw `TranslatedException("error_key", args…)` for errors the user should
   see, and add `error_key` to `ErrorBundle.properties`.
4. Call it from JS:

   ```js
   $.getSafe(STEP_SERVER_BASE_URL + "foo/methodName/" + encodeURIComponent(arg), function (data) { … });
   ```

5. Check it with curl:
   `curl -s localhost:8989/rest/foo/methodName/arg`.

## Adding a JavaScript file

Production pages load concatenated, minified bundles. Debug pages load each
file. A new file must be added to both.

1. Put it under `step-web/src/main/webapp/js/` (or `libs/` for third-party
   code; vendor it rather than loading it from a CDN).
2. **Debug:** add a `<script src="js/…">` tag to the `?debug` branch of
   `step-web/src/main/webapp/start.jsp`. Order matters: put it after its
   dependencies.
3. **Production:** add a `<jsSourceFile>js/…</jsSourceFile>` to the right
   `minify-maven-plugin` execution in `step-web/pom.xml`, in the same relative
   order:
   - `minify-all-step-resources` builds `step.<version>.js` (core, loaded on
     every page)
   - `minify-sidebar`, `minify-help-menu`, `minify-qtip`, … build the lazily
     loaded bundles
4. **Lazy loading:** if the file belongs to a RequireJS-loaded group, add or
   extend the path or shim in **both** `js/require_config.js` (production bundle
   names, using `STEP_SERVER_VERSION_TOKEN`) and `js/require_config_dev.js`
   (source paths).
5. Run `mvn install -DskipTests` and test with and without `?debug`.

Watch out for the **identifier rewriting**. The `replacer` executions
`remove-const` and `remove-const2` in `step-web/pom.xml` rewrite certain names
in `*.min.js` by regex, such as `goToPassage(`, `doFonts(`, `_buildBookTable(`
and `C_*` colour constants. A new function or property that matches one of those
patterns will be renamed in production only. Check that list before picking
names, and always test the minified build.

## Adding or changing user-visible text

1. Add the key to the **English base bundle only**:
   - JS text: `step-core/src/main/resources/InteractiveBundle.properties`
   - JSP text: `HtmlBundle.properties`
   - Errors: `ErrorBundle.properties`
   - Setup and first-run pages: `SetupBundle.properties`
2. Use it:
   - JS: `__s.my_new_key`
   - JSP: `<fmt:message key="my_new_key" />`. Check how the surrounding JSP
     already does it and follow that.
   - Java: look it up in the `ResourceBundle` with the user's locale.
3. Don't touch `*_xx.properties`. Translators manage them in Crowdin, and a
   maintainer commits the updates. A missing key in another language falls back
   to English.
4. Rebuild (`mvn install -DskipTests`) and restart. Bundles are read from the
   step-core jar.

## Styling

- Most styles are SCSS in `step-web/src/main/webapp/scss/`. `step-template.scss`
  imports the partials. Add a new partial there, and put shared values in
  `template_variables.scss` / `mixins.scss`.
- The build compiles SCSS into `scss/step-template.css`. That file isn't
  committed, and it's included in the CSS bundle and the debug page. SCSS
  changes need `mvn install -DskipTests -pl step-web`.
- Plain CSS in `css/` (Bootstrap 3, passage.css, …) can be synced with
  `scripts/sync-webapp.sh`.
- Theme colours are CSS custom properties (`--clr…`), defined in an inline
  `<style>` block in `start.jsp`.
- Check both LTR and RTL (Hebrew/Arabic) passages, and a narrow viewport.

## Passage rendering (XSLT)

- The stylesheets are in
  `step-core/src/main/resources/com/tyndalehouse/step/core/service/jsword/impl/*.xsl`.
  Java callbacks live in `com.tyndalehouse.step.core.xsl`.
- Test with a few kinds of module: a Strong's-tagged Bible (ESV, KJV), an
  original-language text (OHB, SBLG), an RTL Bible, and an interlinear or
  multi-version display (`/?q=version=ESV|version=KJV|reference=John.1&display=INTERLEAVED`).
- XSLT changes need a rebuild, because the stylesheets ship in the step-core jar.

## Dependencies

- Prefer not to add any. If you must, pin the version in the root `pom.xml`
  `<properties>` and check that it supports **Java 8**.
- Then run `mvn clean install` (not just `install`), so stale jars don't stay in
  the exploded WAR.
- Front-end libraries go in `step-web/src/main/webapp/libs/`, vendored, and
  registered as described in [Adding a JavaScript file](#adding-a-javascript-file).
  Keep size in mind, since many users are on slow or metered connections.

## Things not to commit

- `.idea/`, `*.iml` and `target/` (already in `.gitignore`)
- local workarounds in `pom.xml` (such as the Maven 3.9 fix before it lands)
- setup passwords or other secrets
- Bible module files, indexes, or more than short fixture snippets of licensed
  Bible text
