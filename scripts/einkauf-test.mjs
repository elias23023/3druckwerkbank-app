// node scripts/einkauf-test.mjs   the order of the shopping list (src/lib/einkauf.ts), and that both shells draw it that way. Without a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bedarfGrund, einkaufsbedarf, einkaufsreihen, eintragFuer, nachbar, rollenFuer, stueck } from '../src/lib/einkauf.ts';
import { fmtGrams } from '../src/lib/format.ts';

const ids = (l) => l.map((x) => x.id).join('');
const liste = [['a', 1], ['b', 0], ['c', 1], ['d', 0], ['e', 0]].map(([id, d]) => ({ id, done: !!d }));
const { offen, erledigt } = einkaufsreihen(liste);
assert.equal(ids(offen), 'bde', 'what is to buy, in the order it was written down');
assert.equal(ids(erledigt), 'ca', 'what is bought, the newest first');
assert.equal(ids(liste), 'abcde', 'the list of the store stays as it is');
assert.deepEqual(einkaufsreihen([]), { offen: [], erledigt: [] });
assert.deepEqual([nachbar(liste, 'b')?.id, nachbar(liste, 'e')?.id, nachbar(liste, 'a'), nachbar([{ id: 'x', done: false }], 'x')], ['d', 'd', undefined, undefined], 'the keyboard goes on with the next open row, from the last one back');
// 176 bought rows stood above the 4 open ones: no shell draws the raw list any more
for (const f of ['src/worlds/Material.tsx', 'src/mobile/MMaterial.tsx']) {
  const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(s, /<Einkaufsfeld/, f); assert.doesNotMatch(s, /shopping\](\.sort\([^\n]*)?\.map\(|\{shopping\.map\(/, f);
}
assert.match(fs.readFileSync(new URL('../src/ui/Einkaufszeilen.tsx', import.meta.url), 'utf8'), /auf \? erledigt\.map\(zeile\) : \[\]/, 'the bought rows are built only while the fold is open');

// what runs out: each spool once, and nothing twice in one field
const R = (id, label) => ({ id, label }), P = (id, name) => ({ id, name });
const E = (id, title, x = {}) => ({ id, title, done: false, ...x });
assert.equal(eintragFuer(R('s1', 'ABS Grau'), [E('a', 'ABS Grau 1 kg')])?.id, 'a', 'a name written by hand is the spool');
assert.equal(eintragFuer(R('s1', 'ABS Grau'), [E('a', 'ABS Graublau')]), undefined, 'another colour is not');
assert.equal(eintragFuer(R('s1', 'PETG Schwarz'), [E('a', 'PETG Schwarz #2 nachkaufen')]), undefined, 'the second spool of a name is another one');
assert.equal(eintragFuer(R('s1', 'ABS'), [E('a', 'ABS 1 kg', { spoolId: 's9' }), E('b', 'x', { spoolId: 's1' })])?.id, 'b', 'the id counts before the words');
assert.equal(eintragFuer(R('s1', 'ABS'), [E('a', 'ABS', { done: true })]), undefined, 'bought: may be asked for again');
{
  const a = R('a', 'PLA Rot'), b = R('b', 'ABS Grau'), c = R('c', 'TPU');
  const { vorschlaege, gruende } = einkaufsbedarf([{ sp: a, missing: 20, p: P('p1', 'Clip') }, { sp: a, missing: 30, p: P('p2', 'Halter') }], [{ rolle: a, frei: 5 }, { rolle: b, frei: 90 }, { rolle: c, frei: 40 }], [E('e', 'ABS Grau 1 kg')], 0);
  assert.deepEqual(vorschlaege.map((x) => [x.rolle.id, x.art, x.gramm, x.projekte.length]), [['a', 'fehlt', 50, 2], ['c', 'wenig', 40, 0]]);
  const kuerzlich = (d) => einkaufsbedarf([], [{ rolle: b, frei: 90 }], [E('x', 'ABS Grau 1 kg', { done: true, doneAt: new Date(0).toISOString() })], d * 86400_000).vorschlaege.length;
  assert.deepEqual([kuerzlich(1), kuerzlich(30)], [0, 1], 'just bought: not suggested again; weeks later it may be');
  assert.equal(gruende.get('e')?.gramm, 90, 'the reason stands at the entry');
}
{ // bought but not on the shelf yet: not "everything is done", and suggested again when the projects lack more than was bought
  const g = { ...R('g', 'PETG Grün'), material: 'PETG', colorHex: '#0A0', initialGrams: 1000 }, neu = { ...g, id: 'n', colorHex: '#0a0' };
  const lage = (gramm, liste, regal) => { const r = einkaufsbedarf([{ sp: g, missing: gramm, p: P('p', 'Halter') }], [], liste, 86400_000, regal); return [r.vorschlaege.length, r.unterwegs.length]; };
  const ab = (qty, id = 'x') => E(id, 'PETG Grün nachkaufen', { spoolId: 'g', done: true, doneAt: new Date(0).toISOString(), qty });
  assert.deepEqual(lage(600, [ab('1')]), [0, 1]); assert.deepEqual(lage(1500, [ab('1')]), [1, 0], 'one spool does not cover it any more');
  assert.deepEqual(lage(1500, [ab('2')]), [0, 1]); assert.deepEqual(lage(1500, [ab('1'), ab('1', 'y')]), [0, 1], 'bought twice');
  assert.deepEqual(lage(600, [ab('1')], [{ rolle: neu, frei: 1000 }]), [0, 0], 'the new spool stands on the shelf'); assert.deepEqual(lage(600, [ab('1')], [{ rolle: { ...neu, colorHex: '#00f' }, frei: 1000 }, { rolle: g, frei: 700 }]), [0, 1]);
  assert.deepEqual(['1', '2 Rollen', '3x', '1 kg', '', undefined].map(stueck), [1, 2, 3, 1, 1, 1]); assert.deepEqual([rollenFuer(600, g), rollenFuer(1001, g), rollenFuer(300, { initialGrams: 250 })], [1, 2, 2]);
}
{ // one gram "fehlt", one more project is "1 weiteres"; the yearbook names one thing in the singular as well
  const g = (gramm, projekte, art = 'fehlt') => bedarfGrund({ art, gramm, projekte }, fmtGrams);
  assert.equal(g(1, ['A']), '1 g fehlt für A'); assert.equal(g(1.3, ['A']), '1 g fehlt für A', 'the number that stands there decides');
  assert.equal(g(50, ['A', 'B']), '50 g fehlen für A und 1 weiteres'); assert.equal(g(1500, ['A', 'B', 'C']), '1,50 kg fehlen für A und 2 weitere'); assert.equal(g(40, [], 'wenig'), 'fast leer, noch 40 g');
  const zeilen = fs.readFileSync(new URL('../src/ui/Einkaufszeilen.tsx', import.meta.url), 'utf8'), buch = fs.readFileSync(new URL('../src/ui/Jahrbuch.tsx', import.meta.url), 'utf8');
  assert.match(zeilen, /bedarfGrund\(b, fmtGrams\)/); assert.doesNotMatch(zeilen, /fehlen für|weitere`/, 'the row writes no sentence of its own');
  for (const [one, many] of [['Projekt begonnen', 'Projekte begonnen'], ['Projekt fertig', 'Projekte fertig'], ['Meilenstein mit Datum', 'Meilensteine mit Datum']]) { assert.ok(buch.includes(`'${one}', '${many}'`), one); assert.ok(!buch.includes(`label="${many}"`), `${many}: not a fixed word under any count`); }
}
console.log('einkauf-test: OK');
