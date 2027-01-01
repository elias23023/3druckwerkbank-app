import assert from 'node:assert/strict';
import {
  blattseiten, ersteSeite, inselReihenfolge, lichtfarben, plaetze, profilAblegen, profilBehalten,
  profilcode, profilHolen, profilLesen, ziele,
} from '../src/lib/designprofile.ts';
import { LABELS, ORDER } from '../src/scene/worldLayouts.ts';

const daten = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true, value: {
    getItem: key => daten.get(key) ?? null,
    setItem: (key, value) => daten.set(key, value),
    removeItem: key => daten.delete(key),
  },
});
assert.deepEqual(ziele, ORDER);
assert.equal(ziele.length, 6);
let kombinationen = 0;
for (const insel of ziele) {
  const neueFolge = inselReihenfolge(ORDER, insel);
  assert.equal(neueFolge[0], insel);
  assert.deepEqual(neueFolge.slice(1), ORDER.filter(w => w !== insel));
  assert.equal(new Set(neueFolge).size, ORDER.length);
  assert(LABELS[insel][0]);
  for (const licht of lichtfarben) for (const blatt of blattseiten) {
    for (const glas of ['system', 'fluss', 'kontrast']) for (const bilder of ['auto', 'sparsam', 'fein']) {
      const profil = { glas, bilder, licht, blatt, insel };
      assert.deepEqual(profilLesen(profilcode(profil)), profil);
      kombinationen++;
    }
  }
}
assert.equal(kombinationen, 486);
const vorlage = { glas: 'fluss', bilder: 'sparsam', licht: 'rose', blatt: 'tagwerk', insel: 'wetter' };
const schluessel = '3druckwerkbank:designprofil:1';
assert.equal(profilHolen('1'), null);
for (const platz of plaetze) {
  const profil = { ...vorlage, insel: ziele[Number(platz)] };
  assert(profilAblegen(platz, { ...profil, userName: 'Testperson', location: { name: 'Testort' } }));
  assert.deepEqual(profilHolen(platz), profil);
}
assert.equal(daten.size, 3);
assert.equal(daten.get(schluessel), 'fluss/sparsam/rose/tagwerk/projekte');
assert(profilBehalten(schluessel));
assert(!profilBehalten(schluessel + ':name'));
assert(!profilAblegen('4', vorlage));
assert(!profilAblegen('1', { ...vorlage, insel: 'private-id' }));
assert.equal(profilHolen('1').insel, 'projekte');
assert(profilAblegen('1', vorlage));
assert.deepEqual(profilHolen('1'), vorlage);
assert(profilAblegen('1', null));
assert(!daten.has(schluessel));
assert.equal(daten.size, 2);
for (const wert of [
  null, '', 'konto', JSON.stringify(vorlage), 'fluss/sparsam/rose/tagwerk',
  'fluss/sparsam/rose/tagwerk/archiv/namen', 'fluss/sparsam/rose/tagwerk/archiv\n',
  'andere/sparsam/rose/tagwerk/wetter', 'fluss/falsch/rose/tagwerk/wetter',
  'fluss/sparsam/blau/tagwerk/wetter', 'fluss/sparsam/rose/karte/wetter',
  'fluss/sparsam/rose/tagwerk/0', 'a'.repeat(1_000),
]) {
  daten.set(schluessel, wert);
  assert.equal(profilHolen('1'), null);
  assert(!profilBehalten(schluessel));
}
Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('Speicher blockiert'); } });
assert(!profilBehalten(schluessel));
assert(!profilAblegen('1', vorlage));
assert(!profilAblegen('1', null));
assert.equal(profilHolen('1'), null);

for (const abend of [true, false]) {
  for (const vorgabe of blattseiten) {
    const erste = vorgabe === 'auto' ? (abend ? 'tagwerk' : 'spruch') : vorgabe;
    const andere = erste === 'tagwerk' ? 'spruch' : 'tagwerk';
    const wechsel = { seite: andere, abend, vorgabe };
    assert.equal(ersteSeite(vorgabe, abend, true, null), erste);
    assert.equal(ersteSeite(vorgabe, abend, true, wechsel), andere);
    assert.equal(ersteSeite(vorgabe, abend, false, wechsel), 'spruch');
    assert.equal(ersteSeite(vorgabe, abend, true, { ...wechsel, abend: !abend }), erste);
    assert.equal(ersteSeite(vorgabe, abend, true, { ...wechsel, vorgabe: andere }), erste);
  }
}

// ---- the row of a profile (src/ui/Designstudio.tsx): „Löschen“ must never turn into „Ja, löschen“ under the finger or the keyboard ----
{
  const { readFileSync } = await import('node:fs');
  const quelle = readFileSync(new URL('../src/ui/Designstudio.tsx', import.meta.url), 'utf8');
  const zeile = quelle.slice(quelle.indexOf('className="designstudio__aktionen"'), quelle.indexOf('export function Designstudio'));
  const knoepfe = zeile.match(/<button\b[^>]*>/g) ?? [];
  assert.equal(knoepfe.length, 6, 'the row has six buttons');
  const keys = knoepfe.map(k => /\bkey=(?:"([^"]+)"|\{([^}]+)\})/.exec(k)?.slice(1).find(Boolean));
  assert(keys.every(Boolean), 'every button of the row has a key of its own, else React keeps the pressed button and only changes its word: ' + JSON.stringify(keys));
  assert.equal(new Set(keys).size, keys.length, 'no key twice: ' + JSON.stringify(keys));
  assert(knoepfe.some(k => /key="abbrechen"/.test(k) && /\bautoFocus\b/.test(k)), 'the question puts the keyboard on „Abbrechen“');
  assert(!knoepfe.some(k => /autoFocus/.test(k) && !/key="abbrechen"/.test(k)), 'no other button takes the focus by itself');
  assert.match(quelle, /const ablegen = [^\n]*\n\s*if \(!zaehlt\(\)\) return;/, 'saving and deleting do not count in the first half second after the row changed');
  assert.match(quelle, /btn--danger'[^\n]*\n?[^\n]*Ja, löschen/, '„Ja, löschen“ is marked as the dangerous one');
  // (scripts/wasser/designprofile.mjs holds the clock still: with Date.now() the half second never passed and „Ja, löschen“ never counted)
  const platz = quelle.slice(quelle.indexOf('function Profilplatz'), quelle.indexOf('export function Designstudio'));
  assert(!/Date\.now\(/.test(platz) && /const zaehlt = [^\n]*performance\.now\(\)/.test(platz) && /const merke = [^\n]*performance\.now\(\)/.test(platz),
    'the half second is measured with performance.now(), never with the clock of the device');
  assert.match(platz, /key="anwenden"[^\n]*merke\(\)/, '„Anwenden“ goes away with its press too: the keyboard stays in the row');
}
console.log('OK 486 Profilkombinationen, sechs Inseln, Kartenwechsel, drei getrennte Plätze und Datenschutz · Profilzeile: eigene Knöpfe, Fokus auf „Abbrechen“');
