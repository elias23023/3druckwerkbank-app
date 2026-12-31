/** "Mein Jahr" (src/lib/jahresbild.ts): every number of pieces stands inside the picture and none on another. No browser. */
import assert from 'node:assert/strict';
import { BILD, HOECHSTENS, jahreszahlen, lehreDesJahres, plaetzeImBild, werkeDesJahres, zeigbar } from '../src/lib/jahresbild.ts';
assert.deepEqual(plaetzeImBild(0), []);
for (let n = 1; n <= 14; n++) {
  const p = plaetzeImBild(n); assert.equal(p.length, Math.min(n, HOECHSTENS));
  for (const a of p) { assert(a.x - a.w / 2 >= 60 && a.x + a.w / 2 <= BILD.w - 60 && a.y - a.h / 2 > 560 && a.name < 2130, `${n}: inside`); assert(a.h > 200 && a.name > a.y + a.h / 2);
    for (const b of p) if (a !== b) assert(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 + 100, `${n}: apart, with room for the name`); }
}
const am = (m, t = 5) => new Date(2026, m, t, 12).toISOString();
const p = (id, m, mehr = {}) => ({ id, name: id, createdAt: am(0), archivedAt: am(m), experiences: [], ...mehr });
assert.deepEqual(werkeDesJahres([p('b', 5), p('a', 2), p('weg', 3, { deletedAt: am(4) }), p('alt', 3, { archivedAt: '2025-05-05T10:00:00Z' })], 2026).werke.map((x) => x.id), ['a', 'b']);
// a finished piece kept as a template ("Als Vorlage speichern" when closing) is on the picture: pieces and number are the same
import { yearbook } from '../src/lib/jahrbuch.ts';
{ const projects = [p('a', 2, { isTemplate: true, history: [] }), p('b', 5, { history: [] })], [buch] = yearbook({ projects, prints: [], reports: [] }, new Date(2026, 11, 31)), b = werkeDesJahres(projects, 2026); assert.equal(b.werke.length + b.weitere, buch.archived); }
{ const projects = [p('a', 2, { isTemplate: true, archivedAt: undefined, history: [] })], [buch] = yearbook({ projects, prints: [], reports: [] }, new Date(2026, 11, 31)); assert.equal(werkeDesJahres(projects, 2026).werke.length, buch.started, 'the same while nothing is finished'); }
// a year with nothing but a milestone has no picture: the field in the Archiv stays with the year before
{ const buecher = yearbook({ projects: [p('a', 5, { history: [{ type: 'meilenstein', at: new Date(2027, 0, 1, 9).toISOString(), title: 'x' }] })], prints: [], reports: [] }, new Date(2027, 0, 2)); assert.equal(buecher[0].year, 2027); assert.equal(buecher.find(zeigbar).year, 2026); }
const viele = Array.from({ length: 12 }, (_, i) => p('p' + i, i, { favorite: i === 0 })); const w = werkeDesJahres(viele, 2026);
assert.equal(w.werke.length, 9); assert.equal(w.weitere, 3); assert.equal(w.werke[0].id, 'p0', 'the favourite stays although it is the oldest');
const idee = werkeDesJahres([p('i', 1, { archivedAt: undefined })], 2026); assert(idee.begonnen); assert.equal(idee.werke.length, 1);
const num = (n, d = 0) => n.toFixed(d);
assert.deepEqual(jahreszahlen({ started: 3, archived: 0, prints: 1, grams: 0, hours: .2 }, num).map((z) => `${z.wert} ${z.wort}`), ['3 Projekte begonnen', '1 Druck']);
assert.deepEqual(jahreszahlen({ started: 3, archived: 2, prints: 9, grams: 2345, hours: 41.6 }, num).map((z) => `${z.wert} ${z.wort}`), ['2 Projekte fertig', '9 Drucke', '42 Druckstunden', '2.3 kg Filament']);
assert.equal(lehreDesJahres([p('a', 1, { favorite: true, experiences: ['x'.repeat(80), 'Kurz und gut.'] }), p('b', 2, { experiences: ['Neuer'] })], new Map()), 'Kurz und gut.');
assert.equal(lehreDesJahres([p('a', 1)], new Map([['a', { lessons: ['Aus dem Bericht'] }]])), 'Aus dem Bericht');
assert.equal(lehreDesJahres([], new Map()), undefined);
console.log('jahresbild ok');
