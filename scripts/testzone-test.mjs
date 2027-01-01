#!/usr/bin/env node
// The time zone of `npm test` (scripts/alle-tests.mjs): every test reckons in Vienna time unless a zone is given, so that a date
// taken in world time instead of local time fails on a machine that runs in UTC as well.   node scripts/testzone-test.mjs
// It starts the runner for this one file; the inner run (TESTZONE_INNER: what it has to find) only looks in which zone it is.
import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const local = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
if (process.env.TESTZONE_INNER) {
  // (the half hour after midnight of the new year, and a summer's day: the two places where the zone decides the day and the hour)
  assert.equal(`${process.env.TZ} ${Intl.DateTimeFormat().resolvedOptions().timeZone} | ${local('2026-12-31T23:30:00Z')} | ${local('2027-07-01T12:00:00Z')}`, process.env.TESTZONE_INNER);
  console.log('OK  inner run'); process.exit(0);
}
const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), 'alle-tests.mjs'); let n = 0; const ok = (x) => { n += 1; console.log('OK  ' + x); };
const lauf = (finds, TZ) => {
  const env = { ...process.env, TESTZONE_INNER: finds }; delete env.TZ; if (TZ) env.TZ = TZ;
  const r = spawnSync(process.execPath, [runner, 'testzone-test'], { env, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr };
};
const WIEN = 'Europe/Vienna Europe/Vienna | 2027-1-1 0:30 | 2027-7-1 14:00';
{ const r = lauf(WIEN); assert.equal(r.code, 0, r.out); ok('without a zone the tests reckon in Vienna time: 23:30 world time on 31 December is the new year');
  assert.match(r.out, /1 of 1 test files passed.*, time zone Europe\/Vienna\s*$/, r.out); ok('and the last line of the run names the zone'); }
{ const r = lauf('America/Los_Angeles America/Los_Angeles | 2026-12-31 15:30 | 2027-7-1 5:00', 'America/Los_Angeles'); assert.equal(r.code, 0, r.out); assert.match(r.out, /time zone America\/Los_Angeles\s*$/, r.out); ok('a zone given with TZ=… holds'); }
{ const r = lauf(WIEN, 'UTC'); assert.equal(r.code, 1, r.out); assert.match(r.out, /FAILED {2}testzone-test\.mjs/, r.out); ok('(and the inner run does fail in another zone)'); }
console.log(`${n} passed`);
