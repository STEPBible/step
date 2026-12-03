---
name: run-step
description: Build and launch STEP locally (embedded Tomcat), then confirm it works with a REST smoke test and the browser. Use when asked to run, start, restart or screenshot STEP, or to check a change in the real app.
---

# Run STEP locally

Full background is in `docs/development/setup.md`. This is the procedure.

## 1. Pick a port

- Main checkout: use 8989.
- Git worktree (path contains `.claude/worktrees/`): use a free port from 8990
  up, so you don't collide with the main checkout's server. A server only
  serves the checkout it was started from.
- Check the port: `lsof -iTCP:<port> -sTCP:LISTEN -P`. If a server from
  *this* checkout is already up and current, reuse it.

## 2. Build if needed

Build when `step-web/target/step-web` is missing, or when Java, JSP, SCSS,
`html/`, i18n bundles or the poms changed since the last build:

```bash
JAVA_HOME=<jdk8> mvn install -DskipTests          # add `clean` if dependency versions changed
```

- JDK 8 on macOS: `$(/usr/libexec/java_home -v 1.8)`, or look under `~/.jdks/`.
- If the build fails in `minify-maven-plugin` on Maven 3.9+, the branch
  predates the plexus-utils fix (STEPBible/step#432). Rebase on `master` if it
  has landed. Otherwise apply that PR's `pom.xml` change locally, build, then
  `git checkout pom.xml`. Never commit the workaround as part of other work.
- If `org.crosswire:jsword:1.6.8-SNAPSHOT` can't be found, JSword needs
  building (setup.md step 3). Tell the user rather than guessing.

For JS or CSS-only changes you don't need a rebuild: run
`scripts/sync-webapp.sh` and use `?debug`.

## 3. Start in the background

```bash
STEP_PORT=<port> scripts/run-local.sh
```

Run it with `run_in_background` (or the `step` entry in `.claude/launch.json`
if you have a preview tool). The script prints
`Starting STEP on http://localhost:<port>` and Tomcat logs follow. Startup takes
about 5–15 s.

## 4. Smoke test

```bash
for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:<port>/ && break; sleep 2; done
curl -s 'http://localhost:<port>/rest/search/masterSearch/version=ESV|reference=John.3' | head -c 200
```

You should see `{"time":…,"searchType":"PASSAGE"…`. If you see
`{"errorMessage":…}`, look in the server log:
- `NoSuchMethodError`: stale jars, so rebuild with `mvn clean install -DskipTests`.
- Missing modules or indexes: the machine needs Bible data (setup.md step 4).
  Report this to the user; don't try to download modules.

## 5. Look at it

Open `http://localhost:<port>/?debug` in the browser tool (source JS), then
`http://localhost:<port>/` (minified, what users get). Check the console for
errors. For UI work, also check a mobile-width viewport (about 375px).

## 6. Clean up

Stop servers you started when you're done, unless the user wants to keep using
them: kill the background task, or
`pkill -f "step.war.port=<port>"`.
