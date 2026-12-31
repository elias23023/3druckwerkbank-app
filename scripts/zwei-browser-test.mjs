/**
 * Two browsers and one account, without a browser, a server or a wait: the real store (src/store.ts) and the real sync
 * (src/lib/live.ts) run twice, each in a sandbox of its own, against an account in memory that decides with the real rules of
 * server/workshops.js (`keepBooked`, `sift`). The clock is made up and moves only when `ruhe` says so, so every run is the same.
 *
 * What is checked is always the same question: after both have been offline (or an answer got lost) and are in touch again, do
 * both and the account say the grams, the reservation, the hours and the state of the printer that one person alone would have
 * booked, one after the other?
 */
import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { rolldown } from 'rolldown';
import { keepBooked, sift } from '../server/workshops.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await rolldown({ input: 'app', cwd: root, logLevel: 'silent', transform: { define: { 'import.meta.env': JSON.stringify({ PROD: true, DEV: false, MODE: 'production', BASE_URL: '/', VITE_API: 'node' }) } },
  plugins: [{ name: 'app', resolveId: (id) => (id === 'app' ? '\0app' : null), load: (id) => (id === '\0app' ? `import { useStore } from ${JSON.stringify(`${root}/src/store.ts`)}; import * as live from ${JSON.stringify(`${root}/src/lib/live.ts`)}; globalThis.APP = { useStore, live };` : null) }] });
const { output } = await bundle.generate({ format: 'iife', name: 'X', codeSplitting: false }); await bundle.close();
const script = new vm.Script(output[0].code, { filename: 'app.js' });

// ---- the clock: timers of both browsers in one row ----
const uhr = { t: Date.parse('2026-12-28T08:00:00Z') }; let reihe = []; let nr = 0;
const spaeter = (fn, ms) => { const id = ++nr; reihe.push({ id, at: uhr.t + Math.max(0, ms || 0), fn }); return id; };
const atem = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
/** Lets `sek` seconds pass: every timer in its order, and what follows from it. */
const ruhe = async (sek = 5) => { const bis = uhr.t + sek * 1000; await atem(); for (;;) { const z = reihe.filter((x) => x.at <= bis).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!z) break; reihe = reihe.filter((x) => x !== z); uhr.t = Math.max(uhr.t, z.at); z.fn(); await atem(); } uhr.t = bis; };
const vor = (min) => { uhr.t += min * 60_000; };

class Server { rev = 0; items = new Map(); browsers = [];
  put(coll, id, value, by = 1) { this.items.set(`${coll}/${id}`, { coll, id, value: value === null ? null : JSON.parse(JSON.stringify(value)), rev: this.rev, by }); }
  seed(o) { this.rev++; for (const [c, l] of Object.entries(o)) for (const x of l) this.put(c, x.id, x); }
  ops(uid, body) { const { ops, base, client } = body; let list = keepBooked(ops, new Map([...this.items.values()].filter((x) => x.coll === 'prints' && x.value?.booked === true).map((x) => [x.id, x])), base ?? null); let left = list.filter((o) => o.held).map((o) => 'prints/' + o.id); let kept = left.length > 0;
    let conflicts = []; if (base !== undefined && base !== null) { const out = sift(list, this.items, base); list = out.write; conflicts = out.conflicts; if (out.same) { kept = true; left = [...left, ...out.left]; } }
    if (list.length) { this.rev++; for (const o of list) this.put(o.coll, o.id, o.value, uid); for (const b of this.browsers) b.event({ rev: this.rev, by: uid, client: kept ? '' : client }); }
        return { ok: true, rev: this.rev, kept, ...(kept ? { left } : {}), ...(conflicts.length ? { conflicts } : {}) }; }
  v(k) { return this.items.get(k)?.value; } list(c) { return [...this.items.values()].filter((x) => x.coll === c && x.value).map((x) => x.value); }
}
class Browser { store = new Map(); offline = false; loseAnswers = 0;
  constructor(srv, uid) { this.srv = srv; this.uid = uid; srv.browsers.push(this); this.store.set('3druckwerkbank:bereich', 'echt'); this.load(); }
  event(d) { if (!this.offline && this.es?.readyState === 1) spaeter(() => this.es?.onmessage?.({ data: JSON.stringify(d) }), 0); }
  load() { const me = this; const inhalt = this.store; const target = new EventTarget(); const doc = new EventTarget(); doc.visibilityState = 'visible'; doc.documentElement = { dataset: {}, style: {} };
    class Storage { getItem(k) { return inhalt.get(k) ?? null; } setItem(k, v) { inhalt.set(k, String(v)); } removeItem(k) { inhalt.delete(k); } key(i) { return [...inhalt.keys()][i]; } get length() { return inhalt.size; } }
    const ls = new Proxy(new Storage(), { get: (t, k) => { const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }, getOwnPropertyDescriptor: (_, k) => (inhalt.has(k) ? { configurable: true, enumerable: true, value: inhalt.get(k) } : undefined), ownKeys: () => [...inhalt.keys()] });
    class Uhr extends Date { constructor(...a) { if (a.length) super(...a); else super(uhr.t); } static now() { return uhr.t; } }
    const alive = { on: true }; this.alive = alive; const T = (fn, ms) => spaeter(() => { if (alive.on) fn(); }, ms); const loc = { hostname: 'localhost', origin: 'http://localhost', hash: '', search: '', pathname: '/', href: 'http://localhost/', reload() {} };
    class ES { constructor() { me.es = this; this.readyState = 1; spaeter(() => { if (!alive.on) return; if (me.offline) this.onerror?.(); else this.onopen?.(); }, 0); } close() { this.readyState = 2; } }
    const g = { console, process: { env: { NODE_ENV: 'production' } }, EventTarget, Event, CustomEvent: globalThis.CustomEvent, URL, URLSearchParams, TextEncoder, TextDecoder, Response, Headers, AbortController, performance, structuredClone, queueMicrotask, crypto: globalThis.crypto, setTimeout: T, clearTimeout: (id) => { reihe = reihe.filter((x) => x.id !== id); }, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: (f) => T(f, 16), localStorage: ls, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Storage, EventSource: ES, document: doc, location: loc, history: { replaceState() {}, state: null }, navigator: { onLine: true, language: 'de' }, Date: Uhr, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target), dispatchEvent: target.dispatchEvent.bind(target),
      fetch: async (url, init) => { if (me.offline || !alive.on) throw new TypeError('Failed to fetch'); const p = String(url).replace(/^.*\/api/, ''); const j = (x, status = 200) => { const t = JSON.stringify(x); return { ok: status < 400, status, json: async () => vm.runInContext('(t)=>JSON.parse(t)', me.ctx)(t) }; };
        if (p === '/workshops') return j({ workshops: [{ id: 7, name: 'W', personal: false, role: 'editor', members: 2 }] });
        if (p.startsWith('/workshops/7/items')) { const s = Number(p.split('since=')[1]); return j({ rev: me.srv.rev, role: 'editor', items: [...me.srv.items.values()].filter((x) => x.rev > s && (s || x.value) && (x.coll !== 'settings' || x.id === 'u' + me.uid)) }); }
        if (p === '/workshops/7/members') return j({ members: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], invites: [], role: 'editor' });
        if (p === '/workshops/7/ops') { const r = me.srv.ops(me.uid, JSON.parse(init.body)); if (me.loseAnswers > 0) { me.loseAnswers--; throw new TypeError('answer lost'); } return j(r); }
        return j({ ok: false }, 404); } };
    g.window = g; g.globalThis = g; g.self = g; this.win = target; this.ctx = vm.createContext(g); script.runInContext(this.ctx); this.app = this.ctx.APP; }
  get st() { return this.app.useStore.getState(); }
  start() { return this.app.live.start(this.uid); }
  kill() { this.alive.on = false; this.es = undefined; }
  /** closes the tab the way a browser does: the page hears of it */
  close() { this.win.dispatchEvent(new Event('pagehide')); this.kill(); }
  async reopen() { this.kill(); this.load(); await this.start(); }
  online() { this.offline = false; if (this.es) { this.es.readyState = 1; } this.win.dispatchEvent(new Event('online')); this.es?.onopen?.(); }
  sp(id) { return this.st.spools.find((x) => x.id === id); } pr(name) { return this.st.prints.find((x) => x.name === name); } dev(id) { return this.st.devices.find((x) => x.id === id); }
}
const spule = (id, rest, x = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#ffffff', initialGrams: 1000, remainingGrams: rest, reservedGrams: 0, location: '', ...x });
const drucker = (id, x = {}) => ({ id, name: id, model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 100, wattage: 100, maintenance: [], ...x });
const projekt = (id, x = {}) => ({ id, name: id, description: '', type: 'x', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Druck', progress: 0, favorite: false, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', milestones: [], versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [], island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, ...x });
async function paar(seed) { const s = new Server(); s.seed(seed); const a = new Browser(s, 1), b = new Browser(s, 2); await a.start(); await b.start(); await ruhe(); return { s, a, b }; }
const plan = (name, x = {}) => ({ printerId: 'd', spoolId: 'r', name, kind: 'final', estimatedMinutes: 60, gramsPlanned: 100, ...x });

// ---- the cases ----
let n = 0, bad = 0; const ok = (name, soll, ist) => { const a = JSON.stringify(soll), b = JSON.stringify(ist); n += 1; if (a !== b) bad += 1; console.log(`${a === b ? 'OK  ' : 'FAIL'} ${name}${a === b ? '' : ` | expected ${a} | got ${b}`}`); };
const seed = () => ({ spools: [spule('r', 500), spule('r2', 500)], devices: [drucker('d')], projects: [projekt('p')] });
/** rest/reserved of a spool in both browsers and in the account; `drei(x)`: the same three times */
const steht = ({ s, a, b }, id = 'r') => [a.sp(id), b.sp(id), s.v(`spools/${id}`)].map((x) => `${x?.remainingGrams}/${x?.reservedGrams}`); const drei = (x) => [x, x, x];
const druckt = ({ a, b, s }) => [a.dev('d'), b.dev('d'), s.v('devices/d')].map((x) => `${x?.status} ${x?.hoursTotal}`);
/** both did something without a connection; then they come back, one after the other */
const zurueck = async (...l) => { for (const x of l) { x.online(); await ruhe(); } await ruhe(20); };
const getrennt = (w) => { w.a.offline = w.b.offline = true; };
const reihenfolgen = async (fall) => { for (const erst of ['a', 'b']) { const w = await paar(seed()); await fall(w, async () => zurueck(...(erst === 'a' ? [w.a, w.b] : [w.b, w.a])), ` (${erst.toUpperCase()} back first)`); w.a.kill(); w.b.kill(); } };

await reihenfolgen(async (w, zu, wie) => { getrennt(w); w.a.st.bookConsumption('r', 40); vor(1); w.b.st.bookConsumption('r', 60); await zu(); ok(`A books 40 g, B 60 g${wie}`, drei('400/0'), steht(w)); });
{ const w = await paar(seed()), { a } = w; a.loseAnswers = 1; a.st.bookConsumption('r', 100); await ruhe(1); vor(1); a.st.bookConsumption('r', 60); await ruhe(60); ok('the answer to a booking is lost, then 60 g more: 160 g in all', [...drei('340/0'), 2], [...steht(w), a.sp('r').handBookings.length]); }
{ const w = await paar(seed()), { a } = w; a.loseAnswers = 1; a.st.bookConsumption('r', 100); await ruhe(1); a.offline = true; vor(1); a.st.bookConsumption('r', 60); await ruhe(1); a.offline = false; await a.reopen(); await ruhe(20); ok('... and the tab was closed in between', drei('340/0'), steht(w)); }
{ const w = await paar(seed()), { a, b } = w; a.offline = true; a.st.bookConsumption('r', 70); a.close(); b.st.bookConsumption('r', 70); await ruhe(); a.offline = false; await a.reopen(); await ruhe(20); ok('booked without a connection and the tab closed at once, B books the same amount: both count', drei('360/0'), steht(w)); }
{ const w = await paar(seed()), { a } = w; a.loseAnswers = 1; a.st.enqueuePrint(plan('x')); await ruhe(1); a.st.enqueuePrint(plan('y')); await ruhe(60); ok('the answer is lost while two prints are planned: both are held back', drei('500/200'), steht(w)); }
{ const w = await paar(seed()), { a } = w; a.st.enqueuePrint(plan('x')); await ruhe(); a.st.startNextPrint('d'); await ruhe(); vor(60); a.st.finishPrint(a.pr('x').id, 'erfolg', 100); await ruhe(3); ok('a print is booked', [...drei('400/0'), ...drei('bereit 101')], [...steht(w), ...druckt(w)]);
  a.st.undo(); await ruhe(20); ok('"Rückgängig" after the save: it runs again, for both and in the account', [...drei('500/100'), ...drei('druckt 100'), 'läuft', 'läuft'], [...steht(w), ...druckt(w), w.b.pr('x').status, w.s.list('prints')[0].status]);
  a.st.finishPrint(a.pr('x').id, 'erfolg', 90); await ruhe(20); ok('... and can be booked anew', [...drei('410/0'), ...drei('bereit 101')], [...steht(w), ...druckt(w)]); }
{ const w = await paar(seed()), { a, b } = w; a.st.enqueuePrint(plan('x')); await ruhe(); a.st.startNextPrint('d'); await ruhe(); b.offline = true; vor(60); a.st.finishPrint(a.pr('x').id, 'erfolg', 100); await ruhe(); b.st.updatePrint(b.pr('x').id, { ...b.pr('x'), name: 'x' }); b.st.tickPrints(uhr.t); await ruhe(); await zurueck(b); ok('a device that slept through the booking does not undo it', [...drei('400/0'), true], [...steht(w), b.pr('x').booked]); }
await reihenfolgen(async (w, zu, wie) => { getrennt(w); w.b.st.bookConsumption('r', 40); vor(5); w.a.st.upsertSpool({ ...w.a.sp('r'), remainingGrams: 460 }); vor(5); w.b.st.bookConsumption('r', 60); await zu(); ok(`B books 40 g, A weighs 460 g, B books 60 g${wie}`, drei('400/0'), steht(w)); });
await reihenfolgen(async (w, zu, wie) => { getrennt(w); w.b.st.upsertSpool({ ...w.b.sp('r'), remainingGrams: 450 }); vor(5); w.a.st.upsertSpool({ ...w.a.sp('r'), remainingGrams: 448 }); vor(5); w.b.st.bookConsumption('r', 50); await zu(); ok(`B weighs 450 g, A 448 g, B books 50 g${wie}`, drei('398/0'), steht(w)); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x')); await ruhe(); w.a.st.startNextPrint('d'); await ruhe(); getrennt(w); vor(60); w.a.st.finishPrint(w.a.pr('x').id, 'erfolg', 100); vor(5); w.a.st.upsertSpool({ ...w.a.sp('r'), remainingGrams: 395 }); vor(5); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', 100); await zu(); ok(`A books a print and weighs 395 g, B books the same print later${wie}`, [...drei('395/0'), ...drei('bereit 101')], [...steht(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x')); await ruhe(); getrennt(w); const p = w.a.pr('x'); w.a.st.updatePrint(p.id, { ...p, spoolId: 'r2' }); w.b.st.startNextPrint('d'); vor(60); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', 100); await zu(); ok(`A gives a print another spool, B prints and books it on the first${wie}`, ['r', ...drei('400/0'), ...drei('500/0')], [w.a.pr('x').spoolId, ...steht(w), ...steht(w, 'r2')]); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x')); await ruhe(); getrennt(w); w.a.st.cancelPrint(w.a.pr('x').id); w.b.st.startNextPrint('d'); await zu(); ok(`A takes a print out of the queue, B starts it${wie}`, ['läuft', ...drei('500/100'), ...drei('druckt 100')], [w.a.pr('x').status, ...steht(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x')); await ruhe(); w.a.st.startNextPrint('d'); await ruhe(); getrennt(w); vor(60); w.a.st.finishPrint(w.a.pr('x').id, 'erfolg', 100); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', 120); await zu(); const g = w.a.pr('x').gramsUsed; ok(`both book the same print, 100 g and 120 g: it counts once${wie}`, [...drei(`${500 - g}/0`), ...drei('bereit 101')], [...steht(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x', { projectId: 'p' })); await ruhe(); getrennt(w); vor(1); w.a.st.deleteProject('p'); w.b.st.setNotes('p', 'hallo'); await zu(); ok(`A deletes a project, B works on it: it is back, and so is its waiting print${wie}`, ['wartend', false, ...drei('500/100')], [w.b.pr('x').status, !!w.a.st.projects[0].deletedAt, ...steht(w)]); });
await reihenfolgen(async (w, zu, wie) => { w.a.st.enqueuePrint(plan('x', { projectId: 'p' })); await ruhe(); getrennt(w); vor(1); w.a.st.deleteProject('p'); w.b.st.startNextPrint('d'); await zu(); ok(`A deletes a project, B starts its print: the print runs and holds its grams${wie}`, ['läuft', ...drei('500/100'), ...drei('druckt 100')], [w.a.pr('x').status, ...steht(w), ...druckt(w)]); });

console.log(bad ? `\n${bad} of ${n} failed` : `\n${n} ok`); process.exit(bad ? 1 : 0);
