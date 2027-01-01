#!/usr/bin/env node
// What the world 3D-Druck says beside its bench (src/lib/druckecke.ts), without a browser. node scripts/druckecke-test.mjs
import assert from 'node:assert/strict'; import { createServer } from 'vite';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
try {
  const { druckerSatz, pflegezeile, ohneWartung, trocknerplatz, eingang, eingangszeile, passendeProjekte, faecherVonHand } = await vite.ssrLoadModule('/src/lib/druckecke.ts');
  const H = 3600_000, T = new Date(2026, 11, 31, 11, 20).getTime(), iso = (h) => new Date(T + h * H).toISOString();
  const dev = (id, more = {}) => ({ id, name: id, kind: 'drucker', status: 'bereit', hoursTotal: 0, maintenance: [], ...more });
  const lauf = (printerId, h) => ({ printerId, ende: T + h * H }); const satz = (d, p = [], l = []) => druckerSatz(d, p, l, T);

  assert.equal(satz([dev('X1C'), dev('P1S')], [], [lauf('X1C', 2)]), 'Einer druckt bis 13:20, einer ist frei.');
  assert.equal(satz([dev('a'), dev('b'), dev('c')], [], [lauf('a', 2), lauf('b', 3)]), 'Zwei drucken bis 14:20, einer ist frei.');
  assert.equal(satz([dev('a')], [], [lauf('a', 14)]), 'a druckt bis Fr 01:20.'); ok('who prints, until when, who is free');
  assert.equal(satz([dev('a'), dev('b')], [{ id: 'p', printerId: 'a', status: 'läuft', resultDue: true }]), 'Einer wartet auf das Ergebnis, einer ist frei.');
  assert.equal(satz([dev('a'), dev('b')], [{ id: 'p', printerId: 'a', status: 'läuft', resultDue: true }], [lauf('a', 1)]), 'Einer druckt bis 12:20, einer ist frei.'); ok('a result that waits comes first, but not while the printer still works on it');
  assert.equal(satz([dev('a'), dev('b')]), 'Beide sind frei.'); assert.equal(satz([dev('a'), dev('b'), dev('c')]), 'Alle 3 sind frei.'); assert.equal(satz([dev('a', { status: 'offline' })]), 'a ist gerade nicht bereit.'); assert.equal(satz([]), 'Hier steht bald dein erster Drucker.'); ok('all free, one offline, none at all');

  const m = (id, tage, more = {}) => ({ id, title: id, due: iso(tage * 24), done: false, ...more });
  assert.equal(pflegezeile({ maintenance: [m('a', 9), m('b', 30)] }, T), undefined); assert.equal(pflegezeile({ maintenance: [m('a', -1, { done: true })] }, T), undefined);
  const z = pflegezeile({ maintenance: [m('spaet', 2), m('alt', -3), m('fern', 40)] }, T); assert.deepEqual([z.m.id, z.ueber, z.wann, z.weitere], ['alt', true, 'überfällig', 1]);
  assert.equal(pflegezeile({ maintenance: [m('x', 2)] }, T).ueber, false); ok('the next point of maintenance: overdue first, a week ahead, no further');

  const platz = { id: 'a', name: 'a', was: 'Teil', stand: 'Wartung überfällig', warn: true, tat: 'start', knopf: 'Start trotzdem eintragen', primary: false };
  const frei = ohneWartung(platz, z, { model: 'P1S', nozzle: '0,4 mm' }, { estimatedMinutes: 142 }); assert.deepEqual([frei.stand, frei.warn, frei.primary, frei.knopf], ['dauert 2 h 22', false, false, 'Start trotzdem eintragen']);
  assert.equal(ohneWartung(platz, undefined, undefined, undefined), platz); assert.equal(ohneWartung({ ...platz, stand: 'Material fehlt' }, z, undefined, undefined).stand, 'Material fehlt'); ok('maintenance is said once on a tile, any other reason stays, the start stays plain');

  const sp = [{ id: 's1', label: 'ASA Weiß' }, { id: 's2', label: 'PETG Rot' }], tr = { id: 't', name: 'Trockner', status: 'bereit' }, auf = (spoolId, von, bis, deviceId) => ({ spoolId, createdAt: iso(von), due: bis === undefined ? undefined : iso(bis), deviceId });
  assert.deepEqual((({ was, ton, wort, spoolId }) => [was, ton, wort, spoolId])(trocknerplatz(tr, [], sp, true, T)), ['Nichts drin', 'ruhe', 'frei', undefined]);
  let p = trocknerplatz(tr, [auf('s1', -3, 1)], sp, true, T); assert.deepEqual([p.was, p.stand, p.pct, p.ton, p.warn], ['ASA Weiß', 'trocknet bis 12:20', 75, 'lauf', false]);
  for (const createdAt of [undefined, '', 'foo']) { p = trocknerplatz(tr, [{ ...auf('s1', -3, 1), createdAt }], sp, true, T); assert.deepEqual([p.stand, p.pct, p.wort], ['trocknet bis 12:20', undefined, 'läuft']); }
  p = trocknerplatz(tr, [auf('s2', -1, 5), auf('s1', -6, -1)], sp, true, T); assert.deepEqual([p.was, p.ton, p.warn, p.pct, p.spoolId], ['ASA Weiß + 1', 'faellig', true, 100, 's1']);
  assert.equal(trocknerplatz(tr, [auf('s1', -3, 1)], sp, false, T).was, 'Nichts drin'); assert.equal(trocknerplatz(tr, [auf('s1', -3, 1, 't')], sp, false, T).was, 'ASA Weiß'); assert.equal(trocknerplatz(tr, [auf('s1', -1)], sp, true, T).stand, 'trocknet'); ok('the dryer: empty, running, ready first, and a drying without a device belongs to the first one only');

  const pr = (id, more = {}) => ({ id, name: id, printerId: 'a', status: 'fertig', imported: true, ...more });
  const e = [pr('neu'), pr('weg', { ignored: true }), pr('hand', { imported: undefined }), pr('da', { projectId: 'x', imported: false })];
  assert.deepEqual([eingang(e).neu, eingang(e).ignoriert, eingang(e).zugeordnet].map((l) => l.map((x) => x.id)), [['neu'], ['weg'], ['da']]); assert.equal(eingangszeile(e), '1 Druck ohne Projekt'); assert.equal(eingangszeile([pr('a'), pr('b')]), '2 Drucke ohne Projekt'); assert.equal(eingangszeile(e.slice(1)), undefined);
  ok('the inbox asks only about prints from outside, and is silent when there is none');
  const pj = (id, name) => ({ id, name, tags: [], description: '' }); assert.deepEqual(passendeProjekte(pr('Bewässerungsclip_v2.gcode'), [pj('1', 'Vogelhaus'), pj('2', 'Bewässerungsclip'), pj('3', 'Lampe')], []).map((x) => x.id), ['2']); ok('a project with the words of the file name is offered');

  const f = faecherVonHand({ id: 'ams', slots: [{ index: 1, spoolId: 'r' }, { index: 2 }, { index: 3, spoolId: 'weg' }] }, [{ id: 'r', label: 'PLA Rot', initialGrams: 1000, remainingGrams: 60, reservedGrams: 0, colorHex: '#f00' }], 'r');
  assert.deepEqual(f.map((x) => [x.nr, x.leer, x.name, x.rest, !!x.warm, x.aktiv]), [['1', false, 'PLA Rot', '60 g', true, true], ['2', true, 'leer', '', false, false], ['3', true, 'leer', '', false, false]]); assert.deepEqual(faecherVonHand({ id: 'ams' }, []), []); assert.deepEqual(faecherVonHand({ id: 'ams', slots: [{ index: 1, spoolId: 'i' }] }, [{ id: 'i', label: 'PLA Indigo', initialGrams: 1000, remainingGrams: 310, reservedGrams: 250, colorHex: '#22f' }]).map((x) => [x.rest, x.warm, x.stand.remainingGrams]), [['60 g frei', true, 310]], 'held back by a print: the same word and the same warning as on the shelf, drawn as full as it is'); ok('the slots: fill, little left, the one that prints, and a spool that is gone leaves an empty place');
  console.log(`${n} OK`);
} finally { await vite.close(); }
