#!/usr/bin/env node
// Two accounts at one browser: what was written here without an account is never lost without a word (src/lib/live.ts `keepUnsent`,
// `goOn`; the backup copies in src/lib/cloud.ts). Real store, real sync, a storage that can be full; no browser, no server.
//   node scripts/kontowechsel-test.mjs [part of a title]      (another state of the repository: WURZEL=<copy>)
import strict from 'node:assert/strict'; import { Device, Window, World } from './geschichten/welt.mjs'; import { START, task } from './geschichten/stories.mjs';
/** (what comes out of a window has the arrays of its own sandbox) */ const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); const assert = { ok: strict.ok, equal: strict.equal, deepEqual: (a, b, m) => strict.deepEqual(plain(a), plain(b), m) };
let bad = 0; const only = process.argv[2];
const test = async (title, fn) => { if (only && !title.includes(only)) return; try { await fn(); console.log(`OK  ${title}`); } catch (e) { bad += 1; console.log(`FAILED  ${title}\n        ${String(e.message).split('\n').slice(0, 8).join('\n        ')}`); } };
const ANNA = 1, BERT = 2;
/** A storage that holds only so many characters, as in the browser. */
class Full extends Map { limit = Infinity; get used() { let n = 0; for (const [k, v] of this) n += k.length + v.length; return n; } set(k, v) { const old = this.has(k) ? k.length + this.get(k).length : 0; if (this.used - old + k.length + v.length > (this.limit ?? Infinity)) throw new Error('QuotaExceededError'); return super.set(k, v); } }
/** Anna's own workshop (7) and Bert's (9), one browser. `photo`: characters of a picture in hers. */
async function world({ photo = 0, limit = Infinity } = {}) {
  const w = new World(3), lists = START(); if (photo) lists.projects[0].files = [{ id: 'f1', name: 'Foto', type: 'image', dataUrl: `data:image/png;base64,${'A'.repeat(photo)}`, addedAt: '2026-12-01T08:00:00.000Z' }];
  w.server.fill(7, lists); w.server.workshop(7).personal = ANNA; w.server.fill(9, { tasks: [task('b1')] }); w.server.workshop(9).personal = BERT;
  const d = new Device(); d.store = new Full(); const p = new Window(w, ANNA, d, 'P'); d.store.limit = limit; p.start(); await w.rest(10);
  const signOut = async () => { void p.app.cloud.flushSync(); await w.rest(3); p.app.cloud.stopSync(); await w.rest(3); };
  const signIn = async (uid, fresh = false) => { p.uid = uid; if (fresh) { p.close(); await w.rest(2); p.reopen(); } else p.start(); await w.rest(12); };
  return { w, p, d, signOut, signIn, titles: (id) => w.server.values(id, 'tasks').map((t) => t.title).sort(), here: () => p.state.tasks.map((t) => t.title).sort(), sync: () => p.app.cloud.internals.getSync(), copies: () => [...d.store].filter(([k]) => k.startsWith('3druckwerkbank:echt:sicherung')).map(([, v]) => JSON.parse(v)) };
}
const add = (p, title) => p.state.addTask({ title, kind: 'allgemein' });

for (const fresh of [false, true]) await test(`written after the sign-out, another account comes and goes: it is in the first account again (${fresh ? 'page loaded anew' : 'same page'})`, async () => {
  const { w, p, signOut, signIn, titles, here, d } = await world(); await signOut(); add(p, 'NUR HIER'); p.state.bookConsumption('r1', 40); p.state.deleteTask('t2'); await w.rest(3);
  await signIn(BERT, fresh); assert.deepEqual(here(), ['b1'], 'Bert sees his own'); assert.deepEqual(titles(9), ['b1'], 'nothing of Anna goes into his account');
  add(p, 'BERTS'); await w.rest(4); await signOut(); await signIn(ANNA, fresh);
  assert.deepEqual(titles(7), ['NUR HIER', 't1']); assert.deepEqual(here(), titles(7)); assert.deepEqual(titles(9), ['BERTS', 'b1']);
  assert.equal(w.server.values(7, 'spools').find((s) => s.id === 'r1').remainingGrams, 4960); assert.deepEqual([...d.store.keys()].filter((k) => k.startsWith('3druckwerkbank:offen:')), []);
});
await test('the first account went on with another device meanwhile: both changes count, the grams once', async () => {
  const { w, p, signOut, signIn, titles } = await world(); await signOut(); add(p, 'NUR HIER'); p.state.bookConsumption('r1', 40); await w.rest(3); await signIn(BERT);
  const phone = new Window(w, ANNA, new Device(), 'H'); phone.start(); await w.rest(8); phone.state.bookConsumption('r1', 60); add(phone, 'Handy'); await w.rest(5); await signOut(); await signIn(ANNA, true);
  assert.deepEqual(titles(7), ['Handy', 'NUR HIER', 't1', 't2']); assert.equal(w.server.values(7, 'spools').find((s) => s.id === 'r1').remainingGrams, 4900);
});
await test('a window closed without a network and the stored workshop say the same: the grams go off once', async () => {
  const { w, p, signIn, titles } = await world(); p.goOffline(); p.state.bookConsumption('r1', 40); add(p, 'OFFLINE'); await w.rest(4); p.close(); p.offline = false; const phone = new Window(w, ANNA, new Device(), 'H'); phone.start(); await w.rest(8); phone.state.bookConsumption('r1', 60); await w.rest(5);
  await signIn(BERT, true); await signIn(ANNA, true); assert.deepEqual(titles(7), ['OFFLINE', 't1', 't2']); assert.equal(w.server.values(7, 'spools').find((s) => s.id === 'r1').remainingGrams, 4900);
});
await test('all of it is in the account: nothing is kept a second time', async () => { const { signOut, signIn, copies, d } = await world(); await signOut(); await signIn(BERT); assert.deepEqual(copies(), []); assert.ok(![...d.store.keys()].some((k) => k.startsWith('3druckwerkbank:offen:'))); });
await test('a workshop that fills more than half of the storage: what is unsent is kept all the same', async () => {
  const { w, p, signOut, signIn, titles, here } = await world({ photo: 300_000, limit: 420_000 }); await signOut(); add(p, 'NUR HIER'); await w.rest(3); await signIn(BERT); assert.deepEqual(here(), ['b1']); await signOut(); await signIn(ANNA); assert.deepEqual(titles(7), ['NUR HIER', 't1', 't2']);
});
await test('no room at all for what is unsent: nothing is replaced until the person says so', async () => {
  const { w, p, d, signOut, signIn, titles, here, sync } = await world({ photo: 300_000 }); await signOut(); add(p, `NUR HIER ${'x'.repeat(50_000)}`); await w.rest(3); d.store.limit = d.store.used + 2_000;
  await signIn(BERT); assert.equal(here().length, 3, 'the state of this browser stands'); assert.equal(sync().status, 'konflikt'); assert.equal(sync().platz, true); add(p, 'noch eins'); await w.rest(5); void p.app.cloud.syncNow(); await w.rest(5); assert.deepEqual(titles(9), ['b1'], 'nothing goes into the wrong account');
  await p.app.cloud.goOn(); await w.rest(8); assert.deepEqual(here(), ['b1']); assert.equal(sync().status, 'bereit'); add(p, 'BERTS'); await w.rest(5); assert.deepEqual(titles(9), ['BERTS', 'b1']);
});
await test('without a record (the storage was full): the whole state is kept, and comes back only into its own workshop', async () => {
  const { w, p, d, signOut, signIn, here, copies, titles } = await world(); await signOut(); add(p, 'NUR HIER'); await w.rest(3); p.close(); d.store.delete('3druckwerkbank:live'); await signIn(BERT, true); assert.deepEqual(here(), ['b1']); assert.equal(copies().length, 1);
  const c = p.app.cloud; assert.equal(c.backupFits(c.readBackups()[0]), false); await signOut(); await signIn(ANNA); assert.equal(c.backupFits(c.readBackups()[0]), true); assert.equal(c.restoreBackup(c.readBackups()[0]), true); await w.rest(8); assert.deepEqual(titles(7), ['NUR HIER', 't1', 't2']); assert.equal(copies().length, 1);
});
await test('a workshop that never fitted into the browser is not poured into the next account', async () => {
  const { w, p, signOut, signIn, here, titles } = await world({ photo: 300_000, limit: 50_000 }); w.server.workshop(9).items.clear(); await signOut(); await signIn(BERT); assert.deepEqual(titles(9), []); assert.ok(!titles(9).includes('t1')); assert.equal(p.app.cloud.internals.getSync().platz, true); assert.equal(here().length, 2);
});
await test('two stands, and the copy of the losing side does not fit: both choices have a way on', async () => {
  for (const side of ['konto', 'hier']) { const { w, p, d, signOut, titles, here, sync } = await world({ photo: side === 'hier' ? 300_000 : 0 }); await signOut(); p.close();
    const e = new Device(); e.store = new Full(); const q = new Window(w, ANNA, e, 'Q'); add(q, 'GERÄT'); if (side === 'konto') q.app.useStore.setState((s) => ({ tasks: [...s.tasks, { ...s.tasks[0], id: 'big', title: 'x'.repeat(300_000) }] })); await w.rest(4); e.store.limit = side === 'hier' ? 200_000 : 400_000; q.start(); await w.rest(8);
    const c = q.app.cloud, now = () => c.internals.getSync(); assert.equal(now().status, 'konflikt'); const go = (ohne) => (side === 'konto' ? c.takeRemote(ohne) : c.syncNow(true, ohne)); let err; const tell = go(false).catch((x) => { err = x; }); await w.rest(6); await tell;
    assert.equal(err?.platz, true, side + ' the error says that it is about room'); assert.equal(now().status, 'konflikt'); assert.deepEqual(titles(7), ['t1', 't2']); await Promise.all([go(true), w.rest(10)]); await w.rest(5); assert.equal(now().status, 'bereit', side); assert.equal(titles(7).includes('GERÄT'), side === 'hier'); void [d, here, sync]; }
});
await test('a second copy never takes the place of the first', async () => {
  const { w, p, d, copies } = await world(); const c = p.app.cloud.internals; assert.ok(c.backupLocal('Kontowechsel')); await w.rest(1); add(p, 'zwei'); await w.rest(2); assert.ok(c.backupLocal('Kontowechsel')); assert.ok(c.backupLocal('Kontowechsel')); assert.deepEqual(copies().map((b) => b.state.tasks.length).sort(), [2, 3]);
  p.app.cloud.dropBackup([...d.store.keys()].find((k) => k.startsWith('3druckwerkbank:echt:sicherung:'))); assert.equal(copies().length, 1); p.app.cloud.stopSync(); await p.app.cloud.clearDeviceCopy(true); assert.equal(copies().length, 0, 'they go with the copy of the workshop');
});
await test('a workshop too large for the browser, opened without a network: what was written into the empty one is added, no choice between two stands', async () => {
  const { w, p, d, titles, sync } = await world({ photo: 300_000, limit: 50_000 }); p.close(); assert.ok(d.store.has('3druckwerkbank:nur-im-konto')); p.offline = true; p.reopen(); await w.rest(5); assert.equal(p.state.projects.length, 0); add(p, 'OFFLINE'); await w.rest(3); p.close(); p.reopen(); await w.rest(3); add(p, 'ZWEI'); await w.rest(3);
  p.goOnline(); await w.rest(20); assert.equal(sync().status, 'bereit'); assert.deepEqual(titles(7), ['OFFLINE', 'ZWEI', 't1', 't2']); assert.equal(w.server.values(7, 'projects').length, 2); assert.equal(p.state.projects.length, 2);
  p.close(); p.reopen(); await w.rest(20); assert.equal(sync().status, 'bereit', 'the next start asks nothing either'); assert.equal(p.state.projects.length, 2); assert.deepEqual(titles(7), ['OFFLINE', 'ZWEI', 't1', 't2']);
  // again without a network: the entry from last time is changed here, another one is deleted elsewhere: the change arrives, the deleted one stays away
  p.close(); p.offline = true; p.reopen(); await w.rest(5); const of = (x, t) => x.state.tasks.find((y) => y.title === t); assert.ok(of(p, 'OFFLINE') && of(p, 'ZWEI'));
  const phone = new Window(w, ANNA, new Device(), 'H'); phone.start(); await w.rest(8); phone.state.deleteTask(of(phone, 'ZWEI').id); await w.rest(4); p.state.toggleTask(of(p, 'OFFLINE').id); await w.rest(3);
  p.goOnline(); await w.rest(20); assert.equal(sync().status, 'bereit'); assert.deepEqual(titles(7), ['OFFLINE', 't1', 't2']); assert.equal(w.server.values(7, 'tasks').find((t) => t.title === 'OFFLINE').done, true); assert.deepEqual(p.state.tasks.map((t) => t.title).sort(), ['OFFLINE', 't1', 't2']);
  d.store.limit = Infinity; add(p, 'DREI'); await w.rest(5); assert.ok(!d.store.has('3druckwerkbank:nur-im-konto'), 'with room again the mark goes');
});
await test('the settings of the account before stay out of the next one (name and place are that member\'s)', async () => {
  const { w, p, signOut, signIn } = await world(); p.state.setSettings({ userName: 'Anna Geheim' }); p.state.setLocation({ name: 'Annas Dorf', lat: 47.1, lon: 15.2, tz: 'Europe/Vienna' }); await w.rest(5); await signOut(); await signIn(BERT);
  const his = w.server.workshop(9).items.get('settings/u2')?.value; assert.deepEqual([his?.userName, his?.location?.name, p.state.settings.userName, p.state.settings.location.name], [undefined, '', undefined, '']);
  await signOut(); await signIn(ANNA); assert.deepEqual([p.state.settings.userName, p.state.settings.location.name], ['Anna Geheim', 'Annas Dorf'], 'and she finds her own again');
});
await test('a workshop that holds nothing but energy readings is one: it goes into an empty account, a filled one asks', async () => {
  for (const filled of [false, true]) { const w = new World(5); if (filled) w.server.fill(7, { tasks: [task('t1')] }); w.server.workshop(7).personal = ANNA; const d = new Device(), p = new Window(w, ANNA, d, 'P');   // (not started: no account yet)
    p.state.setSettings({ userName: 'Ich' }); for (const at of ['2026-12-28T10:00:00.000Z', '2026-12-29T10:00:00.000Z']) p.state.addEnergy({ at, wh: 500, pricePerKwh: 0.3, source: 'messung' }); await w.rest(3); p.start(); await w.rest(12);
    assert.equal(p.state.energy.length, 2, 'nothing is replaced without a word'); assert.equal(p.app.cloud.internals.getSync().status, filled ? 'konflikt' : 'bereit');
    if (!filled) { assert.equal(w.server.values(7, 'energy').length, 2); assert.equal(w.server.workshop(7).items.get('settings/u1')?.value?.userName, 'Ich', 'settings made without an account go along'); } }
});
await test('the account that leaves takes its own notes and its put-aside copy along, not those of another account', async () => {
  const DEFEKT = '3druckwerkbank:echt:v1:defekt', aside = (uid) => `{"gehoert":{"u":${uid},"w":7},"state":{"tasks":[]}}`;
  for (const all of [false, true]) { const { w, p, d, signOut, signIn, titles } = await world(); await signOut(); add(p, 'NUR HIER'); await w.rest(3); await signIn(BERT);
    const notes = () => [...d.store.keys()].filter((k) => k.startsWith('3druckwerkbank:offen:')).length; assert.equal(notes(), 1, 'what Anna left here waits for her'); await signOut();
    // (`false, BERT`: what the sign-out from a workshop of others and the deletion of the account do; `true`: "Kopie löschen")
    d.store.set(DEFEKT, aside(BERT)); assert.ok(await p.app.cloud.clearDeviceCopy(all, BERT)); assert.equal(notes(), all ? 0 : 1, 'her note stays unless the person clears the device'); assert.equal(d.store.has(DEFEKT), false, 'his put-aside copy goes with him');
    d.store.set(DEFEKT, aside(ANNA)); assert.ok(await p.app.cloud.clearDeviceCopy(all, BERT)); assert.equal(d.store.has(DEFEKT), !all, 'hers only when the person clears the device');
    await signIn(ANNA); assert.deepEqual(titles(7), all ? ['t1', 't2'] : ['NUR HIER', 't1', 't2']); }
  const fs = await import('node:fs'), cloud = fs.readFileSync(new URL('../src/lib/cloud.ts', import.meta.url), 'utf8');
  assert.ok(!/clearDeviceCopy\(false\)|dropSyncMarks\(\)/.test(cloud) && /copyRemoved = await clearDeviceCopy\(false, account\?\.id\)/.test(cloud) && /dropSyncMarks\(account\.id\)/.test(cloud), 'sign-out and deleting the account name the account that leaves');
});
process.exit(bad ? 1 : 0);
