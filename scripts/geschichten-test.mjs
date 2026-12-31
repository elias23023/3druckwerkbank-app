#!/usr/bin/env node
// The sync, told as stories (scripts/geschichten/): first the ones that once lost something, by hand and short, then a fixed portion of
// random ones. Real store, real sync, no browser, no server, no waiting.   node scripts/geschichten-test.mjs [part of a title]
// Another state of the repository: WURZEL=<copy> node scripts/geschichten-test.mjs
import strict from 'node:assert/strict'; import { Device, Window, World } from './geschichten/welt.mjs'; import { play, project, spool, START, story, task } from './geschichten/stories.mjs';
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

// ---- the random ones: the same every time ----
const batch = (title, from, to, opt, steps = 14) => test(title, async () => { const wrong = []; for (let seed = from; seed <= to; seed += 1) { const { faults } = await play(story(seed, steps, opt), { ...opt, seed }); if (faults.length) wrong.push(`seed ${seed}: ${faults[0].kind}: ${faults[0].what.slice(0, 160)}`); } assert.deepEqual(wrong, []); });
await batch('two devices, 120 stories', 1, 120, {});
await batch('two windows of one browser, 120 stories', 1, 120, { shared: true });
await batch('two windows and a second device, started one after the other, 60 stories', 1, 60, { shared: true, windows: 3, apart: 0.3 }, 16);
await batch('a slow line, 80 stories', 1, 80, { slow: 8 });
await batch('two clocks seven hours apart, 60 stories', 1, 60, { clocks: [0, -7] });
// (these seeds each lost something once: a print booked on both sides, a note from a window that knew more, a save without an answer)
await batch('two windows on a slow line, 90 stories', 118, 207, { shared: true, slow: 8 });
await batch('the same, 50 stories', 620, 669, { shared: true, slow: 8 });
await batch('three windows started together, 40 stories', 808, 847, { shared: true, windows: 3 }, 18);
console.log(`${n} passed${bad ? `, ${bad} FAILED` : ''}`); process.exit(bad ? 1 : 0);
