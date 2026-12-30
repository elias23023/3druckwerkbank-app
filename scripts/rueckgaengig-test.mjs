// node scripts/rueckgaengig-test.mjs   „Rückgängig“ as a small stack: the pure rules (src/lib/rueckgaengig.ts), the store that uses
// them (undoable, undo: several steps, each one its own change, the right order, a change in between), and the one time on the
// screen of a hint with a step (src/lib/notice.ts: turnOf, spend). No browser, no account, no network.
import { createServer } from 'vite';
process.env.TZ = 'Europe/Vienna';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

const { unterschied, zurueck, merke, nachSatz, SCHRITTE_MAX } = await import('../src/lib/rueckgaengig.ts');

// ---- the pure rules ----
{
  const a = { id: 'a', n: 1 }, b = { id: 'b', n: 2 }, c = { id: 'c', n: 3 };
  const vor = { tasks: [a, b, c], shopping: [], settings: { theme: 'auto', ruhe: 1 } };
  // step 1 removes b, step 2 removes a
  const n1 = { ...vor, tasks: [a, c] }; const s1 = { label: 'b weg', teile: unterschied(['tasks', 'shopping', 'settings'], vor, n1) };
  const n2 = { ...n1, tasks: [c] }; const s2 = { label: 'a weg', teile: unterschied(['tasks', 'shopping', 'settings'], n1, n2) };
  ok('a step keeps only the lists it changed', s1.teile.length === 1 && s1.teile[0].key === 'tasks');
  ok('an action that changed nothing is no step', unterschied(['tasks', 'shopping'], vor, { ...vor }).length === 0);
  // the usual way: newest first
  let now = { ...n2, ...zurueck(s2, n2) };
  ok('newest first: step 2 back gives the list as step 1 left it (the same list, not a copy)', now.tasks === n1.tasks);
  now = { ...now, ...zurueck(s1, now) };
  ok('then step 1: the list from the beginning', now.tasks === vor.tasks);
  // the other order: step 1 goes back while step 2 stays
  let p = zurueck(s1, n2);
  ok('older first: b comes back, a stays removed', p && J(p.tasks.map((x) => x.id)) === J(['b', 'c']) && p.tasks[0] === b, J(p));
  p = zurueck(s2, { ...n2, ...p });
  ok('then the newer one: a comes back to its place in front', p && J(p.tasks.map((x) => x.id)) === J(['a', 'b', 'c']) && p.tasks[0] === a, J(p));
  // something else changed in between: another entry of the same list (live sync), a new entry
  const c2 = { id: 'c', n: 99 }, d = { id: 'd', n: 4 };
  p = zurueck(s2, { ...n2, tasks: [c2, d] });
  ok('another member changed c and added d meanwhile: a comes back, c and d stay as they are now', p && J(p.tasks) === J([a, c2, d]) && p.tasks[1] === c2, J(p));
  // the step's own entry was changed since
  const t0 = { tasks: [a, b] }, a1 = { id: 'a', n: 1, done: true }; const t1 = { tasks: [a1, b] };
  const haken = { label: 'a erledigt', teile: unterschied(['tasks'], t0, t1) };
  ok('a ticked entry goes back when another entry changed', J(zurueck(haken, { tasks: [a1, { id: 'b', n: 7 }] })?.tasks) === J([a, { id: 'b', n: 7 }]));
  ok('the ticked entry itself was changed since: the step cannot go back', zurueck(haken, { tasks: [{ ...a1, title: 'neu' }, b] }) === null);
  ok('the ticked entry was deleted since: the step cannot go back', zurueck(haken, { tasks: [b] }) === null);
  ok('an equal entry built anew (live sync, normalizeState) still counts as untouched', J(zurueck(haken, { tasks: [JSON.parse(J(a1)), b, d] })?.tasks) === J([a, b, d]));
  // an added entry (duplicate): taking it back removes it; gone already is fine; edited is a conflict
  const k0 = { projects: [a] }, kopie = { id: 'k', n: 1 }, k1 = { projects: [a, kopie] }; const dup = { label: 'Kopie', teile: unterschied(['projects'], k0, k1) };
  ok('an added entry goes when others changed', J(zurueck(dup, { projects: [{ id: 'a', n: 5 }, kopie] })?.projects) === J([{ id: 'a', n: 5 }]));
  ok('an added entry that is gone already: nothing left to do, no conflict', J(zurueck(dup, { projects: [{ id: 'a', n: 5 }] })?.projects) === J([{ id: 'a', n: 5 }]));
  ok('an added entry that was edited since stays: conflict', zurueck(dup, { projects: [a, { id: 'k', n: 2 }] }) === null);
  // a removed entry that is back by another hand
  ok('a removed entry that somebody else put back as it was: fine', J(zurueck(s1, { tasks: [a, c, b] })?.tasks) === J([a, c, b]));
  ok('a removed entry that is back with other content: conflict', zurueck(s1, { tasks: [a, c, { id: 'b', n: 8 }] }) === null);
  // settings: field by field
  const e0 = { settings: { theme: 'auto', ruhe: 1 } }, e1 = { settings: { theme: 'dunkel', ruhe: 1 } }; const st = { label: 'Thema', teile: unterschied(['settings'], e0, e1) };
  ok('settings: only the step\'s own field goes back', J(zurueck(st, { settings: { theme: 'dunkel', ruhe: 2 } })?.settings) === J({ theme: 'auto', ruhe: 2 }));
  ok('settings: its field was changed again: conflict', zurueck(st, { settings: { theme: 'hell', ruhe: 1 } }) === null);
  // order only
  const o0 = { tasks: [a, b, c] }, o1 = { tasks: [c, a, b] }; const ord = { label: 'Reihenfolge', teile: unterschied(['tasks'], o0, o1) };
  ok('a step that only reordered: the order comes back even when the list was rebuilt', J(zurueck(ord, { tasks: [c, a, b].map((x) => ({ ...x })) })?.tasks.map((x) => x.id)) === J(['a', 'b', 'c']));
  // a value without ids
  const w = { label: 'x', teile: unterschied(['seededAt'], { seededAt: 'a' }, { seededAt: 'b' }) };
  ok('a plain value: back when it is still the step\'s, conflict otherwise', zurueck(w, { seededAt: 'b' })?.seededAt === 'a' && zurueck(w, { seededAt: 'c' }) === null);
  // the stack and the words
  let stack = []; for (let i = 0; i < SCHRITTE_MAX + 3; i += 1) stack = merke(stack, { label: `s${i}`, teile: [] });
  ok(`the stack keeps the last ${SCHRITTE_MAX} steps (at least 5)`, SCHRITTE_MAX >= 5 && stack.length === SCHRITTE_MAX && stack[0].label === 's3' && stack.at(-1).label === `s${SCHRITTE_MAX + 2}`);
  ok('the words after a step', nachSatz(true, []) === 'Wiederhergestellt' && nachSatz(true, [s1]) === 'Wiederhergestellt. Davor: b weg' && nachSatz(false, []) === 'Inzwischen geändert: Rückgängig ist nicht mehr möglich' && /^Inzwischen geändert: .* Davor: b weg$/.test(nachSatz(false, [s1])));
}

// ---- one time on the screen for a hint with a step ----
{
  const { offer, dropNotice, currentNotice, renewNotice, turnOf, spend, NOTICE_MS, BACK_MS, CALM_STALE_MS } = await import('../src/lib/notice.ts');
  dropNotice();
  const id = offer('abgelehnt', 'Ansehen', () => {}); const n = currentNotice(); const t0 = n.born;
  ok('a fresh hint gets its whole time', turnOf(n, t0) === NOTICE_MS);
  spend(n, 3000);
  ok('covered after 5 s: it comes back for the 3 s that are left, not for 8 s again', turnOf(n, t0 + 9000) === 3000);
  spend(n, 400);
  ok(`nearly over when covered: it comes back for ${BACK_MS} ms, long enough to read`, turnOf(n, t0 + 9000) === BACK_MS);
  ok('a pressing hint is never dropped for its age', turnOf(n, t0 + 10 * 60_000) === BACK_MS);
  renewNotice(id);
  ok('"Ansehen" could not be taken (a sheet asked first): the hint stays for its whole time again', currentNotice().left === NOTICE_MS && currentNotice() !== n);
  const q = offer('Mara hat 2 Einträge geändert', 'Ansehen', () => {}, true), leise = [currentNotice()].concat([]);
  ok('a quiet one waits behind the pressing one', currentNotice().id === id && leise.length === 1);
  { dropNotice(id); const m = currentNotice(); m.born = Date.now() - CALM_STALE_MS - 1000; renewNotice(q); ok('a quiet hint whose step had to wait for a sheet stays too, however old it is', turnOf(currentNotice()) === NOTICE_MS); dropNotice(); }
  dropNotice(); offer('x', 'Ansehen', () => {}); const id2 = currentNotice().id, q2 = offer('Mara hat 2 Einträge geändert', 'Ansehen', () => {}, true);
  dropNotice(id2);
  ok('its turn in time: it shows', currentNotice()?.id === q2 && turnOf(currentNotice(), currentNotice().born + CALM_STALE_MS - 1) === NOTICE_MS);
  ok('a quiet one older than 20 s is not said any more', turnOf(currentNotice(), currentNotice().born + CALM_STALE_MS + 1) === 0);
  dropNotice();
  // a quiet one that grew old while it waited is passed over when the one before it goes
  const p1 = offer('dringend', 'Ansehen', () => {}); offer('alt', 'Ansehen', () => {}, true);
  const real = Date.now; Date.now = () => real() + CALM_STALE_MS + 1000;
  try { dropNotice(p1); ok('a quiet hint that waited too long is passed over', currentNotice() === null, J(currentNotice())); } finally { Date.now = real; }
  dropNotice();
}

// ---- the store ----
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore } = await vite.ssrLoadModule('/src/store.ts');
  const st = () => useStore.getState();
  const kauf = (id) => ({ id, title: id, done: false });
  const aufgabe = (id) => ({ id, title: id, kind: 'sonstiges', done: false, createdAt: new Date().toISOString() });
  const frisch = () => { st().toast('neu'); useStore.setState({ shopping: ['ABS Grau 1 kg', 'M3 Einpressmuttern', 'Kleber', 'Düse', 'PTFE', 'Lager', 'Schrauben'].map(kauf), tasks: ['t1', 't2', 't3'].map(aufgabe) }); };
  const liste = () => st().shopping.map((x) => x.id);

  // BQ1: the survey's case
  frisch();
  st().deleteShopping('ABS Grau 1 kg'); st().deleteShopping('M3 Einpressmuttern');
  ok('two removals: the hint offers „Rückgängig“ and says it holds 2 steps', st().ui.toast?.undo && st().ui.toast.steps === 2, J(st().ui.toast));
  st().undo();
  ok('first „Rückgängig“: the second one is back, the hint still offers the first', liste().includes('M3 Einpressmuttern') && !liste().includes('ABS Grau 1 kg') && st().ui.toast?.undo && /^Wiederhergestellt\. Davor: /.test(st().ui.toast.text) && !st().ui.toast.steps, J(st().ui.toast));
  st().undo();
  ok('second „Rückgängig“: both are back, in their old order (the survey: the first one was lost)', J(liste().slice(0, 3)) === J(['ABS Grau 1 kg', 'M3 Einpressmuttern', 'Kleber']) && st().ui.toast?.text === 'Wiederhergestellt' && !st().ui.toast.undo, J([liste(), st().ui.toast]));
  st().undo();
  ok('a third „Rückgängig“ does nothing', liste().length === 7);

  // five steps over two lists, all the way back
  frisch(); const vorher = J([st().shopping, st().tasks]);
  st().deleteShopping('Kleber'); st().deleteTask('t2'); st().deleteShopping('Düse'); st().toggleTask('t1'); st().deleteShopping('PTFE');
  ok('five steps: the hint counts 5', st().ui.toast?.steps === 5 && st().tasks.find((t) => t.id === 't1')?.done === true, J(st().ui.toast));
  for (let i = 0; i < 5; i += 1) st().undo();
  ok('five times „Rückgängig“: everything is as before', J([st().shopping, st().tasks]) === vorher && !st().ui.toast?.undo);

  // something else changed in between (live sync, an own edit elsewhere)
  frisch();
  st().deleteShopping('Kleber');
  useStore.setState({ shopping: [...st().shopping.map((x) => (x.id === 'Lager' ? { ...x, title: 'Lager 608' } : x)), kauf('Neu von Mara')] });
  st().deleteTask('t3');
  st().undo(); st().undo();
  ok('another entry of the list changed between the steps: both steps still go back, the other change stays', liste().includes('Kleber') && liste().includes('Neu von Mara') && st().shopping.find((x) => x.id === 'Lager').title === 'Lager 608' && st().tasks.some((t) => t.id === 't3'), J(liste()));
  ok('(the removed entry is back at its old place)', liste().indexOf('Kleber') === 2, J(liste()));

  // the step's own entry was changed since: said, and the older step is still offered
  frisch();
  st().deleteShopping('Kleber'); st().toggleTask('t1');
  useStore.setState({ tasks: st().tasks.map((t) => (t.id === 't1' ? { ...t, title: 'von jemand anderem umbenannt' } : t)) });
  st().undo();
  ok('its own entry was changed meanwhile: „Inzwischen geändert“, nothing is thrown away, the older step stays on offer', /^Inzwischen geändert/.test(st().ui.toast?.text ?? '') && st().ui.toast.undo && st().tasks.find((t) => t.id === 't1').title === 'von jemand anderem umbenannt' && st().tasks.find((t) => t.id === 't1').done, J(st().ui.toast));
  st().undo();
  ok('the older step goes back all the same', liste().includes('Kleber') && st().ui.toast?.text === 'Wiederhergestellt');

  // the hint names what went: with several steps "Aufgabe gelöscht" alone does not say what comes back
  frisch(); st().deleteTask('t1');
  ok('the hint names the task', st().ui.toast?.text === '„t1“ gelöscht', J(st().ui.toast));
  st().deleteShopping('Kleber');
  ok('the hint names the entry of the list', st().ui.toast?.text === '„Kleber“ von der Einkaufsliste entfernt', J(st().ui.toast));

  // the live sync lays the same workshop in anew (every entry a new object, the fields in another order): the step still goes back;
  // another workshop comes into the store: the steps of the one before are gone, nothing of it comes back into this one
  const stand = () => { const s = st(); return JSON.parse(J({ version: 1, projects: s.projects, devices: s.devices, spools: s.spools, tasks: s.tasks.map((t) => Object.fromEntries(Object.entries(t).reverse())), prints: s.prints, reports: s.reports, appointments: s.appointments, shopping: s.shopping, settings: s.settings, energy: s.energy })); };
  frisch(); st().applyLive(stand()); st().toggleTask('t1'); st().applyLive(stand()); st().undo();   // (first once: entries as they come through the app's door)
  ok('the same workshop laid in anew by the sync: the ticked task still goes back', st().tasks.find((t) => t.id === 't1')?.done === false && st().ui.toast?.text === 'Wiederhergestellt', J(st().ui.toast));
  frisch(); st().deleteTask('t1'); st().deleteShopping('Kleber'); st().applyLive({ ...stand(), tasks: [aufgabe('fremd')], shopping: [] }, true);
  ok('another workshop: the offer is gone with its hint', !st().ui.toast, J(st().ui.toast)); st().undo();
  ok('... and „Rückgängig“ puts nothing of the old one into it', J(st().tasks.map((t) => t.id)) === J(['fremd']) && liste().length === 0, J([st().tasks, liste()]));
  frisch(); st().deleteTask('t1'); st().applyCloudState({ ...stand(), tasks: [] }); st().undo();
  ok('the copy was replaced as a whole (signed out, a backup taken): the same', st().tasks.length === 0 && !st().ui.toast?.undo);

  // a plain hint ends the offer, as before
  frisch();
  st().deleteShopping('Kleber'); st().toast('Gespeichert'); st().undo();
  ok('a plain hint in between ends the offer (the button is gone): nothing comes back', !liste().includes('Kleber'));

  // more than the stack holds
  frisch();
  for (const id of ['t1', 't2', 't3']) st().deleteTask(id);
  for (const id of [...liste()]) st().deleteShopping(id);
  ok(`ten steps: the hint holds the last ${SCHRITTE_MAX}`, st().ui.toast?.steps === SCHRITTE_MAX, J(st().ui.toast));
  for (let i = 0; i < 12; i += 1) st().undo();
  ok('all of them taken back: the shopping list is whole again, the two oldest steps (two tasks) fell out and stay done', liste().length === 7 && st().tasks.length === 1, J([liste().length, st().tasks.length]));
} finally { await vite.close(); }

console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
