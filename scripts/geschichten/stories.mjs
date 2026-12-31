// Stories: what people do on two or three windows, on a line that comes and goes, in an order chance picks; and what must be true
// at the end, once everybody is back on the line. A story is a list of steps { w: window, a: action, p: four numbers, dt: seconds until
// the next step }, so a failing one can be printed, replayed and cut down to the few steps that matter (`shorten`).
import { Device, World, Window, rng } from './welt.mjs';

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, sorted(v[k])])) : v);
const text = (x) => JSON.stringify(x); const same = (a, b) => text(sorted(a)) === text(sorted(b));
const pick = (list, n) => (list.length ? list[n % list.length] : undefined);
export const LISTS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'];

// ---- the workshop everybody starts with ----
const AT = '2026-12-01T10:00:00Z';
export const spool = (id, x = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#ffffff', initialGrams: 5000, remainingGrams: 5000, reservedGrams: 0, location: '', ...x });
export const printer = (id, x = {}) => ({ id, name: id, model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 100, wattage: 100, maintenance: [], ...x });
export const project = (id, x = {}) => ({ id, name: id, description: '', type: 'x', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Druck', progress: 0, favorite: false, createdAt: AT, updatedAt: AT, milestones: [], versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [], island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, ...x });
export const task = (id, x = {}) => ({ id, title: id, done: false, kind: 'allgemein', order: 0, createdAt: AT, ...x });
/** (with a print whose time was up long ago: whoever opens the app first enters the result, and sometimes both do, with the same end) */
export const START = () => ({
  spools: [spool('r1'), spool('r2', { reservedGrams: 50 }), spool('r3')], devices: [printer('d1'), printer('d2', { status: 'druckt' }), { ...printer('ams'), kind: 'ams', slots: [{ index: 1 }, { index: 2 }, { index: 3 }] }],
  projects: [project('p1', { milestones: [{ id: 'm1', title: 'eins', done: false, order: 0 }, { id: 'm2', title: 'zwei', done: false, order: 1 }] }), project('p2')],
  tasks: [task('t1', { projectId: 'p1' }), task('t2', { order: 1 })], shopping: [{ id: 's1', title: 'Kleber', qty: '1', done: false }], reports: [], energy: [],
  prints: [{ id: 'pr0', name: 'Über Nacht', kind: 'final', printerId: 'd2', spoolId: 'r2', projectId: 'p1', status: 'läuft', startedAt: '2026-12-28T01:00:00.000Z', estimatedMinutes: 60, gramsPlanned: 50, queueOrder: 0, resultDue: true }],
  appointments: [{ id: 'a1', title: 'Messe', at: '2026-12-30T10:00:00.000Z', kind: 'termin' }],
});

// ---- what a person does (weight, action on the store) ----
/** (written out here and not asked of src/lib/druckteile.ts: the check may not believe what it checks) */
const partsOf = (p) => p.parts ?? [{ spoolId: p.spoolId, grams: p.gramsPlanned, used: p.gramsUsed }]; const over = (p) => (p.booked || p.status === 'abgebrochen') && !!p.startedAt;
const parts = (l) => ({ spoolId: l[0][0], gramsPlanned: l.reduce((n, [, g]) => n + g, 0), parts: l.map(([spoolId, grams]) => ({ spoolId, grams })) });
const printers = (s) => s.devices.filter((x) => x.kind === 'drucker'); const usable = (s) => s.spools.filter((x) => !x.emptiedAt);
const on = (list, n, fn) => { const x = pick(list, n); if (x) fn(x); };
export const ACTIONS = {
  book: [6, (s, p) => on(s.spools, p[0], (x) => s.bookConsumption(x.id, 10 + p[1] % 50, p[2] % 3 ? undefined : `n${p[1]}`))],
  weigh: [2, (s, p) => on(s.spools, p[0], (x) => s.upsertSpool({ ...x, remainingGrams: 3000 + p[1] % 1000 }))],
  plan: [6, (s, p) => { const d = pick(printers(s), p[0]), r = pick(usable(s), p[1]), pr = p[2] % 3 ? pick(s.projects.filter((x) => !x.deletedAt && !x.archivedAt), p[2]) : undefined; if (d && r) s.enqueuePrint({ printerId: d.id, spoolId: r.id, projectId: pr?.id, name: `druck${p[3] % 1000}`, kind: 'final', estimatedMinutes: 30 + p[3] % 60, gramsPlanned: 10 + p[3] % 90 }); }],
  begin: [6, (s, p) => on(printers(s).filter((x) => s.prints.some((y) => y.printerId === x.id && y.status === 'wartend')), p[0], (x) => s.startNextPrint(x.id))],
  finish: [6, (s, p) => on(s.prints.filter((x) => x.status === 'läuft'), p[0], (x) => s.finishPrint(x.id, ['erfolg', 'fehldruck', 'nacharbeit'][p[1] % 3], p[2] % 2 ? 10 + p[2] % 80 : undefined))],
  cancel: [3, (s, p) => on(s.prints.filter((x) => x.status === 'läuft' || x.status === 'wartend'), p[0], (x) => s.cancelPrint(x.id, p[1] % 2 ? 5 + p[1] % 30 : undefined))],
  change: [2, (s, p) => on(s.prints.filter((x) => x.status === 'wartend'), p[0], (x) => s.updatePrint(x.id, { ...x, spoolId: p[2] % 2 ? pick(usable(s), p[1])?.id : x.spoolId, gramsPlanned: p[2] % 3 ? 10 + p[1] % 90 : x.gramsPlanned }))],
  // a print from two spools, its spool changed under way, corrected, taken out again, entered when it was over (src/lib/druckbuchung.ts)
  colours: [3, (s, p, now) => { const free = printers(s).filter((x) => !s.prints.some((y) => y.printerId === x.id && y.status === 'läuft')), d = pick(free, p[0]), l = usable(s), a = pick(l, p[1]), b = pick(l, p[1] + 1 + p[2] % 2); if (d && a && b && a !== b) s.planAndStart({ printerId: d.id, name: `bunt${p[3] % 1000}`, kind: p[2] % 4 ? 'final' : 'test', estimatedMinutes: 30 + p[3] % 60, projectId: p[2] % 3 ? pick(s.projects.filter((x) => !x.deletedAt && !x.archivedAt), p[2])?.id : undefined, ...parts([[a.id, 10 + p[3] % 60], [b.id, 5 + p[2] % 40]]) }, new Date(now - (p[3] % 20) * 60e3).toISOString()); }],
  swap: [3, (s, p) => on(s.prints.filter((x) => x.status === 'läuft'), p[0], (x) => { const now = partsOf(x).filter((y) => !y.until); s.switchSpool(x.id, { from: pick(now, p[1])?.spoolId, to: p[2] % 5 ? pick(usable(s), p[2])?.id : undefined, grams: p[3] % 3 ? p[3] % 40 : undefined }); })],
  correct: [4, (s, p, now) => on(s.prints.filter((x) => over(x)), p[0], (x) => s.correctPrint(x.id, { ...(p[1] % 3 ? { parts: partsOf(x).map((y, i) => ({ spoolId: p[1] % 5 || i ? y.spoolId : pick(usable(s), p[1])?.id, grams: 5 + (p[2] + i * 7) % 60 })) } : {}), ...(p[2] % 3 === 0 ? { minutes: 20 + p[2] % 80 } : {}), ...(p[3] % 5 === 0 ? { endedAt: new Date(now - (p[3] % 50) * 60e3).toISOString() } : {}), ...(p[3] % 4 === 0 ? { result: ['erfolg', 'fehldruck', 'nacharbeit', 'abgebrochen'][p[3] % 16 >> 2], reasons: ['haftung'] } : {}) }))],
  remove: [1.5, (s, p) => on(s.prints.filter((x) => over(x)), p[0], (x) => s.removePrint(x.id))],
  past: [2, (s, p, now) => { const d = pick(printers(s), p[0]), l = usable(s), a = pick(l, p[1]), b = p[2] % 2 ? pick(l, p[1] + 1) : undefined; if (d && a) s.enterPastPrint({ name: `war${p[3] % 1000}`, kind: 'final', printerId: d.id, projectId: p[2] % 3 ? pick(s.projects.filter((x) => !x.deletedAt && !x.archivedAt), p[2])?.id : undefined, parts: [{ spoolId: a.id, grams: 5 + p[3] % 50 }, ...(b ? [{ spoolId: b.id, grams: 5 + p[2] % 30 }] : [])], minutes: 20 + p[3] % 90, endedAt: new Date(now - (p[2] % 600) * 60e3).toISOString(), result: p[3] % 3 ? 'erfolg' : 'fehldruck' }); }],
  queue: [1, (s, p) => on(s.prints.filter((x) => x.status === 'wartend'), p[0], (x) => s.movePrint(x.id, p[1] % 2 ? 1 : -1))],
  clock: [3, (s, p, now) => s.tickPrints(now)],
  undo: [7, (s) => { if (s.ui.toast?.undo) s.undo(); }],
  spoolGone: [1.2, (s, p) => on(s.spools, p[0], (x) => s.deleteSpool(x.id))],
  spoolEmpty: [1.5, (s, p) => on(s.spools, p[0], (x) => s.retireSpool(x.id, !x.emptiedAt))],
  dry: [1.5, (s, p) => on(s.spools, p[0], (x) => s.startDrying(x.id, { temp: 50, hours: 4 }))],
  slot: [1.5, (s, p) => { if (s.devices.some((x) => x.id === 'ams')) s.assignSlot('ams', 1 + p[1] % 3, p[2] % 4 ? pick(s.spools, p[0])?.id : undefined); }],
  tick: [2, (s, p) => on(s.tasks, p[0], (x) => s.toggleTask(x.id))],
  skip: [1, (s, p) => on(s.tasks, p[0], (x) => s.skipTask(x.id))],
  tomorrow: [1, (s, p) => on(s.tasks, p[0], (x) => s.postponeTask(x.id))],
  taskNew: [1, (s, p) => s.addTask({ title: `neu${p[0] % 1000}`, kind: 'allgemein', projectId: p[1] % 2 ? pick(s.projects, p[1])?.id : undefined })],
  taskGone: [1, (s, p) => on(s.tasks, p[0], (x) => s.deleteTask(x.id))],
  taskMove: [0.6, (s, p) => on(s.tasks, p[0], (x) => s.moveTask(x.id, p[1] % 2 ? 1 : -1))],
  notes: [2, (s, p) => on(s.projects, p[0], (x) => s.setNotes(x.id, `notiz${p[1]}`))],
  rename: [1.5, (s, p) => on(s.projects, p[0], (x) => s.upsertProject({ ...x, name: `name${p[1]}` }))],
  favourite: [1, (s, p) => on(s.projects, p[0], (x) => s.toggleFavorite(x.id))],
  diary: [1.5, (s, p) => on(s.projects.filter((x) => !x.deletedAt), p[0], (x) => s.addHistory(x.id, 'notiz', `eintrag${p[1]}`))],
  milestone: [2, (s, p) => on(s.projects.filter((x) => x.milestones.length), p[0], (x) => { const m = pick(x.milestones, p[1]); s.setMilestone(x.id, m.id, { done: !m.done }); })],
  milestoneNew: [1, (s, p) => on(s.projects, p[0], (x) => s.addMilestone(x.id, `ms${p[1] % 1000}`))],
  stage: [1, (s, p) => on(s.projects, p[0], (x) => s.setStage(x.id, ['Idee', 'Druck', 'Planung'][p[1] % 3]))],
  need: [1, (s, p) => on(s.projects, p[0], (x) => on(s.spools, p[1], (r) => s.setRequiredSpool(x.id, r.id, p[1] % 200)))],
  trash: [1.2, (s, p) => on(s.projects.filter((x) => !x.deletedAt), p[0], (x) => s.deleteProject(x.id))],
  restore: [1.5, (s, p) => on(s.projects.filter((x) => x.deletedAt), p[0], (x) => s.restoreProject(x.id))],
  purge: [0.8, (s, p) => on(s.projects.filter((x) => x.deletedAt), p[0], (x) => s.purgeProject(x.id))],
  archive: [1, (s, p) => on(s.projects.filter((x) => !x.deletedAt && !x.archivedAt), p[0], (x) => s.archiveProject(x.id, 'gut', [`lehre${p[1] % 1000}`]))],
  reopen: [1, (s, p) => on(s.projects.filter((x) => x.archivedAt), p[0], (x) => s.reopenProject(x.id))],
  double: [0.7, (s, p) => on(s.projects, p[0], (x) => s.duplicateProject(x.id))],
  buy: [1, (s, p) => s.addShopping({ title: `kauf${p[0] % 1000}`, qty: '1' })],
  bought: [1, (s, p) => on(s.shopping, p[0], (x) => s.toggleShopping(x.id))],
  buyGone: [0.7, (s, p) => on(s.shopping, p[0], (x) => s.deleteShopping(x.id))],
  hours: [0.6, (s, p) => on(printers(s), p[0], (x) => s.upsertDevice({ ...x, hoursTotal: 200 + p[1] % 300 }))],
  service: [0.8, (s, p) => on(s.devices, p[0], (x) => s.addMaintenance(x.id, `w${p[1] % 1000}`, '2027-01-10T00:00:00.000Z', { everyDays: 10 }))],
  serviced: [1, (s, p) => on(s.devices.filter((x) => x.maintenance.length), p[0], (x) => s.toggleMaintenance(x.id, pick(x.maintenance, p[1]).id))],
  printerGone: [0.4, (s, p) => on(printers(s), p[0], (x) => s.deleteDevice(x.id))],
  date: [1, (s, p) => { const x = p[0] % 2 ? pick(s.appointments, p[1]) : undefined; s.upsertTermin(x ? { ...x, at: new Date(Date.parse('2027-01-01T10:00:00Z') + (p[2] % 100) * 3600e3).toISOString() } : { id: `a-${p[2]}`, title: `termin${p[2] % 1000}`, at: '2027-01-05T10:00:00.000Z', kind: 'erinnerung' }); }],
  dateGone: [0.7, (s, p) => on(s.appointments, p[0], (x) => s.deleteTermin(x.id))],
  energy: [0.5, (s, p) => s.addEnergy({ at: '2026-12-28T10:00:00.000Z', wh: p[0] % 1000, pricePerKwh: 0.3, source: 'messung' })],
  energyGone: [0.4, (s, p) => on(s.energy, p[0], (x) => s.deleteEnergy(x.id))],
};
/** What happens to a window instead: the line, the page, the process. */
const EVENTS = { offline: 5, online: 7, loseAnswer: 3, reload: 2.5, kill: 1.5, close: 1.5, open: 3 };

/** Somebody goes from one tab to the other (`tabs`). On its own: a new kind of event would make another story of every seed. */
const TABS = { hide: 7, show: 7 };

/** A story by its seed. `only`: these actions alone (events always happen). */
export function story(seed, steps = 14, { windows = 2, only, without = [], tabs = false } = {}) {
  const r = rng(seed * 7919 + 3);
  const weights = [...Object.entries(ACTIONS).filter(([k]) => !only || only.includes(k)).map(([k, [w]]) => [k, w]), ...Object.entries({ ...EVENTS, ...(tabs ? TABS : {}) })].filter(([k]) => !without.includes(k));
  const sum = weights.reduce((n, [, w]) => n + w, 0);
  return Array.from({ length: steps }, () => {
    let q = r() * sum, a = weights[0][0]; for (const [k, w] of weights) { q -= w; if (q <= 0) { a = k; break; } }
    return { w: Math.floor(r() * windows), a, p: [0, 1, 2, 3].map(() => Math.floor(r() * 1e6)), dt: r() < 0.45 ? 0.05 + r() * 0.6 : r() < 0.6 ? 1 + r() * 3 : r() < 0.8 ? 10 + r() * 60 : 600 + r() * 4000 };
  });
}

const STAMPS = new Set(['updatedAt', 'weighedAt', 'drawnAt', 'heldAt', 'hoursSetAt', 'takenAt', 'bookedAt']);
/** Fields the app reckons itself or that follow from another entry: checked by the sums below, not as "who wrote last". */
const RECKONED = { spools: new Set(['reservedGrams', 'remainingGrams', 'handBookings', 'location', 'tray', 'notes']), devices: new Set(['status', 'hoursTotal', 'slots']), projects: new Set(['progress', 'stage', 'archivedAt', 'beforeArchive', 'requiredSpools', 'deletedAt']), tasks: new Set(['order']) };
const flat = (s) => new Map(LISTS.flatMap((c) => (s[c] ?? []).map((x) => [`${c}/${x.id}`, x])));
const WORKSHOP = 7;

/**
 * Plays a story and answers what is wrong at the end. `shared`: windows 0 and 1 are two windows of ONE browser (one storage, one line).
 * `apart`: seconds between the starts of the windows. `clocks`: hours each window's clock is off. `dark`: see World.
 */
export async function play(steps, { seed = 1, windows = 2, shared = false, slow = 1, apart = 0, clocks, dark = false } = {}) {
  const world = new World(seed, { slow, dark }); world.server.fill(WORKSHOP, START()); const browser = shared ? new Device() : null;
  const all = Array.from({ length: windows }, (_, i) => new Window(world, shared && i < 2 ? 1 : i + 1, browser && i < 2 ? browser : new Device(), 'ABC'[i]));
  all.forEach((x, i) => { x.clockOff = (clocks?.[i] ?? 0) * 3600e3; });
  for (const x of all) { x.start(); await world.rest(apart); } await world.rest(6);
  // what was done, for the comparison at the end
  const seen = { made: new Map(), gone: new Map(), fields: new Map(), touched: new Map(), rows: new Map(), rowsGone: new Set(), weighed: new Map(), spoolOf: new Map(), ended: new Set(), first: new Map(), ran: new Map(), unnamed: new Set(), hoursSet: false, printsGone: false };
  const closed = all.map(() => false), protocol = [];
  // Known limit: a window that dies without a word while ANOTHER one of the same browser goes on leaves no note, and the other one's
  // workshop goes over its last second. So in a shared browser a window only dies like this once it has sent what it had.
  const alone = (x) => !x.device.windows.some((y) => y !== x && y.alive.on); const clock = () => `+${((world.t - Date.parse('2026-12-28T08:00:00Z')) / 1000).toFixed(1)}s`;
  for (const [i, { w, a, p, dt }] of steps.entries()) {
    const n = w % windows, x = all[n];
    if (a in ACTIONS) {
      if (!closed[n] && x.state.projects.length + x.state.spools.length > 0 && (x.app.live.liveNow().activeId || x.offline)) { x.show(true); act(i, n, x, a, p); }
    } else if (event(n, x, a)) protocol.push(`${i} ${clock()} ${x.name} ${a}`);
    await world.rest(dt);
    for (const y of all) if (y.alive.on) for (const pr of y.state.prints) if (pr.spoolId && !seen.ended.has(pr.id)) seen.spoolOf.set(pr.id, pr.spoolId);
  }
  // everybody comes back and has time to agree
  for (const [i, x] of all.entries()) { x.loseAnswers = 0; if (x.offline) line(x, true); if (closed[i]) x.reopen(); await world.rest(8); }
  await world.rest(150);
  const faults = check(world, all, seen); for (const x of all) x.kill();
  return { faults, protocol };

  function line(x, up) { for (const y of all) if (y.device === x.device && y.offline === up) { if (up) y.goOnline(); else y.goOffline(); } }
  function event(n, x, a) {
    if (a === 'offline' && !x.offline) line(x, false); else if (a === 'online' && x.offline) line(x, true); else if (a === 'loseAnswer') x.loseAnswers = 1;
    else if (a === 'reload' && !closed[n]) { x.close(); x.reopen(); } else if (a === 'kill' && !closed[n]) { if (alone(x) || x.app.live.waitingOnDevice() === 0) x.kill(); else x.close(); closed[n] = true; } else if (a === 'close' && !closed[n]) { x.close(); closed[n] = true; }
    else if (a === 'hide' && !closed[n]) x.show(false); else if (a === 'show' && !closed[n]) x.show(true);
    else if (a === 'open' && closed[n]) { x.reopen(); closed[n] = false; } else return false;
    return true;
  }
  function act(i, n, x, a, p) {
    const before = flat(x.state), hint = x.state.ui.toast?.text;
    try { ACTIONS[a][1](x.state, p, world.t + x.clockOff); } catch (e) { world.log.push(['throws', a, e.message]); }
    const after = flat(x.state), diff = []; const touch = (k, what) => seen.touched.set(k, [...(seen.touched.get(k) ?? []), [n, i, what]]);
    for (const [k, v] of after) {
      const b = before.get(k); if (b === v) continue; const c = k.slice(0, k.indexOf('/'));
      if (!b) { diff.push(`+${k}`); seen.made.set(k, i); touch(k, '+'); }
      else {
        const f = [...new Set([...Object.keys(b), ...Object.keys(v)])].filter((q) => !same(b[q], v[q]) && !STAMPS.has(q)); if (!f.length) continue;
        diff.push(`${k}:${f.map((q) => q + (typeof v[q] !== 'object' ? `=${v[q]}` : '')).join(',')}`); touch(k, f);
        if (f.includes('startedAt') && v.finishedAt && !f.includes('finishedAt')) f.push('finishedAt');   // (one correction sets both)
        for (const q of f) seen.fields.set(`${k}.${q}`, [...(seen.fields.get(`${k}.${q}`) ?? []), [n, i, v[q]]]);
      }
      for (const q of ['history', 'milestones', 'maintenance', 'handBookings', 'versions']) {
        const had = new Set((b?.[q] ?? []).map((y) => y.id)), has = new Set((v[q] ?? []).map((y) => y.id));
        for (const y of has) if (!had.has(y)) seen.rows.set(`${k}|${q}|${y}`, i); for (const y of had) if (!has.has(y)) seen.rowsGone.add(`${k}|${q}|${y}`);
      }
      if (c === 'spools' && v.weighedAt && v.weighedAt !== b?.weighedAt) seen.weighed.set(`${k}@${v.weighedAt}`, v.remainingGrams);
      if (c === 'prints' && b?.status === 'läuft' && v.status !== 'läuft') seen.ran.set(v.id, [...(seen.ran.get(v.id) ?? []), Date.parse(v.finishedAt) || 0]);
      if (c === 'prints' && !b && over(v)) seen.ran.set(v.id, [Date.parse(v.finishedAt) || 0]);
      // (a spool that was deleted leaves its part without a name; if it comes back, its grams can no longer be told from here)
      if (c === 'prints' && b) for (const y of partsOf(b)) if (y.spoolId && partsOf(v).filter((q) => !q.spoolId).length > partsOf(b).filter((q) => !q.spoolId).length) seen.unnamed.add(y.spoolId);
      if (c === 'prints') { if ((v.booked || v.status === 'abgebrochen') && v.gramsUsed) { seen.ended.add(v.id); if (v.takenAt && !(seen.first.get(v.id) <= v.takenAt)) seen.first.set(v.id, v.takenAt); if (v.spoolId) seen.spoolOf.set(v.id, v.spoolId); else seen.spoolOf.delete(v.id); } else if (v.spoolId) { seen.ended.delete(v.id); seen.spoolOf.set(v.id, v.spoolId); } }
      if (c === 'devices' && v.hoursSetAt !== b?.hoursSetAt) seen.hoursSet = true;
    }
    for (const k of before.keys()) if (!after.has(k)) { diff.push(`-${k}`); seen.gone.set(k, i); touch(k, '-'); if (/^(devices|prints)\//.test(k)) seen.printsGone = true; }
    protocol.push(`${i} ${clock()} ${x.name}${x.offline ? ' (offline)' : ''} ${a} -> ${diff.join(' | ') || 'nothing'}${a === 'undo' ? ` [${hint} -> ${x.state.ui.toast?.text}]` : ''}`);
  }
}

/** What must hold once everybody is back: all the same, nothing vanished, and the sums come out. */
function check(world, all, seen) {
  const faults = []; const fault = (kind, what) => faults.push({ kind, what });
  const server = new Map([...world.server.workshop(WORKSHOP).items].filter(([k, x]) => x.value && !k.startsWith('settings/')).map(([k, x]) => [k, x.value]));
  const list = (c) => [...server].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => v);
  for (const x of all) {
    const l = x.app.live.liveNow(); if (l.waiting || !l.on || !l.activeId) fault('still waiting', `${x.name}: ${text({ waiting: l.waiting, on: l.on, rejected: l.rejected })}`);
    const has = flat(x.state);
    for (const [k, v] of server) { const y = has.get(k); if (!y) fault('not equal', `${x.name} lacks ${k}`); else if (!same(v, y)) fault('not equal', `${x.name} ${k}: ${[...new Set([...Object.keys(v), ...Object.keys(y)])].filter((q) => !same(v[q], y[q])).map((q) => `${q} ${text(y[q])} instead of ${text(v[q])}`).join('; ')}`); }
    for (const k of has.keys()) if (!server.has(k)) fault('not equal', `${x.name} has ${k} and the account does not`);
    for (const k of x.device.store.keys()) if (k.startsWith('3druckwerkbank:offen:')) fault('note left', `${x.name}: ${k}`);
  }
  const prints = list('prints'), took = (p) => (p.booked || p.status === 'abgebrochen') && p.gramsUsed;
  for (const s of list('spools')) {
    const held = prints.filter((p) => !p.booked && ['wartend', 'läuft', 'geplant'].includes(p.status)).flatMap(partsOf).filter((y) => y.spoolId === s.id).reduce((n, y) => n + y.grams, 0);
    if (Math.abs(held - s.reservedGrams) > 1e-6) fault('reserved', `${s.id}: ${s.reservedGrams} instead of ${held}`);
    const since = s.weighedAt ?? '', start = since ? seen.weighed.get(`spools/${s.id}@${since}`) : 5000; if (start === undefined) { fault('weighed', `${s.id}: nobody weighed at ${since}`); continue; }
    const hand = (s.handBookings ?? []).filter((h) => h.at > since), 
      // (grams leave a spool when it is taken out or the print ends, not when somebody books it: a weighing after that has seen them)
      left = (p, y) => [y?.until, p.finishedAt, p.takenAt].filter(Boolean).sort()[0] ?? '', gave = (p) => (p.parts ? p.parts.filter((y) => y.spoolId === s.id && left(p, y) >= since).reduce((n, y) => n + (y.used ?? 0) - (y.over ?? 0), 0) : (p.spoolId ?? seen.spoolOf.get(p.id)) === s.id && left(p) >= since ? p.gramsUsed : 0), off = prints.filter((p) => took(p) && gave(p));
    for (const p of prints) if (Math.abs(partsOf(p).reduce((n, y) => n + y.grams, 0) - p.gramsPlanned) > 0.5 || (took(p) && Math.abs(partsOf(p).reduce((n, y) => n + (y.used ?? 0), 0) - p.gramsUsed) > 0.5)) fault('parts', `${p.id}: ${text(partsOf(p))} for ${p.gramsPlanned}/${p.gramsUsed}`);
    if (seen.unnamed.has(s.id)) continue;
    const right = start - hand.reduce((n, h) => n + h.grams, 0) - off.reduce((n, p) => n + gave(p), 0);
    // (booked here, weighed, and booked there once more: whoever weighed had taken it off before, the number is right without it)
    const doppelt = off.filter((p) => seen.first.get(p.id) <= since).reduce((n, p) => n + gave(p), 0);
    if (Math.abs(right - s.remainingGrams) > 1e-6 && !(doppelt && Math.abs(right + doppelt - s.remainingGrams) < 1e-6)) fault('grams', `${s.id}: ${s.remainingGrams} instead of ${right} (start or scales ${start}, by hand ${hand.map((h) => h.grams)}, prints ${off.map(gave)})`);
  }
  for (const d of list('devices').filter((x) => x.kind === 'drucker')) {
    const runs = prints.some((p) => p.printerId === d.id && p.status === 'läuft'); if (runs !== (d.status === 'druckt')) fault('printer', `${d.id} says ${d.status}, a print runs: ${runs}`);
    if (seen.hoursSet || seen.printsGone) continue;
    const hours = prints.filter((p) => p.printerId === d.id && (p.booked || p.status === 'abgebrochen') && seen.ran.has(p.id)).reduce((n, p) => n + Math.max(0, (Date.parse(p.finishedAt) - Date.parse(p.startedAt)) / 3600e3), 100);
    if (prints.some((p) => p.printerId === d.id && seen.ran.has(p.id) && !p.booked && p.status !== 'abgebrochen')) continue; // (ended here, started once more there)
    // (ended at both devices: which of the two ends counts is not decided by the hours)
    const slack = prints.filter((p) => p.printerId === d.id && seen.ran.has(p.id)).reduce((n, p) => n + (Math.max(...seen.ran.get(p.id)) - Math.min(...seen.ran.get(p.id))) / 3600e3, 0);
    if (Math.abs(hours - d.hoursTotal) > 1e-4 + slack) fault('hours', `${d.id}: ${d.hoursTotal} instead of ${hours}`);
  }
  const by = (k) => new Set(seen.touched.get(k)?.map((x) => x[0]));
  for (const k of [...seen.made.keys(), ...flat(START()).keys()]) if (!server.has(k) && !seen.gone.has(k)) fault('vanished', k);
  for (const [k, i] of seen.gone) if (server.has(k) && seen.touched.get(k).every(([, at, what]) => what === '-' || at < i) && by(k).size === 1 && !(seen.made.get(k) > i)) fault('came back', `${k} (deleted in step ${i})`);
  for (const [key] of seen.rows) { if (seen.rowsGone.has(key)) continue; const [k, q, id] = key.split('|'), v = server.get(k); if (v && !seen.gone.has(k) /* (deleted by one, changed by the other: the other's version stays) */ && !(v[q] ?? []).some((x) => x.id === id)) fault('line vanished', key); }
  for (const [key, l] of seen.fields) { // changed by one window only: its last word stands
    const dot = key.lastIndexOf('.'), k = key.slice(0, dot), q = key.slice(dot + 1), c = k.slice(0, k.indexOf('/')); const [n, i, v] = l.at(-1);
    if (!server.has(k) || seen.gone.has(k) || RECKONED[c]?.has(q) || new Set(l.map((x) => x[0])).size > 1 || (c === 'prints' && ['status', 'finishedAt'].includes(q) && by(`projects/${server.get(k).projectId}`).size > 1) || (v && typeof v === 'object') || (c === 'prints' && by(k).size > 1)) continue;
    if (!same(server.get(k)[q], v)) fault('field lost', `${key}: ${text(server.get(k)[q])} instead of ${text(v)} (window ${all[n].name} only, step ${i})`);
  }
  for (const x of world.log) fault('log', text(x).slice(0, 400));
  return faults;
}

/** The shortest story that still shows the same kind of fault. */
export async function shorten(steps, opt, kind) {
  let now = steps; const bad = async (s) => { try { return (await play(s, opt)).faults.some((f) => f.kind === kind); } catch { return false; } };
  for (let size = Math.ceil(now.length / 2); size >= 1; size = size > 1 ? Math.floor(size / 2) : 0) for (let again = true; again;) { again = false; for (let i = 0; i < now.length; i += size) { const less = [...now.slice(0, i), ...now.slice(i + size)]; if (less.length && await bad(less)) { now = less; again = true; i -= size; } } }
  for (let i = 0; i < now.length; i += 1) for (const dt of [5, 1, 0.05]) { if (now[i].dt === dt) break; const t = now.map((x, j) => (j === i ? { ...x, dt } : x)); if (await bad(t)) { now = t; break; } }
  return now;
}
