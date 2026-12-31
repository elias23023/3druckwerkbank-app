// node scripts/zeit-test.mjs   the pure parts of src/lib/time.ts (phase of the day, greeting, quote of the day, hour of a time,
// same day) and of src/lib/sun.ts (the next change of light, as the Heute ring, the weather panels and the card of the day
// say it), without a browser. The shared clock behind useNow is tested through onClock (the hook itself needs React and a
// browser: scripts/wasser/tempo.mjs counts what it renders); a stand-in for `document` plays the hidden tab.
// The app does not reckon the sun's course itself: sunrise and sunset come from the forecast (Open-Meteo, local times of the
// place, to the minute). So there is no tolerance to justify here: sunTurn must give exactly the forecast's minute, rounded up.
// Set the workshop time zone before anything builds a date formatter, including on UTC runners.
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
let bad = 0, known = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
// A weakness the test found and the app still has: printed as NOTE, not counted as a failure. Once mended the line reads OK.
const bekannt = (name, stillThere, info = '') => { if (stillThere) known += 1; console.log(`${stillThere ? 'NOTE' : 'OK  '} ${name} ${stillThere ? '· known finding, still there: ' + info : '(mended)'}`); };
const J = (x) => JSON.stringify(x);

// sun.ts imports its neighbours without a file ending: load the graph the way the app's bundler does (no server, no network)
// the clock asks document.visibilityState and listens to "visibilitychange": a stand-in, set before time.ts is loaded
const tab = { visibilityState: 'visible', on: {}, addEventListener(name, f) { this.on[name] = f; }, removeEventListener() {} };
globalThis.document = tab;
const zeige = (state) => { tab.visibilityState = state; tab.on.visibilitychange?.(); };
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { dayPhase, greeting, quoteOfDay, QUOTES, hourOf, sameDay, onClock } = await vite.ssrLoadModule('/src/lib/time.ts');
  const { sunTurn, sunTurnAt } = await vite.ssrLoadModule('/src/lib/sun.ts');
  const at = (text) => new Date(text);   // "2026-11-13T12:40": local time, as the forecast writes it

  // ---- phase of the day: sunrise 06:57, sunset 16:18 (13.11.2026), golden windows of 45 minutes on both sides ----
  const SR = '2026-11-13T06:57', SS = '2026-11-13T16:18'; const ph = (t) => dayPhase(at(`2026-11-13T${t}`), SR, SS);
  let c = [['00:00', 'nacht'], ['06:11:59', 'nacht'], ['06:12', 'morgen'], ['06:57', 'morgen'], ['07:41:59', 'morgen'], ['07:42', 'tag'], ['12:40', 'tag'], ['15:33', 'tag'], ['15:33:01', 'abend'], ['16:18', 'abend'], ['17:03', 'abend'], ['17:03:01', 'nacht'], ['23:59', 'nacht']];
  ok('phase: night, morning from 45 min before sunrise to 45 min after, day, evening from 45 min before sunset to 45 min after, night', c.every(([t, want]) => ph(t) === want), J(c.filter(([t, want]) => ph(t) !== want).map(([t, want]) => [t, want, ph(t)])));
  c = [['00:00', 'nacht'], ['06:14', 'nacht'], ['06:15', 'morgen'], ['07:44', 'morgen'], ['07:45', 'tag'], ['17:15', 'tag'], ['17:16', 'abend'], ['18:45', 'abend'], ['18:46', 'nacht']];
  const ph0 = (t) => dayPhase(at(`2026-11-13T${t}`));
  ok('phase: without sunrise and sunset a day from 07:00 to 18:00 is taken', c.every(([t, want]) => ph0(t) === want), J(c.filter(([t, want]) => ph0(t) !== want).map(([t, want]) => [t, want, ph0(t)])));
  ok('phase: only one of the two known: the other is the default', dayPhase(at('2026-11-13T17:30'), SR) === 'abend' && dayPhase(at('2026-11-13T06:30'), undefined, SS) === 'morgen' && dayPhase(at('2026-11-13T19:00'), SR) === 'nacht');
  ok('phase: a summer day (21.6., 04:54 to 20:58)', dayPhase(at('2026-06-21T04:00'), '2026-06-21T04:54', '2026-06-21T20:58') === 'nacht' && dayPhase(at('2026-06-21T05:00'), '2026-06-21T04:54', '2026-06-21T20:58') === 'morgen' && dayPhase(at('2026-06-21T13:00'), '2026-06-21T04:54', '2026-06-21T20:58') === 'tag' && dayPhase(at('2026-06-21T21:30'), '2026-06-21T04:54', '2026-06-21T20:58') === 'abend' && dayPhase(at('2026-06-21T22:00'), '2026-06-21T04:54', '2026-06-21T20:58') === 'nacht');
  ok('phase: a day shorter than the two windows (sun up for one hour): morning wins, then evening, never "tag"', dayPhase(at('2026-12-21T11:40'), '2026-12-21T11:00', '2026-12-21T12:00') === 'morgen' && dayPhase(at('2026-12-21T11:50'), '2026-12-21T11:00', '2026-12-21T12:00') === 'abend' && dayPhase(at('2026-12-21T12:46'), '2026-12-21T11:00', '2026-12-21T12:00') === 'nacht');
  ok('phase: the night the clocks go back (25.10.2026) the window still is 45 real minutes: sunrise 06:31 CET, 05:45 is night, 05:46 morning', dayPhase(at('2026-10-25T05:45:59'), '2026-10-25T06:31', '2026-10-25T16:45') === 'nacht' && dayPhase(at('2026-10-25T05:46'), '2026-10-25T06:31', '2026-10-25T16:45') === 'morgen' && dayPhase(new Date('2026-10-25T00:30:00Z'), '2026-10-25T06:31', '2026-10-25T16:45') === 'nacht');
  c = [['00:00', 'nacht'], ['06:14', 'nacht'], ['06:15', 'morgen'], ['07:45', 'tag'], ['12:00', 'tag'], ['17:16', 'abend'], ['18:46', 'nacht'], ['23:59', 'nacht']];
  const phK = (t) => dayPhase(at(`2026-11-13T${t}`), 'kaputt', 'kaputt');
  ok('phase: a sunrise and sunset that cannot be read (not empty, not a date) count as missing: a day from 07:00 to 18:00, midnight is night', c.every(([t, want]) => phK(t) === want), J(c.filter(([t, want]) => phK(t) !== want).map(([t, want]) => [t, want, phK(t)])));
  ok('phase: only one of the two unreadable: the other still counts', dayPhase(at('2026-11-13T16:00'), 'kaputt', SS) === 'abend' && dayPhase(at('2026-11-13T06:30'), SR, 'kaputt') === 'morgen' && dayPhase(at('2026-11-13T17:30'), SR, 'kaputt') === 'abend' && dayPhase(at('2026-11-13T00:00'), SR, 'kaputt') === 'nacht');

  // ---- the shared clock (onClock; steps of 200 and 400 ms stand for seconds and minutes) ----
  {
    const fein = [], grob = [], zweiter = []; let timers = 0; const own = globalThis.setTimeout;
    globalThis.setTimeout = (...a) => { timers += 1; return own(...a); };   // every timer anybody sets while the clock runs
    const aus = [onClock(200, (t) => fein.push([t, Date.now()])), onClock(200, (t) => zweiter.push(t)), onClock(400, (t) => grob.push(t))];
    await new Promise((r) => own(r, 1300)); const gesetzt = timers;
    // (the tolerances leave room for a busy machine: a step may come up to 120 ms late, one may be missed)
    ok('clock: a listener is told at every full step (200 ms: 6 or 7 times in 1.3 s), with the time of the step', fein.length >= 5 && fein.length <= 7 && fein.every(([t, real]) => t % 200 < 120 && real - t < 100), J(fein.map(([t]) => t % 1000)));
    ok('clock: two listeners of one step are told together, the same time', zweiter.length === fein.length && zweiter.every((t, i) => t === fein[i][0]), J([fein.length, zweiter.length]));
    ok('clock: a coarser step (400 ms) is told half as often, on its own boundary, with the time the finer one got', grob.length >= 2 && grob.length <= 4 && grob.every((t) => t % 400 < 120 && fein.some(([f]) => f === t)), J(grob.map((t) => t % 1000)));
    ok('clock: ONE timer for all three listeners (one per step of the finest, not one per listener)', gesetzt >= fein.length && gesetzt <= fein.length + 4, `${gesetzt} timers set for ${fein.length} steps`);
    // hidden tab: no timer, nobody is told; shown again: told at once, then on the boundary as before
    zeige('hidden'); const vor = [fein.length, grob.length, timers]; await new Promise((r) => own(r, 700));
    ok('clock: in a hidden tab nobody is told and no timer is set', fein.length === vor[0] && grob.length === vor[1] && timers === vor[2], J([vor, [fein.length, grob.length, timers]]));
    zeige('visible');
    ok('clock: shown again, every listener whose step has passed is told at once (before any timer)', fein.length === vor[0] + 1 && grob.length === vor[1] + 1 && Date.now() - fein[fein.length - 1][0] < 50, J([vor, [fein.length, grob.length]]));
    await new Promise((r) => own(r, 450));
    ok('clock: and it runs on, again on the full step', fein.length >= vor[0] + 2 && fein.slice(-1).every(([t]) => t % 200 < 120), J(fein.slice(-3).map(([t]) => t % 1000)));
    aus[0](); aus[1](); const n = [fein.length, zweiter.length]; await new Promise((r) => own(r, 500));
    ok('clock: a listener that has left is not told again, the others are', fein.length === n[0] && zweiter.length === n[1] && grob.length > vor[1] + 1, J([n, fein.length, grob.length]));
    aus[2](); const t0 = timers; await new Promise((r) => own(r, 500));
    ok('clock: without listeners no timer is left', timers === t0, `${timers - t0} timers set after the last listener left`);
    globalThis.setTimeout = own;
  }

  // ---- greeting ----
  const gr = (h, m = 0) => greeting(new Date(2026, 10, 13, h, m));
  ok('on 1 January the greeting wishes a good new year, the day before and after not', [0, 9, 23].every((h) => greeting(new Date(2027, 0, 1, h)) === 'Gutes neues Jahr') && !/Jahr/.test(greeting(new Date(2026, 11, 31, 23, 59)) + greeting(new Date(2027, 0, 2))));
  c = [[0, 'Gute Nacht'], [4, 'Gute Nacht'], [5, 'Guten Morgen'], [10, 'Guten Morgen'], [11, 'Guten Tag'], [16, 'Guten Tag'], [17, 'Guten Abend'], [21, 'Guten Abend'], [22, 'Gute Nacht'], [23, 'Gute Nacht']];
  ok('greeting: night until 5, morning until 11, day until 17, evening until 22, then night; the last minute of an hour still belongs to it', c.every(([h, want]) => gr(h) === want && gr(h, 59) === want), J(c.filter(([h, want]) => gr(h) !== want || gr(h, 59) !== want)));

  // ---- quote of the day ----
  const q = (text) => QUOTES.indexOf(quoteOfDay(at(text)));
  ok('quote: ten quotes, none twice, none empty', QUOTES.length === 10 && new Set(QUOTES).size === 10 && QUOTES.every((x) => x.trim().length > 10));
  ok('quote: the same from the first to the last minute of a day', q('2026-11-13T00:00') >= 0 && q('2026-11-13T00:00') === q('2026-11-13T12:40') && q('2026-11-13T12:40') === q('2026-11-13T23:59:59'), J([q('2026-11-13T00:00'), q('2026-11-13T23:59:59')]));
  ok('quote: it changes at local midnight, to the next in the row', q('2026-11-14T00:00') === (q('2026-11-13T23:59:59') + 1) % 10, J([q('2026-11-13T23:59:59'), q('2026-11-14T00:00')]));
  ok('quote: every quote comes once in ten days, the eleventh day begins again', new Set(Array.from({ length: 10 }, (_, i) => q(`2026-11-${10 + i}T09:00`))).size === 10 && q('2026-11-20T09:00') === q('2026-11-10T09:00'));
  ok('quote: the days the clocks change (25 h on 25.10.2026, 23 h on 29.3.2026) have one quote each and the next day the next', q('2026-10-25T00:30') === q('2026-10-25T23:59') && q('2026-10-26T00:00') === (q('2026-10-25T23:59') + 1) % 10 && q('2026-03-29T00:30') === q('2026-03-29T23:59') && q('2026-03-30T00:00') === (q('2026-03-29T23:59') + 1) % 10, J([q('2026-10-25T00:30'), q('2026-10-25T23:59'), q('2026-10-26T00:00'), q('2026-03-29T00:30'), q('2026-03-29T23:59'), q('2026-03-30T00:00')]));

  // ---- hour of a time, same day ----
  ok('hourOf: local hours with the minutes as a fraction, from a local text and from a UTC time', hourOf('2026-11-13T12:40') === 12 + 40 / 60 && hourOf('2026-11-13T11:40:00.000Z') === 12 + 40 / 60 && hourOf('2026-11-13T00:00') === 0 && Math.abs(hourOf('2026-11-13T23:59') - 23.9833) < 0.001, J([hourOf('2026-11-13T12:40'), hourOf('2026-11-13T11:40:00.000Z')]));
  ok('hourOf: summer time counts (22:05 UTC on 1 July is 00:05)', Math.abs(hourOf('2026-07-01T22:05:00.000Z') - 5 / 60) < 1e-9, String(hourOf('2026-07-01T22:05:00.000Z')));
  ok('sameDay: the local calendar day, not 24 hours', sameDay(new Date(2026, 10, 13, 0, 0), new Date(2026, 10, 13, 23, 59)) && !sameDay(new Date(2026, 10, 13, 23, 59), new Date(2026, 10, 14, 0, 0)) && !sameDay(new Date(2026, 10, 13), new Date(2026, 11, 13)) && !sameDay(new Date(2026, 10, 13), new Date(2027, 10, 13)));
  ok('sameDay: 23:30 UTC and 00:30 UTC of two UTC days are the same day in Vienna', sameDay(new Date('2026-11-12T23:30:00Z'), new Date('2026-11-13T00:30:00Z')));

  // ---- the next change of light ----
  const day = (date, sunrise, sunset) => ({ date, code: 1, tmax: 10, tmin: 1, sunrise, sunset, daylightSec: 33660, precipSum: 0, ghiSum: 6 });
  const data = { current: {}, hourly: [], daily: [day('2026-11-13', '2026-11-13T06:57', '2026-11-13T16:18'), day('2026-11-14', '2026-11-14T06:59', '2026-11-14T16:17')] };
  const turn = (text, d = data, fb) => sunTurn(d, at(text), fb);
  let r = turn('2026-11-13T12:40');
  ok('by day: sunset, in whole minutes, with its words', r?.kind === 'untergang' && r.minutes === 218 && r.label === 'Sonnenuntergang' && r.rest === 'in 3 h 38 min' && r.text === 'Sonnenuntergang in 3 h 38 min' && r.at.getTime() === at('2026-11-13T16:18').getTime(), J(r));
  ok('by day: with the clock time for the ring', sunTurnAt(r) === 'Sonnenuntergang 16:18', sunTurnAt(r));
  r = turn('2026-11-13T05:00');
  ok('before sunrise: today\'s sunrise', r?.kind === 'aufgang' && r.minutes === 117 && r.text === 'Sonnenaufgang in 1 h 57 min' && sunTurnAt(r) === 'Sonnenaufgang 06:57', J(r));
  r = turn('2026-11-13T21:30');
  ok('after sunset: tomorrow\'s sunrise from the forecast (06:59, not today\'s 06:57)', r?.kind === 'aufgang' && r.minutes === 569 && r.text === 'Sonnenaufgang in 9 h 29 min' && sunTurnAt(r) === 'Sonnenaufgang 06:59', J(r));
  r = turn('2026-11-14T17:00');
  ok('after sunset on the last day of the forecast: today\'s sunrise a day later', r?.kind === 'aufgang' && r.at.getTime() === at('2026-11-15T06:59').getTime() && r.minutes === 839, J(r));
  ok('seconds are rounded up: 30 s before sunrise is "in 1 min", 16:17:01 too, never "in 0 min"', turn('2026-11-13T06:56:30')?.rest === 'in 1 min' && turn('2026-11-13T16:17:01')?.rest === 'in 1 min' && turn('2026-11-13T16:16:59')?.rest === 'in 2 min', J([turn('2026-11-13T06:56:30')?.rest, turn('2026-11-13T16:17:01')?.rest, turn('2026-11-13T16:16:59')?.rest]));
  ok('at the minute of sunrise the next change is the sunset, at the minute of sunset tomorrow\'s sunrise', turn('2026-11-13T06:57')?.kind === 'untergang' && turn('2026-11-13T06:57')?.minutes === 561 && turn('2026-11-13T16:18')?.kind === 'aufgang' && turn('2026-11-13T16:18')?.minutes === 881, J([turn('2026-11-13T06:57'), turn('2026-11-13T16:18')]));
  ok('midnight belongs to the new day: 00:00 on the 14th counts to that day\'s sunrise', turn('2026-11-14T00:00')?.minutes === 419 && turn('2026-11-13T23:59:59')?.minutes === 420, J([turn('2026-11-14T00:00')?.minutes, turn('2026-11-13T23:59:59')?.minutes]));
  ok('no forecast: nothing, never a made-up time', sunTurn(undefined, at('2026-11-13T12:00')) === null);
  ok('a forecast that does not cover today (stored a week ago): nothing; another day never lends its sunrise', turn('2026-11-15T10:00') === null && turn('2026-11-12T10:00') === null);
  ok('a sunrise that cannot be read: nothing', turn('2026-11-13T12:00', { ...data, daily: [day('2026-11-13', 'kaputt', '2026-11-13T16:18')] }) === null && turn('2026-11-13T12:00', { ...data, daily: [day('2026-11-13', '', '')] }) === null);
  ok('after sunset with an unreadable sunrise for tomorrow: today\'s a day later', turn('2026-11-13T20:00', { ...data, daily: [data.daily[0], day('2026-11-14', 'kaputt', 'kaputt')] })?.at.getTime() === at('2026-11-14T06:57').getTime());
  const fb = { rise: 7, set: 17 };
  ok('with a fallback (the ring must draw something): 07:00 to 17:00 of today, said the same way', sunTurn(undefined, at('2026-11-13T12:00'), fb)?.text === 'Sonnenuntergang in 5 h' && sunTurn(undefined, at('2026-11-13T05:30'), fb)?.text === 'Sonnenaufgang in 1 h 30 min' && sunTurn(undefined, at('2026-11-13T18:00'), fb)?.text === 'Sonnenaufgang in 13 h', J([sunTurn(undefined, at('2026-11-13T12:00'), fb)?.text, sunTurn(undefined, at('2026-11-13T18:00'), fb)?.text]));
  ok('the fallback steps in only where the forecast has nothing for today', turn('2026-11-13T12:40', data, fb)?.minutes === 218 && turn('2026-11-15T12:00', data, fb)?.text === 'Sonnenuntergang in 5 h');
  // 24.10.2026 is the last evening of summer time; the 25th has 25 hours. Sunrise on the 25th at 06:31 is winter time.
  const okt = { current: {}, hourly: [], daily: [day('2026-10-24', '2026-10-24T07:29', '2026-10-24T17:47'), day('2026-10-25', '2026-10-25T06:31', '2026-10-25T16:45')] };
  r = turn('2026-10-24T22:00', okt);
  ok('across the night the clocks go back the minutes are real minutes (22:00 to 06:31 is 8 h 31 min on the wall, 9 h 31 min in truth)', r?.minutes === 571 && r.rest === 'in 9 h 31 min' && sunTurnAt(r) === 'Sonnenaufgang 06:31', J(r));
  r = turn('2026-10-24T22:00', { ...okt, daily: [okt.daily[0]] });
  ok('the same night without tomorrow in the forecast: a real day after today\'s sunrise (06:29 on the new clock, two minutes off the forecast, not an hour)', r?.minutes === 569 && sunTurnAt(r) === 'Sonnenaufgang 06:29', J(r));
  // 28.3.2026 is the last evening of winter time; the 29th has 23 hours
  const mrz = { current: {}, hourly: [], daily: [day('2026-03-28', '2026-03-28T05:44', '2026-03-28T18:19'), day('2026-03-29', '2026-03-29T06:42', '2026-03-29T18:20')] };
  r = turn('2026-03-28T22:00', mrz);
  ok('and the night they go forward (22:00 to 06:42 is 8 h 42 min on the wall, 7 h 42 min in truth)', r?.minutes === 462 && r.rest === 'in 7 h 42 min' && sunTurnAt(r) === 'Sonnenaufgang 06:42', J(r));
} finally { await vite.close(); }

console.log(bad ? `${bad} failed` : `all passed${known ? ` (${known} known finding${known === 1 ? '' : 's'} noted)` : ''}`); process.exit(bad ? 1 : 0);
