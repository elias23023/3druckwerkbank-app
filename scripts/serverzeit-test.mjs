#!/usr/bin/env node
// The clock of the server for the stamps of bookings: src/lib/serverzeit.ts.   node scripts/serverzeit-test.mjs
import assert from 'node:assert/strict'; import { heardServer, stempel } from '../src/lib/serverzeit.ts';
const T = Date.parse('2026-12-31T12:00:00.000Z'), H = 3600e3, date = (t) => new Date(t).toUTCString(); let n = 0; const ok = (x) => { n += 1; console.log('OK  ' + x); };
assert.equal(stempel(T), new Date(T).toISOString()); ok('without an answer the clock of the device holds');
heardServer(date(T + 3000), T, T + 100); assert.equal(stempel(T + 100), new Date(T + 100).toISOString()); ok('a clock that is right within 5 s is left alone');
heardServer(date(T + 5 * H), T + 200, T + 400); assert.ok(Math.abs(Date.parse(stempel(T + 400)) - (T + 5 * H)) < 1200); ok('five hours slow: the stamp says the time of the server');
heardServer(null, 0, 1); heardServer('Unsinn', 0, 1); heardServer(date(T), T, T + 60_000); assert.ok(Date.parse(stempel(T + 500)) > T + 4 * H); ok('no head, no date, an answer that took a minute: nothing changes');
const a = stempel(T + 900); heardServer(date(T + 5 * H - 60_000), T + 1000, T + 1100); assert.ok(stempel(T + 1200) >= a); ok('a later stamp is never earlier than the one before');
heardServer(date(T - 40 * 24 * H), T + 1300, T + 1400); assert.ok(Date.parse(stempel(T + 1500)) < T - 30 * 24 * H); ok('unless the clock was days ahead and is set right');
heardServer(date(T), T, T + 100); const vor = stempel(T + 2 * H); heardServer(date(T + 5000), T + 2 * H + 5000, T + 2 * H + 5100); const nach = stempel(T + 2 * H + 5200); assert.ok(vor > nach && Math.abs(Date.parse(nach) - (T + 5200)) < 1200); ok('two hours fast, a stamp before the first answer: it does not hold up those after it');
console.log(`${n} passed`);
