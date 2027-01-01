// scripts/ws-testvariante.sh builds into the folder it is given, whatever that folder is called: a blank in its path, a relative
// path. It runs here on a copy of the server's scripts in a folder of its own, so the test also says when the places the
// test variant changes are no longer found in server/*.js.
//   node scripts/ws-testvariante-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let bad = 0; const ok = (name, cond, info = '') => { if (!cond) bad += 1; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` ${info}`}`); };
const here = path.dirname(fileURLToPath(import.meta.url)); const server = path.join(here, '..', 'server');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-tv-'));
try {
  // the layout the script expects: <repo>/scripts/ws-testvariante.sh next to <repo>/server, with a one-file surface
  const repo = path.join(T, 'repo'); fs.mkdirSync(path.join(repo, 'scripts'), { recursive: true }); fs.mkdirSync(path.join(repo, 'server', 'public'), { recursive: true });
  fs.copyFileSync(path.join(here, 'ws-testvariante.sh'), path.join(repo, 'scripts', 'ws-testvariante.sh'));
  for (const f of fs.readdirSync(server)) if (/\.js$|^package(-lock)?\.json$/.test(f)) fs.copyFileSync(path.join(server, f), path.join(repo, 'server', f));
  fs.writeFileSync(path.join(repo, 'server', 'public', 'index.html'), '<!doctype html>');
  const cwd = path.join(T, 'cwd'); fs.mkdirSync(cwd);
  const run = (...args) => { const r = spawnSync('bash', [path.join(repo, 'scripts', 'ws-testvariante.sh'), ...args], { cwd, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
  const has = (...p) => fs.existsSync(path.join(...p));

  // ---- a blank in the path: the folder next to it, whose name is the first word, stays ----
  const home = path.join(T, 'home'); fs.mkdirSync(path.join(home, 'Test'), { recursive: true }); fs.writeFileSync(path.join(home, 'Test', 'bleibt.txt'), 'x');
  const blank = path.join(home, 'Test Werkbank'); let r = run(blank);
  ok('a folder with a blank in its name: built there', r.code === 0 && has(blank, 'tv', 'public', 'index.html') && /TEST VARIANT/.test(fs.readFileSync(path.join(blank, 'tv', 'index.js'), 'utf8')), r.out);
  ok('the folder named like its first word is untouched, nothing lands in the calling folder', has(home, 'Test', 'bleibt.txt') && fs.readdirSync(cwd).length === 0, fs.readdirSync(cwd).join(' '));

  // ---- a relative path counts from where the script was called, not from server/ ----
  r = run('tv-out');
  ok('a relative folder: built below the calling folder', r.code === 0 && has(cwd, 'tv-out', 'tv', 'workshops.js') && has(cwd, 'tv-out', 'tv', 'public', 'index.html') && !has(repo, 'server', 'tv-out'), r.out);

  // ---- an earlier build is replaced as a whole ----
  fs.writeFileSync(path.join(cwd, 'tv-out', 'tv', 'alt.js'), 'x'); r = run('tv-out');
  ok('an earlier build in the same folder is replaced', r.code === 0 && !has(cwd, 'tv-out', 'tv', 'alt.js') && has(cwd, 'tv-out', 'tv', 'files.js'), r.out);

  // ---- no folder named: it stops before it removes anything ----
  r = run();
  ok('without a folder it stops and says so', r.code !== 0 && /Zielordner angeben/.test(r.out) && has(cwd, 'tv-out', 'tv', 'files.js') && has(home, 'Test', 'bleibt.txt'), `${r.code} ${r.out}`);
} finally { fs.rmSync(T, { recursive: true, force: true }); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
