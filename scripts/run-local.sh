#!/usr/bin/env bash
# Run STEP locally on embedded Tomcat (the same server the desktop app uses).
#
# Prerequisite: `mvn install -DskipTests` has been run in this checkout, and
# Bible modules are installed (see docs/development/setup.md).
#
# Usage:  scripts/run-local.sh            # http://localhost:8989
#         STEP_PORT=8990 scripts/run-local.sh
#
# Environment:
#   STEP_PORT   port to listen on (default 8989)
#   JAVA_HOME   a JDK 8; auto-detected if unset or not Java 8
#   STEP_OPTS   extra JVM options, e.g. "-Dstep.development=true"
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${STEP_PORT:-8989}"

# --- Find a JDK 8 -----------------------------------------------------------
is_java8() { "$1/bin/java" -version 2>&1 | grep -qE 'version "1\.8'; }
if [[ -z "${JAVA_HOME:-}" ]] || ! is_java8 "$JAVA_HOME"; then
  JAVA_HOME=""
  if [[ -x /usr/libexec/java_home ]]; then
    JAVA_HOME="$(/usr/libexec/java_home -v 1.8 2>/dev/null || true)"
  fi
  if [[ -z "$JAVA_HOME" ]]; then
    for d in "$HOME"/.jdks/*8*/Contents/Home "$HOME"/.jdks/*8* /usr/lib/jvm/*-8-* /usr/lib/jvm/java-1.8.0*; do
      if [[ -x "$d/bin/java" ]] && is_java8 "$d"; then JAVA_HOME="$d"; break; fi
    done
  fi
  if [[ -z "$JAVA_HOME" ]]; then
    echo "error: no JDK 8 found. Install one (e.g. Azul Zulu 8) and set JAVA_HOME." >&2
    exit 1
  fi
fi
export JAVA_HOME

# --- Check the build exists -------------------------------------------------
SERVER_JAR="$(command ls step-server/target/step-server-*.jar 2>/dev/null | head -1 || true)"
if [[ -z "$SERVER_JAR" || ! -f step-web/target/step-web/WEB-INF/web.xml ]]; then
  echo "error: no build found. Run: mvn install -DskipTests" >&2
  exit 1
fi

# Classpath for the embedded Tomcat launcher. Regenerated whenever step-server/pom.xml changes.
CP_FILE=step-server/target/classpath.txt
if [[ ! -f "$CP_FILE" || step-server/pom.xml -nt "$CP_FILE" ]]; then
  echo "Generating $CP_FILE ..."
  mvn -q -pl step-server dependency:build-classpath -Dmdep.outputFile=target/classpath.txt
fi

# --- Refuse to start if the port is taken -----------------------------------
# STEPTomcatServer silently exits if something already listens on the port.
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "error: port $PORT is already in use. Stop that server or set STEP_PORT." >&2
  exit 1
fi

echo "Starting STEP on http://localhost:$PORT  (add ?debug for unminified JS)"
# java.awt.headless=false: in headless mode a failed launch dies on a Swing
# dialog before the real exception is logged.
# shellcheck disable=SC2086
exec "$JAVA_HOME/bin/java" \
  -Djava.awt.headless=false \
  -Dfile.encoding=UTF-8 \
  -Dstep.war.path=step-web/target/step-web \
  -Dstep.war.port="$PORT" \
  -Dstep.skipBookInstallation=true \
  ${STEP_OPTS:-} \
  -cp "$SERVER_JAR:$(cat "$CP_FILE")" \
  com.tyndalehouse.step.server.STEPTomcatServer backgroundLaunch
