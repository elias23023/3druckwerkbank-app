// node scripts/rechnung-test.mjs   the numbers a hobbyist trusts, walked through the real store without a browser: grams on the
// spool, reserved grams, print hours, energy and cost of a project across prints that came out, failed, were cancelled, were
// changed before the start, whose spool or printer was deleted afterwards. Every number is asked in ALL places that show it:
// the opened project (bilanz), the statistics of the print world (druckhistorie, druckenergie), the diary of the printer,
// the hours since a maintenance, the report in the archive. They must agree with each other and with the sum by hand.
import { createServer } from 'vite';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x), near = (a, b, e = 0.011) => Math.abs(a - b) < e;
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
const echt = Date.now; let jetzt = Date.parse('2026-12-28T08:00:00Z');
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, w) => memory.set(k, w), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore, normalizeState } = await vite.ssrLoadModule('/src/store.ts');
  const { projektbilanz, druckStunden } = await vite.ssrLoadModule('/src/lib/buchung.ts');
  const { druckhistorie, druckenergie, druckplan, ROLLE_WEG, rolleWaehlen } = await vite.ssrLoadModule('/src/lib/druckplan.ts');
  const { druckertagebuch } = await vite.ssrLoadModule('/src/lib/druckertagebuch.ts');
  const { seitWartung } = await vite.ssrLoadModule('/src/lib/wartungsplan.ts');
  const { projektBedarf } = await vite.ssrLoadModule('/src/lib/bedarf.ts');
  // the clock of the test: the app reads Date.now() and new Date()
  const Echt = Date; class Uhr extends Echt { constructor(...a) { if (a.length) super(...a); else super(jetzt); } static now() { return jetzt; } }
  globalThis.Date = Uhr;
  const st = () => useStore.getState(), rolle = (id) => st().spools.find((x) => x.id === id), dr = (name) => st().prints.find((x) => x.name === name), dev = (id) => st().devices.find((x) => x.id === id);
  const vor = (h) => { jetzt += h * 3600_000; };
  const spule = (id, rest, price, extra = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#ffffff', initialGrams: 1000, remainingGrams: rest, reservedGrams: 0, location: 'Regal', price, ...extra });
  const drucker = (id, wattage) => ({ id, name: id, model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 100, wattage, maintenance: [] });
  const projekt = (id, need) => ({ id, name: id, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', stage: 'Druck', progress: 0, progressManual: false, favorite: false, isTemplate: false, tags: [], milestones: [], versions: [], files: [], links: [], notes: '', description: '', history: [], experiences: [], requiredSpools: Object.entries(need).map(([spoolId, grams]) => ({ spoolId, grams })) });
  const frisch = () => useStore.setState({ projects: [projekt('p', { weiss: 700 })], spools: [spule('weiss', 1000, 20), spule('neu', 1000, 30)], devices: [drucker('a1', 100), drucker('p1s', 200)], prints: [], tasks: [], reports: [], shopping: [], appointments: [], energy: [], settings: { ...st().settings, printerWatts: 120, pricePerKwh: 0.3 } });
  const plane = (name, x = {}) => st().enqueuePrint({ projectId: 'p', printerId: 'a1', spoolId: 'weiss', name, kind: 'final', estimatedMinutes: 240, gramsPlanned: 200, ...x });
  const alles = () => { const s = st(), b = projektbilanz('p', s.prints, s.spools, s.devices, s.settings), h = druckhistorie(s.prints, jetzt); return { b, h, kwh: druckenergie(h.rows, s.devices, s.settings.printerWatts) }; };

  // ---- one project, four prints: came out, failed after 1 h of 4, cancelled after 2 h of 4, changed before the start ----
  frisch();
  plane('gut'); ok('a waiting print holds its grams', rolle('weiss').reservedGrams === 200 && rolle('weiss').remainingGrams === 1000);
  st().startNextPrint('a1'); vor(10); st().finishPrint(dr('gut').id, 'erfolg', 210);
  ok('came out, booked six hours late: 210 g off, nothing held, 4 h at the printer', rolle('weiss').remainingGrams === 790 && rolle('weiss').reservedGrams === 0 && dev('a1').hoursTotal === 104, J([rolle('weiss'), dev('a1').hoursTotal]));
  plane('fehl'); st().startNextPrint('a1'); vor(1); st().finishPrint(dr('fehl').id, 'fehldruck', 50);
  ok('failed after 1 h: 50 g off, 1 h', rolle('weiss').remainingGrams === 740 && rolle('weiss').reservedGrams === 0 && dev('a1').hoursTotal === 105, J([rolle('weiss').remainingGrams, dev('a1').hoursTotal]));
  plane('ab', { printerId: 'p1s' }); st().startNextPrint('p1s'); vor(2); st().cancelPrint(dr('ab').id, 90);
  ok('cancelled after 2 h: 90 g off, 2 h at the OTHER printer', rolle('weiss').remainingGrams === 650 && rolle('weiss').reservedGrams === 0 && dev('p1s').hoursTotal === 102 && dev('a1').hoursTotal === 105);
  plane('anders'); const a = dr('anders');
  st().updatePrint(a.id, { name: 'anders', kind: 'final', printerId: 'a1', versionId: undefined, spoolId: 'neu', estimatedMinutes: 120, gramsPlanned: 150 });
  ok('changed while it waits: the grams are held on the other spool, none on the old one', rolle('weiss').reservedGrams === 0 && rolle('neu').reservedGrams === 150);
  st().startNextPrint('a1'); vor(2); st().finishPrint(a.id, 'nacharbeit', 150);
  ok('and booked from there', rolle('neu').remainingGrams === 850 && rolle('neu').reservedGrams === 0 && rolle('weiss').remainingGrams === 650);
  // by hand: 210 + 50 + 90 g at 20 €/kg + 150 g at 30 €/kg = 7,00 + 4,50 = 11,50 €; a1: 4 + 1 + 2 h × 100 W, p1s: 2 h × 200 W = 1,1 kWh × 0,30 = 0,33 €
  let x = alles();
  ok('the project: 3 prints, 1 failed, 1 cancelled, 500 g, 140 g lost, 9 h', x.b.prints === 3 && x.b.failed === 1 && x.b.cancelled === 1 && x.b.grams === 500 && x.b.gramsLost === 140 && near(x.b.hours, 9), J(x.b));
  ok('the project: 11,50 € material, 1,1 kWh, 11,83 € in all', near(x.b.materialEur, 11.5) && near(x.b.kwh, 1.1) && near(x.b.costEur, 11.83), J(x.b));
  ok('the statistics say the same grams, hours and energy', x.h.grams === 500 && x.h.minutes === 540 && near(x.kwh, 1.1), J([x.h.grams, x.h.minutes, x.kwh]));
  ok('the hours the printers counted are the hours of the prints', dev('a1').hoursTotal - 100 + dev('p1s').hoursTotal - 100 === 9);
  ok('what left the spools is what the prints used', 2000 - rolle('weiss').remainingGrams - rolle('neu').remainingGrams === 500);
  const tb = ['a1', 'p1s'].map((d) => druckertagebuch(st().prints, [], d, jetzt)), sum = (t, k) => t.wochen.reduce((n, w) => n + w[k], 0);
  ok('the diary of each printer: 7 h and 410 g, 2 h and 90 g (a cancelled print is no print that came out, but it ran)', sum(tb[0], 'minuten') === 420 && sum(tb[0], 'gramm') === 410 && tb[0].drucke === 3 && sum(tb[1], 'minuten') === 120 && sum(tb[1], 'gramm') === 90 && tb[1].drucke === 0, J(tb.map((t) => [sum(t, 'minuten'), sum(t, 'gramm'), t.drucke])));
  const sw = seitWartung({ id: 'm', title: '', done: false }, [], st().prints, 'a1', jetzt);
  ok('since the maintenance: the same 7 h', sw.minuten === 420 && sw.gramm === 410 && sw.drucke === 3, J(sw));

  // ---- afterwards: the spool and the printer are deleted, what was spent stays spent ----
  const vorher = x.b.costEur;
  st().deleteSpool('weiss'); ok('the spool deleted: the cost stays', near(alles().b.costEur, vorher), J(alles().b));
  ok('the printer goes', st().deleteDevice('p1s').ok); x = alles();
  ok('the printer deleted: energy and cost stay, in the project and in the statistics', near(x.b.kwh, 1.1) && near(x.b.costEur, vorher) && near(x.kwh, 1.1), J([x.b.kwh, x.b.costEur, x.kwh]));
  useStore.setState(normalizeState(JSON.parse(J(st()))));
  ok('and still after saving and loading', near(alles().b.costEur, vorher) && dr('ab').watts === 200, J(dr('ab')));

  // ---- the report, also of a print that still ran when the project was closed ----
  plane('letzter', { spoolId: 'neu', gramsPlanned: 100, estimatedMinutes: 60 }); st().startNextPrint('a1');
  st().archiveProject('p', 'fertig', []); let r = st().reports[0];
  ok('the report of the closing says what the project said', r.printsTotal === 3 && r.printsFailed === 1 && r.printsCancelled === alles().b.cancelled && r.printsCancelled === 1 && r.gramsUsed === 500 && r.hours === 9 && near(r.costEur, vorher), J(r));
  vor(1); st().finishPrint(dr('letzter').id, 'erfolg', 100); r = st().reports[0];
  ok('a print that ended after the closing is in the report', r.printsTotal === 4 && r.gramsUsed === 600 && r.hours === 10 && r.costEur === alles().b.costEur && st().reports.length === 1, J(r));

  // ---- cancelled with nothing used, never started, booked with 0 g ----
  frisch(); plane('null'); st().startNextPrint('a1'); vor(3); st().cancelPrint(dr('null').id, 0); x = alles();
  ok('cancelled after 3 h with 0 g: no material, 3 h and 0,3 kWh', rolle('weiss').remainingGrams === 1000 && rolle('weiss').reservedGrams === 0 && x.b.grams === 0 && near(x.b.hours, 3) && near(x.b.kwh, 0.3) && near(x.kwh, 0.3), J(x.b));
  plane('nie'); st().cancelPrint(dr('nie').id); x = alles();
  ok('taken from the queue: nothing counts, nothing is held', x.b.cancelled === 1 && near(x.b.hours, 3) && x.h.rows.length === 1 && rolle('weiss').reservedGrams === 0);
  plane('leer'); st().startNextPrint('a1'); vor(4); st().finishPrint(dr('leer').id, 'erfolg', 0);
  ok('booked with 0 g is 0 g, not the plan', rolle('weiss').remainingGrams === 1000 && alles().b.grams === 0);
  st().finishPrint(dr('leer').id, 'erfolg', 200); st().cancelPrint(dr('leer').id, 200);
  ok('a print is booked once: a second result or a cancelling takes nothing more', rolle('weiss').remainingGrams === 1000 && dev('a1').hoursTotal === 107, J([rolle('weiss').remainingGrams, dev('a1').hoursTotal]));
  ok('a print without a start time counts its estimate', druckStunden({ status: 'fertig', estimatedMinutes: 90 }) === 1.5);

  // ---- a spool is put away while a print waits for it (rule: the print says so and offers another spool; it is not cancelled) ----
  frisch(); plane('wartet', { gramsPlanned: 300 }); st().retireSpool('weiss');
  const slot = () => druckplan(st(), jetzt).queue.find((q) => q.job.name === 'wartet');
  ok('plan: "Rolle aufgebraucht", not ready, still in the queue', slot()?.reason === ROLLE_WEG && !slot().ready && rolleWaehlen(slot().reason), J(slot()));
  st().startNextPrint('a1'); ok('start: refused, the print keeps waiting', dr('wartet').status === 'wartend' && dev('a1').status === 'bereit');
  let need = projektBedarf('p', st().projects, st().spools, st().prints)[0];
  ok('need: the spool put away gives nothing, 700 g are missing', need.missing === 700 && need.free === 0, J(need));
  const w = dr('wartet'); st().updatePrint(w.id, { ...w, spoolId: 'neu' });
  ok('another spool chosen: ready at once, held there, nothing on the old one', slot()?.ready === true && rolle('neu').reservedGrams === 300 && rolle('weiss').reservedGrams === 0, J([slot(), rolle('weiss').reservedGrams]));
  need = projektBedarf('p', st().projects, st().spools, st().prints)[0];
  ok('need: what the print holds on the new spool of the same colour is not missing any more', need.missing === 400 && need.open === 700, J(need));
  st().startNextPrint('a1'); vor(4); st().finishPrint(dr('wartet').id, 'erfolg', 300); need = projektBedarf('p', st().projects, st().spools, st().prints)[0];
  ok('and printed it counts as printed: still 400 g to go', need.missing === 400 && need.printed === 300, J(need));
} finally { Date.now = echt; await vite.close(); }
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
