// The pure rules of the weather page: how the hours of the service are read, what counts as "right now", the hints and
// the sentence of the day. No browser, no weather request, no stored state.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (name, fn) => { fn(); n++; };
try {
  const W = await vite.ssrLoadModule('/src/lib/weather.ts');
  const L = await vite.ssrLoadModule('/src/lib/wetterlage.ts');
  const pad = (x) => String(x).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
  const t0 = new Date('2026-11-13T00:00:00+01:00');   // a Friday
  const at = (h, min = 0) => new Date(t0.getTime() + h * 3600_000 + min * 60_000);
  // a week of hours; `f(h)` overrides fields of hour h (counted from Friday 00:00)
  const hours = (f = () => ({}), count = 168) => Array.from({ length: count }, (_, h) => ({ time: iso(at(h)), temp: 8, code: 1, precipProb: 5, precip: 0, cloud: 20, ghi: 0, isDay: at(h).getHours() >= 7 && at(h).getHours() < 16, wind: 8, gust: 15, pressure: 1015, uv: 0, feels: 6, humidity: 70, windDir: 200, ...f(h) }));
  const days = (f = () => ({})) => Array.from({ length: 7 }, (_, i) => { const d = at(i * 24); const key = iso(d).slice(0, 10); return { date: key, code: 1, tmax: 10, tmin: 3, sunrise: `${key}T07:00`, sunset: `${key}T16:23`, daylightSec: 9.4 * 3600, precipSum: 0, ghiSum: 5, ...f(i) }; });
  const data = (hf, df, cur = {}) => ({ current: { time: iso(at(12)).replace(':00', ':30'), temp: 8.2, feels: 6, humidity: 70, precip: 0, code: 1, cloud: 20, wind: 8, isDay: true, ...cur }, hourly: hours(hf), daily: days(df), v: 3 });

  // ---- readHourly: rain, risk, radiation and gusts are of the hour BEFORE their stamp; here they stand at the hour they belong to
  ok('readHourly', () => {
    const api = { time: ['2026-11-13T10:00', '2026-11-13T11:00', '2026-11-13T12:00'], temperature_2m: [1, 2, 3], weather_code: [0, 1, 2], precipitation_probability: [10, 20, 30], precipitation: [0, 0.4, 1.2], cloud_cover: [5, 6, 7], shortwave_radiation: [100, 200, 300], is_day: [1, 1, 0], wind_speed_10m: [4, 5, 6], wind_gusts_10m: [11, 22, 33], relative_humidity_2m: [50, 60, 70] };
    const h = W.readHourly(api);
    assert.equal(h.length, 2, 'the last stamp has no hour after it');
    assert.deepEqual([h[0].time, h[0].temp, h[0].code, h[0].cloud, h[0].wind, h[0].humidity, h[0].isDay], ['2026-11-13T10:00', 1, 0, 5, 4, 50, true], 'instant values stay at their stamp');
    assert.deepEqual([h[0].precipProb, h[0].precip, h[0].ghi, h[0].gust], [20, 0.4, 200, 22], 'the hour from 10 to 11 carries what the service stamps 11:00');
    assert.deepEqual([h[1].precipProb, h[1].precip, h[1].ghi, h[1].gust, h[1].isDay], [30, 1.2, 300, 33, true]);
    assert.equal(h[0].pressure, undefined); assert.equal(h[0].uv, undefined);
    assert.deepEqual(W.readHourly({ time: [] }), []); assert.deepEqual(W.readHourly({}), []);
    assert.equal(W.WEATHER_FIELDS, 3, 'a forecast stored with the old reading is fetched again');
  });

  // ---- jetztWerte: never an old value as the present
  ok('jetztWerte', () => {
    const d = data((h) => (h === 21 ? { temp: 5, code: 3, isDay: false } : {}));
    const frisch = L.jetztWerte(d, at(12, 40)); assert.equal(frisch.art, 'gemessen'); assert.equal(frisch.temp, 8.2);
    assert.equal(L.jetztWerte(d, at(13, 59)).art, 'gemessen', '89 minutes: still what was measured');
    const spaet = L.jetztWerte(d, at(21, 40)); assert.equal(spaet.art, 'vorhersage'); assert.equal(spaet.temp, 5); assert.equal(spaet.isDay, false); assert.equal(spaet.code, 3);
    assert.equal(L.jetztWerte(d, at(3 * 24 + 12)).art, 'vorhersage', 'three days later the forecast still speaks');
    assert.equal(L.jetztWerte(d, at(8 * 24)), null, 'eight days later: no number at all');
    assert.equal(L.jetztWerte(undefined, at(12)), null); assert.equal(L.jetztWerte({ ...d, hourly: [] }, at(12)), null);
  });
  ok('standText', () => {
    assert.equal(L.standText(at(12, 30).toISOString(), at(14)), 'Stand 12:30');
    assert.equal(L.standText(at(12, 30).toISOString(), at(3 * 24 + 9)), 'Stand Fr 12:30');
    assert.equal(L.standText(at(12, 30).toISOString(), at(8 * 24 + 9)), 'Stand 13.11. 12:30');
    assert.equal(L.standText(new Date(0).toISOString(), at(1)), '');
    const w = { fetchedAt: at(12, 30).toISOString(), data: data() };
    assert.equal(L.standZeile({ ...w, error: 'x' }, at(3 * 24 + 9)), 'Stand Fr 12:30 · Wetterdienst nicht erreichbar');
    assert.equal(L.standZeile(w, at(13), true), 'Stand 12:30 · wird aktualisiert …');
    assert.equal(L.standZeile(undefined, at(13), true), 'Wetter wird geladen …'); assert.equal(L.standZeile(undefined, at(13)), '');
  });

  // ---- air and water
  ok('taupunkt, drinnen', () => {
    assert(Math.abs(W.taupunkt(20, 50) - 9.3) < 0.15, String(W.taupunkt(20, 50)));
    assert(Math.abs(W.taupunkt(2.8, 98) - 2.5) < 0.15);
    assert(Math.abs(W.drinnen(2.8, 98) - 31) < 1.5, 'fog at 2,8 °C is dry air in a room: ' + W.drinnen(2.8, 98));
    assert(Math.abs(W.drinnen(35, 29) - 69) < 2.5, 'the 29 % of a hot day are damp in a 20 °C cellar: ' + W.drinnen(35, 29));
    assert.equal(W.drinnen(30, 90), 100);
  });

  // ---- hints
  ok('weatherAlerts: storm', () => {
    const gust = { 13: 89, 14: 95, 15: 106, 16: 70, 17: 40, 18: 62, 33: 55, 80: 90 };
    const al = W.weatherAlerts(data((h) => (gust[h] ? { gust: gust[h] } : {})), at(12, 40));
    const s = al.find((a) => a.kind === 'sturm');
    assert.equal(s.detail, 'bis 106 km/h, heute 13 bis 19 Uhr', 'the strongest gust, not the first; a short lull belongs to the storm');
    assert.equal(s.at, iso(at(15)));
    const jetzt = W.weatherAlerts(data((h) => (h >= 12 && h <= 33 ? { gust: 60 + h } : {})), at(12, 40)).find((a) => a.kind === 'sturm');
    assert.equal(jetzt.detail, 'bis 93 km/h, jetzt bis morgen 10 Uhr');
    assert.equal(W.weatherAlerts(data(), at(12)).some((a) => a.kind === 'sturm'), false);
  });
  ok('weatherAlerts: rain, frost, heat, days by name', () => {
    const al = W.weatherAlerts(data((h) => (h >= 37 && h < 40 ? { precip: 2.4 } : {}), (i) => (i === 0 ? { tmin: -13 } : {})), at(12));
    assert.equal(al.find((a) => a.kind === 'regen').detail, 'etwa 7,2 mm in 3 Stunden ab morgen 13 Uhr');
    assert.equal(al.find((a) => a.kind === 'frost').detail, 'heute bis -13 °C');
    assert(!JSON.stringify(al).includes('Filament trocken lagern'), 'frost says nothing about filament');
    const morgen = W.weatherAlerts(data(undefined, (i) => (i === 1 ? { tmin: -0.3, tmax: 31, uvMax: 8 } : {})), at(12));
    assert.equal(morgen.find((a) => a.kind === 'frost').detail, 'morgen bis um 0 °C');
    assert.match(morgen.find((a) => a.kind === 'hitze').detail, /^morgen bis 31 °C: Drucker nicht in die Sonne/);
    assert.equal(morgen.find((a) => a.kind === 'uv').detail, 'morgen bis UV 8 (sehr hoch)');
    assert.equal(W.weatherAlerts(data(undefined, (i) => (i === 2 ? { tmin: -4 } : {})), at(12)).find((x) => x.kind === 'frost').detail, 'am Sonntag bis -4 °C');
    const alt = W.weatherAlerts(data(undefined, (i) => (i === 0 ? { tmin: -5 } : {})), at(3 * 24 + 12));
    assert.equal(alt.some((a) => a.kind === 'frost'), false, 'a day that is over warns of nothing');
    assert(!al.some((a) => /\d\.\d/.test(a.detail)), 'numbers with a comma');
  });
  ok('weatherAlerts: the dew point', () => {
    const feucht = W.weatherAlerts(data(() => ({ temp: 22, humidity: 80 })), at(12)).find((a) => a.kind === 'feucht');
    assert.match(feucht.detail, /^Taupunkt bis 18 °C: Rollen geschlossen halten/);
    const nebel = W.weatherAlerts(data(() => ({ temp: 2.8, humidity: 98 })), at(12));
    assert.equal(nebel.some((a) => a.kind === 'feucht'), false, 'fog near freezing is no damp air for filament');
    assert.match(nebel.find((a) => a.kind === 'trocken').detail, /^Taupunkt 3 °C: Lüften trocknet die Werkstatt \(bei 20 °C drinnen höchstens 31 %\)$/);
    const mitte = W.weatherAlerts(data(() => ({ temp: 15, humidity: 70 })), at(12));
    assert.equal(mitte.some((a) => a.kind === 'feucht' || a.kind === 'trocken'), false);
    assert.equal(W.weatherAlerts(data(() => ({ humidity: undefined })), at(12)).some((a) => a.kind === 'trocken'), false, 'no humidity, no advice');
  });
  ok('dryWindow: dry, mild, calm', () => {
    assert.equal(W.dryWindow(hours(() => ({ temp: -6 })), 3, at(8)), null, 'not at -6 °C');
    assert.equal(W.dryWindow(hours(() => ({ humidity: 97 })), 3, at(8)), null, 'not in fog');
    assert.equal(W.dryWindow(hours(() => ({ wind: 24 })), 3, at(8)), null, 'not with wind of 24 km/h');
    const w = W.dryWindow(hours((h) => (h < 11 ? { precip: 1 } : {})), 3, at(8));
    assert.deepEqual([w.start, w.end, w.hours], [iso(at(11)), iso(at(15)), 5]);
  });

  // ---- solar spans
  ok('besteSpannen', () => {
    const ghi = { 11: 1500, 12: 2200, 13: 1300, 15: 700, 35: 2600, 36: 2600 };   // W/m² so that kwp 1 gives kW = ghi/1000*0,82
    const sp = L.besteSpannen(hours((h) => (ghi[h] ? { ghi: ghi[h] } : {})), 1, at(12, 20));
    assert.deepEqual(sp.map((s) => L.spanneText(s, at(12, 20))), ['Heute 12–14 Uhr · bis 1,8 kW', 'Heute 15–16 Uhr · bis 0,6 kW', 'Morgen 11–13 Uhr · bis 2,1 kW']);
    assert.equal(sp[0].q, 'gut'); assert.equal(sp[2].q, 'sehr gut');
    assert.deepEqual(L.besteSpannen(hours(), 1, at(12)), []);
  });

  // ---- the sentence of the day
  ok('wettersatz', () => {
    assert.equal(L.wettersatz(data((h) => (h === 14 ? { temp: 10 } : {})), at(12, 40)), 'Heute bis 10°, trocken, hell bis 16:23.');
    assert.equal(L.wettersatz(data((h) => (h >= 15 && h < 18 ? { precip: 1.5, precipProb: 80, code: 61 } : {})), at(12, 40)), 'Heute bis 8°, Regen ab 15 Uhr, etwa 5 mm, hell bis 16:23.');
    assert.equal(L.wettersatz(data((h) => (h >= 27 ? { temp: -2 } : h >= 20 ? { temp: 2 } : {})), at(21, 40)), 'Heute Nacht mindestens -2°, trocken, hell ab 07:00. Frost ab morgen 3 Uhr.');
    assert.match(L.wettersatz(data((h) => (h >= 12 && h < 34 ? { gust: 94 } : {})), at(12, 40)), /Sturmböen bis 94 km\/h, jetzt bis morgen 10 Uhr\.$/);
    assert.equal(L.wettersatz(data(), at(8 * 24)), null, 'a forecast that does not reach now says nothing');
    assert.equal(L.wettersatz(undefined, at(12)), null);
  });
  ok('naechsterRegen', () => {
    assert.equal(L.naechsterRegen(hours((h) => (h === 40 ? { precip: 0.5, precipProb: 60 } : {})), at(12, 40)).time, iso(at(40)));
    assert.equal(L.naechsterRegen(hours(), at(12)), undefined);
  });
  console.log(`wetter-test: ${n} Gruppen bestanden`);
} finally { await vite.close(); }
