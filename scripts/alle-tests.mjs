#!/usr/bin/env node
// npm test: every test without a browser, several at a time.
//   node scripts/alle-tests.mjs [word ...]     only the files whose name holds one of the words
//   node scripts/alle-tests.mjs --liste        only say which files would run (scripts/hausregeln-test.mjs: no test lies where this does not look)
// A new test is found by itself: every scripts/*-test.mjs runs, and every *-test.mjs one folder below (scripts/bildwelt/), except the
// ones named in EXTRA (they need more than Node).
// A test says "failed" with its exit code. Its output is shown when it fails; otherwise one line with its time. Lines that begin
// with NOTE (a known finding that is still there, or something this machine cannot check) are gathered and shown before the last line:
// a run that passed says what it did NOT look at.
// Every test reckons in the owner's time zone (ZONE): GitHub and most containers run in UTC, where local time and world time are the same
// and a date taken from the wrong one of the two passes. Another zone: TZ=America/Los_Angeles npm test. A test that sets its own zone keeps it.
// Another moment: UHR=2027-12-31T23:59:58+01:00 npm test (scripts/uhr-vor.mjs: the clock of every test starts there and runs on).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
/** what does not run here, and why */
const EXTRA = { 'mail-test.mjs': 'needs MariaDB: node scripts/mail-test.mjs [--browser]' };
/** measures real time in steps of 200 ms: runs alone, after the others, so that a busy machine is not taken for a fault */
const ALONE = ['zeit-test.mjs'];
const ZONE = process.env.TZ || 'Europe/Vienna';
const UHR = process.env.UHR ?? '';
if (UHR && Number.isNaN(Date.parse(UHR))) { console.error(`UHR=${UHR} is no moment: write it like 2027-12-31T23:59:58+01:00`); process.exit(2); }
/** the environment of a test: the zone, and with UHR the clock set before anything of the test runs */
const ENV = { ...process.env, TZ: ZONE, ...(UHR ? { NODE_OPTIONS: `${(process.env.NODE_OPTIONS ?? '').replace(/--import \S*uhr-vor\.mjs/g, '')} --import ${pathToFileURL(path.join(DIR, 'uhr-vor.mjs')).href}`.trim() } : {}) };
const LISTE = process.argv.includes('--liste'); const words = process.argv.slice(2).filter((w) => w !== '--liste');
const below = fs.readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => fs.readdirSync(path.join(DIR, d.name)).map((f) => `${d.name}/${f}`));
const files = [...fs.readdirSync(DIR), ...below].filter((f) => f.endsWith('-test.mjs') && !(f in EXTRA) && (!words.length || words.some((w) => f.includes(w)))).sort();
if (!files.length) { console.error('no test matches'); process.exit(2); }
if (LISTE) { for (const f of files) console.log(f); if (!words.length) for (const [f, why] of Object.entries(EXTRA)) console.log(`not run ${f}: ${why}`); process.exit(0); }
const LIMIT_S = 120, AT_ONCE = Math.max(2, Math.min(6, os.availableParallelism())); const t0 = Date.now(); let bad = 0, checks = 0; const notes = [];
const run = (f) => new Promise((done) => {
  const a = Date.now(); let out = ''; const p = spawn(process.execPath, [path.join(DIR, f)], { cwd: path.join(DIR, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: ENV });
  const late = setTimeout(() => { out += `\nstopped after ${LIMIT_S} s\n`; p.kill('SIGKILL'); }, LIMIT_S * 1000);
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => { clearTimeout(late); const n = (out.match(/^\s*OK\b/gmi) ?? []).length; checks += n; if (code !== 0) { bad++; console.log(`\nFAILED  ${f} (exit ${code})\n${out.trimEnd()}\n`); } else { console.log(`ok      ${f.padEnd(34)} ${String(n || '').padStart(4)}  ${((Date.now() - a) / 1000).toFixed(1)} s`); for (const z of out.match(/^\s*NOTE\b.*$/gm) ?? []) notes.push([f, z.trim()]); } done(); });
});
const queue = files.filter((f) => !ALONE.includes(f)); await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await run(queue.shift()); }));
for (const f of files) if (ALONE.includes(f)) await run(f);
if (!words.length) for (const [f, why] of Object.entries(EXTRA)) console.log(`not run ${f}: ${why}`);
// (of a test that passed only these lines are shown; one that failed has shown everything above)
if (notes.length) { notes.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)); console.log(`\n${notes.length} note${notes.length === 1 ? '' : 's'} (not checked here, or a known finding that is still there):`); for (const [f, z] of notes) console.log(`  ${f}: ${z.length > 230 ? `${z.slice(0, 229)}…` : z}`); }
console.log(`\n${files.length - bad} of ${files.length} test files passed, ${checks} checks, ${notes.length} note${notes.length === 1 ? '' : 's'}, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${UHR ? `clock set to ${UHR}, ` : ''}time zone ${ZONE}`);
process.exit(bad ? 1 : 0);
