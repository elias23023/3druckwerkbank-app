// Isolated in-memory workshop. No account, external requests or printer data.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { wartungsplan, beginn, fortschritt, skip, pflegeOrt, pflegeLesen, teilEingabe,
    teileliste, sicherung, leseSicherung } = await vite.ssrLoadModule('/src/lib/wartungsplan.ts');
  const now = +new Date(2026, 11, 17, 12);
  const point = (id, offset, extra) => ({ id, title: 'Punkt ' + id, due: new Date(now + offset * 60000).toISOString(),
    done: false, ...extra });
  const week = 7 * 1440;
  const points = [point('b', 0), point('e', 10, { due: 'ungültig' }), point('d', week + 1), point('c', week),
    point('a', -1, { everyDays: 14 }), point('done', -2, { done: true })];
  const before = structuredClone(points);
  const { offen, ueber, bald } = wartungsplan(points, now);
  assert.deepEqual(wartungsplan([], now), { offen: [], ueber: 0, bald: 0 });
  assert.deepEqual(offen.map(m => m.id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(ueber, 1);
  assert.equal(bald, 2);
  const start = beginn(offen);
  const next = skip(start, 'a');
  assert.deepEqual(start.uebersprungen, []);
  assert.deepEqual(skip(next, 'a'), next);
  assert.deepEqual(skip(next, 'invalid'), next);
  assert.equal(fortschritt(points, next).aktuell.id, 'b');
  const later = points.filter(p => p.id !== 'c').map(m => m.id === 'b' ? { ...m, done: true } : m);
  later.push(point('repeat', 5));
  const state = fortschritt(later, next);
  assert.equal(state.aktuell.id, 'd');
  assert.equal(state.gesamt, 4);
  assert.equal(state.erledigt, 1);
  assert.equal(state.uebersprungen[0].done, false);
  const end = fortschritt(later, skip(skip(next, 'd'), 'e'));
  assert.equal(end.aktuell, undefined);
  assert.equal(end.uebersprungen.length, 3);
  assert.equal(fortschritt(later, beginn(end.uebersprungen)).aktuell.id, 'a');
  assert.deepEqual(points, before);
  console.log('OK Wartung · Fristen, Sortierung, fehlendes Datum, Skip und geänderte Checkliste');

  // (round 3) what a printer printed since a point was last done: hours, grams, share of a spool; no rule about when it is due
  {
    const { seitWartung, seitText } = await vite.ssrLoadModule('/src/lib/wartungsplan.ts');
    const iso = min => new Date(now + min * 60000).toISOString();
    const job = (min, extra) => ({ id: 'p' + min, printerId: 'a', status: 'fertig', finishedAt: iso(min), estimatedMinutes: 60, gramsPlanned: 100, ...extra });
    const prints = [job(-5000), job(-300, { gramsUsed: 250 }), job(-200, { status: 'fehlgeschlagen', gramsUsed: 15 }), job(-100, { printerId: 'b' }),
      job(-50, { status: 'läuft' }), job(10), job(-20, { status: 'abgebrochen' }), job(-10, { finishedAt: 'unbekannt' })];
    const alt = { id: 'alt', title: 'Düse', due: iso(-4000), done: true, doneAt: iso(-1000) };
    const neu = { id: 'neu', title: 'Düse', due: iso(4000), done: false, from: 'alt' };
    const s = seitWartung(neu, [alt, neu], prints, 'a', now);
    assert.deepEqual({ drucke: s.drucke, minuten: s.minuten, gramm: s.gramm, bekannt: s.bekannt }, { drucke: 2, minuten: 120, gramm: 265, bekannt: true });
    assert.equal(seitText(s), 'seit dem letzten Mal: 2 h · 265 g (≈ 0,3 Rollen)');
    const frei = seitWartung({ id: 'm-1', title: 'x', due: iso(1), done: false }, [], prints, 'a', now);   // an id without a time: every print counts
    assert.equal(frei.drucke, 3);
    assert.equal(frei.seit, undefined);
    assert.match(seitText(frei), /^bisher gedruckt: 3 h · 365 g/);
    const made = 'm-' + (now - 250 * 60000).toString(36) + '1abcd';                                    // the app's own ids carry the moment they were made
    const jung = seitWartung({ id: made, title: 'x', due: iso(1), done: false }, [], prints, 'a', now);
    assert.equal(jung.drucke, 1);
    assert.match(seitText(jung), /^seit dem Anlegen: 1 h · 15 g$/);
    assert.equal(seitText(seitWartung(neu, [alt, neu], [], 'a', now)), undefined);
    console.log('OK Seit dem letzten Mal · Stunden, Gramm und Rollenanteil je Wartungspunkt, ohne Regel für die Fälligkeit');
  }

  const part = { name: 'Düse', ort: 'Regal 2', anzahl: 3, minimum: 1 };
  assert.deepEqual(teilEingabe({ ...part, name: ' Düse ', secret: 'nicht übernehmen' }), part);
  for (const change of [{ name: '' }, { ort: 'X'.repeat(81) }, { anzahl: -1 }, { anzahl: 0.1 },
    { anzahl: 100000 }, { minimum: '12' }, { minimum: Infinity }]) assert.equal(teilEingabe({ ...part, ...change }), null);
  assert.equal(teileliste([part, { ...part, name: 'düse' }]), null);
  assert.equal(teileliste([part, { ...part, ort: 'anderer Ort' }]).length, 2);
  const backup = sicherung([{ ...part, deviceId: 'privat', userId: 'privat' }]);
  assert(!backup.includes('privat'));
  assert.deepEqual(leseSicherung(backup), [part]);
  assert.equal(leseSicherung('{"teile":[]}'), null);
  assert.equal(leseSicherung('ungültig'), null);
  assert.equal(pflegeLesen({ teile: [null] }), null);
  assert.equal(pflegeLesen({ teile: [], gang: { punkte: [42], uebersprungen: [] } }), null);
  assert.deepEqual(pflegeLesen({ teile: [part], gang: next }), { teile: [part], gang: next });
  console.log('OK Ersatzteile · lokale Sicherung ohne Identitäten, Mengen, doppelte Namen und fehlerhafte Eingaben');

  const local = (uid, wid, id = 'a') => pflegeOrt(false, uid, wid, id).key;
  const key = local(12, 4);
  assert(key);
  assert.equal(new Set([key, local(12, 4, 'b'), local(12, 5), local(11, 4),
    pflegeOrt(true, undefined, null, 'a').key]).size, 5);
  assert.equal(local(undefined, null), undefined);
  assert.equal(local(12, null), undefined);
  assert.equal(local(12, -1), undefined);
  assert.equal(pflegeOrt(true, 12, 4, 'a').key, undefined);

  // Store integration with no real storage or HTTP. Only existing checklist completion changes the snapshot.
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: key => memory.delete(key),
  } });
  globalThis.fetch = () => { throw new Error('Unzulässige Netzabfrage'); };
  const { useStore } = await vite.ssrLoadModule('/src/store.ts');
  const { internals, aktuelleWerkstatt } = await vite.ssrLoadModule('/src/lib/cloud.ts');
  internals.setPlace({ userId: 12, wid: 4 });
  assert.equal(aktuelleWerkstatt(12), 4);
  assert.equal(aktuelleWerkstatt(13), null);
  internals.setPlace(null);
  assert.equal(aktuelleWerkstatt(12), null);
  useStore.setState({ devices: [{ id: 'a', name: 'Beispiel', kind: 'drucker', maintenance: [offen[0]] }] });
  const snapshot = JSON.stringify(internals.snapshot());
  const exported = useStore.getState().exportJson();
  useStore.getState().setDraft(key, { teile: [part], gang: next });
  assert.equal(JSON.stringify(internals.snapshot()), snapshot);
  assert.equal(useStore.getState().exportJson(), exported);
  assert.equal(useStore.getState().ui.drafts[local(13, 4)], undefined);
  useStore.getState().toggleMaintenance('a', 'a');
  const updated = useStore.getState().devices[0].maintenance;
  assert.equal(updated.length, 2);
  assert.equal(updated[1].from, 'a');
  assert.equal(fortschritt(updated, start).aktuell, undefined);
  assert.equal(fortschritt(updated, start).erledigt, 1);
  useStore.getState().clearDraft(key);
  assert.equal(useStore.getState().ui.drafts[key], undefined);
  console.log('OK Trennung · Konto, Gerät, Werkstatt, Gast, Abmeldung, keine lokalen Daten im Sync oder Export');
} finally {
  await vite.close();
}
