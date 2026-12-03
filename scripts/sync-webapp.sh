#!/usr/bin/env bash
# Copy front-end source edits into the exploded WAR that scripts/run-local.sh
# serves, so you can reload the browser without a Maven rebuild.
#
# Only works for pages loaded with ?debug (unminified JS). Copies js/, css/,
# libs/, images/ and fonts/. It skips:
#   - JSPs, html/ and WEB-INF (filtered or token-replaced by the build)
#   - SCSS (compiled by the build)
# For any of those, or to see changes without ?debug, run:
#   mvn install -DskipTests -pl step-web
#
# Usage: scripts/sync-webapp.sh          # one-shot
#        scripts/sync-webapp.sh --watch  # re-sync every 2s
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=step-web/src/main/webapp
DEST=step-web/target/step-web
[[ -d "$DEST" ]] || { echo "error: $DEST missing. Run: mvn install -DskipTests" >&2; exit 1; }

sync() {
  for dir in js css libs images fonts; do
    rsync -a "$SRC/$dir/" "$DEST/$dir/"
  done
}

sync
echo "Synced $SRC -> $DEST (reload with ?debug; Tomcat may serve the old file for ~5s)"
if [[ "${1:-}" == "--watch" ]]; then
  while sleep 2; do sync; done
fi
