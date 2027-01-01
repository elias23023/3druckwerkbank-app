// node scripts/aufgebraucht-test.mjs   "a spool put away as used up" (Spool.emptiedAt) wherever it leads, and what a print keeps
// of a deleted spool. Without a browser: the pure rules first, then the store itself (loaded the way the app's bundler does).
// The Bambu sync has its own cases in scripts/rollen-test.mjs, the selects' helper in scripts/rollensuche-test.mjs.
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const WEG = '2026-12-01T10:00:00.000Z';

const { nochmal, bilanz, druckMaterialEur, materialEur } = await import('../src/lib/buchung.ts');
const { werkstattBedarf } = await import('../src/lib/bedarf.ts');
const { rollenschild, waehlbar } = await import('../src/lib/rollensuche.ts');
const { druckFilament, rolleLeer } = await import('../src/lib/rollenform.ts');
const { fastLeer } = await import('../src/lib/tagwerk.ts');

// ---- automatic picks ----
const v = { name: 'Clip', kind: 'final', printerId: 'a1', versionId: undefined, spoolId: 'alt', estimatedMinutes: 60, gramsPlanned: 50 };
const sp = (id, rest, extra = {}) => ({ id, material: 'PLA', remainingGrams: rest, reservedGrams: 0, ...extra });
ok('planned again: a used-up spool is not picked as the other spool of the material', nochmal(v, [sp('alt', 10), sp('weg', 900, { emptiedAt: WEG }), sp('gut', 800)], ['a1']).spoolId === 'gut');
ok('planned again: the old spool is used up, another one holds the grams: that one', nochmal(v, [sp('alt', 300, { emptiedAt: WEG }), sp('gut', 800)], ['a1']).spoolId === 'gut');
ok('planned again: no other spool: the print keeps naming its old one (the select marks it)', nochmal(v, [sp('alt', 0, { emptiedAt: WEG }), sp('weg', 900, { emptiedAt: WEG })], ['a1']).spoolId === 'alt');
ok('planned again: nothing changes for a spool in the shelf', nochmal(v, [sp('alt', 300), sp('gut', 800)], ['a1']).spoolId === 'alt');

// ---- the need of a project ----
const projekt = { id: 'p', requiredSpools: [{ spoolId: 'weg', grams: 100 }], createdAt: '2026-11-01T00:00:00Z' };
const b = werkstattBedarf([projekt], [sp('weg', 300, { emptiedAt: WEG })], []);
ok('a need on a used-up spool is missing, whatever rest is noted on the spool', b.length === 1 && b[0].free === 0 && b[0].missing === 100, J(b.map((x) => [x.free, x.missing])));
const b2 = werkstattBedarf([{ ...projekt }], [sp('weg', 300)], []);
ok('(the same spool in the shelf holds it)', b2[0].free === 300 && b2[0].missing === 0);

// ---- counts ----
ok('the sign of the island and the tile count the shelf only', rollenschild([{}, { emptiedAt: WEG }]) === '1 Rolle' && rollenschild([{}, {}, { emptiedAt: WEG }]) === '2 Rollen' && rollenschild([{ emptiedAt: WEG }]) === undefined && rollenschild([]) === undefined);
ok('a used-up spool is never "fast leer" (bell, island sign)', !fastLeer({ remainingGrams: 0, reservedGrams: 0, emptiedAt: WEG }) && fastLeer({ remainingGrams: 0, reservedGrams: 0 }));
ok('half a gram is the line between empty and not', rolleLeer(0.49) && !rolleLeer(0.5));

// ---- what a print keeps of a deleted spool ----
ok('a print keeps material and price per kg', J(druckFilament({ material: 'PETG', price: 27.9, initialGrams: 1000 })) === J({ material: 'PETG', eurPerKg: 27.9 }) && druckFilament({ material: 'PLA', price: 15, initialGrams: 750 }).eurPerKg === 20 && !('eurPerKg' in druckFilament({ material: 'PLA', initialGrams: 1000 })));
const spule = { id: 's', initialGrams: 750, price: 15 };
const druck = { projectId: 'p', printerId: 'a1', spoolId: 's', status: 'fertig', result: 'erfolg', estimatedMinutes: 60, gramsUsed: 150 };
const vorher = bilanz([druck], [spule], [], { printerWatts: 100, pricePerKwh: 0.3 }).materialEur;
const nachher = bilanz([{ ...druck, spoolId: undefined, ...druckFilament({ material: 'PLA', ...spule }) }], [], [], { printerWatts: 100, pricePerKwh: 0.3 }).materialEur;
ok('the material cost of a print is the same number after its spool was deleted', vorher === 3 && Math.abs(nachher - vorher) < 1e-9, J([vorher, nachher]));
ok('without a kept price there is no cost (none is guessed), with a spool the spool counts', druckMaterialEur(100, {}, undefined) === 0 && materialEur(100, undefined) === 0 && druckMaterialEur(100, { eurPerKg: 99 }, spule) === materialEur(100, spule));

// ---- the store ----
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, w) => memory.set(k, w), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore, normalizeState } = await vite.ssrLoadModule('/src/store.ts');
  const { currentNotice, dropNotice } = await vite.ssrLoadModule('/src/lib/notice.ts');
  const { buildIndex } = await vite.ssrLoadModule('/src/lib/search.ts');
  const st = () => useStore.getState(); const rolle = (id) => st().spools.find((x) => x.id === id);
  const neu = (id, rest, extra = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: rest, reservedGrams: 0, location: 'Regal', price: 20, ...extra });
  const ams = { id: 'ams', name: 'AMS', model: '', kind: 'ams', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], slots: [{ index: 1 }, { index: 2 }] };
  const a1 = { id: 'a1', name: 'A1', model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [] };
  const frisch = () => { dropNotice(); useStore.setState({ projects: [], spools: [neu('voll', 1000), neu('rest', 89.5), neu('weg', 0, { emptiedAt: WEG })], devices: [ams, a1], prints: [], tasks: [], reports: [], shopping: [] }); };

  // a slot takes no used-up spool
  frisch(); st().assignSlot('ams', 1, 'weg');
  ok('store: a used-up spool goes into no slot and keeps its place', !st().devices[0].slots.some((x) => x.spoolId) && rolle('weg').location === 'Regal', J(st().devices[0].slots));
  st().assignSlot('ams', 1, 'voll');
  ok('store: (a spool in the shelf does)', st().devices[0].slots[0].spoolId === 'voll');

  // a booking by hand that empties the spool offers the step; the step puts the spool away and drops its hint
  frisch(); st().bookConsumption('rest', 50);
  ok('store: a booking that leaves a rest offers nothing', currentNotice() === null && rolle('rest').remainingGrams === 39.5);
  st().bookConsumption('rest', 40);
  let n = currentNotice();
  ok('store: a booking to 0 offers "Als aufgebraucht ablegen", and puts nothing away by itself', rolle('rest').remainingGrams === 0 && !rolle('rest').emptiedAt && n?.label === 'Als aufgebraucht ablegen' && /rest ist leer/.test(n.text), J(n));
  n.run();
  ok('store: the step puts the spool away and its hint is gone for good', !!rolle('rest').emptiedAt && currentNotice() === null);
  n.run();
  ok('store: a second tap on a hint that was still on the screen does nothing', !!rolle('rest').emptiedAt && currentNotice() === null);

  // what was booked by hand is kept for the life line (Spool.handBookings): what was really taken, and foreign data is cleaned
  frisch(); st().bookConsumption('rest', 50, 'Probe'); st().bookConsumption('rest', 40);
  ok('store: bookings by hand are kept with day, grams really taken and reason', J(rolle('rest').handBookings.map((b) => [b.grams, b.note ?? ''])) === J([[50, 'Probe'], [39.5, '']]) && rolle('rest').handBookings.every((b) => b.id && Number.isFinite(Date.parse(b.at))), J(rolle('rest').handBookings));
  { const n2 = normalizeState({ spools: [{ ...neu('x', 5), handBookings: [{ id: 'a', at: WEG, grams: 5, note: 7, fremd: 1 }, null, { id: 'b', at: 3, grams: 5 }, { id: 'c', at: WEG, grams: -2 }] }, neu('y', 5)] }).spools;
    ok('store: foreign bookings are cleaned, a spool without any gets no field', J(n2[0].handBookings) === J([{ id: 'a', at: WEG, grams: 5 }]) && !('handBookings' in n2[1]), J(n2)); }

  // the booking is taken back, or the spool is put away in its sheet: the offer goes by itself
  frisch(); st().bookConsumption('rest', 90); n = currentNotice();
  useStore.setState({ spools: st().spools.map((x) => (x.id === 'rest' ? { ...x, remainingGrams: 89.5 } : x)) });   // what "Rückgängig" does
  ok('store: the booking taken back takes the offer along', n?.label === 'Als aufgebraucht ablegen' && currentNotice() === null);
  frisch(); st().bookConsumption('rest', 90); st().retireSpool('rest');
  ok('store: put away in the sheet: the offer is gone', !!rolle('rest').emptiedAt && currentNotice() === null);
  frisch(); useStore.setState({ spools: [neu('leer', 0)] }); st().bookConsumption('leer', 5);
  ok('store: a spool that was empty before offers nothing again', currentNotice() === null);

  // the result of a print and a cancelled print empty a spool as well
  const plane = (grams) => { st().enqueuePrint({ printerId: 'a1', spoolId: 'rest', name: 'Final', kind: 'final', estimatedMinutes: 60, gramsPlanned: grams }); st().startNextPrint('a1'); return st().prints.at(-1).id; };
  frisch(); let id = plane(80); dropNotice(); st().finishPrint(id, 'erfolg', 89.5);
  ok('store: the result of a print that empties its spool offers the step too', currentNotice()?.label === 'Als aufgebraucht ablegen' && rolle('rest').remainingGrams === 0, J(currentNotice()));
  frisch(); id = plane(80); dropNotice(); st().finishPrint(id, 'erfolg', 30);
  ok('store: a print that leaves a rest offers nothing', currentNotice() === null && rolle('rest').remainingGrams === 59.5);
  frisch(); id = plane(80); dropNotice(); st().cancelPrint(id, 89.2);
  ok('store: a cancelled print that leaves 0,3 g: the spool is empty, the step is offered', currentNotice()?.label === 'Als aufgebraucht ablegen', J([currentNotice(), rolle('rest').remainingGrams]));

  // a deleted spool: its prints keep material and price, through foreign data as well
  frisch(); id = plane(80); st().finishPrint(id, 'erfolg', 50); dropNotice();
  const kosten = () => bilanz(st().prints, st().spools, st().devices, st().settings).materialEur;
  const davor = kosten(); st().deleteSpool('rest'); const pr = st().prints.find((x) => x.id === id);
  ok('store: deleting a spool leaves material and price per kg on its prints', pr.spoolId === undefined && pr.material === 'PLA' && pr.eurPerKg === 20 && Math.abs(kosten() - davor) < 1e-9, J([pr.material, pr.eurPerKg, davor, kosten()]));
  const fremd = normalizeState({ prints: [{ id: 'x', name: 'A', material: 'PETG', eurPerKg: 27.9 }, { id: 'y', name: 'B', material: 7, eurPerKg: -3 }, { id: 'z', name: 'C', eurPerKg: 'viel' }] }).prints;
  ok('foreign data: the two fields pass as text and as a number, anything else is dropped', fremd[0].material === 'PETG' && fremd[0].eurPerKg === 27.9 && fremd[1].material === undefined && fremd[1].eurPerKg === undefined && fremd[2].eurPerKg === undefined, J(fremd.map((x) => [x.material, x.eurPerKg])));

  // the search still finds a used-up spool (the way back), and says what it is
  frisch(); const treffer = buildIndex(st(), () => {}).filter((x) => x.group === 'Rollen');
  ok('search: a used-up spool is found and marked, its old place is not named', treffer.find((x) => x.id === 'weg')?.subtitle === 'PLA · aufgebraucht' && treffer.find((x) => x.id === 'voll')?.subtitle === 'PLA · Regal', J(treffer.map((x) => x.subtitle)));
  ok('select: the shelf, and the one already chosen', J(waehlbar(st().spools).map((x) => x.id)) === J(['voll', 'rest']) && J(waehlbar(st().spools, 'weg').map((x) => x.id)) === J(['voll', 'rest', 'weg']));
} finally { await vite.close(); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
