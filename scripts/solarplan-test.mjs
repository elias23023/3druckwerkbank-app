// Local workshop examples. No browser, weather request or stored application state.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { energieBilanz, fensterAb, solarplan, solarVorgabe, sonnenfenster } = await vite.ssrLoadModule('/src/lib/solarplan.ts');
  const { makeEmptySeed, makeSeed } = await vite.ssrLoadModule('/src/seed.ts');
  const now = +new Date('2026-12-17T10:00:00+01:00');
  const at = min => now + min * 60_000;
  const iso = min => new Date(at(min)).toISOString();
  const hour = (n, watts, isDay = true) => ({ time: iso(n * 60), ghi: watts / .82, isDay });
  const test = (power, options = {}) => solarplan({
    now, kwp: 1, watts: 120, minutes: 120, hours: power.map((w, i) => hour(i, w)), ...options,
  });
  const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-6, actual + ' statt ' + expected);

  // High generation in one hour cannot offset a dark hour. Earlier wins if the demand is covered.
  const plan = test([1000, 0, 125, 125, 800]);
  assert.equal(plan.best.start, at(120));
  assert.equal(plan.best.end, at(240));
  close(plan.best.usableWh, 240);
  close(plan.best.demandWh, 240);
  close(plan.best.generatedWh, 250);
  close(plan.first.usableWh, 120);
  assert.deepEqual(plan.best.mark, { von: 2, bis: 4, text: 'Druckfenster' });

  const current = test([200, 200], { now: at(17), minutes: 37 });
  assert.equal(current.best.start, at(17));
  assert.equal(current.best.end, at(54));
  close(current.best.usableWh, 74);
  close(current.best.mark.von, 17 / 60);
  close(current.best.mark.bis, 54 / 60);
  const partial = test([60, 200, 0], { minutes: 85 });
  assert.equal(partial.best.start, at(35));
  close(partial.best.usableWh, 145);
  close(partial.best.demandWh, 170);
  assert.equal(test([240, 240], { earliest: at(23) + 1, minutes: 10 }).best.start, at(24));
  assert.equal(test([140, 160, 900], { minutes: 60, earliest: at(65) }).best.start, at(65));
  assert(!test([140, 160], { earliest: at(1) }).best);
  assert(!test([140, 160], { earliest: at(47 * 60) }).best);
  assert(!test([], { hours: [hour(48, 400)], minutes: 1 }).best);
  assert.equal(test(Array(48).fill(100), { minutes: 2880 }).best.end, at(2880));
  assert(!test([200, 200], { now: at(180) }).best);

  // A missing sample cannot silently become an hour of output.
  for (const hours of [
    [hour(0, 220), hour(2, 220)], [hour(0, 220), hour(1, NaN)],
    [hour(0, 220), hour(1, 200), hour(1, 200)],
    [hour(0, 200, false), hour(1, 200, false)], [hour(0, 0), hour(1, 0)],
  ]) assert(!test([], { hours }).best);
  for (const bad of [{ kwp: 0 }, { kwp: NaN }, { watts: -2 }, { watts: Infinity },
    { minutes: 0 }, { minutes: 40.1 }, { minutes: 2881 }, { now: NaN }]) {
    assert(test([120, 120], bad).problem);
  }
  const spring = ['01', '03'].map(h => ({ time: '2026-03-29T' + h + ':00', ghi: 100, isDay: true }));
  const dst = test([], { hours: spring, now: Date.parse(spring[0].time) });
  assert.equal(new Date(dst.best.end).getHours(), 4);
  assert.equal(dst.best.end - dst.best.start, 120 * 60_000);
  const withMissingHour = [spring[0], { ...spring[0], time: '2026-03-29T02:00' }, spring[1]];
  assert.equal(test([], { hours: withMissingHour, now: Date.parse(spring[0].time) }).best.mark.bis, 3);
  const midnight = test([], { now: at(13 * 60), hours: [hour(13, 180), hour(14, 0, false)] });
  assert.equal(new Date(midnight.best.end).getHours(), 1);
  close(midnight.best.usableWh, 120);

  // Cross-check the window boundaries with a minute-by-minute reference for irregular durations.
  for (const duration of [1, 28, 59, 60, 70, 125, 169, 240]) {
    const power = [80, 55, 0, 175, 30, 200, 0];
    let best = -1, start = 0;
    for (let t = 13; t + duration <= power.length * 60; t++) {
      let sum = 0;
      for (let m = t; m < t + duration; m++) sum += Math.min(120, power[Math.floor(m / 60)]);
      if (sum > best) { start = t; best = sum; }
    }
    const actual = test(power, { now: at(13), minutes: duration }).best;
    assert.equal(actual.start, at(start));
    close(actual.usableWh, best / 60);
  }

  const measured = { at: iso(-10), source: 'messung', wh: 57 };
  const old = -30 * 24 * 60;
  const entries = [measured, { ...measured, at: iso(old), wh: 60 }, { ...measured, source: 'schaetzung', wh: 80 },
    { ...measured, at: iso(old - 1) }, { ...measured, at: iso(1) }, { ...measured, at: '?' }, { ...measured, wh: -8 },
    { ...measured, wh: NaN }, { ...measured, source: 'unbekannt' }];
  assert.deepEqual(energieBilanz(entries, now), { messung: { wh: 117, count: 2 }, schaetzung: { wh: 80, count: 1 } });
  assert.equal(energieBilanz([], now).messung.count, 0);

  const empty = makeEmptySeed(new Date(now));
  assert.equal(solarVorgabe(empty, now).minutes, 120);
  const demo = makeSeed(new Date(now));
  assert(solarVorgabe(demo, now).name);
  const printer = { id: 'a', name: 'Testgerät', kind: 'drucker', status: 'bereit', wattage: 110, maintenance: [] };
  const job = { id: 'a', name: 'Halter', status: 'wartend', printerId: printer.id, queueOrder: 3, estimatedMinutes: 45 };
  const running = { ...job, id: 'r', status: 'läuft', startedAt: iso(-15) };
  const paused = { ...job, id: 'p', queueOrder: 1, printerId: 'offline' };
  const workshop = { ...empty, devices: [printer], prints: [{ ...job, queueOrder: 4, id: 'b', name: 'Später' }, running, paused, job] };
  const before = structuredClone(workshop);
  const preset = solarVorgabe(workshop, now);
  assert.equal(preset.name, job.name);
  assert.equal(preset.source, printer.name);
  assert.equal(preset.watts, 110);
  assert.equal(preset.minutes, 45);
  assert.equal(preset.earliest, at(30));
  assert.deepEqual(workshop, before);
  assert.equal(solarVorgabe({ ...workshop, devices: [{ ...printer, status: 'offline' }] }, now).name, undefined);
  // One answer on all pages: today the plant carries the short print, though tomorrow it would yield more. The start card and Heute
  // named tomorrow (three hours of the best yield), the world Wetter today.
  const stunden = [[1, 400], [2, 400], [21, 900], [22, 900], [23, 900]].map(([h, ghi]) => ({ time: iso(h * 60), ghi, isDay: true }));
  const sonnig = { ...workshop, settings: { ...workshop.settings, pvKwp: 5 } };
  const wetterwelt = solarplan({ hours: stunden, kwp: 5, now, earliest: preset.earliest, minutes: preset.minutes, watts: preset.watts }).best;
  assert.deepEqual(sonnenfenster(sonnig, stunden, now), { start: wetterwelt.start, end: wetterwelt.end, prozent: 100 });
  assert.equal(wetterwelt.start, at(60), 'the early window counts');
  assert.equal(sonnenfenster({ ...sonnig, settings: { ...sonnig.settings, pvKwp: 0 } }, stunden, now), null);
  assert.equal(sonnenfenster(sonnig, [], now), null);
  const mittag = new Date('2026-06-12T12:00:00'); const um = (d, h) => new Date(2026, 5, d, h).getTime();
  assert.deepEqual([fensterAb(mittag.getTime(), mittag), fensterAb(um(12, 13), mittag), fensterAb(um(13, 9), mittag), fensterAb(um(14, 9), mittag)], ['jetzt', 'heute ab 13:00', 'morgen ab 09:00', 'So ab 09:00']);
  console.log('OK Solarplanung, Teilstunden, Sommerzeit, Lücken, Druckplan, Eingabegrenzen und Energieeinträge');
} finally {
  await vite.close();
}
