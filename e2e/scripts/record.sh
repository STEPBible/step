#!/usr/bin/env bash
# Record the browser tests as one video, for attaching to a pull request.
#
#   npm run record -- passage-navigation      # specs matching a name (default: all)
#
# Runs the desktop Chromium project with video on and each action slowed
# down (STEP_SLOWMO ms, default 400; no overlays), then joins the per-test recordings into recording/recording.mp4.
# Needs ffmpeg. GitHub has no API for PR attachments: drag the mp4 into the PR
# description (or a comment) in the browser.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf test-results recording
mkdir recording
STEP_VIDEO=1 npx playwright test --project=desktop-chromium --workers=1 --reporter=line "$@" || true
: > recording/list.txt
find test-results -name video.webm | sort | while read -r f; do echo "file '$PWD/$f'" >> recording/list.txt; done
[ -s recording/list.txt ] || { echo "no videos recorded"; exit 1; }
ffmpeg -loglevel error -y -f concat -safe 0 -i recording/list.txt \
  -vf "fps=25,scale=1280:-2" -c:v libx264 -pix_fmt yuv420p -crf 30 recording/recording.mp4
echo "Wrote $PWD/recording/recording.mp4"
