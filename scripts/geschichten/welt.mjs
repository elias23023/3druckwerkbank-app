// The world of the stories (scripts/geschichten.mjs): the REAL store and the REAL sync (src/store.ts, src/lib/live.ts, src/lib/cloud.ts),
// once per window in a sandbox of its own, a clock that only moves when it is told to, a memory server that decides with the real
// functions of server/workshops.js (keepBooked, sift), and devices whose windows share one storage as the windows of a browser do.
// Nothing here waits in real time, so a thousand stories take about twenty seconds.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath, pathToFileURL } from 'node:url';

/** WURZEL: another copy of the repository, to run the same stories against an older state. */
const ROOT = process.env.WURZEL || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { rolldown } = await import(pathToFileURL(createRequire(path.join(ROOT, 'package.json')).resolve('rolldown')).href);
const { keepBooked, sift } = await import(pathToFileURL(path.join(ROOT, 'server/workshops.js')).href);

const ENTRY = `
  import { useStore } from '${ROOT}/src/store.ts'; import * as live from '${ROOT}/src/lib/live.ts'; import * as cloud from '${ROOT}/src/lib/cloud.ts';
  import { startBaseWatch } from '${ROOT}/src/lib/abgleichBasisWacht.ts'; startBaseWatch(); globalThis.APP = { useStore, live, cloud };`;
async function build() {
  const bundle = await rolldown({ input: 'app', cwd: ROOT, logLevel: 'silent', transform: { define: { 'import.meta.env': JSON.stringify({ PROD: true, DEV: false, MODE: 'production', BASE_URL: '/' }) } },
    plugins: [{ name: 'app', resolveId: (id) => (id === 'app' ? '\0app' : null), load: (id) => (id === '\0app' ? ENTRY : null) }] });
  const { output } = await bundle.generate({ format: 'iife', name: 'X', codeSplitting: false }); await bundle.close();
  return new vm.Script(output[0].code, { filename: path.join(os.tmpdir(), 'geschichten-app.js') });
}
const app = await build();

/** Repeatable chance: the same seed tells the same story. */
export const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const copy = (x) => (x === null || x === undefined ? null : JSON.parse(JSON.stringify(x)));
const turn = () => new Promise((r) => setImmediate(r));

/** Clock, queue of what is to happen, server and windows. `slow`: how many times the usual delay an answer takes. `dark`: a browser without a network knows that (navigator.onLine; otherwise it has a WLAN without internet). */
export class World {
  constructor(seed = 1, { slow = 1, dark = false } = {}) { this.dark = dark; this.t = Date.parse('2026-12-28T08:00:00Z'); this.queue = []; this.n = 0; this.chance = rng(seed ^ 0x55); this.slow = slow; this.server = new Server(this); this.windows = []; this.log = []; this.open = 0; }
  later(fn, ms) { const id = ++this.n; this.queue.push({ id, at: this.t + Math.max(0, ms || 0), fn }); return id; }
  /** Lets every promise that can go on do so. */
  async breathe() { for (let i = 0; i < 4; i += 1) await turn(); while (this.open > 0) await turn(); await turn(); await turn(); }
  /** Lets this many seconds pass, one event after the other. */
  async rest(seconds) {
    const end = this.t + seconds * 1000; await this.breathe();
    for (;;) {
      let next = null; for (const x of this.queue) if (x.at <= end && (!next || x.at < next.at || (x.at === next.at && x.id < next.id))) next = x;
      if (!next) break;
      this.queue = this.queue.filter((x) => x !== next); this.t = Math.max(this.t, next.at); next.fn(); await this.breathe();
    }
    this.t = end;
  }
}

/** Workshops in memory, one revision per save as on the server. */
class Server {
  constructor(world) { this.world = world; this.workshops = new Map(); }
  workshop(id) { let w = this.workshops.get(id); if (!w) this.workshops.set(id, w = { rev: 0, items: new Map(), personal: false }); return w; }
  fill(id, lists) { const w = this.workshop(id); w.rev += 1; for (const [coll, list] of Object.entries(lists)) for (const v of list) w.items.set(`${coll}/${v.id}`, { coll, id: v.id, value: copy(v), rev: w.rev, by: 1 }); }
  values(id, coll) { return [...this.workshop(id).items.values()].filter((x) => x.coll === coll && x.value).map((x) => x.value); }
  save(id, uid, { ops, base, client }) {
    const w = this.workshop(id); const booked = new Map([...w.items.values()].filter((x) => x.coll === 'prints' && x.value?.booked === true).map((x) => [x.id, x]));
    let list = keepBooked(ops, booked, base ?? null), left = list.filter((o) => o.held).map((o) => `prints/${o.id}`), kept = left.length > 0, conflicts = [];
    if (base !== undefined && base !== null) { const out = sift(list, w.items, base); list = out.write; conflicts = out.conflicts; if (out.same) { kept = true; left = [...left, ...out.left]; } }
    if (list.length) {
      w.rev += 1;
      for (const o of list) { const k = `${o.coll}/${o.id}`; if (o.value !== null || w.items.has(k)) w.items.set(k, { coll: o.coll, id: o.id, value: copy(o.value), rev: w.rev, by: uid }); }
      for (const x of this.world.windows) x.hear(id, { rev: w.rev, by: uid, client: kept ? '' : client });
    }
    return { rev: w.rev, kept, ...(kept ? { left } : {}), ...(conflicts.length ? { conflicts } : {}) };
  }
  answer(uid, p, init) {
    if (p === '/workshops') return { workshops: [...this.workshops].filter(([, w]) => w.personal === false || w.personal === uid).map(([id, w]) => ({ id, name: `W${id}`, personal: w.personal === uid, role: 'editor', members: 2 })) };
    let m = /^\/workshops\/(\d+)\/items\?since=(\d+)$/.exec(p);
    if (m) { const w = this.workshop(Number(m[1])), since = Number(m[2]); return { rev: w.rev, role: 'editor', items: copy([...w.items.values()].filter((x) => x.rev > since && (since || x.value) && (x.coll !== 'settings' || x.id === `u${uid}`))) }; }
    if (/\/members$/.test(p)) return { members: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }], invites: [], role: 'editor' };
    m = /^\/workshops\/(\d+)\/ops$/.exec(p); return m ? this.save(Number(m[1]), uid, JSON.parse(init.body)) : null;
  }
}

/** One browser: what its windows share: the storage, and the locks (navigator.locks), which go with the page that holds them. */
export class Device {
  constructor() { this.store = new Map(); this.windows = []; this.locks = new Map(); }
  grant(world, name) {
    const l = this.locks.get(name); if (!l) return; if (l.held && !l.held.on) l.held = null; if (l.held) return; l.wait = l.wait.filter((x) => x.alive.on);
    const x = l.wait.shift(); if (!x) return; l.held = x.alive; void Promise.resolve(x.fn({ name })).then((v) => { if (l.held === x.alive) l.held = null; x.done(v); this.grant(world, name); });
  }
}

export class Window {
  constructor(world, uid, device, name) {
    Object.assign(this, { world, uid, device, name, offline: false, loseAnswers: 0, clockOff: 0 });
    world.windows.push(this); device.windows.push(this); if (!device.store.has('3druckwerkbank:bereich')) device.store.set('3druckwerkbank:bereich', 'echt');
    this.chance = rng(1000 + world.windows.length * 77); this.load();
  }
  /** The live channel brings something. */
  hear(workshop, data) {
    const es = this.es; if (this.offline || es?.readyState !== 1 || es.workshop !== workshop) return;
    this.world.later(() => { if (this.es === es && !this.offline && this.alive.on) es.onmessage?.({ data: JSON.stringify(data) }); }, 10 + this.world.chance() * 200);
  }
  storage(alive) {
    const { world, device } = this, store = device.store;
    const tell = (key, newValue) => { for (const w of device.windows) if (w !== this && w.alive.on) world.later(() => { if (w.alive.on) w.events.dispatchEvent(Object.assign(new Event('storage'), { key, newValue })); }, 5); };
    class Storage {
      getItem(k) { return store.get(k) ?? null; }
      setItem(k, v) { if (!alive.on) return; const text = String(v), old = store.get(k); store.set(k, text); if (old !== text) tell(k, text); }
      removeItem(k) { if (alive.on && store.delete(k)) tell(k, null); }
      key(i) { return [...store.keys()][i] ?? null; }
      get length() { return store.size; }
    }
    return { Storage, local: new Proxy(new Storage(), { get: (t, k) => (typeof t[k] === 'function' ? t[k].bind(t) : t[k]), ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (_, k) => (store.has(k) ? { configurable: true, enumerable: true, value: store.get(k) } : undefined) }) };
  }
  /** navigator.locks for one page: exclusive ones, with `ifAvailable`. */
  locks(alive) {
    const { world, device } = this;
    return { request: (name, a, b) => new Promise((done) => { const fn = b ?? a, now = b && a.ifAvailable; world.later(() => {
      if (!alive.on) return; const l = device.locks.get(name) ?? { held: null, wait: [] }; device.locks.set(name, l); if (l.held && !l.held.on) l.held = null;
      if (now && l.held) { void Promise.resolve(fn(null)).then(done); return; } l.wait.push({ alive, fn, done }); device.grant(world, name);
    }, 1); }) };
  }
  /** Loads the page: everything anew from what the storage holds. */
  load() {
    const me = this, { world, chance } = this; const alive = this.alive = { on: true }; const events = this.events = new EventTarget();
    const doc = this.doc = Object.assign(new EventTarget(), { visibilityState: 'visible', documentElement: { dataset: {}, style: {} } });
    const { Storage, local } = this.storage(alive);
    class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(world.t + me.clockOff); } static now() { return world.t + me.clockOff; } }
    class EventSource {
      constructor(url) { this.workshop = Number(/workshops\/(\d+)\//.exec(url)[1]); this.readyState = 0; if (alive.on) me.es = this; world.later(() => { if (!alive.on || me.es !== this || this.readyState === 2) return; if (me.offline) this.onerror?.(); else { this.readyState = 1; this.onopen?.(); } }, 20 + world.chance() * 100); }
      close() { this.readyState = 2; }
    }
    const math = Object.create(Math); for (const k of Object.getOwnPropertyNames(Math)) Object.defineProperty(math, k, { value: Math[k], configurable: true }); Object.defineProperty(math, 'random', { value: chance });
    const say = (kind) => (...a) => { world.log.push([kind, me.name, ...a.map((x) => x?.stack || String(x))]); };
    const later = (fn, ms) => world.later(() => { if (alive.on) fn(); }, ms); const nothing = () => {};
    const location = { hostname: 'localhost', origin: 'http://localhost', hash: '', search: '', pathname: '/', href: 'http://localhost/', reload: nothing };
    const g = {
      console: { log: nothing, info: nothing, debug: nothing, warn: nothing, error: say('console') }, process: { env: { NODE_ENV: 'production' } },
      EventTarget, Event, CustomEvent, URL, URLSearchParams, TextEncoder, TextDecoder, Headers, AbortController, structuredClone, queueMicrotask, crypto: globalThis.crypto,
      performance: { now: () => world.t }, setTimeout: later, clearTimeout: (id) => { world.queue = world.queue.filter((x) => x.id !== id); }, setInterval: () => 0, clearInterval: nothing, requestAnimationFrame: (fn) => later(fn, 16),
      Storage, localStorage: local, sessionStorage: { getItem: () => null, setItem: nothing, removeItem: nothing }, EventSource, document: doc, location, history: { replaceState: nothing, state: null }, navigator: { get onLine() { return !(world.dark && me.offline); }, language: 'de', locks: this.locks(alive) }, Date: Clock, Math: math,
      matchMedia: () => ({ matches: false, addEventListener: nothing }), addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
      fetch: (url, init) => new Promise((done, fail) => {
        const p = String(url).replace(/^.*?\/api/, ''), away = () => { if (alive.on) fail(new TypeError('Failed to fetch')); };   // (a page that is gone hears nothing, and goes on with nothing)
        const reply = (body, status = 200) => { const text = JSON.stringify(body); done({ ok: status < 400, status, headers: new Headers({ Date: new Date(world.t).toUTCString() }), text: async () => text, json: async () => me.parse(text) }); };
        // (a request without `keepalive` dies with its page, one with it still reaches the server)
        world.later(() => {
          if (me.offline || !(alive.on || init?.keepalive)) { away(); return; }
          const r = world.server.answer(me.uid, p, init); const lost = /\/ops$/.test(p) && me.loseAnswers > 0; if (lost) me.loseAnswers -= 1;
          world.later(() => { if (lost || me.offline || !alive.on) away(); else if (r) reply({ ok: true, ...r }); else reply({ ok: false }, 404); }, 10 + world.chance() * 250 * world.slow);
        }, 10 + world.chance() * 150);
      }),
    };
    g.window = g.globalThis = g.self = g; const ctx = vm.createContext(g); this.parse = vm.runInContext('(t) => JSON.parse(t)', ctx); app.runInContext(ctx); this.app = ctx.APP;
  }
  get state() { return this.app.useStore.getState(); }
  /** The app asks who is signed in and starts the sync with the answer; without a network there is none, and it runs without a sync until the line is back (src/App.tsx). */
  start() { this.waits = this.offline; if (!this.offline) void this.app.cloud.startSync(this.uid); }
  /** The process ends without a word (a crash, a phone that needs the memory). */
  kill() { this.alive.on = false; this.es?.close(); this.es = undefined; for (const name of this.device.locks.keys()) this.world.later(() => this.device.grant(this.world, name), 5); }
  /** The window is closed. */
  close() { this.events.dispatchEvent(new Event('pagehide')); this.doc.visibilityState = 'hidden'; this.doc.dispatchEvent(new Event('visibilitychange')); this.kill(); }
  /** Another tab comes to the front, and this one again. */
  show(on) { const now = on ? 'visible' : 'hidden'; if (this.doc.visibilityState === now) return; this.doc.visibilityState = now; this.doc.dispatchEvent(new Event('visibilitychange')); }
  reopen() { if (this.alive.on) this.kill(); this.load(); this.start(); }
  goOffline() { this.offline = true; if (this.es) { if (this.es.readyState !== 2) this.es.readyState = 0; this.es.onerror?.(); } }
  goOnline() {
    this.offline = false; if (!this.alive.on) return; if (this.waits) this.start(); this.events.dispatchEvent(new Event('online')); const es = this.es;
    if (es && es.readyState !== 2) this.world.later(() => { if (this.es === es && !this.offline && es.readyState !== 2) { es.readyState = 1; es.onopen?.(); } }, 30 + this.world.chance() * 3000);
  }
}
