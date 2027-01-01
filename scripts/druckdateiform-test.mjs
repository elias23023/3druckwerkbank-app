// node scripts/druckdateiform-test.mjs   from a read print file to the fields of "Druck planen" (src/lib/druckdateiform.ts): every
// guess stands beside its field, a printer the person chose stays, nothing is invented. Reading itself: druckdatei-test.mjs.
import { formwerte, liesDruckdatei } from '../src/lib/druckdateiform.ts';
import { INFO, P1, fil, info, meta, zip } from './druckdatei-muster.mjs';
let bad = 0; const J = JSON.stringify, gleich = (name, a, b) => { const good = J(a) === J(b); if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : `${J(a)} instead of ${J(b)}`}`); };
const sp = (id, material, colorHex, frei = 1000) => ({ id, label: `${material} ${id}`, material, brand: '', colorName: '', colorHex, initialGrams: 1000, remainingGrams: frei, reservedGrams: 0, location: '' });
const dr = (id, name, model) => ({ id, name, model, kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], nozzle: '0,4 mm' });
const w = { spools: [sp('w1', 'PLA', '#ffffff'), sp('blau', 'PETG', '#0a2989')], devices: [dr('p', 'P1S', 'Bambu Lab P1S'), dr('x', 'X1C', 'Bambu Lab X1 Carbon')], prints: [], defaultPrinterId: 'x' };
const datei = await liesDruckdatei(zip([[INFO, info([P1])]]), 'Haken.gcode.3mf');
{
  const f = formwerte(datei, w, { index: 1, printerId: 'x' });
  gleich('the file fills name, printer, time and rows', f.felder, { name: 'Haken', printerId: 'p', minutes: 204, teile: [{ spoolId: 'w1', grams: 60 }, { spoolId: 'blau', grams: 24 }] });
  gleich('certain proposals: nothing to say', [f.datei, f.drucker, f.rollen, f.dauer, f.passt], [[], [], undefined, undefined, true]);
  gleich('one line about the file', f.zeile, 'Bambu Studio · Bambu Lab P1S · Düse\u00a00,4\u00a0mm');
}
{
  const f = formwerte(datei, w, { index: 1, printerId: 'x', fest: true });
  gleich('a printer chosen by hand stays, and it is said with a way out', [f.felder.printerId, f.drucker, f.statt, f.passt], [undefined, ['Geschnitten für Bambu Lab P1S, gewählt ist X1C.'], { id: 'p', name: 'P1S' }, false]);
  const g = formwerte(datei, w, { index: 1, printerId: 'p', fest: true }); gleich('chosen by hand and right', [g.drucker, g.statt, g.passt], [[], undefined, true]);
  const h = formwerte(datei, { ...w, devices: [w.devices[1]] }, { index: 1, printerId: 'x', fest: true }); gleich('no such printer in the workshop: one sentence, no way out', [h.drucker.length, /gibt es in dieser Werkstatt nicht/.test(h.drucker[0]), h.statt], [1, true, undefined]);
}
{
  const f = formwerte(datei, { ...w, spools: [sp('w1', 'PLA', '#ffffff', 40), sp('rot', 'PETG', '#ff0000')] }, { index: 1, printerId: 'p' }), t = f.felder.teile;
  gleich('each guess stands in its row, without the name of the spool again', t.map((x) => x.grund), ['Gleiches Material, gleiche Farbe, nur 40 g frei, gebraucht werden 60 g.', 'Einzige Rolle PETG, andere Farbe als in der Datei (Blau), genug Filament.']);
  const o = formwerte(datei, { ...w, spools: [] }, { index: 1, printerId: 'p' }).felder.teile; gleich('no spool: the row says which one is missing', o.map((x) => [x.spoolId, x.grund]), [[undefined, 'Keine Rolle PLA mehr da.'], [undefined, 'Keine Rolle PETG mehr da.']]);
}
{
  const c = await liesDruckdatei(new Blob([';FLAVOR:Marlin\n;TIME:5400\n;Filament used: 4.5m\n;Generated with Cura_SteamEngine 5.9.0\nG28\n']), 'Fuss.gcode'), f = formwerte(c, w, { index: 1, printerId: 'x' });
  gleich('only a length: it is said, no grams are reckoned from it', [f.felder.minutes, f.felder.teile[0].grams, f.rollen, f.felder.teile[0].grund], [90, undefined, 'Gramm stehen nicht in der Datei, nur die Länge: 4,5 m.', 'Die Datei nennt kein Material. Wähle die Rolle selbst.']);
  const d = await liesDruckdatei(zip([[INFO, info([meta({ index: 1, weight: '5' }) + fil({ id: 1, type: 'PLA', color: '#FFFFFF', used_g: '5' })])]]), 'x.3mf'); gleich('no time in the file: beside the duration', [formwerte(d, w, { index: 1, printerId: 'x' }).dauer, formwerte(d, w, { index: 1 }).felder.minutes], ['steht nicht in der Datei', undefined]);
}
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
