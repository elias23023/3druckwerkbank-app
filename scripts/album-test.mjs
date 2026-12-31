/** The reports as an album (src/lib/album.ts): order, neighbours, pictures, the four numbers. No browser. */
import assert from 'node:assert/strict';
import { bilder, blaettern, fertigAm, seiten, vierZahlen } from '../src/lib/album.ts';
import { alsReihe } from '../src/lib/werkschau.ts';
const am = (j, m, t) => new Date(j, m, t, 12).toISOString();
const reihe = alsReihe([{ id: 'c', name: 'C', archivedAt: am(2026, 11, 3) }, { id: 'a', name: 'A', archivedAt: am(2025, 4, 1) }, { id: 'ohne', name: 'O', archivedAt: am(2026, 1, 1) }, { id: 'b', name: 'B', archivedAt: am(2026, 2, 14) }]);
const album = seiten(reihe, new Map([['a', { id: 'ra' }], ['b', { id: 'rb' }], ['c', { id: 'rc' }]]));
assert.deepEqual(album.map((s) => s.reportId), ['ra', 'rb', 'rc'], 'the order of the shelf; a piece without a report has no page');
assert.deepEqual(blaettern(album, 'rb'), { nr: 2, von: 3, frueher: album[0], spaeter: album[2] });
assert.equal(blaettern(album, 'ra').frueher, undefined); assert.equal(blaettern(album, 'rc').spaeter, undefined);
assert.deepEqual(blaettern(album, 'weg'), { nr: 0, von: 3 }, 'a project that runs again has no neighbours');
assert.deepEqual(seiten([], new Map()), []);
// pictures: the newest photo first, the photo on the island last and never twice; sketches and files without a picture are none
const f = (id, t, mehr = {}) => ({ id, kind: 'foto', name: id, createdAt: am(2026, 3, t), dataUrl: `/api/files/${id}`, ...mehr });
assert.deepEqual(bilder({ files: [f('1', 1), f('2', 9), f('3', 5, { kind: 'skizze' }), f('4', 6, { dataUrl: undefined })], island: { kind: 'eigenes', photoDataUrl: 'data:x' } }).map((b) => b.id), ['2', '1', 'insel']);
assert.equal(bilder({ files: [f('1', 1, { dataUrl: 'data:x' })], island: { kind: 'eigenes', photoDataUrl: 'data:x' } }).length, 1);
assert.equal(bilder({ files: Array.from({ length: 20 }, (_, i) => f(String(i), 1 + i)), island: { kind: 'bibliothek' } }).length, 6);
assert.deepEqual(bilder({ files: [], island: { kind: 'bibliothek', photoDataUrl: 'alt' } }), []);
const num = (n, d = 0) => n.toFixed(d).replace('.', ',');
const r = { printsTotal: 3, printsFailed: 1, gramsUsed: 142, hours: 7.5, costEur: 5.2 };
assert.deepEqual(vierZahlen(r, num).map((z) => [z.wert, z.wort, z.klein].filter(Boolean).join(' ')), ['3 Drucke einer misslang', '142 g Material', '7,5 Druckstunden', '5,20 € geschätzt']);
assert.deepEqual(vierZahlen({ printsTotal: 1, printsFailed: 0, gramsUsed: 0, hours: 0, costEur: 0 }, num), [{ wert: '1', wort: 'Druck' }], 'an empty number is left out');
assert.equal(vierZahlen({ ...r, gramsUsed: 2345, hours: 41.6 }, num)[1].wert, '2,35');
const jetzt = new Date(2026, 11, 31);
assert.equal(fertigAm(am(2026, 11, 1), jetzt), 'fertig am 1. Dezember'); assert.equal(fertigAm(am(2025, 11, 1), jetzt), 'fertig am 1. Dezember 2025'); assert.equal(fertigAm('quatsch', jetzt), 'fertig');
console.log('album ok');
