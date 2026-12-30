// The same pure functions as the desktop and phone. No application, account or network.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { druckplan, druckhistorie, fensterText, druckenergie, hauptdruck, WARTUNG_UEBER } = await vite.ssrLoadModule('/src/lib/druckplan.ts');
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
  assert.match(fensterText(result.queue[0].window, now), /23:50.*18\.12.*00:10/);
  assert.equal(plan([{ ...c, queueOrder: 0 }, a]).queue[0].job.id, c.id);
  console.log('OK Druckplan · leere Werkstatt, stabile Reihenfolge, Drucker parallel und über Mitternacht');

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
  assert.equal(month.minutes, 100);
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
    { job: { printerId: 'a', estimatedMinutes: 600 }, result: 'abgebrochen' }, { job: { printerId: 'a', estimatedMinutes: NaN }, result: 'erfolg' }];
  assert.equal(druckenergie(rows, [{ id: 'a', wattage: 120 }], 100), 0.17);
  assert.equal(druckenergie([], [], 100), 0);
  assert.equal(druckenergie(rows.slice(0, 1), [{ id: 'a' }], 90), 0.09);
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
  console.log('OK Druckwelt · Energie aus gebuchten Drucken, der Druck, der dich braucht, zuerst');
} finally {
  await vite.close();
}
