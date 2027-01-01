#!/usr/bin/env node
// The clock of the server for the stamps of bookings: src/lib/serverzeit.ts.   node scripts/serverzeit-test.mjs
import assert from 'node:assert/strict'; import { heardServer, stempel, uhrSatz } from '../src/lib/serverzeit.ts';
const T = Date.parse('2026-12-31T12:00:00.000Z'), H = 3600e3, date = (t) => new Date(t).toUTCString(); let n = 0; const ok = (x) => { n += 1; console.log('OK  ' + x); };
assert.equal(stempel(T), new Date(T).toISOString()); ok('without an answer the clock of the device holds');
heardServer(date(T + 3000), T, T + 100); assert.equal(stempel(T + 100), new Date(T + 100).toISOString()); ok('a clock that is right within 5 s is left alone');
heardServer(date(T + 5 * H), T + 200, T + 400); assert.ok(Math.abs(Date.parse(stempel(T + 400)) - (T + 5 * H)) < 1200); ok('five hours slow: the stamp says the time of the server');
heardServer(null, 0, 1); heardServer('Unsinn', 0, 1); heardServer(date(T), T, T + 60_000); assert.ok(Date.parse(stempel(T + 500)) > T + 4 * H); ok('no head, no date, an answer that took a minute: nothing changes');
const a = stempel(T + 900); heardServer(date(T + 5 * H - 60_000), T + 1000, T + 1100); assert.ok(stempel(T + 1200) >= a); ok('a later stamp is never earlier than the one before');
heardServer(date(T - 40 * 24 * H), T + 1300, T + 1400); assert.ok(Date.parse(stempel(T + 1500)) < T - 30 * 24 * H); ok('unless the clock was days ahead and is set right');
heardServer(date(T), T, T + 100); const vor = stempel(T + 2 * H); heardServer(date(T + 5000), T + 2 * H + 5000, T + 2 * H + 5100); const nach = stempel(T + 2 * H + 5200); assert.ok(vor > nach && Math.abs(Date.parse(nach) - (T + 5200)) < 1200); ok('two hours fast, a stamp before the first answer: it does not hold up those after it');
// ---- the hint about a clock that is wrong: only what was measured, and only once two answers agree ----
const MIN = 60e3, TAG = 24 * H, S = 1000;
for (const ms of [0, 4 * MIN, -4 * MIN, 299_000, NaN]) assert.equal(uhrSatz(ms), undefined); ok('a clock that is right within five minutes is a clock');
assert.equal(uhrSatz(6 * MIN), 'Die Uhr dieses Geräts geht etwa 6 Minuten nach'); assert.equal(uhrSatz(-3 * H), 'Die Uhr dieses Geräts geht etwa 3 Stunden vor');
assert.equal(uhrSatz(TAG), 'Die Uhr dieses Geräts geht etwa einen Tag nach'); assert.equal(uhrSatz(-40 * TAG), 'Die Uhr dieses Geräts geht etwa 40 Tage vor'); ok('minutes, hours, days; the server ahead means the device is slow');
assert.equal(uhrSatz(59.6 * MIN), 'Die Uhr dieses Geräts geht etwa eine Stunde nach'); assert.equal(uhrSatz(-23.7 * H), 'Die Uhr dieses Geräts geht etwa einen Tag vor'); assert.equal(uhrSatz(5 * MIN), 'Die Uhr dieses Geräts geht etwa 5 Minuten nach'); ok('the unit follows the rounded number: never "60 Minuten" or "24 Stunden"');
// (`at`: the device's time, `vor`: how far the server is ahead of it)
const hoert = (at, vor) => heardServer(date(at + vor), at, at + 100);
const U = Date.parse('2027-01-01T00:30:00+01:00');   // half an hour into the new year: a device five hours slow still writes 31 December
hoert(U, 0); assert.equal(uhrSatz(), undefined); ok('a right answer: nothing is said');
hoert(U + 1 * S, 5 * H); assert.equal(uhrSatz(), undefined); hoert(U + 3 * S, 5 * H); assert.equal(uhrSatz(), undefined); ok('one answer alone, or two in the same breath, say nothing yet');
hoert(U + 40 * S, 5 * H); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa 5 Stunden nach'); ok('a second answer that agrees: the clock of this device is five hours slow');
assert.ok(Math.abs(Date.parse(stempel(U + 41 * S)) - (U + 41 * S + 5 * H)) < 1500); ok('(and the stamps of the bookings go on as before)');
heardServer(date(U + 50 * S + 9 * H), U + 50 * S, U + 50 * S + 30 * S); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa 5 Stunden nach'); ok('an answer that took half a minute changes nothing');
hoert(U + 60 * S, 0); assert.equal(uhrSatz(), undefined); ok('the clock is set right: the hint is gone with the next answer');
// a copy out of a cache keeps the date it was written with: the device seems further ahead with every answer, and no two agree
{ const alt = date(U - 2 * H); let sagt = 0; for (const s of [0, 4, 8, 12, 30, 41, 60, 70, 300, 310, 3600]) { heardServer(alt, U + 2 * MIN + s * S, U + 2 * MIN + s * S + 100); if (uhrSatz()) sagt += 1; } assert.equal(sagt, 0); ok('an old date that comes again and again is no wrong clock'); }
// a server whose own date is wrong now and then (two machines, one of them off): never two alike in a row, so no alarm that comes and goes
{ let sagt = 0; for (let i = 0; i < 12; i += 1) { hoert(U + 2 * H + i * 20 * S, i % 2 ? 5 * H : 0); if (uhrSatz()) sagt += 1; } assert.equal(sagt, 0);
  for (let i = 0; i < 12; i += 1) { hoert(U + 3 * H + i * 20 * S, i % 2 ? 5 * H : -7 * H); if (uhrSatz()) sagt += 1; } assert.equal(sagt, 0); ok('a server date that jumps to and fro raises no hint'); }
{ hoert(U + 4 * H, -26 * H); hoert(U + 4 * H + 15 * S, -26 * H); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa einen Tag vor'); hoert(U + 4 * H + 30 * S, 6 * MIN); assert.equal(uhrSatz(), undefined); hoert(U + 4 * H + 45 * S, 6 * MIN); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa 6 Minuten nach'); ok('a clock set from one wrong time to another is measured anew'); }
// a hint that stands: on a slow line the date of an answer lies anywhere between asking and hearing, so the same clock measures a few seconds apart
{ const B = U + 6 * H, lahm = (at, vor, dauer, lage) => heardServer(date(at + dauer * lage + vor), at, at + dauer), satz = 'Die Uhr dieses Geräts geht etwa 6 Minuten nach';
  hoert(B, 6 * MIN); hoert(B + 30 * S, 6 * MIN); assert.equal(uhrSatz(), satz);
  lahm(B + 60 * S, 6 * MIN, 15 * S, 1); assert.equal(uhrSatz(), satz); lahm(B + 90 * S, 6 * MIN, 15 * S, 0); assert.equal(uhrSatz(), satz); ok('a hint that stands stays when one answer measures seven seconds apart');
  let weg = 0; for (let i = 0; i < 200; i += 1) { lahm(B + 120 * S + i * 30 * S, 6 * MIN, (1 + (i * 7) % 19) * S, ((i * 37) % 101) / 100); if (uhrSatz() !== satz) weg += 1; } assert.equal(weg, 0); ok('... and through two hundred slow answers of every length it never leaves');
  hoert(B + 2 * H, 6 * MIN + 50 * S); assert.equal(uhrSatz(), satz); hoert(B + 2 * H + 20 * S, 6 * MIN + 50 * S); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa 7 Minuten nach'); ok('a clock that has drifted is said anew once two answers agree, without a gap');
  hoert(B + 3 * H, 2 * H + 7 * MIN); assert.equal(uhrSatz(), undefined); ok('an answer two hours apart takes the hint away');
  hoert(B + 3 * H + 20 * S, 2 * H + 7 * MIN); assert.equal(uhrSatz(), 'Die Uhr dieses Geräts geht etwa 2 Stunden nach'); hoert(B + 3 * H + 40 * S, 4 * MIN); assert.equal(uhrSatz(), undefined); ok('... and a right answer takes it away at once, as before');
  // the old copy and the jumping server stay shut while a hint stands: what contradicts it by more than a minute ends it, and nothing but two alike bring one back
  hoert(B + 4 * H, 6 * MIN); hoert(B + 4 * H + 20 * S, 6 * MIN); assert.equal(uhrSatz(), satz); let sagt = 0;
  for (let i = 0; i < 12; i += 1) { hoert(B + 4 * H + 40 * S + i * 20 * S, i % 2 ? 5 * H : -7 * H); if (uhrSatz()) sagt += 1; } assert.equal(sagt, 0); ok('a server date that starts to jump ends the hint and raises none'); }
hoert(U + 9 * H, 0);
console.log(`${n} passed`);
