#!/usr/bin/env node
// The sync, told as stories (scripts/geschichten/): first the ones that once lost something, by hand and short, then a fixed portion of
// random ones. Real store, real sync, no browser, no server, no waiting.   node scripts/geschichten-test.mjs [part of a title]
// Another state of the repository: WURZEL=<copy> node scripts/geschichten-test.mjs
import strict from 'node:assert/strict'; import { Device, Window, World } from './geschichten/welt.mjs'; import { ACTIONS, LISTS, play, project, spool, START, story, task } from './geschichten/stories.mjs'; import { rng } from './geschichten/welt.mjs';
/** (what comes out of a window has the arrays of its own sandbox) */
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); const assert = { ok: strict.ok, equal: strict.equal, deepEqual: (a, b, m) => strict.deepEqual(plain(a), plain(b), m) };
let n = 0, bad = 0; const only = process.argv[2];
const test = async (title, fn) => { if (only && !title.includes(only)) return; try { await fn(); n += 1; console.log(`OK  ${title}`); } catch (e) { bad += 1; console.log(`FAILED  ${title}\n        ${String(e.message).split('\n').slice(0, 6).join('\n        ')}`); } };
/** One workshop (7), two devices A and B, unless told otherwise. */
async function world({ lists = START(), shared = false, start = true, seed = 1 } = {}) {
  const w = new World(seed); w.server.fill(7, lists); const one = new Device(); const a = new Window(w, 1, one, 'A'), b = new Window(w, shared ? 1 : 2, shared ? one : new Device(), 'B');
  if (start) { a.start(); b.start(); await w.rest(8); } return { w, a, b, at: (id, c) => w.server.values(7, c).find((x) => x.id === id) };
}
const rename = (x, id, title) => x.app.useStore.setState((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, title } : t)) }));
const titles = (w, id = 7) => w.server.values(id, 'tasks').map((t) => t.title).sort();
const notes = (d) => [...d.store.keys()].filter((k) => k.startsWith('3druckwerkbank:offen:'));

await test('two windows start at the same moment on a new device: nothing is deleted', async () => { const { w } = await world({ shared: true }); await w.rest(20); assert.equal(w.server.values(7, 'spools').length, 3); assert.deepEqual(titles(w), ['t1', 't2']); });
await test('two windows start together the next morning: the change of the phone stays', async () => {
  const { w, a, b } = await world({ shared: true }); a.close(); b.close();
  const phone = new Window(w, 1, new Device(), 'P'); phone.start(); await w.rest(6); rename(phone, 't1', 'Vom Handy'); phone.state.addTask({ title: 'Neu am Handy', kind: 'allgemein' }); phone.state.deleteTask('t2'); await w.rest(6);
  a.reopen(); b.reopen(); await w.rest(20); assert.deepEqual(titles(w), ['Neu am Handy', 'Vom Handy']); assert.deepEqual(a.state.tasks.map((t) => t.title).sort(), titles(w));
});
await test('typed and closed at once, the other window goes on: the entry is not lost', async () => {
  const { w, a, b } = await world({ shared: true }); rename(a, 't1', 'Gerade noch'); a.close(); await w.rest(0.3); rename(b, 't2', 'Danach'); await w.rest(8);
  assert.deepEqual(titles(w), ['Danach', 'Gerade noch']); assert.deepEqual(b.state.tasks.map((t) => t.title).sort(), titles(w)); assert.deepEqual(notes(a.device), []);
});
await test('the same without a network, the other window changes something afterwards: both are sent later', async () => {
  const { w, a, b } = await world({ shared: true }); a.goOffline(); b.goOffline(); rename(a, 't1', 'Offline A'); await w.rest(5); a.close(); await w.rest(1); rename(b, 't2', 'Offline B'); await w.rest(30);
  assert.equal(b.state.tasks.find((t) => t.id === 't1').title, 'Offline A', 'the window that stays shows it at once'); b.goOnline(); await w.rest(20); assert.deepEqual(titles(w), ['Offline A', 'Offline B']); assert.deepEqual(notes(a.device), []);
});
await test('both closed without a network, both opened again: both are sent', async () => {
  const { w, a, b } = await world({ shared: true }); a.goOffline(); b.goOffline(); rename(a, 't1', 'A'); rename(b, 't2', 'B'); await w.rest(5); a.close(); b.close(); await w.rest(60); b.reopen(); await w.rest(2); b.goOnline(); await w.rest(20); assert.deepEqual(titles(w), ['A', 'B']);
});
await test('closed offline, opened offline, changed again: the note of before does not put the older word back', async () => {
  const { w, a } = await world(); a.goOffline(); rename(a, 't1', 'Erst'); await w.rest(5); a.close(); a.reopen(); await w.rest(3); rename(a, 't1', 'Dann'); await w.rest(5); a.goOnline(); await w.rest(15); assert.deepEqual(titles(w), ['Dann', 't2']);
});
await test('two windows in different workshops: none replaces the other one', async () => {
  const { w, a, b } = await world({ shared: true }); w.server.fill(8, { tasks: [task('x1'), task('x2')], spools: [spool('x-r')] });
  void b.app.live.start(1); await w.rest(4); void b.app.live.switchWorkshop(8); await w.rest(8); assert.deepEqual(b.state.tasks.map((t) => t.id).sort(), ['x1', 'x2']);
  rename(a, 't1', 'In 7'); await w.rest(5); rename(b, 'x1', 'In 8'); await w.rest(5); rename(a, 't2', 'Noch einmal in 7'); await w.rest(0.2); a.close(); b.close(); a.reopen(); b.reopen(); await w.rest(20);
  assert.deepEqual(titles(w), ['In 7', 'Noch einmal in 7']); assert.deepEqual(titles(w, 8), ['In 8', 'x2']); assert.equal(w.server.values(8, 'spools').length, 1); assert.equal(w.server.values(7, 'spools').length, 3);
});
await test('"Rückgängig" after a lost answer holds', async () => {
  const { w, a, b, at } = await world(); a.loseAnswers = 1; a.state.bookConsumption('r1', 40); await w.rest(1.5); a.state.undo(); await w.rest(60); assert.equal(at('r1', 'spools').remainingGrams, 5000); assert.equal(b.state.spools.find((x) => x.id === 'r1').remainingGrams, 5000);
  a.loseAnswers = 1; a.state.deleteTask('t2'); await w.rest(1.5); a.state.undo(); await w.rest(60); assert.ok(at('t2', 'tasks'), 'the deleted task is back in the account'); assert.ok(b.state.tasks.some((t) => t.id === 't2'));
});
await test('a change of somebody else during the own save arrives without another touch', async () => {
  for (let seed = 1; seed <= 12; seed += 1) { const { w, a, b } = await world({ seed }); rename(a, 't1', 'A'); await w.rest(0.06 * seed / 2); rename(b, 't2', 'B'); await w.rest(12); assert.deepEqual([a, b].map((x) => x.state.tasks.map((t) => t.title).sort().join()), ['A,B', 'A,B'], `seed ${seed}`); }
});
await test('an answer that comes late never puts an older value over a newer one', async () => {
  for (let seed = 1; seed <= 20; seed += 1) { const w = new World(seed, { slow: 12 }); w.server.fill(7, START()); const a = new Window(w, 1, new Device(), 'A'), b = new Window(w, 2, new Device(), 'B'); a.start(); b.start(); await w.rest(15);
    for (let i = 0; i < 4; i += 1) { rename(b, 't2', `B${i}`); await w.rest(0.4); rename(a, 't1', `A${i}`); await w.rest(1 + (seed % 5) * 0.4); } await w.rest(30); assert.deepEqual([titles(w), a.state.tasks.map((t) => t.title).sort(), b.state.tasks.map((t) => t.title).sort()], Array(3).fill(['A3', 'B3']), `seed ${seed}`); }
});
await test('typed and closed at once: it is in the account, without opening the app again', async () => { const { w, a, b } = await world(); rename(a, 't1', 'Noch schnell'); await w.rest(0.1); a.close(); await w.rest(5); assert.deepEqual(titles(w), ['Noch schnell', 't2']); assert.ok(b.state.tasks.some((t) => t.title === 'Noch schnell')); });
await test('typed while a save is under way, and closed: in the account as well', async () => { const { w, a } = await world(); rename(a, 't1', 'Eins'); await w.rest(0.75); rename(a, 't2', 'Zwei'); a.close(); await w.rest(5); assert.deepEqual(titles(w), ['Eins', 'Zwei']); });
await test('ended by the phone within a second of a change: the booking of the other device still counts', async () => {
  const { w, a, b, at } = await world(); a.state.upsertSpool({ ...a.state.spools[0], label: 'Umbenannt' }); a.state.bookConsumption('r1', 40); await w.rest(0.2); a.kill(); b.state.bookConsumption('r1', 60); await w.rest(5); a.reopen(); await w.rest(15); assert.equal(at('r1', 'spools').remainingGrams, 4900); assert.equal(at('r1', 'spools').label, 'Umbenannt');
});
await test('the last line of a list taken away here, another one added there', async () => {
  const lists = START(); lists.projects = [project('p1', { milestones: [{ id: 'm1', title: 'eins', done: false, order: 0 }] })]; const { w, a, b, at } = await world({ lists }); a.goOffline(); b.goOffline();
  a.app.useStore.setState((s) => ({ projects: s.projects.map((p) => ({ ...p, milestones: [] })) })); b.state.addMilestone('p1', 'zwei'); await w.rest(3); a.goOnline(); await w.rest(10); b.goOnline(); await w.rest(20); assert.deepEqual(at('p1', 'projects').milestones.map((m) => m.title), ['zwei']);
});
await test('the copy goes with the account: no note, no record, no mark stays', async () => {
  const { w, a, b } = await world({ shared: true }); a.goOffline(); b.goOffline(); rename(a, 't1', 'Privat'); await w.rest(3); b.kill(); a.close(); assert.equal(notes(a.device).length, 1); a.reopen(); await w.rest(1); a.app.cloud.clearDeviceCopy(true); await w.rest(2);
  assert.deepEqual(notes(a.device), []); assert.equal(a.device.store.has('3druckwerkbank:live'), false); assert.ok(![...a.device.store.values()].some((v) => v.includes('Privat')));
});
await test('a clock five hours slow: a print booked before the weighing does not go off the scales\' number', async () => {
  const { w, a, b, at } = await world(); b.clockOff = -5 * 3600e3; b.reopen(); await w.rest(6); b.goOffline(); a.state.bookConsumption('r1', 300); await w.rest(60); b.state.upsertSpool({ ...b.state.spools.find((x) => x.id === 'r1'), remainingGrams: 4000 }); await w.rest(5); b.goOnline(); await w.rest(20); assert.equal(at('r1', 'spools').remainingGrams, 4000);
});

// ---- runde 5, second look (sync-1 to sync-8) ----
const spoolOf = (x, id) => x.state.spools.find((y) => y.id === id), projectOf = (x, id) => x.state.projects.find((y) => y.id === id);
await test('changed without a network, then the last change is the same on both devices: what was done before it stays', async () => {
  for (const later of [1, 3]) { const { w, a, b, at } = await world(); b.goOffline(); await w.rest(1); b.state.setNotes('p1', 'Düse 0,6'); await w.rest(later); b.state.toggleFavorite('p1'); await w.rest(5); a.state.toggleFavorite('p1'); await w.rest(20); b.goOnline(); await w.rest(30); assert.deepEqual([at('p1', 'projects').notes, at('p1', 'projects').favorite, projectOf(b, 'p1').notes], ['Düse 0,6', true, 'Düse 0,6'], `${later} s`); }
  { const { w, a, b, at } = await world(); b.goOffline(); await w.rest(1); b.state.upsertSpool({ ...spoolOf(b, 'r1'), brand: 'Prusament' }); await w.rest(3); b.state.bookConsumption('r1', 40); await w.rest(3); b.state.upsertSpool({ ...spoolOf(b, 'r1'), location: 'Regal 2' }); await w.rest(5); a.state.upsertSpool({ ...spoolOf(a, 'r1'), location: 'Regal 2' }); await w.rest(20); b.goOnline(); await w.rest(30);
    const s = at('r1', 'spools'); assert.deepEqual([s.brand, s.location, s.remainingGrams, s.handBookings.length], ['Prusament', 'Regal 2', 4960, 1]); }
});
await test('the spool changed under way without a network, and the time of the print runs out on both devices: the change stays', async () => {
  const lists = START(); lists.prints = [{ id: 'pr1', name: 'x', kind: 'final', printerId: 'd1', spoolId: 'r1', status: 'läuft', startedAt: '2026-12-28T07:50:00.000Z', estimatedMinutes: 20, gramsPlanned: 100, queueOrder: 0 }]; lists.spools[0].reservedGrams = 100; lists.spools[1].reservedGrams = 0; lists.devices[0].status = 'druckt'; lists.devices[1].status = 'bereit';
  const { w, a, b, at } = await world({ lists }); b.goOffline(); await w.rest(60); b.state.switchSpool('pr1', { to: 'r3', grams: 60 }); await w.rest(15 * 60); for (const x of [b, a]) { x.state.tickPrints(w.t); await w.rest(5); } assert.ok(at('pr1', 'prints').resultDue); b.goOnline(); await w.rest(30);
  assert.deepEqual(at('pr1', 'prints').parts?.map((x) => [x.spoolId, x.grams]), [['r1', 60], ['r3', 40]]); assert.deepEqual(['r1', 'r3'].map((id) => at(id, 'spools').reservedGrams), [60, 40]); assert.deepEqual(['r1', 'r3'].map((id) => spoolOf(a, id).reservedGrams), [60, 40]);
});
await test('both write another note, one without a network: the own one stays, whether the browser knows it has no network or not', async () => {
  for (const dark of [true, false]) { const { w, a, b, at } = await world(); w.dark = dark; b.goOffline(); await w.rest(1); b.state.setNotes('p1', 'Werkstatt'); await w.rest(5); a.state.setNotes('p1', 'Küche'); await w.rest(20); b.goOnline(); await w.rest(20); assert.equal(at('p1', 'projects').notes, 'Werkstatt'); assert.equal(projectOf(a, 'p1').notes, 'Werkstatt'); }
});
await test('from tab to tab and back without a network: what was typed last stands', async () => {
  for (let seed = 1; seed <= 12; seed += 1) for (const dark of [true, false]) { const { w, a, b, at } = await world({ shared: true, seed }); w.dark = dark; a.goOffline(); b.goOffline(); await w.rest(1); a.state.setNotes('p1', 'eins'); await w.rest(5); a.show(false); await w.rest(4); b.show(false); a.show(true); await w.rest(1); a.state.setNotes('p1', 'eins zwei'); await w.rest(5); a.goOnline(); b.goOnline(); await w.rest(30);
    assert.deepEqual([at('p1', 'projects').notes, projectOf(a, 'p1').notes, projectOf(b, 'p1').notes, notes(a.device).length], ['eins zwei', 'eins zwei', 'eins zwei', 0], `seed ${seed}`); }
});
await test('a hidden tab the phone kills: the other tab takes over what it had not sent, at once', async () => {
  const { w, a, b } = await world({ shared: true }); a.goOffline(); b.goOffline(); rename(a, 't1', 'Im Keller'); await w.rest(5); a.show(false); await w.rest(3); assert.equal(b.state.tasks.find((t) => t.id === 't1').title, 't1', 'it lives and keeps its change'); a.kill(); await w.rest(1); assert.equal(b.state.tasks.find((t) => t.id === 't1').title, 'Im Keller'); b.goOnline(); await w.rest(20); assert.deepEqual(titles(w), ['Im Keller', 't2']); assert.deepEqual(notes(a.device), []);
});
await test('typed without a network in one workshop, another one is opened first: it waits for its own', async () => {
  for (const how of ['restart', 'switch']) { const { w, a } = await world(); w.server.fill(8, { projects: [project('q1')], spools: [spool('q2')] }); const own = (k) => w.server.workshop(8).items.get(k).value;
    void a.app.live.loadWorkshops(); await w.rest(1); void a.app.live.switchWorkshop(8); await w.rest(5); a.goOffline(); await w.rest(1); a.state.setNotes('q1', 'offline'); a.state.bookConsumption('q2', 40); await w.rest(3); a.close(); a.offline = false; a.device.store.set('3druckwerkbank:werkstatt:1', '7'); a.reopen(); await w.rest(10); assert.equal(a.state.projects.length, 2); assert.equal(own('projects/q1').notes, '');
    if (how === 'switch') void a.app.live.switchWorkshop(8); else { a.close(); a.device.store.set('3druckwerkbank:werkstatt:1', '8'); a.reopen(); } await w.rest(20); assert.deepEqual([own('projects/q1').notes, own('spools/q2').remainingGrams, notes(a.device).length], ['offline', 4960, 0], how); }
});
await test('"Rückgängig" on a slow line soon after opening: it stays undone', async () => {
  for (const [early, act] of [[1.2, (s) => s.toggleTask('t1')], [1.2, (s) => s.finishPrint('pr0', 'erfolg')], [1.2, (s) => s.deleteTask('t1')], [2.5, (s) => s.bookConsumption('r1', 40)]]) for (let seed = 1; seed <= 20; seed += 1) {
    const w = new World(seed, { slow: 8 }); w.server.fill(7, START()); const a = new Window(w, 1, new Device(), 'A'); a.start(); await w.rest(10); a.close(); await w.rest(2); a.reopen(); await w.rest(early); act(a.state); await w.rest(1); a.state.undo(); await w.rest(60);
    const at = (id, c) => w.server.values(7, c).find((x) => x.id === id); assert.deepEqual([at('t1', 'tasks')?.done, at('pr0', 'prints').status, at('r1', 'spools').remainingGrams, at('d2', 'devices').hoursTotal], [false, 'läuft', 5000, 100], `seed ${seed}, ${early} s`); a.kill(); }
});
await test('booked and closed at once, the phone books another print and deletes the empty spool: the hours count once', async () => {
  for (const later of [0, 5]) for (const result of ['erfolg', 'fehldruck']) { const { w, a, b, at } = await world(); a.state.finishPrint('pr0', result); a.close(); await w.rest(10); b.state.enterPastPrint({ name: 'x', kind: 'final', printerId: 'd2', parts: [{ spoolId: 'r1', grams: 30 }], minutes: 60, endedAt: new Date(w.t - 60e3).toISOString(), result: 'erfolg' }); await w.rest(later); b.state.deleteSpool('r2'); await w.rest(20); a.reopen(); await w.rest(30); assert.deepEqual([at('d2', 'devices').hoursTotal, at('r2', 'spools'), at('r1', 'spools').remainingGrams], [102, undefined, 4970], `${later} s, ${result}`); }
});
await test('the answer to a booking is lost, and the phone takes the print out again (or deletes its spool): it does not come back', async () => {
  { const { w, a, b, at } = await world(); a.loseAnswers = 1; a.state.finishPrint('pr0', 'erfolg'); await w.rest(0.9); a.goOffline(); await w.rest(10); b.state.removePrint('pr0'); await w.rest(20); a.goOnline(); await w.rest(20); assert.deepEqual([at('pr0', 'prints'), at('d2', 'devices').hoursTotal, at('r2', 'spools').remainingGrams, a.state.prints.length], [undefined, 100, 5000, 0]); }
  { const { w, a, b, at } = await world(); a.loseAnswers = 1; a.state.finishPrint('pr0', 'erfolg'); await w.rest(0.9); a.goOffline(); await w.rest(10); b.state.deleteSpool('r2'); await w.rest(20); a.goOnline(); await w.rest(20); assert.deepEqual([at('r2', 'spools'), at('pr0', 'prints').spoolId, at('d2', 'devices').hoursTotal, a.state.spools.length], [undefined, undefined, 101, 2]); }
  { const { w, a, b, at } = await world(); a.goOffline(); a.state.bookConsumption('r2', 30); await w.rest(5); b.state.deleteSpool('r2'); await w.rest(20); a.goOnline(); await w.rest(20); assert.equal(at('r2', 'spools')?.remainingGrams, 4970, 'changed without a network: it comes back'); }
});
await test('a clock two hours fast and a booking before the first answer: what the phone books after a weighing still goes off', async () => {
  const { w, a, b, at } = await world({ start: false }); a.clockOff = 2 * 3600e3; a.offline = true; a.reopen(); b.start(); await w.rest(5); a.offline = false; a.reopen(); await w.rest(8); a.close(); a.offline = true; a.reopen(); await w.rest(2); a.state.bookConsumption('r3', 5); await w.rest(5); a.goOnline(); await w.rest(20);
  a.goOffline(); await w.rest(1); a.state.upsertSpool({ ...spoolOf(a, 'r1'), remainingGrams: 800 }); await w.rest(600); b.state.bookConsumption('r1', 40); await w.rest(10); a.goOnline(); await w.rest(30); assert.equal(at('r1', 'spools').remainingGrams, 760);
});
await test('a tab of an old build writes its workshop over the one here: the account stays as it is', async () => {
  const KEY = '3druckwerkbank:echt:v1', { w, a, b, at } = await world(); a.close(); const store = a.device.store, old = store.get(KEY).replace(/^\{"gehoert":\{[^{}]*\},/, '{'); a.reopen(); await w.rest(6);
  a.state.setNotes('p2', 'Abend'); a.state.bookConsumption('r1', 60); a.state.addTask({ title: 'neu', kind: 'allgemein' }); a.state.deleteTask('t2'); await w.rest(5); a.close(); store.set(KEY, old);
  a.offline = true; a.reopen(); await w.rest(5); a.close(); a.offline = false; /* (once more without a network in between) */ a.reopen(); await w.rest(20);
  for (const s of [{ get: at, titles: titles(w) }, { get: (id, c) => a.state[c].find((x) => x.id === id), titles: a.state.tasks.map((t) => t.title).sort() }]) assert.deepEqual([s.get('p2', 'projects').notes, s.get('r1', 'spools').remainingGrams, s.titles], ['Abend', 4940, ['neu', 't1']]);
  assert.ok(JSON.parse(store.get('3druckwerkbank:sicherung') ?? store.get([...store.keys()].find((k) => store.get(k).includes('Ein Tab der alten Version'))) ?? 'null'), 'the other state is kept'); rename(b, 't1', 'weiter'); await w.rest(5); assert.ok(a.state.tasks.some((t) => t.title === 'weiter'));
  // the first start of this build after an old one: its record says nothing of a mark, and it is believed
  a.close(); store.set(KEY, store.get(KEY).replace(/^\{"gehoert":\{[^{}]*\},/, '{').replace('"weiter"', '"offline im alten"')); store.set('3druckwerkbank:live', store.get('3druckwerkbank:live').replace('"marke":1,', '')); a.reopen(); await w.rest(20); assert.ok(titles(w).includes('offline im alten'));
});

// ---- the random ones: the same every time ----
const batch = (title, from, to, opt, steps = 14) => test(title, async () => { const wrong = []; for (let seed = from; seed <= to; seed += 1) { const { faults } = await play(story(seed, steps, opt), { ...opt, seed }); if (faults.length) wrong.push(`seed ${seed}: ${faults[0].kind}: ${faults[0].what.slice(0, 160)}`); } assert.deepEqual(wrong, []); });
await batch('two devices, 120 stories', 1, 120, {});
await batch('two windows of one browser, 120 stories', 1, 120, { shared: true });
await batch('two windows and a second device, started one after the other, 60 stories', 1, 60, { shared: true, windows: 3, apart: 0.3 }, 16);
await batch('from tab to tab in one browser, 60 stories', 1, 60, { shared: true, tabs: true });
await batch('the same, and the browser knows that it has no network, 40 stories', 61, 100, { shared: true, tabs: true, dark: true });
// Found by the random ones: an answer that comes after a load which was quicker, and a deletion that meets a correction.
await batch('an answer slower than the load beside it: nothing is counted twice, seed 919', 919, 919, { shared: true, slow: 8 });
await batch('three devices book the same print within a second, seed 748', 748, 748, { windows: 3, shared: true, tabs: true, dark: true });
await batch('... and nothing goes on waiting for ever, seed 1075', 1075, 1075, { shared: true });
await batch('the same with three devices, seed 147', 147, 147, { windows: 3, shared: true, tabs: true, dark: true });
await batch('a print taken out in one window and corrected in the other one, seed 387', 387, 387, { shared: true, slow: 8 });
await batch('a print planned, taken back and the window closed, seed 1783', 1783, 1783, { shared: true });
await batch('a slow line, 80 stories', 1, 80, { slow: 8 });
await batch('two clocks seven hours apart, 60 stories', 1, 60, { clocks: [0, -7] });
// (these seeds each lost something once: a print booked on both sides, a note from a window that knew more, a save without an answer)
await batch('two windows on a slow line, 90 stories', 118, 207, { shared: true, slow: 8 });
await batch('the same, 50 stories', 620, 669, { shared: true, slow: 8 });
await batch('three windows started together, 40 stories', 808, 847, { shared: true, windows: 3 }, 18);
// (and these a number that did not fit the prints: grams, a reservation, a printer that says "bereit" while it prints. Prints only, one device closes at once)
const PRINTS = ['book', 'weigh', 'plan', 'begin', 'finish', 'cancel', 'change', 'colours', 'swap', 'correct', 'remove', 'past', 'clock', 'undo'];
for (const seed of [20314, 20684, 21191, 21346, 21969]) await batch(`prints, two devices, seed ${seed}`, seed, seed, { only: PRINTS });
for (const seed of [30151, 30786, 30817]) await batch(`prints, two windows, seed ${seed}`, seed, seed, { only: PRINTS, shared: true });
// The pair a build before 31.12.2026 left behind (no mark in the workshop, none in the record, no bases; a spool says the text of its slot),
// and the first start of this build comes without a network: what the reading rewrites is no change of this browser, whatever is done next.
for (const note of [true, false]) await test(`a workshop stored by an older build, first opened offline, ${note ? 'the rewritten spool gets a note' : 'something else is changed'}: the booking of the other device stands`, async () => {
  const w = new World(11), lists = START(), OLD = 'ams Slot 1'; lists.spools[0].location = OLD; lists.devices.find((d) => d.id === 'ams').slots[0].spoolId = 'r1'; w.server.fill(7, lists); w.server.workshop(7).personal = 1;
  const dp = new Device(), phone = new Window(w, 1, dp, 'H'); phone.start(); await w.rest(10); phone.close(); await w.rest(2);
  const KEY = '3druckwerkbank:echt:v1', REC = '3druckwerkbank:live', st = JSON.parse(dp.store.get(KEY).replace(/^\{"gehoert":\{[^{}]*\},/, '{')), sp = st.state.spools.find((x) => x.id === 'r1'); sp.location = OLD; dp.store.set(KEY, JSON.stringify(st));
  const rec = JSON.parse(dp.store.get(REC)); rec.hashes['spools/r1'] = phone.app.cloud.internals.hash(JSON.stringify(sp)); delete rec.bases; delete rec.marke; dp.store.set(REC, JSON.stringify(rec)); w.server.workshop(7).items.get('spools/r1').value = plain(sp);
  const desk = new Window(w, 1, new Device(), 'D'); desk.start(); await w.rest(10); desk.state.bookConsumption('r1', 100); await w.rest(5);
  phone.offline = true; phone.reopen(); await w.rest(5); assert.equal(phone.app.live.waitingOnDevice(), 0, 'nothing waits after the reading alone');
  if (note) phone.state.upsertSpool({ ...phone.state.spools.find((x) => x.id === 'r1'), notes: 'trocken lagern' }); else phone.state.addTask({ title: 'etwas anderes', kind: 'allgemein' });
  await w.rest(5); phone.close(); await w.rest(2); phone.reopen(); await w.rest(3); assert.equal(phone.app.live.waitingOnDevice(), 1, 'one change waits, also after the next reload'); phone.goOnline(); await w.rest(20);
  const r = w.server.values(7, 'spools').find((x) => x.id === 'r1'); assert.deepEqual([r.remainingGrams, r.handBookings?.length, r.notes, phone.state.spools.find((x) => x.id === 'r1').remainingGrams, desk.state.spools.find((x) => x.id === 'r1').remainingGrams], [4900, 1, note ? 'trocken lagern' : undefined, 4900, 4900]);
});
// What the store holds after a reload is, entry by entry, the text it held before: otherwise the reload alone makes "own changes" that win
// over newer ones from the account (`normalizeState` filled in a field no action writes: the settings of every first browser of an account).
await test('a reload alone changes no entry, whatever was done before, 12 stories', async () => {
  const flat = (s) => new Map([...LISTS.flatMap((c) => (s[c] ?? []).map((x) => [`${c}/${x.id}`, JSON.stringify(x)])), ['settings', JSON.stringify(s.settings)]]);
  for (let seed = 1; seed <= 12; seed += 1) {
    const w = new World(seed); if (seed % 4) w.server.fill(7, START()); w.server.workshop(7).personal = 1; const p = new Window(w, 1, new Device(), 'P'); p.start(); await w.rest(8);
    const r = rng(seed * 31 + 7), names = Object.keys(ACTIONS).filter((k) => k !== 'undo');
    for (let i = 0; i < 40; i += 1) { ACTIONS[names[Math.floor(r() * names.length)]][1](p.state, [0, 1, 2, 3].map(() => Math.floor(r() * 1e6)), w.t); await w.rest(r() < 0.3 ? 400 : 2); }
    await w.rest(20); const before = flat(p.state); assert.equal(p.app.live.waitingOnDevice(), 0, `seed ${seed}: all of it is in the account`);
    p.close(); await w.rest(2); p.load(); await w.rest(1); const after = flat(p.state);   // (loaded anew, the account not asked yet)
    for (const [k, t] of before) assert.equal(after.get(k), t, `seed ${seed}: ${k}`); assert.equal(p.app.live.waitingOnDevice(), 0, `seed ${seed}: nothing waits after the reload`);
  }
});
console.log(`${n} passed${bad ? `, ${bad} FAILED` : ''}`); process.exit(bad ? 1 : 0);
