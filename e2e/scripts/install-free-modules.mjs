// Installs the freely licensed Bible modules the browser tests need into the
// SWORD directory, so a machine (or a CI runner) without STEP Desktop can run
// them. Works on macOS, Linux and Windows. Needs Node 18+ and either `unzip`
// (Linux) or `tar` (macOS, Windows 10+; both unpack zip files).
//
//   node scripts/install-free-modules.mjs            # install what's missing
//   SWORD_DIR=/some/dir node scripts/install-free-modules.mjs
//
// Modules that are already installed are left alone. Licensed modules (ESV,
// NIV, ...) are never downloaded.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

function swordDir() {
  if (process.env.SWORD_DIR) return process.env.SWORD_DIR;
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Sword');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Sword');
  return join(homedir(), '.sword');
}

const CROSSWIRE = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip';
// STEP's own host serves its public-domain / CC BY modules (licensed ones such as ESV_th are not there).
const STEP_HOST = 'https://private2.modules.stepbible.org/packages';

const MODULES = [
  { name: 'KJV', url: `${CROSSWIRE}/KJV.zip` }, // public domain
  { name: 'OSHB', url: `${CROSSWIRE}/OSHB.zip` }, // Open Scriptures Hebrew Bible, CC BY
  { name: 'LXX_th', url: `${STEP_HOST}/LXX_th.zip` }, // Septuagint (Rahlfs), public domain
  { name: 'THOT', url: `${STEP_HOST}/THOT.zip` }, // Tyndale House Hebrew OT, CC BY
];

const dir = swordDir();
const modsD = join(dir, 'mods.d');
mkdirSync(modsD, { recursive: true });

const installed = () => readdirSync(modsD).filter((f) => f.toLowerCase().endsWith('.conf'));
const hasModule = (name) =>
  installed().some((f) => readFileSync(join(modsD, f), 'latin1').match(/^\[([^\]]+)\]/m)?.[1].toLowerCase() === name.toLowerCase());

function unzip(zip, dest) {
  if (process.platform === 'linux') execFileSync('unzip', ['-q', '-o', zip, '-d', dest], { stdio: 'inherit' });
  else execFileSync('tar', ['-xf', zip, '-C', dest], { stdio: 'inherit' });
}

const tmp = mkdtempSync(join(tmpdir(), 'step-modules-'));
try {
  for (const m of MODULES) {
    if (hasModule(m.name)) {
      console.log(`${m.name}: already installed`);
      continue;
    }
    console.log(`${m.name}: downloading ${m.url}`);
    const res = await fetch(m.url);
    if (!res.ok) throw new Error(`${m.url}: HTTP ${res.status}`);
    const zip = join(tmp, `${m.name}.zip`);
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    unzip(zip, dir);
  }

  // STEP's server refuses to start (and many lookups fail) without a module called ESV_th, which is
  // licensed and cannot be downloaded. For machines without it, register a stand-in that is simply the
  // KJV text under that name. The tests never use it by name; it only has to exist.
  if (!hasModule('ESV_th')) {
    const kjvConf = installed().find((f) => /^\[KJV\]/im.test(readFileSync(join(modsD, f), 'latin1')));
    const conf = readFileSync(join(modsD, kjvConf), 'latin1')
      .replace(/^\[KJV\]/m, '[ESV_th]')
      .replace(/^Versification=.*$/m, 'Versification=ESV_th')
      .replace(/^Description=.*$/m, 'Description=Stand-in for ESV_th (KJV text), for tests only');
    writeFileSync(join(modsD, 'esv_th.conf'), conf, 'latin1');
    console.log('ESV_th: registered KJV stand-in (tests only)');
  }
  console.log(`Modules are in ${dir}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
