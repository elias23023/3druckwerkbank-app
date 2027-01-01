/** "Mein Jahr" (src/lib/jahresbild.ts): every number of pieces stands inside the picture and none on another. No browser. */
import assert from 'node:assert/strict';
import { BILD, HOECHSTENS, buchJahr, gegenVorjahr, hatBild, jahreszahlen, lehreDesJahres, neuesJahr, plaetzeImBild, werkeDesJahres, zeigbar } from '../src/lib/jahresbild.ts';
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
// which year the Archiv speaks of (buchJahr): the first booking of the new year never pushes the finished year away
{ const buch = (year, archived, prints, started = 0) => ({ year, archived, prints, started, grams: 0, hours: 0 }), alt = buch(2026, 15, 388), jahrAm = (books, m, t) => { const b = buchJahr(books, new Date(2027, m, t, 9)); return [b.haupt?.year, b.neu?.year, b.alt?.year]; };
  assert.deepEqual(jahrAm([alt], 0, 1), [2026, undefined, undefined], '1.1., nothing booked');
  assert.deepEqual(jahrAm([buch(2027, 0, 1), alt], 0, 1), [2026, 2027, undefined], '1.1., the print of the night is booked');
  assert.deepEqual(jahrAm([buch(2027, 2, 30), alt], 0, 31), [2026, 2027, undefined], '31.1.: January belongs to the old year');
  assert.deepEqual(jahrAm([buch(2027, 1, 1), alt], 1, 1), [2027, undefined, 2026], '1.2. with a finished piece: the line turns round');
  assert.deepEqual(jahrAm([buch(2027, 0, 5), alt], 1, 1), [2027, undefined, 2026]); assert.deepEqual(jahrAm([buch(2027, 0, 4, 3), alt], 1, 1), [2026, 2027, undefined], '1.2. with four prints: not yet');
  assert.deepEqual(jahrAm([buch(2027, 0, 1), buch(2026, 0, 0)], 0, 1), [2027, undefined, undefined], 'an old year with nothing to show gives way at once');
  assert.deepEqual(jahrAm([buch(2027, 0, 0)], 0, 1), [2027, undefined, undefined]); assert.deepEqual(jahrAm([], 0, 1), [undefined, undefined, undefined]);
  assert.deepEqual(jahrAm([buch(2027, 0, 0), alt], 5, 1), [2026, undefined, undefined], 'a milestone alone is no year');
  assert(!hatBild(buch(2027, 0, 7)) && hatBild(buch(2027, 0, 0, 1)), 'no picture without a piece');
  const n = (x, d = 0) => x.toFixed(d);
  assert.equal(neuesJahr(buch(2027, 0, 1, 2), n), '2027 hat begonnen: 1 Druck'); assert.equal(neuesJahr(buch(2027, 1, 4), n), '2027: 1 Projekt fertig'); assert.equal(neuesJahr(buch(2027, 0, 0, 2), n), '2027: 2 Projekte begonnen'); }
// this year against the last one: up to the same day while it runs, the whole year once it is over
{ const druck = (id, j, m, t) => ({ id, name: id, status: 'fertig', result: 'erfolg', finishedAt: new Date(j, m, t, 12).toISOString() }), jetzt = new Date(2027, 1, 10, 9), n = (x) => String(x);
  const prints = [druck('a', 2026, 0, 5), druck('b', 2026, 1, 10), druck('c', 2026, 1, 11), druck('d', 2026, 7, 1), druck('e', 2027, 0, 3)], [neu, alt] = yearbook({ projects: [], reports: [], prints }, jetzt);
  assert.equal(gegenVorjahr(neu, alt, jetzt, n), 'Bis heute 1 Druck, letztes Jahr um diese Zeit 2.', 'the same day counts whole');
  assert.equal(gegenVorjahr(neu, alt, new Date(2027, 0, 3, 13), n), 'Bis heute 1 Druck, letztes Jahr um diese Zeit noch keiner.');
  assert.equal(gegenVorjahr(alt, { year: 2025, prints: 9, ends: [] }, jetzt, n), '2026: 4 Drucke, 2025: 9.');
  assert.equal(gegenVorjahr(neu, undefined, jetzt, n), undefined); assert.equal(gegenVorjahr(neu, { year: 2025, prints: 9, ends: [] }, jetzt, n), undefined, 'only the year right before'); }
// 29 February has no day a year before: "um diese Zeit" ends with 28 February, 1 March is not counted
{ const druck = (id, j, m, t, h = 12) => ({ id, name: id, status: 'fertig', result: 'erfolg', finishedAt: new Date(j, m, t, h).toISOString() }), n = (x) => String(x), schalttag = new Date(2028, 1, 29, 9);
  const prints = [druck('a', 2027, 1, 28, 23), druck('b', 2027, 2, 1, 0), druck('c', 2027, 2, 1), druck('d', 2028, 1, 29, 8)], [neu, alt] = yearbook({ projects: [], reports: [], prints }, schalttag);
  assert.equal(gegenVorjahr(neu, alt, schalttag, n), 'Bis heute 1 Druck, letztes Jahr um diese Zeit 1.', '29 February 2028 looks back to 28 February 2027');
  assert.equal(gegenVorjahr(neu, alt, new Date(2028, 2, 1, 9), n), 'Bis heute 1 Druck, letztes Jahr um diese Zeit 3.', 'and the day after to 1 March');
  // the turn of the year, half an hour after midnight: the print of 00:30 belongs to the new year, the one of 23:30 to the old
  // (local times: in Vienna, where `npm test` reckons, 00:30 on 1 January is still 31 December in world time)
  const um = (j, m, t, h, min) => new Date(j, m, t, h, min), wende = [druck('x', 2026, 0, 1, 0), { ...druck('y', 2026, 11, 31), finishedAt: um(2026, 11, 31, 23, 30).toISOString() }, { ...druck('z', 2027, 0, 1), finishedAt: um(2027, 0, 1, 0, 30).toISOString() }], frueh = um(2027, 0, 1, 0, 40), [j27, j26] = yearbook({ projects: [], reports: [], prints: wende }, frueh);
  assert.deepEqual([j27.year, j27.prints, j26.year, j26.prints], [2027, 1, 2026, 2], 'a print that ended at 00:30 local time on 1 January counts in the new year');
  assert.equal(gegenVorjahr(j27, j26, frueh, n), 'Bis heute 1 Druck, letztes Jahr um diese Zeit 1.', '1 January against 1 January'); }
console.log('jahresbild ok');
