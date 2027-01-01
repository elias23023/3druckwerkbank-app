#!/usr/bin/env node
// Values another member (or a damaged backup) can send and that the type alone lets through: a day at the end of the calendar, a part of a
// project without an id, settings of the wrong type. One such entry took pages, the archive or the search from every member (1 Jan 2027).
//   node scripts/boese-werte-test.mjs
import assert from 'node:assert/strict'; import { createServer } from 'vite'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) };
const vite = await createServer({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
const ENDE = '+275760-09-13T00:00:00.000Z', BOESE = [ENDE, '+275759-12-31', '-271821-04-20', '+010000-01-01T00:00:00Z', 'foo', 'foo 5', '2026-13-45T99:99', '12/30/2026'], GUT = '2026-12-30T10:00:00.000Z', NUN = new Date('2026-12-31T12:00:00Z');
try {
  const lade = (f) => vite.ssrLoadModule(f);
  const { normalizeState, useStore } = await lade('/src/store.ts'), { laeufe } = await lade('/src/lib/tagwerk.ts'), format = await lade('/src/lib/format.ts');
  const tag = (v) => v === undefined || v === '' || /^\d{4}-\d\d-\d\d/.test(v) && Number.isFinite(Date.parse(v));

  for (const b of BOESE) {
    const s = normalizeState({ devices: [{ id: 'd', kind: 'drucker', name: 'D' }], prints: [{ id: 'p', name: 'P', printerId: 'd', status: 'läuft', startedAt: b, estimatedMinutes: 90 }] });
    for (const l of laeufe(s, +NUN)) assert.doesNotThrow(() => l.ende === undefined || new Date(l.ende).toISOString(), b);
  }
  { const live = (remainingMin) => laeufe(normalizeState({ devices: [{ id: 'd', kind: 'drucker', name: 'D', bambuId: 'B' }] }), +NUN, [{ id: 'B', live: { at: +NUN, state: 'RUNNING', remainingMin } }])[0]; assert.equal(live(1e14).ende, undefined); assert.equal(live(30).ende, +NUN + 30 * 60_000); }
  ok('a running print always ends on a day that exists, whatever its start or its printer says');

  // every date of every list: what comes through is one the pages can draw, and a good one comes through unchanged
  const DATEN = { prints: ['startedAt', 'finishedAt', 'bookedAt', 'takenAt'], projects: ['createdAt', 'updatedAt', 'archivedAt', 'deletedAt', 'plannedStart', 'plannedEnd'], tasks: ['createdAt', 'due', 'doneAt', 'driedBefore'], spools: ['openedAt', 'lastDriedAt', 'emptiedAt', 'weighedAt', 'drawnAt', 'heldAt'], devices: ['hoursSetAt'], appointments: ['at', 'doneAt'], shopping: ['doneAt'], reports: ['completedAt'], energy: ['at'] };
  const TEILE = { projects: { history: 'at', versions: 'createdAt', files: 'createdAt' }, devices: { maintenance: 'due' }, spools: { handBookings: 'at' }, prints: { parts: 'since' } };
  for (const v of [...BOESE, GUT, '2026-12-30', '1999-01-01', '9999-12-31']) {
    const gut = !BOESE.includes(v);
    for (const [liste, keys] of Object.entries(DATEN)) for (const k of keys) { const x = normalizeState({ [liste]: [{ id: 'x', at: GUT, wh: 1, [k]: v }] })[liste][0]; assert.ok(x, `${liste}.${k} ${v}: the entry stays`); if (gut) assert.equal(x[k], v); else assert.ok(tag(x[k]), `${liste}.${k} = ${v} -> ${x[k]}`); }
    for (const [liste, t] of Object.entries(TEILE)) for (const [feld, k] of Object.entries(t)) { const x = normalizeState({ [liste]: [{ id: 'x', [feld]: [{ id: 'y', grams: 1, [k]: v, doneAt: v, until: v }] }] })[liste][0][feld][0]; for (const q of [k, 'doneAt', 'until']) if (q in x && (q === k || (feld === 'maintenance' && q === 'doneAt') || (feld === 'parts' && q === 'until'))) { if (gut) assert.equal(x[q], v); else assert.ok(tag(x[q]), `${liste}.${feld}.${q} = ${v} -> ${x[q]}`); } }
  }
  ok('a date no page can draw never comes in, in no list, and no entry is lost for it; good ones stay as they are');

  for (const b of BOESE) {
    const [p] = normalizeState({ projects: [{ id: 'x', name: 'n', stage: 'Abgeschlossen', updatedAt: GUT, archivedAt: b }] }).projects, [q] = normalizeState({ projects: [{ id: 'x', name: 'n', updatedAt: GUT, deletedAt: b }] }).projects, [r] = normalizeState({ spools: [{ id: 's', emptiedAt: b, drawnAt: GUT }] }).spools;
    assert.deepEqual([p.archivedAt, q.deletedAt, r.emptiedAt], [GUT, GUT, GUT], b);
  }
  { const s = normalizeState({ projects: [{ id: 'x', name: 'n', stage: 'Abgeschlossen', updatedAt: GUT }], spools: [{ id: 's' }] }); assert.deepEqual([s.projects[0].archivedAt, s.projects[0].deletedAt, s.spools[0].emptiedAt], [undefined, undefined, undefined]); }
  const { alsReihe, jahre, jahreslinie, zuletzt } = await lade('/src/lib/werkschau.ts');
  for (const b of BOESE) assert.doesNotThrow(() => { const r = alsReihe(normalizeState({ projects: ['x', 'y'].map((id) => ({ id, name: 'n', stage: 'Abgeschlossen', updatedAt: GUT, archivedAt: id === 'x' ? GUT : b })) }).projects); zuletzt(r, NUN); for (const j of jahre(r)) jahreslinie(r, j.jahr); }, b);
  ok('a project stays in the archive or in the bin and a spool stays put away, with the day of the last change');

  for (const f of ['fmtTime', 'fmtDayShort', 'fmtDate']) for (const b of ['', 'foo', '+275760-09-14']) assert.equal(format[f](b), '–'); assert.equal(format.fmtTime(new Date(NaN)), '–'); assert.match(format.fmtTime(GUT), /^\d\d:\d\d$/);
  ok('the formats write „–“ for a moment that is none');

  // parts of a project without an id, and the search over them
  const { buildIndex, liste } = await lade('/src/lib/search.ts');
  for (const g of [undefined, null, 7, true, { a: 1 }, '']) {
    const roh = { projects: [{ id: 'y', name: 'Lampe', history: [{ id: g, at: GUT, type: 'notiz', title: 'auch ohne Kennung' }] }, { id: 'x', name: 'Vase', history: [{ id: g, at: GUT, type: 'notiz', title: 'ohne Kennung' }, { id: 'h', at: GUT, type: 'notiz', title: 'mit' }], versions: [{ id: g, label: 'v1', status: 'aktuell' }], milestones: [{ id: g, title: 'm' }, { id: g, title: 'n' }], files: [{ id: g, name: 'f' }] }] };
    const s = normalizeState(roh), p = s.projects[1]; for (const l of [p.history, p.versions, p.milestones, p.files]) { assert.ok(l.every((x) => typeof x.id === 'string' && x.id)); assert.equal(new Set(l.map((x) => x.id)).size, l.length); }
    assert.equal(p.history[1].id, 'h'); assert.equal(JSON.stringify(normalizeState(roh).projects[1].history), JSON.stringify(p.history), 'the same ids in every browser');
    const index = buildIndex({ ...useStore.getState(), ...s }, () => {}); assert.equal(liste(index, 'kennung', []).hits.length, 2, 'both projects are found');
    // (the index holds also when such a line comes in by another way than normalizeState)
    assert.doesNotThrow(() => buildIndex({ ...useStore.getState(), ...s, projects: [{ ...p, history: roh.projects[1].history, versions: roh.projects[1].versions.map((v) => ({ ...v, changes: [] })) }] }, () => {}));
  }
  ok('a line of the history, a version, a step or a file without an id gets one, the same everywhere, and the search works');

  for (const [g, soll] of [['x', undefined], [-1, undefined], [null, undefined], [{}, undefined], [0, 0], [12, 12]]) assert.equal(normalizeState({ projects: [{ id: 'x', files: [{ id: 'f', name: 'f', size: g }] }] }).projects[0].files[0].size, soll);
  for (const [g, soll] of [['x', 0], [-1, 0], [null, 0], [{}, 0], [40, 40]]) assert.equal(normalizeState({ projects: [{ id: 'x', requiredSpools: [{ spoolId: 's', grams: g }] }] }).projects[0].requiredSpools[0].grams, soll);
  for (const g of [1e308, -1e308, NaN, Infinity]) { const s = normalizeState({ prints: [{ id: 'p', gramsUsed: g, gramsPlanned: g, queueOrder: g, eurPerKg: g, watts: g, parts: [{ spoolId: 's', grams: g, used: g, eurPerKg: g }] }], spools: [{ id: 's', price: g, remainingGrams: g }], energy: [{ id: 'e', at: GUT, wh: 5, pricePerKwh: g }] }), t = JSON.stringify(s); assert.ok(!/e\+30/.test(t) && s.prints[0].gramsUsed === undefined && s.spools[0].price === undefined, t); }
  ok('a number beyond every real amount is none');
  ok('the size of a file is a number or missing, the need of a project a number');

  for (const g of [{}, -1, true, 'PLA', null, [1, { a: 1 }]]) { const e = normalizeState({ settings: { preferredMaterials: g, userName: [g], defaultPrinterId: { g }, notifications: g, parallax: 'x', pvKwp: {}, pricePerKwh: '1', printerWatts: null, showQuote: 'nein', bambuSpoolSync: {} } }).settings; assert.deepEqual(e.preferredMaterials, []); assert.deepEqual([e.userName, e.defaultPrinterId, e.notifications, e.parallax, e.pvKwp, e.pricePerKwh, e.printerWatts, e.showQuote, e.bambuSpoolSync], [undefined, undefined, 'alle', 1, 0, 0.22, 120, true, undefined]); }
  { const gut = { preferredMaterials: ['PETG'], userName: 'Anna', defaultPrinterId: 'd', notifications: 'aus', parallax: 0, pvKwp: 5, pricePerKwh: 0.3, printerWatts: 90, showQuote: false, bambuSpoolSync: true }, e = normalizeState({ settings: gut }).settings; for (const [k, v] of Object.entries(gut)) assert.deepEqual(e[k], v, k); }
  ok('settings of the wrong type become the default, good ones stay');
  console.log(`${n} OK`);
} finally { await vite.close(); }
