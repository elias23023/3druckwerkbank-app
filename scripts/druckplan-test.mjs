// The same pure functions as the desktop and phone. No application, account or network.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { druckplan, druckhistorie, fensterText, druckenergie, hauptdruck, hauptstand, startknopf, stromzeile, stromsummen, stromsummenSatz, WARTUNG_UEBER } = await vite.ssrLoadModule('/src/lib/druckplan.ts');
  const { makeEmptySeed, makeSeed } = await vite.ssrLoadModule('/src/seed.ts');
  const now = +new Date(2026, 11, 17, 23, 40);
  const at = min => now + min * 60_000;
  const iso = min => new Date(at(min)).toISOString();
  const interval = (from, to) => ({ start: at(from), end: at(to) });
  const devices = ['a', 'b', 'c'].map(id => ({ id, kind: 'drucker', status: 'bereit', maintenance: [] }));
  const spools = ['rot', 'blau'].map(id => ({ id, remainingGrams: 100, reservedGrams: 0 }));
  const print = (n, fields = {}) => ({ id: 'p' + n, printerId: 'a', status: 'wartend', queueOrder: n,
    estimatedMinutes: 20, spoolId: 'rot', gramsPlanned: 20, ...fields });
  const plan = (prints, options) => druckplan({ devices, prints, spools, ...options }, now);
  const run = print(0, { status: 'läuft', startedAt: iso(-10) });
  const a = print(1);
  const b = print(2, { printerId: 'b', spoolId: 'blau' });
  const c = print(3);

  assert.deepEqual(plan([], { devices: [], spools: [] }), { running: [], queue: [] });
  assert.deepEqual(druckplan(makeEmptySeed(new Date(now)), now), { running: [], queue: [] });
  const demo = druckplan(makeSeed(new Date(now)), now);
  assert(demo.running.length > 0 && demo.queue.some(q => q.window) && demo.queue.some(q => q.reason));
  const source = { prints: [c, run, b, a], devices, spools };
  const original = structuredClone(source);
  const result = druckplan(source, now);
  assert.deepEqual(source, original);
  assert.deepEqual(result.running[0].window, interval(-10, 10));
  assert.deepEqual(result.queue.map(q => q.job.id), [a.id, b.id, c.id]);
  assert.deepEqual(result.queue.map(q => q.window), [interval(10, 30), interval(0, 20), interval(30, 50)]);
  assert.deepEqual(result.queue.map(q => q.ready), [false, true, false]);
  assert.match(fensterText(result.queue[0].window, now), /^23:50 – morgen 00:10$/);
  assert.equal(plan([{ ...c, queueOrder: 0 }, a]).queue[0].job.id, c.id);
  console.log('OK Druckplan · leere Werkstatt, stabile Reihenfolge, Drucker parallel und über Mitternacht');

  // (round 3c) the end the printer reports counts before the estimate: what waits stands behind it
  const gemeldet = (min, id = run.id) => [{ name: 'x', printId: id, printerId: 'a', anteil: 0.4, zustand: 'druckt', ende: min === undefined ? undefined : at(min) }];
  const laenger = plan([run, a], { laeufe: gemeldet(200) });
  assert.deepEqual(laenger.running[0].window, interval(-10, 200)); assert.deepEqual(laenger.queue[0].window, interval(200, 220));
  assert.deepEqual(plan([run, a], { laeufe: gemeldet(5) }).queue[0].window, interval(5, 25), 'earlier than planned');
  assert.equal(plan([run, a], { laeufe: gemeldet(0) }).running[0].reason, undefined, '"0 min left" is not over yet');
  assert.deepEqual(plan([run, a], { laeufe: gemeldet(undefined) }).queue[0].window, interval(10, 30), 'a pause has no end: the estimate stays');
  assert.equal(plan([{ ...run, resultDue: true }, a], { laeufe: gemeldet(45) }).running[0].reason, 'Ergebnis buchen', 'a result that is due stays to be booked');
  console.log('OK Druckplan · das Ende, das der Drucker meldet, zählt vor der Schätzung');

  const sameRoll = { ...b, spoolId: 'rot' };
  const shared = plan([run, a, sameRoll, c]).queue;
  assert.deepEqual(shared.map(q => q.window), [interval(10, 30), interval(30, 50), interval(50, 70)]);
  assert.match(shared[1].reason, /Rolle/);
  assert(!shared[1].ready);
  // The earlier order on A gets the spool at +10. A ten-minute job on B still fits beforehand.
  const gap = plan([{ ...run, spoolId: 'blau' }, a, { ...sameRoll, estimatedMinutes: 10 }]);
  assert.deepEqual(gap.queue[1].window, interval(0, 10));
  assert.equal(gap.queue[1].reason, undefined);
  const collision = { ...run, id: 'konflikt', printerId: 'b' };
  const rollConflict = plan([run, collision, a, b]);
  assert(rollConflict.running.every(p => p.reason.includes('Rolle')));
  assert(rollConflict.queue.every(p => !p.window));
  const double = plan([run, { ...collision, printerId: 'a', spoolId: 'blau' }, a]);
  assert(double.running.every(p => p.reason.includes('Drucker')));
  assert(!double.queue[0].ready);
  console.log('OK Druckplan · Rollenwechsel, Lücke vor Reservierung, doppelte Drucker- und Rollenbelegung');

  const hold = plan([{ ...a, waitReason: 'PV abwarten' }, b, c]).queue;
  assert.equal(hold[0].reason, 'PV abwarten');
  assert(hold[1].ready);
  assert.match(hold[2].reason, /Vorheriger/);
  assert(!hold[2].window);
  for (const change of [{ resultDue: true }, { startedAt: iso(-20) }, { startedAt: 'unbekannt' }]) {
    const pending = plan([{ ...run, ...change }, a, sameRoll]);
    assert(pending.running[0].reason);
    assert(pending.queue.every(p => !p.window && !p.ready));
  }
  for (const change of [{ status: 'wartung' }, { status: 'offline' }, { status: 'druckt' }, { kind: 'werkzeug' }]) {
    const slot = plan([a], { devices: [{ ...devices[0], ...change }] }).queue[0];
    assert(slot.reason && !slot.window && !slot.ready);
  }
  // (round 3) overdue maintenance warns and does not block: the start only records what happened at the printer
  const late = plan([a], { devices: [{ ...devices[0], maintenance: [{ done: false, due: iso(-1) }] }] }).queue[0];
  assert(late.ready && late.window);
  assert.equal(late.reason, WARTUNG_UEBER);
  assert.match(plan([a], { devices: [{ ...devices[0], maintenance: [{ done: false, due: iso(10) }] }] }).queue[0].reason, /vor Druckende/);
  assert(plan([a], { devices: [{ ...devices[0], maintenance: [{ done: true, due: iso(-1) }] }] }).queue[0].ready);
  assert.match(plan([a], { spools: [] }).queue[0].reason, /Rolle fehlt/);
  assert.match(plan([{ ...a, estimatedMinutes: 0 }]).queue[0].reason, /Dauer/);
  assert.match(plan([{ ...a, spoolId: undefined }]).queue[0].reason, /zugeordnet/);
  const stock = reservedGrams => plan([run, a, c], { spools: [{ id: 'rot', remainingGrams: 60, reservedGrams }] });
  assert(stock(60).queue[1].window);
  assert.match(stock(65).queue[1].reason, /5 g fehlen/);
  assert.equal(stock(65).queue[1].window, undefined);
  const paused = plan([{ ...a, waitReason: 'PV abwarten' }, sameRoll], {
    spools: [{ id: 'rot', remainingGrams: 39, reservedGrams: 40 }],
  });
  assert.match(paused.queue[1].reason, /1 g fehlt/);
  console.log('OK Druckplan · Wartegrund, fehlende Zeiten, Gerät, Wartung und Reservierungen ohne Doppelabzug');

  const done = (n, fields = {}) => print(n, { status: 'fertig', result: 'erfolg', startedAt: iso(-100),
    finishedAt: iso(-n), gramsUsed: 12, ...fields });
  const jobs = [
    run, a, done(1), done(2, { result: 'fehldruck', gramsUsed: 8 }), done(3, { result: 'nacharbeit', printerId: 'b' }),
    done(4, { status: 'abgebrochen', gramsUsed: undefined }), done(5, { status: 'abgebrochen', startedAt: undefined }),
    done(6, { result: undefined, gramsUsed: undefined }), done(7, { finishedAt: iso(-30 * 1440) }),
    done(8, { status: 'fehlgeschlagen', finishedAt: iso(-30 * 1440 - 1) }),
    done(9, { finishedAt: iso(2) }), done(10, { finishedAt: 'unbekannt' }),
  ];
  const history = filter => druckhistorie(jobs, now, filter);
  const month = history({ days: 30 });
  assert.deepEqual(month.rows.map(p => p.job.id), ['p1', 'p2', 'p3', 'p4', 'p6', 'p7']);
  assert.deepEqual(month.counts, { erfolg: 2, fehldruck: 1, nacharbeit: 1, abgebrochen: 1, offen: 1 });
  assert.equal(month.rated, 4);
  assert.equal(month.success, 50);
  // (round 3, fix) the time is the one a print really took (druckStunden): the cancelled print that had started counts too, never above its estimate
  assert.equal(month.minutes, 120);
  const frueh = [done(1, { status: 'fehlgeschlagen', startedAt: iso(-30), finishedAt: iso(-25) }), done(2, { status: 'abgebrochen', startedAt: iso(-12), finishedAt: iso(-10) }), done(3)];
  assert.equal(druckhistorie(frueh, now).minutes, 5 + 2 + 20);
  assert.equal(month.measured, 4);
  assert.equal(month.grams, 44);
  assert.equal(month.failedGrams, 8);
  assert.equal(history({ days: 7, printerId: 'b' }).rows.length, 1);
  assert.equal(history({ result: 'fehldruck' }).rows.length, 2);
  assert.equal(history({ days: 7, result: 'abgebrochen' }).success, undefined);
  assert.equal(history({}).rows.at(-1).job.id, 'p10');
  assert.equal(druckhistorie([], now).success, undefined);
  console.log('OK Druckhistorie · Zeitraum, Ergebnisse, Drucker, unbekannte Zeiten und tatsächliche Verbrauchsangaben');

  // (round 3) energy of the booked prints: print time x the printer's power, as the print's sheet reckons it; a cancelled print counts nothing
  const rows = [{ job: { printerId: 'a', estimatedMinutes: 60 }, result: 'erfolg' }, { job: { printerId: 'x', estimatedMinutes: 30 }, result: 'fehldruck' },
    { job: { printerId: 'a', estimatedMinutes: 600, status: 'abgebrochen' }, result: 'abgebrochen' }, { job: { printerId: 'a', estimatedMinutes: NaN }, result: 'erfolg' }];
  assert.equal(druckenergie(rows, [{ id: 'a', wattage: 120 }], 100), 0.17);
  assert.equal(druckenergie([], [], 100), 0);
  // (ausdauer-7) one meter reading never stands for the prints nobody measured
  assert.equal(stromzeile(103, 0.7, 0.2).replace(/\u00a0/g, ' '), '≈ 103,00 kWh · ≈ € 20,60 Strom · 0,70 kWh am Zähler gemessen'); assert.equal(stromzeile(0, 0, 0.2), ''); assert.match(stromzeile(1, 0, 0.2), /^≈ 1,00 kWh · ≈ [^·]+ Strom$/); assert.equal(stromzeile(0, 0.7, 0.2), '0,70 kWh am Zähler gemessen');
  assert.equal(druckenergie(rows.slice(0, 1), [{ id: 'a' }], 90), 0.09);
  // (round 3, fix) a print that failed after a quarter of its time, and a cancelled one that ran half an hour, count the hours they ran
  const kurz = [{ job: { printerId: 'a', estimatedMinutes: 240, status: 'fehlgeschlagen', startedAt: iso(-200), finishedAt: iso(-140) }, result: 'fehldruck' },
    { job: { printerId: 'a', estimatedMinutes: 240, status: 'abgebrochen', startedAt: iso(-100), finishedAt: iso(-70) }, result: 'abgebrochen' }];
  assert.equal(druckenergie(kurz, [{ id: 'a', wattage: 100 }], 100), 0.15);
  // which running print the world shows: the picked one, else a due result (the standard printer's first), else the standard printer's
  const lauf = (id, printerId, resultDue) => ({ id, printerId, resultDue, status: 'läuft' });
  const zwei = [lauf('x', 'a'), lauf('y', 'b', true)];
  assert.equal(hauptdruck(zwei, 'a').id, 'y');
  assert.equal(hauptdruck(zwei, 'a', 'x').id, 'x');
  assert.equal(hauptdruck(zwei, 'a', 'weg').id, 'y');
  assert.equal(hauptdruck([lauf('x', 'a'), lauf('y', 'b')], 'b').id, 'y');
  assert.equal(hauptdruck([lauf('x', 'a', true), lauf('y', 'b', true)], 'b').id, 'y');
  assert.equal(hauptdruck([lauf('x', 'a'), lauf('y', 'b')]).id, 'x');
  assert.equal(hauptdruck([], 'a'), undefined);
  // (round 3, fix druck-5) a due result on a printer that reports work: the ring keeps the live numbers, the button still calls for the booking
  assert.deepEqual(hauptstand(true, true), { faellig: false, buchen: true });
  assert.deepEqual(hauptstand(true, false), { faellig: true, buchen: true });
  assert.deepEqual(hauptstand(false, true), { faellig: false, buchen: false });
  // (round 3, fix) the start button is heavy only for a clean start while no result waits; a start against a warning is plain
  assert.deepEqual(startknopf({ ready: true }), { primary: true, text: 'Start eintragen' });
  assert.deepEqual(startknopf({ ready: true, reason: WARTUNG_UEBER }), { primary: false, text: 'Start trotzdem eintragen' });
  // a spool in the dryer: said, no heavy button, planned from the end of the drying; over, done or another spool: nothing
  const nass = [{ id: 't', kind: 'trocknung', spoolId: 'rot', due: iso(60), done: false }], rollen = [{ ...spools[0], label: 'PLA Rot' }, spools[1]];
  const feucht = plan([a, b], { tasks: nass, spools: rollen }).queue;
  assert.deepEqual([feucht[0].ready, feucht[0].reason, feucht[0].window], [true, 'PLA Rot trocknet noch bis morgen 00:40', interval(60, 80)]);
  assert.deepEqual(startknopf(feucht[0]), { primary: false, text: 'Start trotzdem eintragen' });
  assert.deepEqual([feucht[1].reason, feucht[1].window], [undefined, interval(0, 20)], 'another spool on another printer starts as before');
  for (const t of [{ ...nass[0], done: true }, { ...nass[0], skipped: true }, { ...nass[0], due: iso(-5) }, { ...nass[0], due: undefined }]) assert.deepEqual(plan([a], { tasks: [t], spools: rollen }).queue[0], plan([a], { spools: rollen }).queue[0]);
  const hinterher = plan([{ ...run, estimatedMinutes: 100 }, a], { tasks: nass, spools: rollen }).queue[0];
  assert.deepEqual([hinterher.ready, hinterher.reason, hinterher.window], [false, undefined, interval(90, 110)], 'dry before the printer is free: nothing to say');
  assert.deepEqual(startknopf({ ready: true, reason: 'Keine Rolle zugeordnet' }), { primary: false, text: 'Start eintragen' });
  assert.deepEqual(startknopf({ ready: true }, 1), { primary: false, text: 'Start eintragen' });
  assert.deepEqual(startknopf({ ready: false, reason: 'Drucker offline' }), { primary: false, text: 'Start eintragen' });
  // (round 3, fix druck-2) a project is not "blocked" by overdue maintenance: the plan offers the start with a warning, the project agrees
  const { isProjectBlocked } = await vite.ssrLoadModule('/src/store.ts');
  const seed = makeSeed(new Date(now));
  const organizer = seed.projects.find(p => p.id === 'p-organizer');
  const slot = druckplan(seed, now).queue.find(q => q.job.projectId === 'p-organizer');
  assert.equal(slot.ready, true);
  assert.equal(slot.reason, WARTUNG_UEBER);
  assert.equal(isProjectBlocked(organizer, seed, now), false);
  const knapp = seed.spools.map(sp => sp.id === slot.job.spoolId ? { ...sp, remainingGrams: 1 } : sp);
  assert.equal(isProjectBlocked(organizer, { ...seed, spools: knapp }, now), true);   // missing material still blocks
  // (round 3, fix druck-1) the tab a device sheet opens on; the sheet asks once (src/forms/GeraetSheet.tsx), so a tick never flips it
  const { geraetReiter } = await vite.ssrLoadModule('/src/lib/wartungsplan.ts');
  const mittag = +new Date(2026, 11, 17, 12);
  const geraet = (kind, ...due) => ({ kind, maintenance: due.map(([min, done]) => ({ due: new Date(mittag + min * 60_000).toISOString(), done: !!done })) });
  assert.equal(geraetReiter(geraet('drucker', [-1440]), mittag), 'wartung');
  assert.equal(geraetReiter(geraet('drucker', [11 * 60]), mittag), 'wartung');          // due today 23:00
  assert.equal(geraetReiter(geraet('drucker', [13 * 60]), mittag), 'stand');            // due tomorrow 01:00
  assert.equal(geraetReiter(geraet('drucker', [-1440, true], [7 * 1440]), mittag), 'stand');   // the due point is ticked, its successor lies ahead
  assert.equal(geraetReiter(geraet('werkzeug', [-1440]), mittag), 'stand');
  assert.equal(geraetReiter(geraet('trockner'), mittag), 'stand');
  assert.equal(geraetReiter(undefined, mittag), 'stand');
  // the energy log of the settings: a reading and a guess are two sums, never one
  { const log = [{ wh: 500, pricePerKwh: 0.3, source: 'messung' }, { wh: 300, pricePerKwh: 0.3, source: 'schaetzung' }, { wh: 200, pricePerKwh: 0.5, source: 'messung' }], su = stromsummen(log), nah = (a, b) => Math.abs(a - b) < 1e-9;
    assert.ok(nah(su.gemessen.kwh, 0.7) && nah(su.gemessen.eur, 0.25) && nah(su.geschaetzt.kwh, 0.3) && nah(su.geschaetzt.eur, 0.09), JSON.stringify(su));
    const satz = stromsummenSatz(su).replace(/\u00a0/g, ' '); assert.match(satz, /^Gemessen: 0,70 kWh · [^.]*0,25[^.]*\. Geschätzt: 0,30 kWh · [^.]*0,09[^.]*$/, satz); assert.doesNotMatch(satz, /1,00 kWh|Gesamt/);
    assert.equal(stromsummenSatz(stromsummen([])), ''); assert.match(stromsummenSatz(stromsummen([log[1]])), /^Geschätzt: 0,30 kWh/); assert.match(stromsummenSatz(stromsummen([log[0]])), /^Gemessen: 0,50 kWh · [^.]*$/);
    const fremd = stromsummen([{ wh: 400, pricePerKwh: 0.3 }, { wh: 100, pricePerKwh: 0.3, source: 'zaehler' }]); assert.ok(fremd.gemessen.kwh === 0 && nah(fremd.geschaetzt.kwh, 0.5), 'an entry that does not say it was measured is no reading');
    // (the view shows these sums and adds nothing up itself: it said „Gesamt“ over readings and guesses together)
    const { readFileSync } = await import('node:fs'), seite = readFileSync(new URL('../src/ui/About.tsx', import.meta.url), 'utf8'); assert.ok(/stromsummenSatz\(stromsummen\(energy\)\)/.test(seite) && !/energy\.reduce\(/.test(seite) && !/Gesamt:/.test(seite), 'src/ui/About.tsx adds the energy log up itself'); }
  console.log('OK Druckwelt · Energie aus gebuchten Drucken, der Druck, der dich braucht, zuerst, Startknopf, kein Block durch Wartung, Reiter des Geräte-Bogens');
} finally {
  await vite.close();
}
