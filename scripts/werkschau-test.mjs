/** The shelf of the Archiv (src/lib/werkschau.ts): order, places, the line of the year. No browser. */
import assert from 'node:assert/strict';
import { alsReihe, foto, jahre, jahresfenster, jahreslinie, klemme, lehren, naechstes, plaetze, zuletzt } from '../src/lib/werkschau.ts';
const am = (j, m, t) => new Date(j, m, t, 12).toISOString();
const reihe = alsReihe([{ id: 'c', name: 'C', archivedAt: am(2026, 11, 31) }, { id: 'a', name: 'A', archivedAt: am(2025, 0, 1) }, { id: 'b', name: 'B', archivedAt: am(2026, 1, 14) }, { id: 'x', name: 'X', archivedAt: 'quatsch' }]);
assert.deepEqual(reihe.map((p) => p.id), ['x', 'a', 'b', 'c'], 'oldest first, one without a date at the very left');
assert.deepEqual(jahre(reihe), [{ jahr: 2025, erst: 1, letzt: 1, n: 1 }, { jahr: 2026, erst: 2, letzt: 3, n: 2 }]);
const l = jahreslinie(reihe, 2026);
assert.equal(l.monate.length, 12); assert.equal(l.monate[1].n, 1); assert.equal(l.monate[1].erst, 2); assert.equal(l.monate[5].erst, undefined);
assert(l.punkte.every((p) => p.x > 0 && p.x < 100)); assert(l.punkte[1].x > 99 && l.punkte[0].x > 100 / 12 && l.punkte[0].x < 200 / 12, 'a dot stands inside its month');
for (let n = 0; n < 70; n++) for (const b of [300, 900, 1300, 1800, 2600]) {
  const p = plaetze(b, n); assert(p >= 1 && p <= 5);
  for (const ab of [undefined, -4, 0, 3, n, n + 9]) { const k = klemme(ab, n, p); assert(k >= 0 && k <= Math.max(0, n - p), 'never past an end'); if (n >= p) assert.equal(Math.min(n, k + p) - k, p, 'a full shelf stays full'); }
  assert.equal(klemme(undefined, n, p), Math.max(0, n - p), 'opens at the newest');
}
assert.equal(plaetze(1800, 2), 2); assert.equal(plaetze(1800, 60), 4);
assert.deepEqual(lehren({ experiences: ['A', ' ', 'B '] }, { lessons: ['B', 'C'] }), ['B', 'C', 'A']);
assert.deepEqual(lehren({ experiences: [] }), []);
assert.equal(foto({ files: [{ kind: 'foto', createdAt: am(2026, 1, 1), dataUrl: 'alt' }, { kind: 'foto', createdAt: am(2026, 2, 1), dataUrl: 'neu' }, { kind: 'skizze', createdAt: am(2026, 3, 1), dataUrl: 'skizze' }, { kind: 'foto', createdAt: am(2026, 4, 1) }], island: { kind: 'bibliothek' } }), 'neu');
assert.equal(foto({ files: [], island: { kind: 'eigenes', photoDataUrl: 'insel' } }), 'insel');
assert.equal(foto({ files: [], island: { kind: 'bibliothek', photoDataUrl: 'insel' } }), undefined);
assert.equal(naechstes([{ progress: 90, stage: 'Idee' }, { progress: 20, stage: 'Druck' }, { progress: 60, stage: 'Druck' }]).progress, 60); assert.equal(naechstes([]), undefined);
// the years as buttons: the newest four; further back they walk along, the year in sight is always among them
{ const js = [2020, 2021, 2022, 2023, 2024, 2025, 2026].map((jahr) => ({ jahr })), f = (j, l = js) => jahresfenster(l, j).map((x) => x.jahr);
  assert.deepEqual(f(2026), [2023, 2024, 2025, 2026]); assert.deepEqual(f(2023), [2022, 2023, 2024, 2025]); assert.deepEqual(f(2020), [2020, 2021, 2022, 2023]); assert.deepEqual(f(NaN), [2023, 2024, 2025, 2026]);
  for (const { jahr } of js) assert(f(jahr).includes(jahr)); assert.deepEqual(f(2025, js.slice(5)), [2025, 2026]); assert.deepEqual(f(2025, []), []); }
// the line at the newest end: the last twelve months, so the pieces that stand above it in January have their dots
{ const st = [[2025, 11, 20], [2026, 10, 10], [2026, 11, 10], [2026, 11, 28], [2027, 0, 5]].map(([j, m, t], i) => ({ id: 'w' + i, name: 'W', archivedAt: am(j, m, t) })), z = zuletzt(st, new Date(2027, 0, 8));
  assert.deepEqual(z.punkte.map((p) => p.i), [1, 2, 3, 4], 'the four pieces in sight; the one of December 2025 is over a year old');
  assert.deepEqual([z.monate[0].kurz, z.monate[10].kurz, z.monate[11].kurz.slice(-2)], ['Feb 26', 'Dez', '27']); assert.equal(z.monate[10].n, 2); assert.equal(z.monate[10].erst, 2);
  assert(Math.abs(z.wechsel - 1100 / 12) < 1e-9 && z.punkte[2].x < z.wechsel && z.punkte[3].x > z.wechsel, 'the turn of the year lies between them');
  assert.equal(zuletzt(st, new Date(2026, 11, 31)), undefined, 'in December the calendar year says the same');
  assert.equal(zuletzt(st.slice(4), new Date(2027, 5, 1)), undefined, 'nothing of the year before: the calendar year'); assert.equal(zuletzt([], new Date(2027, 0, 1)), undefined);
  for (let m = 0; m < 11; m++) { const l = zuletzt([{ id: 'v', name: 'V', archivedAt: am(2026, m + 1, 1) }], new Date(2027, m, 28)); assert(l && l.monate.length === 12 && l.punkte[0].x < l.wechsel && l.punkte[0].x < 100 / 12, 'the oldest month is the first one'); } }
console.log('werkschau ok');
