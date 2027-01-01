// scripts/umstieg-probe.sh rehearses the move of the live site from the state it is given. Without one it must stop: a built-in
// default would rehearse from a state that is no longer live. Only the first step runs here; the database tool is a stand-in
// that fails, so the rehearsal itself can never start from this test.
//   node scripts/umstieg-probe-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let bad = 0; const ok = (name, cond, info = '') => { if (!cond) bad += 1; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` ${info}`}`); };
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'umstieg-probe.sh');
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-probe-'));
try {
  fs.writeFileSync(path.join(bin, 'mariadb'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const run = (...args) => { const r = spawnSync('bash', [script, ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
  let r = run();
  ok('without the state of the live site it stops and asks for it', r.code === 1 && /Stand der Hauptseite fehlt/.test(r.out) && !/MariaDB/.test(r.out), `${r.code} ${r.out}`);
  r = run('');
  ok('an empty state is no state', r.code === 1 && /Stand der Hauptseite fehlt/.test(r.out), `${r.code} ${r.out}`);
  r = run('HEAD');
  ok('with a state it goes on to its next step (here: no database)', r.code === 1 && /MariaDB/.test(r.out) && !/Stand der Hauptseite fehlt/.test(r.out), `${r.code} ${r.out}`);
} finally { fs.rmSync(bin, { recursive: true, force: true }); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
