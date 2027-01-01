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
  plugins: [{ name: 'app', resolveId: (id) => (id === 'app' ? '\0app' : null), load: (id) => (id === '\0app' ? `import { useStore, pruefsumme } from ${JSON.stringify(`${root}/src/store.ts`)}; import * as live from ${JSON.stringify(`${root}/src/lib/live.ts`)}; globalThis.APP = { useStore, live, pruefsumme };` : null) }] });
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

// ---- a print from several spools, corrected, removed (runde 5, alltag-02, alltag-03) ----
// (`vor(1)` between the two: a stamp of the very same millisecond on both devices would read as "it arrived")
// `passt`: whichever version of the print stands, the spools gave exactly what it says, hold back exactly what it holds, and all three agree
const bunt = (name, x = {}) => ({ ...plan(name), gramsPlanned: 100, parts: [{ spoolId: 'r', grams: 60 }, { spoolId: 'r2', grams: 40 }], ...x });
const passt = (w, hand = {}) => ['r', 'r2'].flatMap((id) => { const l = [w.a.st, w.b.st].map((x) => x.prints).concat([w.s.list('prints')]);
  return [w.a.sp(id), w.b.sp(id), w.s.v(`spools/${id}`)].map((sp, i) => { const teile = l[i].flatMap((p) => { const t = p.parts ?? [{ spoolId: p.spoolId, grams: p.gramsPlanned, used: p.gramsUsed }]; return t.filter((y) => y.spoolId === id).map((y) => [p, y]); });
    const weg = teile.reduce((g, [p, y]) => g + (p.booked || p.status === 'abgebrochen' ? y.used ?? 0 : 0), 0), halt = teile.reduce((g, [p, y]) => g + (!p.booked && ['wartend', 'läuft'].includes(p.status) ? y.grams : 0), 0);
    return `${sp?.remainingGrams}/${sp?.reservedGrams}` === `${500 - weg - (hand[id] ?? 0)}/${halt}` ? 'ok' : `${id}: ${sp?.remainingGrams}/${sp?.reservedGrams}, the prints say ${500 - weg - (hand[id] ?? 0)}/${halt}`; }); });
const alles = Array(6).fill('ok'); const gleich = (w) => JSON.stringify(w.a.st.prints) === JSON.stringify(w.b.st.prints) || 'the browsers disagree';
const laeuft = async (w, x) => { w.a.st.planAndStart(x); await ruhe(); }; const gebucht = async (w, x, g) => { await laeuft(w, x); vor(60); w.a.st.finishPrint(w.a.pr('x').id, 'erfolg', g); await ruhe(); };
const liste = (r, r2) => [{ spoolId: 'r', grams: r }, { spoolId: 'r2', grams: r2 }];
{ const w = await paar(seed()); await laeuft(w, bunt('x')); ok('two colours: each spool holds its own grams back', [...drei('500/60'), ...drei('500/40')], [...steht(w), ...steht(w, 'r2')]);
  vor(60); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', liste(70, 45)); await ruhe(20); ok('... and gives what was booked from it', [...drei('430/0'), ...drei('455/0'), 115], [...steht(w), ...steht(w, 'r2'), w.a.pr('x').gramsUsed]); }
await reihenfolgen(async (w, zu, wie) => { await laeuft(w, bunt('x')); getrennt(w); vor(60); w.a.st.finishPrint(w.a.pr('x').id, 'erfolg', liste(70, 45)); vor(1); w.b.st.bookConsumption('r2', 30); await zu(); ok(`A books two colours, B 30 g of the second by hand${wie}`, [...drei('430/0'), ...drei('425/0')], [...steht(w), ...steht(w, 'r2')]); });
await reihenfolgen(async (w, zu, wie) => { await laeuft(w, bunt('x')); getrennt(w); vor(60); w.a.st.finishPrint(w.a.pr('x').id, 'erfolg', liste(70, 45)); vor(1); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', liste(60, 30)); await zu(); ok(`both book the same two colours with other amounts: it counts once${wie}`, [...alles, true, ...drei('bereit 101')], [...passt(w), gleich(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, plan('x'), 100); getrennt(w); vor(5); w.a.st.correctPrint(w.a.pr('x').id, { parts: [{ spoolId: 'r', grams: 80 }], minutes: 30 }); vor(1); w.b.st.bookConsumption('r', 40); await zu(); ok(`A corrects 100 to 80 g and an hour to half of it, B books 40 g${wie}`, [...drei('380/0'), ...drei('bereit 100.5')], [...steht(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, plan('x'), 100); getrennt(w); vor(5); w.a.st.correctPrint(w.a.pr('x').id, { parts: [{ spoolId: 'r', grams: 80 }] }); vor(1); w.b.st.correctPrint(w.b.pr('x').id, { parts: [{ spoolId: 'r2', grams: 60 }] }); await zu(); ok(`both correct the same booking, other grams and another spool: one of them stands, whole${wie}`, [...alles, true], [...passt(w), gleich(w)]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, bunt('x'), liste(50, 50)); getrennt(w); vor(5); w.a.st.correctPrint(w.a.pr('x').id, { parts: liste(30, 50) }); vor(1); w.b.st.correctPrint(w.b.pr('x').id, { parts: liste(50, 77) }); await zu(); ok(`each corrects another spool of the same print: both stand, in the print and on the spools${wie}`, [...alles, true, 107, ...drei('470/0'), ...drei('423/0')], [...passt(w), gleich(w), w.a.pr('x').gramsUsed, ...steht(w), ...steht(w, 'r2')]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, bunt('x'), 100); getrennt(w); vor(5); w.a.st.correctPrint(w.a.pr('x').id, { minutes: 120 }); vor(1); w.b.st.correctPrint(w.b.pr('x').id, { endedAt: new Date(uhr.t - 60 * 60_000).toISOString() }); await zu(); const p = w.a.pr('x'), h = (Date.parse(p.finishedAt) - Date.parse(p.startedAt)) / 3_600_000; ok(`A corrects how long, B when: start and end stay one statement, the hours fit it${wie}`, [...alles, true, ...drei(`bereit ${100 + h}`)], [...passt(w), gleich(w), ...druckt(w)]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, bunt('x'), 100); getrennt(w); vor(5); w.a.st.removePrint(w.a.pr('x').id); vor(1); w.b.st.bookConsumption('r', 40); await zu(); ok(`A removes a booked print, B books 40 g by hand${wie}`, [...drei('460/0'), ...drei('500/0'), ...drei('bereit 100'), 0], [...steht(w), ...steht(w, 'r2'), ...druckt(w), w.b.st.prints.length]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, bunt('x'), 100); getrennt(w); vor(5); w.a.st.removePrint(w.a.pr('x').id); vor(1); w.b.st.correctPrint(w.b.pr('x').id, { parts: liste(50, 20) }); await zu(); ok(`A removes a print, B corrects it: what was changed stays, and so does its booking${wie}`, [...alles, true, 1], [...passt(w), gleich(w), w.a.st.prints.length]); });
await reihenfolgen(async (w, zu, wie) => { await laeuft(w, plan('x')); getrennt(w); vor(30); w.a.st.switchSpool(w.a.pr('x').id, { to: 'r2', grams: 30 }); vor(1); w.b.st.bookConsumption('r2', 10); await zu(); ok(`A changes the spool under way, B books from the new one${wie}`, [...drei('500/30'), ...drei('490/70')], [...steht(w), ...steht(w, 'r2')]); });
await reihenfolgen(async (w, zu, wie) => { await laeuft(w, plan('x')); getrennt(w); vor(30); w.a.st.switchSpool(w.a.pr('x').id, { to: 'r2', grams: 30 }); vor(30); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', 100); await zu(); ok(`A changes the spool, B books the print without knowing it: one story, and the spools fit it${wie}`, [...alles, true, true], [...passt(w), gleich(w), w.a.pr('x').booked]); });
await reihenfolgen(async (w, zu, wie) => { await gebucht(w, plan('x'), 100); getrennt(w); vor(5); w.a.st.upsertSpool({ ...w.a.sp('r'), remainingGrams: 390 }); vor(5); w.b.st.correctPrint(w.b.pr('x').id, { parts: [{ spoolId: 'r', grams: 70 }] }); await zu(); ok(`A weighs 390 g, B corrects the print from before it: the scale wins${wie}`, drei('390/0'), steht(w)); });
await reihenfolgen(async (w, zu, wie) => { await laeuft(w, bunt('x')); getrennt(w); vor(60); w.a.st.deleteSpool('r2'); vor(1); w.b.st.finishPrint(w.b.pr('x').id, 'erfolg', liste(60, 40)); await zu(); const p = w.a.pr('x'); ok(`A deletes the second spool, B books the print: no print names a spool that is gone${wie}`, [true, true, ...drei('440/0')], [gleich(w), (p.parts ?? [p]).every((x) => !x.spoolId || !!w.a.sp(x.spoolId)), ...steht(w)]); });
await reihenfolgen(async (w, zu, wie) => { getrennt(w); vor(120); w.a.st.enterPastPrint({ name: 'x', kind: 'final', printerId: 'd', parts: liste(30, 20), minutes: 60, endedAt: new Date(uhr.t - 30 * 60_000).toISOString(), result: 'erfolg' }); vor(1); w.b.st.bookConsumption('r', 10); await zu(); ok(`A enters a print from before, B books by hand${wie}`, [...drei('460/0'), ...drei('480/0'), ...drei('bereit 101')], [...steht(w), ...steht(w, 'r2'), ...druckt(w)]); });

// ---- what reading the stored workshop rewrites is no change of this browser (src/store.ts `belegNachLesen`) ----
// A build before 31.12.2026 wrote the text of its slot into a spool, `normalizeState` takes it out on every load. The spool as it was stored
// is what the record of the sync speaks of: read otherwise, it counted as changed here and stayed as a whole against the booking of the other device.
{ const ams = { ...drucker('ams'), kind: 'ams', slots: [{ index: 1, spoolId: 'r' }] }, alt = (x) => ({ ...x, location: 'ams Slot 1' });
  const w = await paar({ ...seed(), devices: [drucker('d'), ams] }), { s, a, b } = w; a.close(); await ruhe(1);
  const KEY = '3druckwerkbank:echt:v1', REC = '3druckwerkbank:live', kopf = /^\{"gehoert":\{[^{}]*\},/.exec(a.store.get(KEY))?.[0] ?? '{', st = JSON.parse(`{${a.store.get(KEY).slice(kopf.length)}`);
  st.state.spools = st.state.spools.map((x) => (x.id === 'r' ? alt(x) : x)); a.store.set(KEY, kopf + JSON.stringify(st).slice(1));
  const rec = JSON.parse(a.store.get(REC)); rec.hashes['spools/r'] = a.app.pruefsumme(JSON.stringify(st.state.spools.find((x) => x.id === 'r'))); delete rec.bases; a.store.set(REC, JSON.stringify(rec));
  s.items.get('spools/r').value = alt(s.v('spools/r'));   // (the account holds the old form as well)
  b.st.bookConsumption('r', 100); await ruhe(); await a.reopen(); await ruhe(20);
  ok('a spool stored in the words of an older build, booked on the other device meanwhile: the booking stands', [...drei('400/0'), 1, ''], [...steht(w), s.v('spools/r').handBookings?.length, a.sp('r').location]);
  a.offline = true; a.st.upsertSpool({ ...a.sp('r'), notes: 'trocken lagern' }); a.close(); vor(1); b.st.bookConsumption('r', 50); await ruhe(); a.offline = false; await a.reopen(); await ruhe(20);
  ok('... and a note written here afterwards meets the next booking field by field', [...drei('350/0'), 'trocken lagern'], [...steht(w), s.v('spools/r').notes]); a.kill(); b.kill(); }
// (the settings of the first browser of an account went into it as they were made, and read with one field more after the next load)
{ const s = new Server(); s.seed(seed()); const pc = new Browser(s, 1); await pc.start(); await ruhe(); pc.close(); await ruhe(1);
  const handy = new Browser(s, 1); await handy.start(); await ruhe(); handy.st.setSettings({ userName: 'Elias', theme: 'dunkel' }); await ruhe(); await pc.reopen(); await ruhe(20);
  ok('settings made on the phone while the first browser of the account was closed: they stand in all three', drei('Elias dunkel'), [pc.st.settings, handy.st.settings, s.v('settings/u1')].map((x) => `${x?.userName} ${x?.theme}`)); pc.kill(); handy.kill(); }

console.log(bad ? `\n${bad} of ${n} failed` : `\n${n} ok`); process.exit(bad ? 1 : 0);
