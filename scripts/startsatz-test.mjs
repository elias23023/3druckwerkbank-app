/** The sentence of the start page (src/lib/startsatz.ts): what it says in which state. No browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { merkerGilt, merktBild, rueckblick, startsatz, umWann } from '../src/lib/startsatz.ts';
const now = new Date(2026, 10, 13, 12, 40), h = (n) => now.getTime() + n * 3_600_000;
const leer = { prints: [], laeufe: [], projects: [], heute: [], ueberfaellig: 0, geschafft: false };
const sagt = (mehr, n = now, ohne) => startsatz({ ...leer, ...mehr }, n, ohne);
const lauf = (name, ende, zustand = 'druckt') => ({ name, ende, zustand, anteil: .5, restMin: 60 });
const druck = (id, name) => ({ id, name, status: 'läuft', resultDue: true, printerId: 'd' });
assert.equal(sagt({}).text, 'Die Werkbank ist frei. Womit fängst du an?');
assert.equal(sagt({ laeufe: [lauf('Clip', h(1.5))] }).text, '„Clip“ ist um 14:10 fertig.');
assert.equal(sagt({ laeufe: [lauf('Clip', h(14)), lauf('Topf', h(40))] }).text, 'Zwei Drucke laufen, morgen um 02:40 ist der erste fertig.');
assert.equal(sagt({ laeufe: [lauf('Clip', undefined, 'pause')] }).text, '„Clip“ macht gerade Pause.');
assert.equal(sagt({ laeufe: [lauf('Clip', undefined)] }).text, '„Clip“ wird gerade gedruckt.');
const due = sagt({ prints: [druck('a', 'Halter')], laeufe: [lauf('Clip', h(1))], geschafft: true });
assert.equal(due.text, '„Halter“ müsste fertig sein. Wie ist der Druck geworden?', 'a result that waits comes first'); assert.deepEqual(due.ziel, { art: 'druck', printId: 'a' });
assert(sagt({ prints: [druck('a', 'x'), druck('b', 'y')] }).text.startsWith('Zwei Drucke müssten fertig sein.'));
assert.equal(sagt({ prints: [druck('a', 'Halter')], laeufe: [lauf('Clip', h(1))], heute: [{ title: 'Rolle trocknen' }] }, now, true).text, 'Heute steht nur eins an: „Rolle trocknen“.', 'the phone says the print below');
assert.equal(sagt({ heute: [{ title: 'A' }, { title: 'B' }, { title: 'C' }], ueberfaellig: 1 }).text, 'Drei Aufgaben für heute, zuerst „A“.');
assert.equal(sagt({ heute: [{ title: 'A' }, { title: 'B' }], ueberfaellig: 2 }).text, 'Zwei Aufgaben warten auf dich, zuerst „A“.');
assert.equal(sagt({ geschafft: true }, new Date(2026, 10, 13, 19)).text, 'Alles für heute erledigt. Schönen Feierabend.');
assert.equal(sagt({ jahrestag: { projectId: 'p', name: 'Topf', anlass: 'Heute vor einem Jahr' }, heute: [{ title: 'A' }] }).text, 'Heute vor einem Jahr wurde „Topf“ fertig.');
assert.equal(sagt({ bereit: { name: 'Clip', projectId: 'p' } }).text, '„Clip“ kann in den Druck. Rolle und Drucker sind bereit.');
const p = (name, progress, mehr = {}) => ({ id: name, name, progress, stage: 'Druck', ...mehr });
assert.equal(sagt({ projects: [p('A', 30), p('B', 80), p('C', 99, { archivedAt: 'x' }), p('V', 90, { isTemplate: true })] }).text, '„B“ ist bei 80 %. Zeit zum Weiterbauen.');
// the turn of the year
const jahr = { year: 2026, started: 9, archived: 12, prints: 340 };
assert.equal(sagt({ jahr, laeufe: [lauf('Clip', h(1))] }, new Date(2026, 11, 31, 9)).ziel.art, 'jahrbuch', 'on New Year’s Eve before what runs');
assert.equal(sagt({ jahr, laeufe: [lauf('Clip', h(1))] }, new Date(2026, 11, 29, 9)).ziel.art, 'welt'); assert.equal(sagt({ jahr }, new Date(2027, 0, 3)).ziel.art, 'jahrbuch');
assert.notEqual(sagt({ jahr: { ...jahr, started: 0, archived: 0, prints: 0 } }, new Date(2026, 11, 31)).ziel.art, 'jahrbuch', 'an empty year has no picture');
// (31.12.2026: a year of prints without a project was announced as a picture that does not exist)
{ const nur = (prints) => sagt({ jahr: { ...jahr, started: 0, archived: 0, prints } }, new Date(2026, 11, 31)); assert.equal(nur(12).text, 'Dein Jahr 2026: 12 Drucke. Blättere darin.'); assert.equal(nur(1).text, 'Dein Jahr 2026: ein Druck. Blättere darin.'); assert.equal(nur(12).ziel.art, 'jahrbuch'); }
assert.match(sagt({ jahr: { ...jahr, archived: 0 } }, new Date(2026, 11, 31)).text, /gibt es jetzt als Bild/, 'a project that was begun is on the picture');
assert.notEqual(sagt({ jahr }).ziel.art, 'jahrbuch'); assert.deepEqual(rueckblick(new Date(2027, 0, 6)), { year: 2026, wende: false }); assert.equal(rueckblick(new Date(2027, 0, 7)), undefined);
assert.deepEqual(sagt({ jahr }, new Date(2027, 0, 3)).ziel, { art: 'jahrbuch', jahr: 2026 }, 'the picture of the year the sentence speaks of, although the book has a newer one');
// the time was an estimate: a print its printer still works on is not asked for
const nochDran = sagt({ prints: [druck('a', 'Halter')], laeufe: [{ ...lauf('Halter', h(1)), printId: 'a' }] }); assert.equal(nochDran.text, '„Halter“ ist um 13:40 fertig.');
assert.equal(sagt({ prints: [druck('a', 'Halter'), druck('b', 'Clip')], laeufe: [{ ...lauf('Halter', h(1)), printId: 'a' }] }).ziel.printId, 'b');
// "ready" only when nothing speaks against the start
assert.equal(sagt({ bereit: { name: 'Clip', projectId: 'p', grund: 'Keine Rolle zugeordnet' } }).text, '„Clip“ wartet auf den Start. Noch ist ihm keine Rolle zugeordnet.');
assert.equal(sagt({ bereit: { name: 'Clip', projectId: 'p', grund: 'Wartung überfällig' } }).text, '„Clip“ wartet auf den Start. Vorher ist die Wartung dran.');
assert.equal(sagt({ bereit: { name: 'Clip', projectId: 'p', grund: 'anderes' } }).text, '„Clip“ wartet auf den Start.');
// a project that is done but not closed hides nothing one could build on
assert.equal(sagt({ projects: [p('F', 100), p('B', 80)] }).text, '„B“ ist bei 80 %. Zeit zum Weiterbauen.');
assert.deepEqual(sagt({ projects: [p('F', 100), p('B', 10)] }), { text: '„F“ ist fertig. Kommt es ins Archiv?', ziel: { art: 'projekt', projectId: 'F' } });
assert.equal(umWann(undefined, 0), '');
// one line, whatever the names are; no dash as punctuation, no exclamation mark
const lang = 'Ein wirklich sehr langer Name für einen Druck mit vielen Teilen und Farben';
for (const s of [sagt({ laeufe: [lauf(lang, h(200))] }), sagt({ prints: [druck('a', lang)] }), sagt({ heute: [{ title: lang }, { title: 'b' }] }), sagt({ projects: [p(lang, 70)] }), sagt({ jahr }, new Date(2026, 11, 31))]) { assert(s.text.length <= 96, s.text); assert(!/[!–—]/.test(s.text), s.text); }
// the phone says the print right below: its sentence comes last, and nothing says that all is quiet meanwhile
const kabel = { ...druck('k', 'Kabelclips'), projectId: 'Kabelclips' }, nurKabel = [p('Kabelclips', 40)];
assert.equal(sagt({ prints: [kabel], projects: nurKabel }, now, true).text, '„Kabelclips“ müsste fertig sein. Wie ist der Druck geworden?', 'a result waits: not "Alles ruhig"');
assert.equal(sagt({ prints: [kabel], projects: [] }, now, true).ziel.printId, 'k', 'not "Die Werkbank ist frei" either');
assert.equal(sagt({ prints: [{ ...kabel, resultDue: false }], laeufe: [{ ...lauf('Kabelclips', h(1)), printId: 'k' }], projects: nurKabel }, now, true), undefined, 'it runs, the row below says it, nothing else is true');
assert.equal(sagt({ prints: [kabel], projects: [p('Kabelclips', 90), p('Topf', 60)] }, now, true).text, '„Topf“ ist bei 60 %. Zeit zum Weiterbauen.', 'the project that is printing is not the one to build on');
// eleven days of looking back do not hide what is due, and a picture that was opened is not offered again
const zwei = { jahr, heute: [{ title: 'A' }, { title: 'B' }], ueberfaellig: 1 };
for (const d of [new Date(2026, 11, 28), new Date(2027, 0, 3), new Date(2027, 0, 6)]) assert.equal(sagt(zwei, d).text, 'Zwei Aufgaben für heute, zuerst „A“.');
for (const d of [new Date(2026, 11, 31), new Date(2027, 0, 1)]) assert.equal(sagt(zwei, d).ziel.art, 'jahrbuch', 'on the two days of the turn it still speaks first');
for (const d of [new Date(2026, 11, 31), new Date(2027, 0, 3)]) assert.notEqual(sagt({ jahr, bildGesehen: 2026 }, d).ziel.art, 'jahrbuch', 'opened already');
assert.equal(sagt({ jahr, bildGesehen: 2025 }, new Date(2026, 11, 31)).ziel.art, 'jahrbuch', 'the picture of last year does not count for this one');
// the note "picture seen" is written only for the year the days of looking back speak of: the book of the new year, opened in
// January, moved it to 2027 (the sentence about 2026 came back and could not be put away), and a book opened during the year
// silenced the sentence of its own December
assert.equal(merktBild(2026, new Date(2027, 0, 3)), true); assert.equal(merktBild(2027, new Date(2027, 0, 3)), false, 'the book of the new year is not the picture of these days');
assert.equal(merktBild(2027, new Date(2027, 1, 15)), false, 'a book opened during the year notes nothing'); assert.equal(merktBild(2027, new Date(2027, 11, 28)), true);
assert.equal(merktBild(2026, new Date(2026, 11, 26)), false, 'the day before the looking back begins'); assert.equal(merktBild(2026, new Date(2027, 0, 7)), false);
assert.equal(sagt({ jahr: { ...jahr, year: 2027 }, bildGesehen: 2026 }, new Date(2027, 11, 31)).ziel.art, 'jahrbuch', 'a year later the sentence comes again');
assert.notEqual(sagt({ jahr: { ...jahr, year: 2027 }, bildGesehen: 2027 }, new Date(2027, 11, 31)).ziel.art, 'jahrbuch');
{ const buch = fs.readFileSync(new URL('../src/ui/Jahrbuch.tsx', import.meta.url), 'utf8'), merkt = buch.split('\n').find((l) => l.includes('localStorage.setItem(BILD_GESEHEN')) ?? '';
  assert.match(merkt, /!merktBild\(gesehen, new Date\(\)\)\) return;/, 'the sheet of the year book asks merktBild before it writes the note');
  assert.match(merkt, /getItem\(BILD_GESEHEN\)\) !== gesehen/, 'and writes exactly that year, also over a newer one'); assert.doesNotMatch(merkt, />= gesehen/); }
// a note that is already wrong on a device (2027, written in January 2027 by the book of the new year): it cannot be told from a
// true one in December 2027, so the start page does not count it before and takes it away
assert.equal(merkerGilt(2027, new Date(2027, 0, 1)), false, 'a note for the year that has just begun cannot be true');
assert.equal(merkerGilt(2027, new Date(2027, 11, 26, 23, 59)), false); assert.equal(merkerGilt(2027, new Date(2027, 11, 27)), true, 'from the first day of looking back it can');
assert.equal(merkerGilt(2026, new Date(2027, 0, 1)), true, 'the note of the year that just ended stays'); assert.equal(merkerGilt(2026, new Date(2026, 11, 28)), true);
assert.equal(merkerGilt(2025, new Date(2027, 5, 1)), true, 'an old note harms nothing and stays');
{ const satz = fs.readFileSync(new URL('../src/ui/Startsatz.tsx', import.meta.url), 'utf8');
  assert.match(satz, /merkerGilt\(jahr, now\) \? jahr : undefined/, 'the start page does not count a note that cannot be true');
  assert.match(satz, /!merkerGilt\(jahr, new Date\(\)\)\) try \{ localStorage\.removeItem\(BILD_GESEHEN\)/, 'and takes it away');
  assert.match(satz, /useEffect\(raeumeMerker, \[\]\)/, 'in an effect, not while drawing'); assert.match(satz, /bildGesehen: bildGesehen\(t\)/); }
console.log('startsatz ok');
