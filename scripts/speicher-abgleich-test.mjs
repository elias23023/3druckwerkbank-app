#!/usr/bin/env node
// The storage of the browser and the sync together: the real store and the real src/lib/live.ts, with a made-up browser storage, server
// and live channel (no browser, no network). What may never happen: a record of the sync beside a workshop that is gone (the next
// start would delete everything in the account), an older state over what another window wrote, a change lost although there is room,
// an entry that stays unsent after room was made in a full workshop.  node scripts/speicher-abgleich-test.mjs
import assert from 'node:assert/strict'; import { createServer } from 'vite'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { KLEIN } from '../src/lib/speicher.ts';
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); }; const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const bis = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await warte(25); } return false; };
const STORE = '3druckwerkbank:echt:v1', LIVE = '3druckwerkbank:live';
// ---- the browser: storage with a limit, window and document (new with every page) that only carry events ----
const inhalt = new Map(); let platz = Infinity; const belegt = (ohne) => [...inhalt].reduce((a, [k, v]) => a + (k === ohne ? 0 : v.length), 0);
class Storage { getItem(k) { return inhalt.get(k) ?? null; } setItem(k, v) { if (belegt(k) + String(v).length > platz) throw new Error('QuotaExceededError'); inhalt.set(k, String(v)); } removeItem(k) { inhalt.delete(k); } key(i) { return [...inhalt.keys()][i] ?? null; } get length() { return inhalt.size; } }
const lager = new Proxy(new Storage(), { getOwnPropertyDescriptor: (_, k) => (inhalt.has(k) ? { configurable: true, enumerable: true, value: inhalt.get(k) } : undefined) });
const ereignisse = (o) => Object.assign(new EventTarget(), o);
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('Storage', Storage); def('localStorage', lager); def('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} }); def('location', { hostname: 'localhost', origin: 'http://localhost', hash: '', search: '', pathname: '/' });
let kanal; class EventSource { constructor() { this.readyState = 1; kanal = this; setTimeout(() => this.onopen?.(), 0); } close() { this.readyState = 2; } } def('EventSource', EventSource);
// ---- the account: one workshop, entries by revision; `grenze`: how many entries fit ----
const konto = { rev: 0, items: new Map(), grenze: Infinity, aus: false };
const lebt = () => [...konto.items.values()].filter((x) => x.value && x.coll !== 'settings'); const legt = (coll, id, value) => { konto.items.set(`${coll}/${id}`, { coll, id, value, rev: ++konto.rev, by: 1 }); };
def('fetch', async (url, init) => {
  if (konto.aus) throw new TypeError('Failed to fetch'); const p = String(url).replace(/^.*\/api/, ''); const j = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
  if (p === '/workshops') return j({ workshops: [{ id: 7, name: 'W', personal: true, role: 'owner', members: 1 }] });
  if (p.startsWith('/workshops/7/items')) { const seit = Number(p.split('since=')[1]); return j({ rev: konto.rev, role: 'owner', items: [...konto.items.values()].filter((x) => x.rev > seit && (seit || x.value)) }); }
  if (p === '/workshops/7/members') return j({ members: [], invites: [], role: 'owner' });
  if (p === '/workshops/7/ops') {
    const { ops } = JSON.parse(init.body); let da = lebt().length;
    for (const o of ops) { const alt = konto.items.get(`${o.coll}/${o.id}`)?.value; if (o.coll === 'settings') continue; if (o.value && !alt && ++da > konto.grenze) return j({ ok: false, error: 'Die Werkstatt ist voll. Lösche, was du nicht mehr brauchst, dann wird auch das gespeichert.', kind: 'full', coll: o.coll, id: o.id }, 413); if (!o.value && alt) da -= 1; }
    konto.rev += 1; for (const o of ops) konto.items.set(`${o.coll}/${o.id}`, { coll: o.coll, id: o.id, value: o.value, rev: konto.rev, by: 1 }); return j({ ok: true, rev: konto.rev, kept: false });
  }
  return j({ ok: false }, 404);
});
const aufgabe = (id, title = id) => ({ id, title, done: false, category: 'sonstiges', createdAt: '2026-12-30T10:00:00.000Z' });
const vite = await createServer({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
/** A page load: everything anew from what the storage holds. The modules look at `window` when they load, vite itself must not find one. */
const seite = async () => { vite.moduleGraph.invalidateAll(); const win = ereignisse({ location, localStorage: lager, setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {} }) }); def('window', win); def('document', ereignisse({ visibilityState: 'visible' })); const s = await vite.ssrLoadModule('/src/store.ts'); const live = await vite.ssrLoadModule('/src/lib/live.ts'); return { ...s, live, win }; };
const gespeichert = () => JSON.parse(inhalt.get(STORE) ?? 'null')?.state; const titel = () => (gespeichert()?.tasks ?? []).map((x) => x.title);
try {
  inhalt.set('3druckwerkbank:bereich', 'echt'); legt('projects', 'gross', { id: 'gross', name: 'Gross', notes: 'x'.repeat(KLEIN) }); for (const i of [1, 2, 3]) legt('tasks', `t${i}`, aufgabe(`t${i}`));
  let s = await seite(); await s.live.start(1); assert.ok(await bis(() => inhalt.has(LIVE) && titel().length === 3 && kanal.onopen)); const alle = lebt().length; assert.equal(alle, 4); await warte(300);

  // another window takes the workshop out ("Bereich zurücksetzen"); here the live channel comes back and nothing was changed
  for (const k of [LIVE, STORE]) inhalt.delete(k); kanal.onopen(); await warte(300);
  assert.equal(inhalt.has(STORE), false); assert.equal(inhalt.has(LIVE), false); ok('no record of the sync is written beside a workshop that is gone');
  s.live.stop(); s = await seite(); await s.live.start(1); assert.ok(await bis(() => titel().length === 3)); await warte(900); assert.equal(lebt().length, alle); ok('the next start loads the workshop from the account and deletes nothing');
  s.live.stop(); inhalt.delete(STORE); assert.ok(inhalt.has(LIVE)); s = await seite(); assert.equal(inhalt.has(LIVE), false); await s.live.start(1); assert.ok(await bis(() => titel().length === 3)); await warte(900); assert.equal(lebt().length, alle); ok('a record that was left without its workshop is not believed at the start');
  s.live.stop(); inhalt.set(STORE, '{kaputt'); s = await seite(); await s.live.start(1); assert.ok(await bis(() => { try { return titel().length === 3; } catch { return false; } })); await warte(900); assert.equal(lebt().length, alle); ok('nor beside a text nobody can read');
  s.live.stop(); s = await seite(); assert.ok(inhalt.has(LIVE)); ok('beside its workshop the record stays');

  // full storage: the record gives way, and its room is used at once
  await s.live.start(1); await warte(900); inhalt.set('fuell', 'x'.repeat(10)); platz = belegt() + 5; konto.aus = true;
  s.useStore.setState((x) => ({ tasks: x.tasks.map((t) => (t.id === 't1' ? { ...t, title: 'Laenger als vorher' } : t)) }));
  assert.ok(await bis(() => titel().includes('Laenger als vorher'), 3000)); ok('storage full: the change takes the room of the record');
  platz = belegt(); const viel = 'y'.repeat(500); s.useStore.setState((x) => ({ tasks: x.tasks.map((t) => (t.id === 't2' ? { ...t, title: viel } : t)) })); await warte(1200); assert.ok(!titel().includes(viel));
  platz = Infinity; s.useStore.getState().openSheet({ kind: 'hinweise' }); assert.ok(await bis(() => titel().includes(viel), 2500)); ok('a write that failed is tried again as soon as anything happens in the app');
  platz = belegt(); const mehr = 'z'.repeat(900); s.useStore.setState((x) => ({ tasks: x.tasks.map((t) => (t.id === 't2' ? { ...t, title: mehr } : t)) })); await warte(1200); assert.ok(!titel().includes(mehr)); platz = Infinity; s.win.dispatchEvent(new Event('pagehide')); assert.ok(titel().includes(mehr)); ok('and when the page is left');
  konto.aus = false; await s.live.syncNow(); assert.ok(await bis(() => lebt().some((x) => x.value.title === mehr)));

  // a full workshop: refused, room is made, sent by itself
  konto.grenze = lebt().length; s.useStore.setState((x) => ({ tasks: [...x.tasks, aufgabe('neu')] })); assert.ok(await bis(() => s.live.liveNow().rejected.length === 1)); assert.match(s.live.liveNow().rejected[0].reason, /voll/);
  s.useStore.setState((x) => ({ tasks: x.tasks.filter((t) => t.id !== 't3') })); assert.ok(await bis(() => lebt().some((x) => x.id === 'neu') && !s.live.liveNow().rejected.length, 3000)); ok('full workshop: after a deletion here the refused entry is saved by itself');
  s.useStore.setState((x) => ({ tasks: [...x.tasks, aufgabe('neu2')] })); assert.ok(await bis(() => s.live.liveNow().rejected.length === 1)); legt('tasks', 't2', null); kanal.onmessage({ data: JSON.stringify({ rev: konto.rev, client: 'anders' }) });
  assert.ok(await bis(() => lebt().some((x) => x.id === 'neu2') && !s.live.liveNow().rejected.length, 3000)); ok('and after a deletion on another device'); s.live.stop();

  // two windows without an account (this one, and the text another one writes)
  inhalt.delete(LIVE); s = await seite(); await warte(50); const st = JSON.parse(inhalt.get(STORE)); st.state.tasks.push(aufgabe('drueben')); const fremd = JSON.stringify(st);
  s.useStore.setState((x) => ({ tasks: x.tasks.map((t) => (t.id === 't1' ? { ...t, done: true } : t)) })); inhalt.set(STORE, fremd); // (a change that waits here, and no word of the other window yet)
  assert.ok(await bis(() => gespeichert().tasks.find((t) => t.id === 't1').done, 3000)); assert.ok(titel().includes('drueben')); assert.ok(s.useStore.getState().tasks.some((t) => t.id === 'drueben')); ok('two windows: what waited here goes over what the other one wrote, both changes stay, here and in the storage');
} finally { await vite.close(); }
console.log(`${n} passed`); process.exit(0);
