// scripts/paket.sh packs the archive for Hostinger. The real script runs here in a small folder of its own: npm is a stand-in
// that lays out a tiny build, the kept copies go to a folder of the test. Nothing is built and the real server/public is not touched.
//   node scripts/paket-test.mjs
// Covered: the switch WERKBANK_NOTAUSGANG=1 (docs/PWA.md). The archive carries the emergency exit in place of the service worker,
// under a name of its own, and still tells the server the version of the pictures of its build (server/index.js, IMG_V).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let bad = 0; const ok = (name, cond, info = '') => { if (!cond) bad += 1; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` ${info}`}`); };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** how server/index.js finds the version of the pictures in public/sw.js */
const IMG_V = /const IMG_VERSION = '([\w.-]{1,40})'/;
const exit = fs.readFileSync(path.join(ROOT, 'docs/pwa-notausgang-sw.js'), 'utf8');
ok('the server still reads the version of the pictures this way', fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf8').includes(`${IMG_V}.exec(`));
ok('the emergency exit itself names no version the server could take for the one of the build', !IMG_V.test(exit));

for (const [tool, arg] of [['zip', '-v'], ['unzip', '-v'], ['git', '--version']]) if (spawnSync(tool, [arg], { stdio: 'ignore' }).status !== 0) { console.error(`${tool} fehlt: paket.sh und dieser Test brauchen es`); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-paket-'));
try {
  const repo = path.join(dir, 'repo'), bin = path.join(dir, 'bin'), kept = path.join(dir, 'pakete');
  const put = (rel, text, mode) => { const f = path.join(repo, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text, mode ? { mode } : undefined); };
  put('scripts/paket.sh', fs.readFileSync(path.join(ROOT, 'scripts/paket.sh')), 0o755);
  put('scripts/check-hintergruende.mjs', 'process.exit(0);\n');
  put('docs/pwa-notausgang-sw.js', exit);
  put('src/scene/looks.ts', "export const LANDSCHAFT = 'wolken';\n");
  put('server/index.js', 'export {};\n'); put('server/package.json', '{ "name": "t", "type": "module" }\n'); put('server/package-lock.json', '{}\n');
  put('.gitignore', 'dist\nserver/public\n');
  // "npm run build": a page with a build id, a script and a service worker; WB_TEST_SW is the text of that worker. "npm audit": fine.
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh
if [ "$1" = run ]; then rm -rf dist; mkdir -p dist/assets dist/img; echo '<meta name="wb-stand" content="abc1234">' > dist/index.html; printf '%s\\n' "$WB_TEST_SW" > dist/sw.js; echo x > dist/assets/index-AbC.js; fi
exit 0
`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, WB_PAKETE: kept }; for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'WERKBANK_NOTAUSGANG', 'WERKBANK_SCHEMA']) delete env[k];
  spawnSync('git', ['init', '-q', repo], { env });
  const BUILT = "const BUILD = 'b1';\nconst IMG_VERSION = 'v77'; // built";
  const pack = (name, more = {}, sw = BUILT) => { const r = spawnSync('bash', [path.join(repo, 'scripts/paket.sh'), path.join(dir, name)], { encoding: 'utf8', env: { ...env, WB_TEST_SW: sw, ...more } }); return { code: r.status, out: `${r.stdout}${r.stderr}`, last: r.stdout.trimEnd().split('\n').pop() }; };
  const worker = (zip) => spawnSync('unzip', ['-p', zip, 'public/sw.js'], { encoding: 'utf8' }).stdout;

  let r = pack('plain.zip'); let sw = worker(path.join(dir, 'plain.zip'));
  ok('without the switch: the archive carries the built service worker', r.code === 0 && sw.startsWith("const BUILD = 'b1';"), `${r.code} ${r.out}`);
  ok('without the switch: kept under the build id, no warning', fs.existsSync(path.join(kept, 'abc1234.zip')) && !/Notausgang/.test(r.out), r.out);

  r = pack('exit.zip', { WERKBANK_NOTAUSGANG: '1' }); sw = worker(path.join(dir, 'exit.zip'));
  ok('with the switch: the archive carries the emergency exit in place of the service worker', r.code === 0 && sw.startsWith('// Emergency exit') && sw.includes('registration.unregister()') && !sw.includes("const BUILD = 'b1'"), `${r.code} ${r.out}`);
  ok('with the switch: the server still finds the version of the pictures of this build', IMG_V.exec(sw)?.[1] === 'v77', sw.slice(-200));
  fs.writeFileSync(path.join(dir, 'sw-check.js'), sw);
  ok('with the switch: the worker is still a script that parses', spawnSync(process.execPath, ['--check', path.join(dir, 'sw-check.js')], { stdio: 'ignore' }).status === 0);
  ok('with the switch: kept under a name of its own, the ordinary archive of the build stays as it was',
    fs.existsSync(path.join(kept, 'abc1234-notausgang.zip')) && worker(path.join(kept, 'abc1234-notausgang.zip')) === sw && worker(path.join(kept, 'abc1234.zip')).startsWith("const BUILD = 'b1';"), fs.readdirSync(kept).join(' '));
  ok('with the switch: the last line says so', /^ACHTUNG: Dieses Paket trägt den Notausgang/.test(r.last), r.last);

  r = pack('old.zip', { WERKBANK_NOTAUSGANG: '1' }, "const BUILD = 'b0'; // a state from before the version of the pictures"); sw = worker(path.join(dir, 'old.zip'));
  ok('a build without a version of the pictures: packed all the same, and none is made up', r.code === 0 && sw.startsWith('// Emergency exit') && !IMG_V.test(sw), `${r.code} ${r.out}`);
  ok('the stand-in build never reached the real folder', !fs.existsSync(path.join(ROOT, 'server/public/assets/index-AbC.js')));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
