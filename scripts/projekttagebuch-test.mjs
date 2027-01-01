// No account, HTTP or real workshop. Persistence is inspected in a memory-backed demo store.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { projektverlauf, filtern } = await vite.ssrLoadModule('/src/lib/projekttagebuch.ts');
  const p = { id: 'a', notes: 'Öffnung um 1 mm verbreitern', history: [
    { id: 'alt', type: 'angelegt', title: 'Start', at: '2026-03-20T08:30:00+02:00' },
    { id: 'neu', type: 'erfahrung', title: 'Maß passt', at: '2026-03-20T07:45:00Z' },
    { id: 'n', type: 'notiz', title: 'Ohne Zeitpunkt', at: 'ungültig' },
  ] };
  const tasks = [
    { id: 'neu', projectId: 'a', title: 'Kühlung testen', createdAt: '2026-03-20T08:00:00Z',
      done: true, due: '2026-03-23T09:00:00Z' },
    { id: 'fremd', projectId: 'b', title: 'Andere Aufgabe' },
    { id: 'gerät', title: 'Wartung' },
  ];
  const job = { id: 'neu', kind: 'test', name: 'Klemme', status: 'fertig', projectId: 'a',
    startedAt: '2026-03-20T06:00:00Z', finishedAt: '2026-03-20T07:30:00Z', result: 'erfolg',
    gramsUsed: 0, notes: 'Grat entfernen' };
  const prints = [job, { ...job, ignored: true }, { ...job, projectId: 'b' },
    { ...job, finishedAt: undefined, startedAt: undefined }];
  const before = structuredClone([p, tasks, prints]);
  const items = projektverlauf(p, tasks, prints);
  assert.deepEqual(items.map(i => i.key), ['t-neu', 'h-neu', 'p-neu', 'h-alt', 'h-n', 'notes']);
  assert.equal(items[0].at, tasks[0].createdAt);
  assert.match(items[0].detail, /erledigt/);
  assert.equal(items[4].at, undefined);
  assert.equal(items[5].at, undefined);
  assert.deepEqual(filtern(items, 'notizen', '  OEFFNUNG '), [items[5]]);
  assert.deepEqual(filtern(items, 'alle', 'mass'), [items[1]]);
  assert.deepEqual(filtern(items, 'drucke', 'grat'), [items[2]]);
  assert.match(items[2].detail, /0 g/);
  assert.deepEqual(filtern(items, 'aufgaben', 'grat'), []);
  assert.deepEqual(projektverlauf({ ...p, deletedAt: job.startedAt }, tasks, prints), []);
  assert.deepEqual(projektverlauf({ ...p, archivedAt: job.startedAt }, tasks, prints), items);
  assert.deepEqual(projektverlauf({ id: 'a', history: [], notes: '' }, [], []), []);
  assert.deepEqual([p, tasks, prints], before);
  // the line of a failed print says it once, as stored today and as stored until 12/2026 ("Druck Fehldruck: …"); both find their print
  const fehl = { ...job, result: 'fehldruck', gramsUsed: 4, booked: true, notes: undefined };
  for (const title of ['Fehldruck: Klemme', 'Druck Fehldruck: Klemme']) {
    const z = projektverlauf({ id: 'a', notes: '', history: [{ id: 'f', type: 'fehler', title, detail: '4 g verbraucht', at: fehl.finishedAt }] }, [], [fehl]);
    assert.deepEqual(z.map(i => [i.title, i.filter]), [['Fehldruck: Klemme', 'drucke']]);
  }
  assert.equal((await vite.ssrLoadModule('/src/lib/buchung.ts')).verlaufszeile(fehl).title, 'Fehldruck: Klemme');
  console.log('OK Tagebuch · echte Zeitpunkte, undatierte Notizen, Suche, Filter und Projektgrenzen');

  globalThis.fetch = () => { throw new Error('Unzulässige Netzabfrage'); };
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: {
    getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value),
    removeItem: key => memory.delete(key),
  } });
  const { useStore, journalDraftKey, taskDraftKey } = await vite.ssrLoadModule('/src/store.ts');
  const { internals } = await vite.ssrLoadModule('/src/lib/cloud.ts');
  const { tagebuchSchluessel } = await vite.ssrLoadModule('/src/ui/useProjektEntwurf.ts');
  const state = useStore.getState;
  const [a, b] = state().projects.filter(x => !x.deletedAt && !x.archivedAt);
  const first = () => state().projects.find(x => x.id === a.id);
  const ka = journalDraftKey(a.id);
  const kb = journalDraftKey(b.id);
  const task = taskDraftKey(a.id);
  const liveKey = () => tagebuchSchluessel(a.id, 12, false);
  assert.equal(liveKey(), null);
  internals.setPlace({ userId: 12, wid: 4 });
  const own = liveKey();
  assert(own);
  assert.equal(tagebuchSchluessel(a.id, 13, false), null);
  // nobody signed in: the browser's own workshop has a key of its own; an account that may still arrive has none yet
  const lokal = tagebuchSchluessel(a.id, undefined, false);
  assert(lokal && lokal !== ka);
  assert.equal(tagebuchSchluessel(a.id, undefined, false, true), null);
  assert.equal(tagebuchSchluessel(a.id, 12, true), ka);
  assert.equal(tagebuchSchluessel(a.id, undefined, true, true), ka);
  assert(!journalDraftKey('a:b').startsWith(journalDraftKey('a')));
  internals.setPlace({ userId: 12, wid: 5 });
  const other = liveKey();
  assert(other);
  assert.equal(new Set([ka, kb, task, own, other, lokal]).size, 6);
  internals.setPlace(null);
  assert.equal(liveKey(), null);
  state().setDraft(own, 'Eigene Werkstatt');
  state().setDraft(other, 'Weitere Werkstatt');
  state().setDraft(ka, 'Unveröffentlichte Idee');
  state().setDraft(kb, 'Anderes Projekt');
  state().setDraft(task, 'Aufgabenentwurf');
  assert(!state().exportJson().includes('Unveröffentlichte Idee'));
  state().addHistory(a.id, 'notiz', '  ', undefined, ka);
  state().addHistory(a.id, 'notiz', 'Falscher Schlüssel', undefined, kb);
  assert.equal(first(), a);
  for (const field of ['deletedAt', 'archivedAt']) {
    useStore.setState({ projects: [{ ...a, [field]: job.startedAt }, b] });
    state().addHistory(a.id, 'notiz', 'Zu spät', undefined, ka);
    assert.deepEqual(first().history, a.history);
    assert.equal(state().ui.drafts[ka], 'Unveröffentlichte Idee');
  }
  useStore.setState({ projects: [a, b] });
  state().addHistory(a.id, 'notiz', 'Foto hinzugefügt');
  assert.equal(state().ui.drafts[ka], 'Unveröffentlichte Idee');
  const events = [];
  const unsubscribe = useStore.subscribe(s => events.push([s.projects[0].history[0].title, s.ui.drafts[ka]]));
  state().addHistory(a.id, 'notiz', 'Sitzt jetzt', 'Bohrung versetzt', ka);
  unsubscribe();
  assert.deepEqual(events, [['Sitzt jetzt', undefined]]);
  const saved = JSON.parse(state().exportJson()).projects[0];
  assert.equal(saved.notes, a.notes);
  assert.equal(saved.history[0].detail, 'Bohrung versetzt');
  assert.equal(saved.history[1].title, 'Foto hinzugefügt');
  assert.equal(state().ui.drafts[kb], 'Anderes Projekt');
  assert.equal(state().ui.drafts[task], 'Aufgabenentwurf');
  console.log('OK Tagebuch · ein Speichervorgang, bestehende Notizen, Entwürfe und zwischenzeitlicher Abschluss');

  // Only local in-memory data. finishPrint records both a history event and a print result.
  for (const result of ['erfolg', 'fehldruck', 'nacharbeit']) {
    useStore.setState({ projects: [{ ...a, history: [], notes: '' }], devices: [], spools: [],
      tasks: [], prints: [{ ...job, projectId: a.id, status: 'läuft', result: undefined, booked: false }] });
    state().finishPrint(job.id, result, 17);
    const records = filtern(projektverlauf(first(), [], state().prints), 'drucke', '');
    assert.equal(records.length, 1, result);
    assert.match(records[0].detail, /17 g verbraucht · Grat/);
    const old = { ...state().prints[0], id: 'andere', finishedAt: '2000-01-01T00:00:00Z' };
    assert.equal(projektverlauf(first(), [], [old, ...state().prints]).length, 2);
  }
  state().purgeProject(a.id, own);
  assert.equal(state().ui.drafts[own], undefined);
  assert.equal(state().ui.drafts[other], 'Weitere Werkstatt');
  assert.equal(state().ui.drafts[task], undefined);
  assert.equal(state().ui.drafts[kb], 'Anderes Projekt');
  state().pauseUndo(state().ui.toast.id, true);
  console.log('OK Tagebuch · Buchungen erscheinen einmal, Entwürfe nach endgültigem Löschen entfernt');
} finally {
  await vite.close();
}
