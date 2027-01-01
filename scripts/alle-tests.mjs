#!/usr/bin/env node
// npm test: every test without a browser, several at a time.
//   node scripts/alle-tests.mjs [word ...]     only the files whose name holds one of the words
// A new test is found by itself: every scripts/*-test.mjs runs, except the ones named in EXTRA (they need more than Node).
// A test says "failed" with its exit code. Its output is shown when it fails; otherwise one line with its time.
// Every test reckons in the owner's time zone (ZONE): GitHub and most containers run in UTC, where local time and world time are the same
// and a date taken from the wrong one of the two passes. Another zone: TZ=America/Los_Angeles npm test. A test that sets its own zone keeps it.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
/** what does not run here, and why */
const EXTRA = { 'mail-test.mjs': 'needs MariaDB: node scripts/mail-test.mjs [--browser]' };
/** measures real time in steps of 200 ms: runs alone, after the others, so that a busy machine is not taken for a fault */
const ALONE = ['zeit-test.mjs'];
const ZONE = process.env.TZ || 'Europe/Vienna';
const words = process.argv.slice(2);
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('-test.mjs') && !(f in EXTRA) && (!words.length || words.some((w) => f.includes(w)))).sort();
if (!files.length) { console.error('no test matches'); process.exit(2); }
const LIMIT_S = 120, AT_ONCE = Math.max(2, Math.min(6, os.availableParallelism())); const t0 = Date.now(); let bad = 0, checks = 0;
const run = (f) => new Promise((done) => {
  const a = Date.now(); let out = ''; const p = spawn(process.execPath, [path.join(DIR, f)], { cwd: path.join(DIR, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TZ: ZONE } });
  const late = setTimeout(() => { out += `\nstopped after ${LIMIT_S} s\n`; p.kill('SIGKILL'); }, LIMIT_S * 1000);
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => { clearTimeout(late); const n = (out.match(/^\s*OK\b/gmi) ?? []).length; checks += n; if (code !== 0) { bad++; console.log(`\nFAILED  ${f} (exit ${code})\n${out.trimEnd()}\n`); } else console.log(`ok      ${f.padEnd(34)} ${String(n || '').padStart(4)}  ${((Date.now() - a) / 1000).toFixed(1)} s`); done(); });
});
const queue = files.filter((f) => !ALONE.includes(f)); await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await run(queue.shift()); }));
for (const f of files) if (ALONE.includes(f)) await run(f);
if (!words.length) for (const [f, why] of Object.entries(EXTRA)) console.log(`not run ${f}: ${why}`);
console.log(`\n${files.length - bad} of ${files.length} test files passed, ${checks} checks, ${((Date.now() - t0) / 1000).toFixed(0)} s, time zone ${ZONE}`);
process.exit(bad ? 1 : 0);
