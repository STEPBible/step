#!/usr/bin/env bash
# Fetch the User Guide that was published on the dev server (the Publish button of
# J_Apps/J_UserGuide/editor.html) and show it on this one. Run it from cron on each
# public server, e.g.
#
#   */2 * * * * ~/Scripts/pull-user-guide.sh /home/step/userguide/step-web
#
# Usage:  pull-user-guide.sh <target folder> [source]
#
# The target is {step.userguide.dir}/{web app folder}. It must have no password.txt, so
# that nobody can edit there.
set -euo pipefail

TARGET="${1:?usage: pull-user-guide.sh <target folder> [source]}"
SOURCE="${2:-step@dev.stepbible.org:/var/lib/step-userguide/step-web/published}"
NAV=j_userGuide_nav.json

# Don't start again while the last run is still going.
mkdir -p "$TARGET"
exec 9>"$TARGET/.pull.lock"
flock -n 9 || exit 0

# The menu goes last: it must not list a page before it is here. Nothing is deleted,
# a page which is no longer in the menu cannot be reached.
OPTS=(-rt --checksum --chmod=D755,F644 -e "ssh -o BatchMode=yes -o ConnectTimeout=15")
rsync "${OPTS[@]}" --exclude="$NAV" --exclude="*.tmp" "$SOURCE/" "$TARGET/"
rsync "${OPTS[@]}" "$SOURCE/$NAV" "$TARGET/"
