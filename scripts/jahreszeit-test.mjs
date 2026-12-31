#!/usr/bin/env node
// "Frühling in 60 Tagen" (src/lib/season.ts): the same number all day long, never 0, right over leap days and the change of the clocks.
// node scripts/jahreszeit-test.mjs
process.env.TZ = 'Europe/Vienna';
import assert from 'node:assert/strict';
const { daysUntilNextSeason: tage, naechsteJahreszeit: satz, tippDesTages, SEASONS, SEASON_META } = await import('../src/lib/season.ts');
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
const d = (j, m, t, h = 12, min = 0) => new Date(j, m - 1, t, h, min);
for (const h of [0, 8, 14, 23]) assert.equal(tage(d(2026, 12, 31, h, 59)), 60); ok('31 December: 60 days at every hour');   // (it said 59 from noon on)
assert.equal(tage(d(2027, 1, 1)), 59); ok('one less on the first day of the year');
for (const h of [0, 13, 23]) { assert.equal(tage(d(2027, 2, 28, h)), 1); assert.equal(tage(d(2027, 5, 31, h)), 1); assert.equal(tage(d(2027, 8, 31, h)), 1); assert.equal(tage(d(2027, 11, 30, h)), 1); } ok('the last day of a season is 1, never 0');
assert.deepEqual([tage(d(2028, 2, 28, 20)), tage(d(2028, 2, 29, 20))], [2, 1]); ok('a leap year has its day more');
assert.equal(tage(d(2027, 3, 1, 0, 1)), 92); assert.equal(tage(d(2027, 9, 1, 23)), 91); ok('the change of the clocks costs no day');
assert.equal(satz(d(2026, 12, 31, 14)), 'Frühling in 60 Tagen'); assert.equal(satz(d(2027, 5, 31, 20)), 'Sommer beginnt morgen'); assert.equal(satz(d(2027, 5, 30)), 'Sommer in 2 Tagen'); ok('said in words');
for (const s of SEASONS) { const reihe = [1, 2, 3].map((t) => tippDesTages(s, d(2027, 1, t))); assert.equal(new Set(reihe).size, SEASON_META[s].tips.length); assert.equal(tippDesTages(s, d(2027, 1, 1, 0)), tippDesTages(s, d(2027, 1, 1, 23))); } ok('another tip every day, the same one all day');
console.log(`${n} OK`);
