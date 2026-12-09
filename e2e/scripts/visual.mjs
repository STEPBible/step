// Runs the visual regression tests inside the official Playwright Docker image,
// so the screenshots are rendered identically on macOS, Windows and Linux.
// Needs Docker and Node 18+. Works in bash and PowerShell.
//
//   node scripts/visual.mjs            # compare against the committed baselines
//   node scripts/visual.mjs --update   # regenerate the baselines
//   node scripts/visual.mjs -g "home"  # extra arguments go to `playwright test`
//
// The STEP server runs on the host. The container reaches it at
// host.docker.internal (Docker Desktop on macOS/Windows; on Linux the
// --add-host flag below maps it to the host gateway). The server must listen on
// all interfaces, which the embedded Tomcat does. Set STEP_URL for another
// port, e.g. STEP_URL=http://localhost:8990 (localhost is rewritten).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const e2e = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(readFileSync(resolve(e2e, 'package-lock.json'), 'utf8'));
const version = lock.packages['node_modules/@playwright/test'].version;
// Pinned to the exact @playwright/test version in package-lock.json: the image
// bundles the matching browser build. Bump both together, then regenerate baselines.
const IMAGE = `mcr.microsoft.com/playwright:v${version}-noble`;

const args = process.argv.slice(2);
const update = args.includes('--update');
const passthrough = args.filter((a) => a !== '--update');

const stepUrl = new URL(process.env.STEP_URL ?? 'http://localhost:8989');
if (['localhost', '127.0.0.1', '[::1]'].includes(stepUrl.hostname)) stepUrl.hostname = 'host.docker.internal';
const target = stepUrl.origin;

try {
  execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'pipe' });
} catch {
  console.error('Docker is not running (or not installed). Start Docker Desktop and try again.');
  process.exit(1);
}

// node_modules lives in a named volume (Linux binaries; the host's would be for another OS).
// It is refreshed whenever package-lock.json changes.
const lockHash = createHash('sha256').update(readFileSync(resolve(e2e, 'package-lock.json'))).digest('hex').slice(0, 12);
const volume = `step-e2e-node-modules-${version}`;

const script = [
  `if [ "$(cat node_modules/.lock-hash 2>/dev/null)" != "${lockHash}" ]; then npm ci --no-audit --no-fund && echo ${lockHash} > node_modules/.lock-hash; fi`,
  // fail early with a clear message if the server isn't reachable from the container
  `node -e "fetch(process.argv[1]).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" "${target}/rest/search/masterSearch/version=KJV%7Creference=John.3" || { echo "Cannot reach STEP at ${target} from the container. Is the server running?" >&2; exit 3; }`,
  `npx playwright test -c playwright.visual.config.ts ${update ? '--update-snapshots=all ' : ''}"$@"`,
].join('\n');

const dockerArgs = [
  'run', '--rm', '--ipc=host', '--init',
  '--add-host=host.docker.internal:host-gateway',
  '-v', `${e2e}:/work`,
  '-v', `${volume}:/work/node_modules`,
  '-w', '/work',
  '-e', `STEP_URL=${target}`,
  ...(process.env.STEP_DEBUG ? ['-e', `STEP_DEBUG=${process.env.STEP_DEBUG}`] : []),
  IMAGE,
  'bash', '-c', script, 'visual', ...passthrough,
];

console.log(`${update ? 'Updating' : 'Comparing'} visual baselines in ${IMAGE} against ${target}`);
const result = spawnSync('docker', dockerArgs, { stdio: 'inherit' });
process.exit(result.status ?? 1);
