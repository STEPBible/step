# Development setup

How to get STEP building and running locally. This replaces the setup pages of
the old [Confluence developer guide](https://stepweb.atlassian.net/wiki/spaces/TYNSTEP/pages/3768323),
which were last updated in 2023 and are out of date in places: the branch names,
Tomcat versions and the need for an external Tomcat have all changed.

Quick version, once the prerequisites are installed:

```bash
cd ../jsword && mvn install -DskipTests && cd -   # once, and when JSword changes
mvn install -DskipTests
scripts/run-local.sh                              # http://localhost:8989/?debug
```

## 1. Prerequisites

### Recommended: mise

[mise](https://mise.jdx.dev) installs the exact JDK 8 (Azul Zulu), Maven and Node
versions pinned in [`mise.toml`](../../mise.toml), the same way on macOS, Windows
and Linux. It only changes the shell it is activated in, so it doesn't touch
your other projects.

```bash
# macOS: brew install mise      Windows: winget install jdx.mise      Linux: see mise.jdx.dev
mise install            # run in the repo root; reads mise.toml
mise exec -- mvn -v     # or activate mise in your shell (https://mise.jdx.dev/getting-started.html)
```

With mise active, `JAVA_HOME`, `mvn` and `node` are the pinned ones, and you can
skip the JDK and Maven sections below. You still need Git, JSword and the Bible
modules (steps 2 and 4). The Maven build doesn't need Node: it's there for the
browser tests in [`e2e/`](../../e2e/README.md).

Status of the backends: `java = "zulu-8"` and `node` are mise core and have Windows
builds; `maven` resolves to mise's `aqua` registry entry, which also has a Windows
build. These were written without access to a Windows machine, so a Windows
contributor should confirm `mise install` works and report back.

### Manual install

| Tool | Version | Notes |
|---|---|---|
| JDK | **8** | Newer JDKs don't work. The desktop installer bundles a Java 8 JRE. |
| Maven | 3.x | |
| Git | any | |
| STEP Desktop | latest | Only used to install Bible modules and indexes. See step 4. |
| IntelliJ IDEA | optional | Community Edition is fine. |

You don't need a separate Tomcat. `scripts/run-local.sh` uses the embedded
Tomcat from `step-server`, the same one the desktop app runs.

### JDK 8

- **macOS (Apple Silicon):** Temurin has no arm64 JDK 8, so use
  [Azul Zulu 8](https://www.azul.com/downloads/?version=java-8-lts&os=macos&architecture=arm-64-bit&package=jdk).
  Use the `.dmg`, or extract the `.tar.gz` into `~/.jdks/`.
- **macOS (Intel) and Windows:** Zulu 8 or Temurin 8.
- **Linux:** `sudo apt install openjdk-8-jdk` (Debian/Ubuntu).

You don't need to make JDK 8 your default Java. `scripts/run-local.sh` finds it
on its own (it checks `/usr/libexec/java_home -v 1.8`, then `~/.jdks/*8*`, then
`/usr/lib/jvm/*8*`). For Maven, set it per command:

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 1.8)   # macOS
export JAVA_HOME=/usr/lib/jvm/java-8-openjdk-amd64   # Ubuntu
```

### Maven

- macOS: `brew install maven`
- Linux: `sudo apt install maven`
- Windows: download from maven.apache.org and add `bin` to `PATH`.

## 2. Get the code

STEP depends on STEPBible's fork of [JSword](https://github.com/STEPBible/jsword),
version `1.6.8-SNAPSHOT`. That version isn't published to any Maven repository,
so you build it yourself. Put both repos side by side:

```bash
mkdir -p ~/Projects && cd ~/Projects
git clone https://github.com/STEPBible/jsword.git
git clone https://github.com/STEPBible/step.git
cd jsword && git checkout jsword-stepbible-2026Q1
```

JSword keeps one branch per quarter (`jsword-stepbible-YYYYQn`). Use the newest
`jsword-stepbible-*` branch:

```bash
git ls-remote --heads https://github.com/STEPBible/jsword.git | grep stepbible
```

Then check that `jsword/pom.xml`'s version matches `<jsword.version>` in
`step/pom.xml`.

## 3. Build

Build JSword first, then STEP. Run them one after the other, not in parallel.

```bash
cd ~/Projects/jsword && mvn install -DskipTests
cd ~/Projects/step   && mvn install -DskipTests
```

The STEP build:

- compiles SCSS (`step-web/src/main/webapp/scss/step-template.scss` →
  `step-template.css`)
- minifies JS and CSS into versioned bundles (`js/step.*-<version>.min.js`)
- substitutes `STEP_SERVER_VERSION_TOKEN`
- writes the exploded WAR to `step-web/target/step-web`

With a warm Maven cache this takes about 15 seconds.

Use `mvn clean install -DskipTests` after changing any dependency version, or
after switching branches that change dependencies. Without `clean`, old jars
stay in `step-web/target/step-web/WEB-INF/lib` next to the new ones.

## 4. Bible modules and indexes

STEP needs SWORD modules (ESV, KJV, SBLG, OHB, …) and its own Lucene indexes
on disk. The simplest reliable way to get them is to **install STEP Desktop**
from <https://www.stepbible.org/downloads.jsp> and run it once. It fills the
standard JSword and SWORD data directories, which your dev build then reads:

| OS | Location |
|---|---|
| macOS | `~/Library/Application Support/Sword` and `~/Library/Application Support/JSword` |
| Linux | `~/.sword` and `~/.jsword` |
| Windows | `%APPDATA%\Sword` and `%APPDATA%\JSword` |

STEP's own indexes live under `JSword/step/`.

Why not install modules from the dev build? The first-run installer
(`firstTime.jsp`, triggered by `-Dstep.loader=true`) installs offline modules
from `-Dstep.home`. Some of the default modules, including `ESV_th`, are
licensed and aren't on public download servers.

Quit STEP Desktop before starting your dev server. Both use port 8989 by
default.

## 5. Run

```bash
scripts/run-local.sh                     # http://localhost:8989
STEP_PORT=8990 scripts/run-local.sh      # another port, e.g. from a git worktree
STEP_OPTS="-Dstep.development=true" scripts/run-local.sh
```

The script:

- picks a JDK 8
- checks that a build exists
- generates `step-server/target/classpath.txt` on first run
- refuses to start if the port is taken. Without this check,
  `STEPTomcatServer` silently exits when the port is busy.

Open **http://localhost:8989/?debug** for development (unminified JS), and
check http://localhost:8989/ (minified) before you finish a change.

Smoke test:

```bash
curl -s 'http://localhost:8989/rest/search/masterSearch/version=ESV|reference=John.3' | head -c 200
```

You should get JSON starting with `{"time":…,"searchType":"PASSAGE"…`. If you
get `errorMessage` instead, the modules or indexes are missing (step 4).

To stop the server, press Ctrl-C. If it was started in the background, kill the
`STEPTomcatServer` java process.

### Fast front-end loop

```bash
scripts/sync-webapp.sh --watch
```

This copies edits to `js/`, `css/`, `libs/`, `images/` and `fonts/` from
`step-web/src/main/webapp` into the served `step-web/target/step-web`, so a
browser reload with `?debug` shows them. Tomcat caches static files for
about 5 seconds, so a reload straight after a sync can still show the old
file. JSP, SCSS, `html/` and Java changes
still need `mvn install -DskipTests -pl step-web` (or a full build) and a
restart.

## 6. IntelliJ (optional)

1. Open `step/pom.xml` as a project. Add `jsword/pom.xml` as a second Maven
   module if you want to step into JSword.
2. Set the Project SDK to JDK 8 (File → Project Structure → SDKs).
3. To run and debug from the IDE, add an **Application** run configuration:
   - Main class: `com.tyndalehouse.step.server.STEPTomcatServer`
   - Program arguments: `backgroundLaunch`
   - Module classpath: `step-server`
   - Working directory: the repo root
   - VM options: `-Djava.awt.headless=false -Dfile.encoding=UTF-8 -Dstep.war.path=step-web/target/step-web -Dstep.skipBookInstallation=true`
   - Before launch: run Maven goal `install -DskipTests`

   Or run `scripts/run-local.sh` with
   `STEP_OPTS="-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005"`
   and attach a Remote JVM Debug configuration to port 5005.

The old Confluence instructions used the Smart Tomcat plugin with an external
Tomcat 9. That still works, but you have to allow `|` in URLs: add
`relaxedQueryChars="[|]"` to the Connector, or set
`-Dtomcat.util.http.parser.HttpParser.requestTargetAllow=|`.
`STEPTomcatServer` sets the latter itself.

## System properties

All are optional. Pass them with `STEP_OPTS="..."` to `scripts/run-local.sh`.

| Property | Effect |
|---|---|
| `step.war.path` | Exploded WAR directory to serve (the script sets `step-web/target/step-web`) |
| `step.war.port` | Port (default 8989; the script sets it from `STEP_PORT`) |
| `step.war.context` | Context path (default `/`) |
| `step.development=true` | Dev mode: XSLT development mode (stylesheets reloaded), dev analytics token, dev hostnames |
| `step.loader=true` | Run the full data loader at startup (rebuilds STEP's entity indexes from `step-core-data`; slow) |
| `step.skipBookInstallation=true` | Don't install Bible modules during loading (the script sets this) |
| `step.home` | Directory holding `offlineModules/` for the offline installer |
| `step.setup.password` | Protects setup endpoints on public servers. Never commit a real value |
| `step.userguide.dir` | Folder for live edits of the User Guide, kept outside the web app. Editing is on only where `{dir}/{web app folder}/password.txt` exists (16+ characters, never commit it). Tomcat must be able to write there. On the public servers it has no password file, and `scripts/pull-user-guide.sh` fills it with what was published |
| `java.awt.headless=false` | Keep it false. In headless mode a failed start dies on a Swing dialog before the real error is logged |
| `ignoreBrowserError=true` | Don't show an error dialog if the system browser can't be opened |

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Could not find artifact org.crosswire:jsword:1.6.8-SNAPSHOT` | JSword isn't built. Run `mvn install` in the jsword checkout (step 3). |
| `UnsupportedClassVersionError`, or odd compile errors | Not running on JDK 8. Check `mvn -v`. |
| Server exits at once with no error | Port in use (`lsof -iTCP:8989 -sTCP:LISTEN`). `run-local.sh` checks for this. |
| REST calls return `errorMessage`, or `NoSuchMethodError` in the log | Stale jars in the exploded WAR. Run `mvn clean install -DskipTests`. |
| Page loads but JS fails with `Script error for: quick_lexicon`, or 404s for `step.*-STEP_SERVER_VERSION_TOKEN.min.js` | `mvn test` overwrote bundles after `install`. Re-run `mvn install -DskipTests`. |
| Passages empty, or "version not found" | No modules or indexes. Install and run STEP Desktop (step 4). |
| JS changes don't appear | Missing `?debug`, didn't run `scripts/sync-webapp.sh`, or the server runs from a different checkout or worktree. |
| `Address already in use` | STEP Desktop or another dev server is running. Quit it, or use `STEP_PORT`. |
