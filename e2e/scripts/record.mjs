// Record the browser tests as one video, for attaching to a pull request.
//
//   npm run record -- passage-navigation      (specs matching a name; default: all)
//
// Runs the desktop Chromium project with video on and each action slowed down
// (STEP_SLOWMO ms, default 400; no overlays), then joins the per-test
// recordings into recording/recording.mp4. Needs ffmpeg on the PATH.
// Works on macOS, Linux and Windows (no shell syntax). GitHub has no API for PR
// attachments: drag the mp4 into the PR description in the browser.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const shell = process.platform === 'win32'; // npx is npx.cmd on Windows

rmSync('test-results', { recursive: true, force: true });
rmSync('recording', { recursive: true, force: true });
mkdirSync('recording');

// A failing test still produces a video; keep going and join what was recorded.
spawnSync('npx', ['playwright', 'test', '--project=desktop-chromium', '--workers=1', '--reporter=line', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell,
  env: { ...process.env, STEP_VIDEO: '1' },
});

const videos = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name === 'video.webm') videos.push(path.resolve(p));
  }
})('test-results');
if (!videos.length) {
  console.error('no videos recorded');
  process.exit(1);
}

const list = path.join('recording', 'list.txt');
writeFileSync(list, videos.map((v) => `file '${v.replace(/\\/g, '/')}'`).join('\n') + '\n');
const out = path.join('recording', 'recording.mp4');
const r = spawnSync(
  'ffmpeg',
  ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=25,scale=1280:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', out],
  { stdio: 'inherit' },
);
if (r.status !== 0) {
  console.error('ffmpeg failed (is it installed and on the PATH?)');
  process.exit(1);
}
console.log(`Wrote ${path.resolve(out)}`);
