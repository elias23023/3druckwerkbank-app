// The form "Druck planen" and the sheet of a print, without a browser (src/lib/druckform.ts):  node scripts/druckform-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { belegt, dateiLiegt, druckstart, eingelegt, farbbild, feldzeit, formGrund, freieSpulen, knapp, nichtMehrZuAendern, offenerBedarf, teileGrund, teilzeile, vonFeldzeit, wahlfolge } from '../src/lib/druckform.ts';

let n = 0; const test = (name, run) => { try { run(); n++; } catch (e) { console.error(`FEHLER: ${name}\n${e.message}`); process.exitCode = 1; } };
const NOW = Date.parse('2026-12-31T18:00:00Z'), vor = (h) => new Date(NOW - h * 3600_000).toISOString();
const rolle = (id, x = {}) => ({ id, label: id, material: 'PLA', colorHex: '#ffffff', totalGrams: 1000, remainingGrams: 500, reservedGrams: 0, ...x });
const drucker = (id, x = {}) => ({ id, name: id.toUpperCase(), kind: 'drucker', status: 'bereit', maintenance: [], ...x });
const druck = (id, x = {}) => ({ id, name: id, kind: 'final', status: 'fertig', result: 'erfolg', printerId: 'x', estimatedMinutes: 60, gramsPlanned: 40, gramsUsed: 40, booked: true, queueOrder: 0, startedAt: vor(30), finishedAt: vor(29), ...x });
const projekt = (id, x = {}) => ({ id, name: id, versions: [], requiredSpools: [], stage: 'Druck', ...x });
const w = (x = {}) => ({ projects: [], prints: [], spools: [rolle('weiss'), rolle('schwarz', { colorHex: '#000000' })], devices: [drucker('x'), drucker('y')], defaultPrinterId: 'x', ...x });

test('without a project nothing is invented: no grams, no duration', () => {
  const s = druckstart(w(), {}); assert.equal(s.minutes, undefined); assert.deepEqual(s.teile, [{ spoolId: undefined }]); assert.equal(s.name, ''); assert.equal(s.printerId, 'x');
});
test('a project without a need and without a print starts empty as well', () => {
  const s = druckstart(w({ projects: [projekt('p')] }), { projectId: 'p' }); assert.equal(s.minutes, undefined); assert.equal(s.teile[0].grams, undefined); assert.equal(s.name, 'p');
});
test('the need of the project gives spool and grams, capped to what is free', () => {
  const base = { projects: [projekt('p', { requiredSpools: [{ spoolId: 'schwarz', grams: 120 }] })] };
  assert.deepEqual(druckstart(w(base), { projectId: 'p' }).teile, [{ spoolId: 'schwarz', grams: 120 }]);
  assert.deepEqual(druckstart(w({ ...base, spools: [rolle('schwarz', { remainingGrams: 80 })] }), { projectId: 'p' }).teile, [{ spoolId: 'schwarz', grams: 80 }]);
});
test('a second colour of the need is offered for the next line, a taken one is not', () => {
  const x = w({ projects: [projekt('p', { requiredSpools: [{ spoolId: 'schwarz', grams: 120 }, { spoolId: 'weiss', grams: 30 }] })] });
  assert.deepEqual(offenerBedarf('p', x, [{ spoolId: 'schwarz', grams: 1 }]), { spoolId: 'weiss', grams: 30 }); assert.equal(offenerBedarf('p', x, [{ spoolId: 'schwarz' }, { spoolId: 'weiss' }]), undefined); assert.equal(offenerBedarf(undefined, x, []), undefined);
});
test('"wie zuletzt": the last print of the project gives duration and spool', () => {
  const s = druckstart(w({ projects: [projekt('p')], prints: [druck('a', { projectId: 'p', spoolId: 'weiss', printerId: 'y' })] }), { projectId: 'p' });
  assert.equal(s.zuletzt, true); assert.ok(s.minutes > 0); assert.equal(s.printerId, 'y'); assert.equal(s.teile[0].spoolId, 'weiss');
});
test('the printer the form was opened from wins', () => assert.equal(druckstart(w(), { printerId: 'y' }).printerId, 'y'));
test('a printer that is gone is not chosen', () => assert.equal(druckstart(w({ defaultPrinterId: 'weg' }), { printerId: 'auch' }).printerId, 'x'));
test('without a printer the form starts and names none', () => assert.equal(druckstart(w({ devices: [] }), {}).printerId, ''));
test('changing a waiting print: its own reservation counts as free', () => {
  const spools = [rolle('weiss', { remainingGrams: 100, reservedGrams: 100 })], alt = druck('a', { status: 'wartend', result: undefined, gramsUsed: undefined, booked: false, startedAt: undefined, finishedAt: undefined, spoolId: 'weiss', gramsPlanned: 100 });
  const s = druckstart(w({ spools, prints: [alt] }), { aendern: 'a' }); assert.equal(s.teile[0].spoolId, 'weiss'); assert.equal(s.teile[0].grams, 100); assert.equal(s.hinweis, undefined);
  assert.equal(knapp(s.teile, freieSpulen(spools, alt)).length, 0); assert.equal(knapp(s.teile, spools).length, 1);
});
test('a print of two colours comes back with both when it is done again', () => {
  const s = druckstart(w({ prints: [druck('a', { spoolId: 'weiss', parts: [{ spoolId: 'weiss', grams: 30, used: 30 }, { spoolId: 'schwarz', grams: 10, used: 10 }] })] }), { vorlage: 'a' });
  assert.deepEqual(s.teile.map((x) => x.spoolId), ['weiss', 'schwarz']);
});
test('a print without a spool stays without one', () => assert.equal(druckstart(w({ prints: [druck('a', { spoolId: undefined })] }), { vorlage: 'a' }).teile[0].ohne, true));

test('which spool hangs on the printer: the only one in the AMS, else the last print, several slots say nothing', () => {
  const ams = (slots) => [drucker('x'), { id: 'ams', name: 'AMS', kind: 'ams', parentId: 'x', status: 'bereit', maintenance: [], slots }];
  assert.equal(eingelegt('x', w({ devices: ams([{ index: 1, spoolId: 'schwarz' }]) })), 'schwarz');
  assert.equal(eingelegt('x', w({ devices: ams([{ index: 1, spoolId: 'schwarz' }, { index: 2, spoolId: 'weiss' }]) })), undefined);
  assert.equal(eingelegt('x', w({ prints: [druck('a', { spoolId: 'schwarz', finishedAt: vor(50) }), druck('b', { spoolId: 'weiss', finishedAt: vor(2) })] })), 'weiss');
  assert.equal(eingelegt('x', w({ prints: [druck('b', { spoolId: 'leer' })], spools: [rolle('leer', { emptiedAt: vor(1) })] })), undefined);
});
test('the spools of this printer come first, one put away only while it is chosen', () => {
  const devices = [drucker('x'), { id: 'ams', name: 'AMS', kind: 'ams', parentId: 'x', status: 'bereit', maintenance: [], slots: [{ index: 2, spoolId: 'z' }] }], spools = [rolle('a'), rolle('leer', { emptiedAt: vor(1) }), rolle('z')];
  assert.deepEqual(wahlfolge(spools, devices, 'x').map((x) => x.sp.id), ['z', 'a']); assert.ok(wahlfolge(spools, devices, 'x')[0].fach); assert.deepEqual(wahlfolge(spools, devices, 'y', 'leer').map((x) => x.sp.id), ['a', 'leer', 'z']);
});
test('too little on a spool: two lines of it count together, and an equal spool that holds it is named', () => {
  const spools = [rolle('a', { remainingGrams: 50 }), rolle('b', { remainingGrams: 400 }), rolle('c', { colorHex: '#000000', remainingGrams: 900 })];
  const k = knapp([{ spoolId: 'a', grams: 30 }, { spoolId: 'a', grams: 30 }], spools); assert.equal(k.length, 1); assert.equal(k[0].braucht, 60); assert.equal(k[0].ersatz.id, 'b'); assert.equal(knapp([{ spoolId: 'a', grams: 50 }], spools).length, 0);
});

const voll = { name: 'Haken', printerId: 'x', teile: [{ spoolId: 'weiss', grams: 20 }], minutes: 30 }, sp = [rolle('weiss'), rolle('leer', { emptiedAt: vor(1) })], g = (x, wann = 'reihe', besetzt) => formGrund({ ...voll, ...x }, wann, sp, NOW, besetzt);
test('the button says the one thing that is missing', () => {
  assert.equal(g({}), ''); assert.equal(g({ name: ' ' }), 'Schreib, was du druckst'); assert.equal(g({ teile: [{ grams: 5 }] }), 'Rolle wählen'); assert.equal(g({ teile: [{ ohne: true, grams: 0 }] }), ''); assert.equal(g({ teile: [{ spoolId: 'leer', grams: 5 }] }), 'Rolle wählen');
  assert.equal(g({ teile: [{ spoolId: 'weiss' }] }), 'Gramm fehlen'); assert.equal(g({ minutes: undefined }), 'Dauer fehlt'); assert.equal(g({ minutes: 0 }), 'Dauer fehlt'); assert.equal(g({ printerId: '' }), 'Drucker fehlt');
});
test('a busy printer only stands in the way of "Gleich starten"', () => { assert.equal(g({}, 'jetzt', 'besetzt'), 'besetzt'); assert.equal(g({}, 'reihe', 'besetzt'), ''); assert.equal(g({ ende: vor(1), ergebnis: 'erfolg' }, 'fertig', 'besetzt'), ''); });
test('a print that is over needs its end and its result', () => { assert.equal(g({}, 'fertig'), 'Wann war er fertig?'); assert.equal(g({ ende: vor(-2), ergebnis: 'erfolg' }, 'fertig'), 'Das Ende liegt in der Zukunft'); assert.equal(g({ ende: vor(2) }, 'fertig'), 'Ergebnis wählen'); });
test('a booking may name a spool that was put away since', () => { assert.equal(teileGrund([{ spoolId: 'leer', grams: 5 }], sp, true), ''); assert.equal(teileGrund([{ spoolId: 'leer', grams: 5 }], sp), 'Rolle wählen'); });
test('who is on the printer, and until when', () => {
  const p = druck('Vase', { status: 'läuft' }); assert.equal(belegt('x', [p], 'X1C', () => 'bis 20:00'), 'Auf X1C läuft noch „Vase“, bis 20:00'); assert.equal(belegt('x', [p], 'X1C', () => undefined), 'Auf X1C fehlt noch das Ergebnis von „Vase“'); assert.equal(belegt('y', [p], 'P1S', () => ''), undefined);
});
test('a moment goes into the field and comes back; untouched it keeps its seconds', () => {
  const iso = '2026-12-31T17:23:41.500Z', t = feldzeit(iso); assert.match(t, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/); assert.equal(vonFeldzeit(t, iso), iso); assert.equal(Date.parse(vonFeldzeit(t)), Date.parse('2026-12-31T17:23:00Z')); assert.equal(vonFeldzeit(''), undefined); assert.equal(vonFeldzeit('2026-1'), undefined); assert.equal(feldzeit(undefined), '');
});
test('the colours of a print as one picture', () => { assert.equal(farbbild(['#fff', undefined]), '#fff'); assert.equal(farbbild([]), undefined); assert.equal(farbbild(['#fff', '#fff']), '#fff'); assert.match(farbbild(['#fff', '#000']), /^conic-gradient\(#fff 0\.0% 50\.0%, #000 50\.0% 100\.0%\)$/); });
test('a failure entered afterwards is no template: what it used is not what it needs', () => {
  const fehl = druck('Fuß', { projectId: 'p', kind: 'final', result: 'fehldruck', spoolId: 'weiss', gramsPlanned: 8, gramsUsed: 8, estimatedMinutes: 20, finishedAt: vor(1), takenAt: vor(1) }), gut = druck('Fuß', { projectId: 'p', spoolId: 'weiss', gramsPlanned: 80, gramsUsed: 82, estimatedMinutes: 300, finishedAt: vor(20) });
  const allein = druckstart(w({ projects: [projekt('p')], prints: [fehl] }), { vorlage: 'Fuß' }); assert.equal(allein.minutes, undefined); assert.equal(allein.teile[0].grams, undefined); assert.equal(allein.teile[0].spoolId, 'weiss'); assert.equal(allein.name, 'Fuß');
  const mit = druckstart(w({ projects: [projekt('p')], prints: [{ ...gut, id: 'gut' }, fehl] }), { vorlage: 'Fuß' }); assert.equal(mit.minutes, 300); assert.equal(mit.teile[0].grams, 80);
  assert.equal(druckstart(w({ projects: [projekt('p')], prints: [{ ...gut, id: 'gut' }, fehl] }), { projectId: 'p' }).minutes, 300); assert.equal(druckstart(w({ projects: [projekt('p')], prints: [fehl] }), { projectId: 'p' }).minutes, undefined);
});
test('a row whose spool was deleted says what it was, and may stay so', () => {
  const x = teilzeile({ material: 'PETG', colorHex: '#123456' }, 36); assert.deepEqual(x.weg, { material: 'PETG', colorHex: '#123456' }); assert.equal(teileGrund([x], [], true), ''); assert.equal(teilzeile({ spoolId: 'weiss', material: 'PLA' }, 1).weg, undefined); assert.equal(teilzeile({}, 1).weg, undefined);
});
test('more than 30 days is said, not planned', () => { assert.equal(formGrund({ name: 'x', printerId: 'x', teile: [{ spoolId: 'weiss', grams: 1 }], minutes: 50_000 }, 'reihe', [rolle('weiss')], NOW), 'Dauer zu lang'); });
test('"Ändern" of a print that waits no more never becomes a form for a new print', () => {
  const prints = [druck('a', { status: 'wartend' }), druck('b', { status: 'läuft' }), druck('c'), druck('d', { status: 'abgebrochen' })];
  assert.equal(nichtMehrZuAendern(undefined, prints), undefined); assert.equal(nichtMehrZuAendern('a', prints), undefined);
  assert.deepEqual(nichtMehrZuAendern('b', prints), { satz: 'Dieser Druck läuft schon.', da: true });   // (started on another device while the form was open)
  assert.deepEqual(nichtMehrZuAendern('c', prints), { satz: 'Dieser Druck wartet nicht mehr.', da: true }); assert.deepEqual(nichtMehrZuAendern('d', prints), { satz: 'Dieser Druck wartet nicht mehr.', da: true });
  assert.deepEqual(nichtMehrZuAendern('weg', prints), { satz: 'Diesen Druck gibt es nicht mehr.', da: false });   // ("Rückgängig", or removed elsewhere)
  // the sheet asks it before it draws its form, so "In die Reihe legen" is never offered for the fields of the old print
  const bogen = fs.readFileSync(new URL('../src/forms/NeuerDruckSheet.tsx', import.meta.url), 'utf8'), frage = bogen.indexOf('nichtMehrZuAendern(aendern, w.prints)');
  assert.ok(frage > 0 && /if \(fort\) return/.test(bogen.slice(frage, frage + 120)) && frage < bogen.indexOf('buche.current = '), 'NeuerDruckSheet.tsx answers before it can book');
});
test('the print file lies at the project it was put to, not at the one chosen afterwards', () => {
  const file = { name: 'Halter.gcode.3mf', size: 1200 }, A = { id: 'A', files: [] }, B = { id: 'B', files: [] };
  assert.equal(dateiLiegt('A', A, file), true); assert.equal(dateiLiegt('A', B, file), false);   // (fetched from A or saved with plate 1 at A, then "Wofür?" B: it can be put there)
  assert.equal(dateiLiegt(undefined, B, file), false); assert.equal(dateiLiegt('A', undefined, file), false);
  assert.equal(dateiLiegt('A', { id: 'B', files: [{ name: 'Halter.gcode.3mf', size: 1200 }] }, file), true);   // (the same file is at B as well)
  assert.equal(dateiLiegt(undefined, { id: 'B', files: [{ name: 'Halter.gcode.3mf', size: 999 }] }, file), false); assert.equal(dateiLiegt('B', B, undefined), true);
  const bogen = fs.readFileSync(new URL('../src/forms/NeuerDruckSheet.tsx', import.meta.url), 'utf8'), datei = fs.readFileSync(new URL('../src/forms/useDruckdatei.ts', import.meta.url), 'utf8');
  assert.ok(/liegt = dateiLiegt\(/.test(bogen) && /dd\.abgelegt\(p\.id\)/.test(bogen) && !/abgelegt\??: (boolean|true)/.test(datei), 'the form remembers WHERE the file lies, not only that it lies somewhere');
});
console.log(`druckform: ${n} Prüfungen bestanden`);
