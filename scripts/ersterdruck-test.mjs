// The first print of a workshop: "Druck planen" without a printer and without a spool (src/lib/ersterdruck.ts, and the forms read as text):  node scripts/ersterdruck-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { keineRolleSatz, ohneRolle } from '../src/lib/ersterdruck.ts';
import { teileGrund } from '../src/lib/druckform.ts';

let n = 0; const test = (name, run) => { try { run(); n++; } catch (e) { console.error(`FEHLER: ${name}\n${e.message}`); process.exitCode = 1; } };
const rolle = (id, x = {}) => ({ id, label: id, material: 'PLA', colorHex: '#ffffff', remainingGrams: 500, reservedGrams: 0, ...x });
const leer = (id) => rolle(id, { emptiedAt: '2026-12-30T10:00:00.000Z' });
const lies = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

// ---- no spool to choose ----
test('no spool at all: the row that waits is told so', () => assert.equal(keineRolleSatz([{ spoolId: undefined }], []), 'Noch keine Rolle angelegt.'));
test('spools that are all used up are not "none yet", and one spool is not "all"', () => { assert.equal(keineRolleSatz([{}], [leer('a'), leer('b')]), 'Alle Rollen sind aufgebraucht.'); assert.equal(keineRolleSatz([{}], [leer('a')]), 'Deine Rolle ist aufgebraucht.'); });
test('a spool that can be chosen: nothing is said, the row itself asks', () => { assert.equal(keineRolleSatz([{}], [rolle('a')]), undefined); assert.equal(keineRolleSatz([{}], [leer('a'), rolle('b')]), undefined); });
test('a row said to be without a spool waits for nothing', () => { assert.equal(keineRolleSatz([{ ohne: true, grams: 5 }], []), undefined); assert.equal(keineRolleSatz([{ ohne: true, weg: { material: 'PETG' } }], []), undefined); });
test('a row that holds a used-up spool waits as well', () => assert.equal(keineRolleSatz([{ spoolId: 'a', grams: 20 }], [leer('a'), leer('b')]), 'Alle Rollen sind aufgebraucht.'));
test('one row waits among others: it is said', () => assert.equal(keineRolleSatz([{ ohne: true, grams: 5 }, { grams: 3 }], []), 'Noch keine Rolle angelegt.'));
test('it speaks exactly where the button is locked with "Rolle wählen"', () => {
  for (const [teile, spools] of [[[{}], []], [[{ grams: 4 }], [leer('a')]], [[{ spoolId: 'a' }], [leer('a')]], [[{ ohne: true }], []], [[{ spoolId: 'weg', grams: 4 }], []]]) assert.equal(!!keineRolleSatz(teile, spools), teileGrund(teile, spools) === 'Rolle wählen', JSON.stringify([teile, spools]));
});

// ---- "Ohne Rolle planen" ----
test('the answer sets the rows that wait, keeps their grams and drops the proposal', () => {
  const teile = [{ grams: 12, grund: 'Keine Rolle in PLA.' }, { ohne: true, grams: 3 }], neu = ohneRolle(teile, []);
  assert.deepEqual(neu, [{ grams: 12, ohne: true, spoolId: undefined, grund: undefined }, { ohne: true, grams: 3 }]); assert.equal(neu[1], teile[1]); assert.deepEqual(teile[0], { grams: 12, grund: 'Keine Rolle in PLA.' });
});
test('a used-up spool leaves its row, a spool that is there stays', () => {
  assert.deepEqual(ohneRolle([{ spoolId: 'a', grams: 20 }, { spoolId: 'b', grams: 5 }], [leer('a'), rolle('b')]).map((x) => [x.spoolId, !!x.ohne]), [[undefined, true], ['b', false]]);
});
test('after it nothing waits: the button names the next thing that is missing', () => {
  const neu = ohneRolle([{}], []); assert.equal(keineRolleSatz(neu, []), undefined); assert.equal(teileGrund(neu, []), 'Gramm fehlen'); assert.equal(teileGrund(ohneRolle([{ grams: 0 }], []), []), '');
});

// ---- the forms, read as text ----
test('NeuerDruckSheet.tsx: the choice "ohne Rolle" is only ever made by a tap', () => {
  const bogen = lies('forms/NeuerDruckSheet.tsx'), stellen = bogen.split('ohneRolle(').length - 1;
  assert.equal(stellen, 1, 'one place uses it'); assert.ok(bogen.includes("onClick={() => setze('teile', ohneRolle(d.teile, spools))}"), 'and that place is a button');
  assert.ok(/\{keine \? <p className="small druck-hinweis">\{keine\} Ohne Rolle wird nichts abgezogen\./.test(bogen), 'the sentence stands with the rows');
});
test('NeuerDruckSheet.tsx: without a printer the form of the printer stands in this sheet, which goes on with all it was opened with', () => {
  const bogen = lies('forms/NeuerDruckSheet.tsx');
  assert.ok(!bogen.includes("kind: 'geraetForm'"), 'it opens no other sheet for the printer: that one closed after saving, and title, project and file were gone');
  assert.ok(/<GeraetForm deviceKind="drucker" danach=\{/.test(bogen), 'the form of the printer is told to go on');
  assert.ok(/export function NeuerDruckSheet\(o: Druckbogen\)[\s\S]{0,700}return <Druckform \{\.\.\.o\} \/>/.test(bogen), 'the form of the print gets everything the sheet was opened with');
  assert.ok(bogen.indexOf('if (anlegen) return <GeraetForm') < bogen.indexOf('if (!ohne) return <Druckform'), 'the form of the printer stands until it is saved or left, whatever arrives meanwhile');
  assert.ok(/Die Datei „\$\{klarname\(o\.datei\.name\)/.test(bogen), 'a file that waits is named, through klarname()');
  const satz = bogen.split('\n').find((z) => z.includes('Die Datei „${klarname(o.datei.name)')) ?? '';
  assert.ok(/^\s*<p className="small" style=\{\{ overflowWrap: 'anywhere' \}\}>/.test(satz), 'and its name, one long word from the slicer, breaks: the sheet does not scroll sideways at the desk');
});
test('GeraetForm.tsx: a new printer goes on where it was asked for, everything else closes as before', () => {
  const form = lies('forms/GeraetForm.tsx');
  assert.ok(/else if \(!existing && d\.kind === 'drucker' && danach\) danach\(\);[^\n]*\n\s*else back\(\);/.test(form), 'only a new printer, and only after it is saved');
  assert.ok(/onClick=\{back\}>Abbrechen</.test(form) && !/const back = [^\n]*danach/.test(form), '"Abbrechen" does not go on');
});

console.log(process.exitCode ? 'ersterdruck-test: FEHLER' : `ersterdruck-test: ${n} Fälle OK`);
