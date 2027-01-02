// The pure rules of the weather page: how the hours of the service are read, what counts as "right now", the hints and
// the sentence of the day. No browser, no weather request, no stored state.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (name, fn) => { fn(); n++; };
try {
  // What only the weather pages need stands in wetterrechnen.ts and wettersatz.ts (loaded with them, not before the first picture):
  // W and L are both halves under one name, as the tests below were written.
  const frueh = { W: await vite.ssrLoadModule('/src/lib/weather.ts'), L: await vite.ssrLoadModule('/src/lib/wetterlage.ts') }, spaet = { W: await vite.ssrLoadModule('/src/lib/wetterrechnen.ts'), L: await vite.ssrLoadModule('/src/lib/wettersatz.ts') };
  const W = { ...frueh.W, ...spaet.W }, L = { ...frueh.L, ...spaet.L };
  ok('the two halves of each file share no name, and the weather of now stays in the early one', () => {
    assert.deepEqual(Object.keys(frueh.W).filter((k) => k in spaet.W), []);
    assert.deepEqual(Object.keys(frueh.L).filter((k) => k in spaet.L), []);
    assert.ok('jetztWerte' in frueh.L && 'jetztCode' in frueh.L && 'fetchWeather' in frueh.W && 'aufStand' in frueh.W);
    assert.ok(!('weatherAlerts' in frueh.W) && !('wettersatz' in frueh.L), 'the hints and the sentence of the day are back in the main script');
  });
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

  // ---- the service stamps a whole answer with one difference to world time, also beyond a change of the clocks (jahreswechsel-7)
  const antwort = async (tag0, offset, name) => {
    const t = [0, 1, 2, 3].map((i) => new Date(Date.parse(`${tag0}T00:00Z`) + i * 86400_000).toISOString().slice(0, 10)), stunden = t.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${pad(h)}:00`));
    const fest = (x) => new Date(Date.parse(x) + offset * 1000).toISOString().slice(0, 16);   // (an instant as the service writes it)
    const viele = (v, n) => Array.from({ length: n }, () => v);
    const j = { utc_offset_seconds: offset, current: { time: `${tag0}T10:00`, temperature_2m: 5, weather_code: 1, cloud_cover: 0, wind_speed_10m: 1, is_day: 1, precipitation: 0 },
      hourly: { time: stunden, temperature_2m: stunden.map((s) => (Date.parse(`${s}:00Z`) - offset * 1000) / 3600_000), ...Object.fromEntries(['weather_code', 'precipitation_probability', 'precipitation', 'cloud_cover', 'shortwave_radiation', 'is_day', 'wind_speed_10m'].map((k) => [k, viele(0, stunden.length)])) },
      daily: { time: t, sunrise: t.map((d) => fest(name[d] ? `${d}T${name[d][0]}Z` : `${d}T05:00Z`)), sunset: t.map((d) => fest(name[d] ? `${d}T${name[d][1]}Z` : `${d}T17:00Z`)), ...Object.fromEntries(['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'daylight_duration', 'precipitation_sum', 'shortwave_radiation_sum'].map((k) => [k, viele(1, 4)])) } };
    const echt = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => j });
    try { return await W.fetchWeather({ name: 'Testort', lat: 48, lon: 15, tz: 'Europe/Vienna' }); } finally { globalThis.fetch = echt; }
  };
  for (const [was, tag0, offset, tag, auf, unter] of [
    ['clocks go forward', '2027-03-26', 3600, '2027-03-29', '06:44', '19:21'],    // the sun of 29 March: 04:44 and 17:21 world time
    ['clocks go back', '2027-10-29', 7200, '2027-11-01', '06:44', '16:41'],       // 1 November: 05:44 and 15:41 world time
  ]) {
    const w = await antwort(tag0, offset, tag === '2027-03-29' ? { [tag]: ['04:44', '17:21'] } : { [tag]: ['05:44', '15:41'] });
    ok(`fetchWeather, ${was}`, () => {
      const d = w.daily.find((x) => x.date === tag); assert.deepEqual([d.sunrise, d.sunset], [`${tag}T${auf}`, `${tag}T${unter}`], `${was}: the sun of the day after`);
      for (const h of w.hourly) assert.equal(new Date(h.time).getTime() / 3600_000, h.temp, `${was}: ${h.time} is the hour the value belongs to`);
      assert.equal(new Set(w.hourly.map((h) => h.time)).size, w.hourly.length, `${was}: every stamp once`);
      assert.equal(w.current.time, `${tag0}T10:00`);
    });
  }
  // ---- the request has a deadline of its own: a connection that hangs ends with a sentence, not with "Wetter wird geladen …" for ever
  {
    const ort = { name: 'Testort', lat: 48, lon: 15, tz: 'Europe/Vienna' }, setzen = globalThis.setTimeout, loeschen = globalThis.clearTimeout;
    const bis = (signal) => new Promise((_, nein) => { const ab = () => nein(signal.reason); if (signal.aborted) ab(); else signal.addEventListener('abort', ab); });   // (never answers, but hears the signal, as fetch does)
    // (every timer the request sets is taken back by the time it ends, whichever way it ends)
    const frage = async (fetch, ...mehr) => {
      const echt = globalThis.fetch, offen = new Set(); globalThis.fetch = fetch;
      globalThis.setTimeout = (...x) => { const id = setzen(...x); offen.add(id); return id; }; globalThis.clearTimeout = (id) => { offen.delete(id); loeschen(id); };
      try { return { data: await W.fetchWeather(ort, ...mehr) }; } catch (e) { return { e }; } finally { globalThis.fetch = echt; globalThis.setTimeout = setzen; globalThis.clearTimeout = loeschen; assert.equal(offen.size, 0, 'no timer is left behind'); }
    };
    const gut = await frage(async () => ({ ok: true, json: async () => null }), undefined, 5000);
    const stumm = await frage((_, { signal }) => bis(signal), undefined, 30);
    const koerper = await frage(async (_, { signal }) => ({ ok: true, json: () => bis(signal) }), undefined, 30);
    const ac = new AbortController(); setTimeout(() => ac.abort(), 10); const weg = await frage((_, { signal }) => bis(signal), ac.signal, 5000);
    const ac2 = new AbortController(); setTimeout(() => ac2.abort(), 10); const wegImKoerper = await frage(async (_, { signal }) => ({ ok: true, json: () => bis(signal) }), ac2.signal, 5000);
    const ac3 = new AbortController(); ac3.abort(); let gefragt = 0; const schonWeg = await frage((_, { signal }) => { gefragt += 1; return bis(signal); }, ac3.signal, 5000);
    const kaputt = await frage(async () => { throw new TypeError('Failed to fetch'); }), voll = await frage(async () => ({ ok: false, status: 429 })), unsinn = await frage(async () => ({ ok: true, json: async () => { throw new SyntaxError('no JSON'); } }));
    ok('fetchWeather: its deadline', () => {
      assert.equal(stumm.e?.message, 'der Wetterdienst antwortet nicht', 'no answer within the deadline is a sentence'); assert.notEqual(stumm.e.name, 'AbortError', 'and no AbortError: the app notes the failed try and waits');
      assert.equal(koerper.e?.message, 'der Wetterdienst antwortet nicht', 'the deadline holds to the end of the body'); assert.notEqual(koerper.e.name, 'AbortError');
      assert.equal(weg.e?.name, 'AbortError', 'ended by the caller: still an AbortError, which nobody is told'); assert.equal(wegImKoerper.e?.name, 'AbortError', 'also while the body is read');
      assert.equal(schonWeg.e?.name, 'AbortError', 'a signal that has already ended'); assert.equal(gefragt, 1);
      assert.equal(kaputt.e?.message, 'keine Verbindung zum Wetterdienst'); assert.equal(voll.e?.message, 'der Wetterdienst ist gerade überlastet'); assert.equal(unsinn.e?.message, 'unerwartete Antwort des Wetterdienstes', 'the other sentences stay');
      assert.equal(gut.e?.message, 'unerwartete Antwort des Wetterdienstes', 'an answer in time is read as before (and its timer is gone, see above)');
      assert(W.WETTER_FRIST_MS >= 10_000 && W.WETTER_FRIST_MS < 60_000, 'shorter than the minute after which the app asks again');
    });
  }
  ok('standortSatz: what went wrong with the position, and the way on', () => {
    assert.equal(W.standortSatz(1), 'Der Standort ist nicht freigegeben. Gib ihn im Browser frei oder such deinen Ort mit Namen oder Postleitzahl.');
    assert.equal(W.standortSatz(2), 'Der Standort ließ sich nicht bestimmen. Such deinen Ort mit Namen oder Postleitzahl.'); assert.equal(W.standortSatz(3), W.standortSatz(2), 'took too long: no word about permissions');
    assert.equal(W.standortSatz(), 'Dieser Browser gibt keinen Standort frei. Such deinen Ort mit Namen oder Postleitzahl.');
    for (const c of [undefined, 1, 2, 3, 99]) assert.match(W.standortSatz(c), /such deinen Ort mit Namen oder Postleitzahl\.$/i, 'every sentence ends with the next step');
  });
  ok('nachUhr', () => { assert.equal(W.nachUhr('2027-07-01T10:00', undefined), '2027-07-01T10:00', 'an answer without its difference stays as it is'); assert.equal(W.nachUhr('2027-07-01T10:00', 7200), '2027-07-01T10:00'); assert.equal(W.nachUhr(null, 3600), 'null'); });
  ok('himmelKurz: one line on the sign of the island', () => { for (const c of Object.keys(W.WMO)) assert(W.himmelKurz(Number(c)).length > 0 && W.himmelKurz(Number(c)).length <= 14, `${c}: ${W.himmelKurz(Number(c))}`); assert.equal(W.himmelKurz(1), 'klar'); assert.equal(W.himmelKurz(12345), ''); });

  ok('lichtAusStunden: a day without sunrise and sunset', () => {
    assert.deepEqual(W.lichtAusStunden(hours(), '2026-11-14'), ['2026-11-14T07:00', '2026-11-14T16:00'], 'the first and the last hour of light');
    assert.deepEqual(W.lichtAusStunden(hours(() => ({ isDay: false })), '2026-11-14'), ['2026-11-14T12:00', '2026-11-14T12:01'], 'polar night: still a time');
    assert.deepEqual(W.lichtAusStunden(hours(() => ({ isDay: true })), '2026-11-14'), ['2026-11-14T00:00', '2026-11-14T23:59']);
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
  ok('jetztCode: the scene never rains from an old forecast', () => {
    const d = data((h) => (h === 21 ? { code: 3 } : {}), undefined, { code: 63 });
    assert.equal(L.jetztCode(d, at(12, 40)), 63, 'fresh: what was measured');
    assert.equal(L.jetztCode(d, at(21, 40)), 3, 'nine hours later: the running hour of the forecast, not the rain of noon');
    assert.equal(L.jetztCode(d, at(8 * 24)), undefined, 'a forecast that no longer reaches now: the time of day alone');
    assert.equal(L.jetztCode(undefined, at(12)), undefined);
  });
  // ---- a forecast stored with the old reading (rain and sun one hour late) is converted on load, an older one dropped
  ok('aufStand', () => {
    const alt = { fetchedAt: at(12).toISOString(), lat: 1, lon: 2, data: { ...data((h) => (h === 14 ? { precip: 3, precipProb: 90, ghi: 400, gust: 60, temp: 11 } : {})), v: 2 } };
    const neu = W.aufStand(alt);
    assert.equal(neu.data.v, W.WEATHER_FIELDS); assert.equal(neu.data.hourly.length, 167, 'the last stamp has no hour after it');
    const h13 = neu.data.hourly[13], h14 = neu.data.hourly[14];
    assert.deepEqual([h13.time, h13.precip, h13.precipProb, h13.ghi, h13.gust, h13.temp], [iso(at(13)), 3, 90, 400, 60, 8], 'what was stamped 14:00 fell from 13 to 14; the temperature stays at its stamp');
    assert.deepEqual([h14.precip, h14.precipProb, h14.ghi, h14.gust, h14.temp], [0, 5, 0, 15, 11]);
    assert.equal(neu.fetchedAt, alt.fetchedAt); assert.equal(neu.lat, 1);
    assert.equal(alt.data.hourly.length, 168, 'the stored object is not changed');
    const heute = { fetchedAt: alt.fetchedAt, data: data() }; assert.equal(W.aufStand(heute), heute, 'today\'s reading stays as it is');
    assert.equal(W.aufStand({ fetchedAt: alt.fetchedAt, data: { ...data(), v: 1 } }), undefined, 'older sets lack whole fields: dropped');
    assert.equal(W.aufStand({ fetchedAt: alt.fetchedAt, data: { ...data(), v: undefined } }), undefined);
    const leer = { fetchedAt: alt.fetchedAt, error: 'x', data: { current: {}, hourly: [], daily: [] } }; assert.equal(W.aufStand(leer), leer, 'an empty one only remembers the failed try');
    assert.equal(W.aufStand({ fetchedAt: alt.fetchedAt, data: { hourly: [] } }), undefined, 'broken: dropped');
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
    const al = W.weatherAlerts(data((h) => (h >= 37 && h < 40 ? { precip: 2.4 } : h === 22 ? { temp: -13 } : {}), (i) => (i === 0 ? { tmin: -13 } : {})), at(12));
    assert.equal(al.find((a) => a.kind === 'regen').detail, 'etwa 7,2 mm in 3 Stunden ab morgen 13 Uhr');
    assert.equal(al.find((a) => a.kind === 'frost').detail, 'heute bis −13 °C');
    assert(!JSON.stringify(al).includes('Filament trocken lagern'), 'frost says nothing about filament');
    const morgen = W.weatherAlerts(data(undefined, (i) => (i === 1 ? { tmin: -0.3, tmax: 31, uvMax: 8 } : {})), at(12));
    assert.equal(morgen.find((a) => a.kind === 'frost').detail, 'morgen um 0 °C', 'not "bis um 0"');
    assert.equal(W.rund(-0.3), '0', 'never "-0"'); assert.equal(W.rund(-0.6), '−1');
    assert.match(morgen.find((a) => a.kind === 'hitze').detail, /^morgen bis 31 °C: Drucker nicht in die Sonne/);
    assert.equal(morgen.find((a) => a.kind === 'uv').detail, 'morgen bis UV 8 (sehr hoch)');
    assert.equal(W.weatherAlerts(data(undefined, (i) => (i === 2 ? { tmin: -4 } : {})), at(12)).find((x) => x.kind === 'frost').detail, 'am Sonntag bis −4 °C');
    const alt = W.weatherAlerts(data(undefined, (i) => (i === 0 ? { tmin: -5 } : {})), at(3 * 24 + 12));
    assert.equal(alt.some((a) => a.kind === 'frost'), false, 'a day that is over warns of nothing');
    assert(!al.some((a) => /\d\.\d/.test(a.detail)), 'numbers with a comma');
  });
  // ---- winter, 2 January: frost in the morning (over by 10), mild by day, a harder frost in the night after; `f(h)` overrides fields of hour h from Saturday 00:00
  const w0 = new Date('2027-01-02T00:00:00+01:00'), um = (h, min = 0) => new Date(w0.getTime() + h * 3600_000 + min * 60_000);
  const winter = (f = () => ({}), df = () => ({}), count = 72) => {
    const hourly = Array.from({ length: count }, (_, h) => ({ time: iso(um(h)), temp: h < 10 ? -2 : h < 26 ? 5 : h < 32 ? -6 : 3, code: 3, precipProb: 5, precip: 0, cloud: 90, ghi: 0, isDay: um(h).getHours() >= 8 && um(h).getHours() < 16, wind: 6, gust: 12, humidity: 60, uv: 0, ...f(h) }));
    const daily = [0, 1, 2].map((i) => { const key = iso(um(i * 24)).slice(0, 10), t = hourly.filter((x) => x.time.startsWith(key)).map((x) => x.temp); return { date: key, code: 3, tmax: Math.max(...t), tmin: Math.min(...t), sunrise: `${key}T07:45`, sunset: `${key}T16:10`, daylightSec: 8.4 * 3600, precipSum: 0, ghiSum: 1, uvMax: 1, ...df(i) }; });
    return { current: { time: iso(um(12)), temp: 5, humidity: 60, precip: 0, code: 3, cloud: 90, wind: 6, isDay: true }, hourly, daily, v: 3 };
  };
  const hinweis = (d, now, kind) => W.weatherAlerts(d, now).find((a) => a.kind === kind);
  ok('weatherAlerts: frost, heat and UV of today speak of what is still to come', () => {
    const frost = (now, d = winter()) => hinweis(d, now, 'frost')?.detail;
    assert.equal(frost(um(9)), 'heute bis −2 °C', 'the frost of the morning, while it lasts');
    assert.equal(frost(um(18)), 'morgen bis −6 °C', 'in the evening the frost of the morning is over: the night to come is named');
    assert.equal(L.wettersatz(winter(), um(18)), 'Heute Nacht mindestens −6°, trocken, hell ab 07:45. Frost ab morgen 2 Uhr.', 'the sentence over it names the same day');
    assert.equal(frost(um(23, 40)), 'morgen bis −6 °C', 'twenty minutes before midnight'); assert.equal(frost(um(24, 10)), 'heute bis −6 °C', 'ten minutes after it');
    assert.equal(frost(um(18), winter((h) => (h >= 22 && h < 26 ? { temp: -3 } : {}))), 'heute bis −3 °C', 'a frost that begins before midnight is still of today');
    assert.equal(frost(um(34)), undefined, 'the frost of the second morning is over at 10, and no day after it has one');
    assert.equal(frost(um(21), winter(undefined, undefined, 20)), undefined, 'no hour of today left in the forecast: today says nothing');
    // heat and UV (a summer day on the same hours): at 9 they are still to come, at 18 they are over
    const sommer = (f = () => ({})) => winter((h) => ({ temp: h % 24 >= 11 && h % 24 < 17 ? (h < 24 ? 31 : 33) : 19, uv: h % 24 >= 10 && h % 24 < 15 ? (h < 24 ? 7 : 8) : 0, ...f(h) }), (i) => ({ uvMax: i === 0 ? 7 : 8 }));
    assert.match(hinweis(sommer(), um(9), 'hitze').detail, /^heute bis 31 °C: Drucker nicht in die Sonne/); assert.equal(hinweis(sommer(), um(9), 'uv').detail, 'heute bis UV 7 (hoch)');
    assert.match(hinweis(sommer(), um(18), 'hitze').detail, /^morgen bis 33 °C: /, 'not the heat of the afternoon that is over'); assert.equal(hinweis(sommer(), um(18), 'uv').detail, 'morgen bis UV 8 (sehr hoch)', 'no UV after sunset');
    assert.equal(hinweis(sommer(), um(13, 30), 'uv').detail, 'heute bis UV 7 (hoch)', 'the running hour counts');
    // hours that name no UV: the value of the day stays while the sun is up
    const ohneUv = sommer(() => ({ uv: undefined }));
    assert.equal(hinweis(ohneUv, um(9), 'uv').detail, 'heute bis UV 7 (hoch)'); assert.equal(hinweis(ohneUv, um(18), 'uv').detail, 'morgen bis UV 8 (sehr hoch)');
  });
  ok('weatherAlerts: snow is called snow, and the window begins with its first wet hour', () => {
    const faellt = (code, von = 14, bis = 20) => winter((h) => (h >= von && h < bis ? { precip: 2.5, precipProb: 90, code: typeof code === 'function' ? code(h) : code } : {}));
    const schnee = hinweis(faellt(75), um(12, 40), 'regen');
    assert.deepEqual([schnee.title, schnee.detail, schnee.at], ['Starker Schneefall möglich', 'etwa 7,5 mm in 3 Stunden ab heute 14 Uhr', iso(um(14))], 'not from the dry hour before it, and not "Starkregen"');
    assert.equal(L.wettersatz(faellt(75), um(12, 40)), 'Heute bis 5°, Schnee ab 14 Uhr, etwa 15 mm, hell bis 16:10. Starker Schneefall ab heute 14 Uhr.');
    const regen = hinweis(faellt(63), um(12, 40), 'regen');
    assert.deepEqual([regen.title, regen.detail], ['Starkregen möglich', 'etwa 7,5 mm in 3 Stunden ab heute 14 Uhr']);
    assert.match(L.wettersatz(faellt(63), um(12, 40)), /, Regen ab 14 Uhr, etwa 15 mm, hell bis 16:10\. Starkregen ab heute 14 Uhr\.$/);
    assert.equal(hinweis(faellt((h) => (h === 14 ? 63 : 75)), um(12, 40), 'regen').title, 'Starker Niederschlag möglich', 'rain and snow in one window: neither word alone');
    assert.equal(hinweis(faellt((h) => (h < 17 ? 75 : 63)), um(12, 40), 'regen').title, 'Starker Schneefall möglich', 'a window of snow stays snow, whatever falls after it');
    // rain that turns into snow in the evening: the sentence calls the whole wet piece snow, so the hint beside it is not "Starkregen"
    const wechsel = faellt((h) => (h < 17 ? 63 : 75)), hw = hinweis(wechsel, um(12, 40), 'regen');
    assert.deepEqual([hw.title, hw.detail, hw.at], ['Starker Niederschlag möglich', 'etwa 7,5 mm in 3 Stunden ab heute 14 Uhr', iso(um(14))], 'snow later in the wet piece the window begins');
    assert.equal(L.wettersatz(wechsel, um(12, 40)), 'Heute bis 5°, Schnee ab 14 Uhr, etwa 15 mm, hell bis 16:10. Starker Niederschlag ab heute 14 Uhr.'); assert.equal(L.nassWort(wechsel.hourly, wechsel.hourly[14]), 'Schnee');
    assert.equal(hinweis(faellt((h) => (h < 24 ? 63 : 75), 21, 27), um(12, 40), 'regen').title, 'Starker Niederschlag möglich', 'the piece reaches over midnight');
    const pause = winter((h) => (h >= 14 && h < 17 ? { precip: 2.5, precipProb: 90, code: 63 } : h >= 18 && h < 20 ? { precip: 2.5, precipProb: 90, code: 75 } : {}));
    assert.equal(hinweis(pause, um(12, 40), 'regen').title, 'Starkregen möglich', 'snow after a dry hour is another piece'); assert.equal(L.nassWort(pause.hourly, pause.hourly[14]), 'Regen');
    const luecke = winter((h) => (h === 14 ? { precip: 3, precipProb: 90, code: 63 } : h === 16 ? { precip: 3, precipProb: 90, code: 75 } : {}));
    assert.equal(hinweis(luecke, um(12, 40), 'regen').title, 'Starker Niederschlag möglich', 'rain, a dry hour, snow: all three are hours of the window');
    assert.equal(hinweis(faellt(63, 69, 72), um(12, 40), 'regen').title, 'Starkregen möglich', 'a piece that lasts to the end of the forecast');
    assert.equal(hinweis(faellt(75), um(14, 20), 'regen').detail, 'etwa 7,5 mm in 3 Stunden ab jetzt'); assert.match(L.wettersatz(faellt(75), um(14, 20)), / Starker Schneefall ab jetzt\.$/);
    const eine = hinweis(winter((h) => (h === 14 ? { precip: 5.5, precipProb: 90, code: 65 } : {})), um(9), 'regen');
    assert.deepEqual([eine.detail, eine.at], ['etwa 5,5 mm in 3 Stunden ab heute 14 Uhr', iso(um(14))], 'two dry hours before it');
    assert.equal(hinweis(faellt(75, 22, 28), um(23, 40), 'regen').detail, 'etwa 7,5 mm in 3 Stunden ab jetzt', 'over midnight'); assert.equal(hinweis(faellt(75, 25, 28), um(23, 40), 'regen').detail, 'etwa 7,5 mm in 3 Stunden ab morgen 1 Uhr');
    assert.equal(hinweis(winter((h) => (h === 14 ? { precip: NaN } : {})), um(9), 'regen'), undefined, 'a broken amount is no warning');
    assert.equal(hinweis(faellt(75), um(12, 40), 'regen').kind, 'regen', 'the hint still leads to the rain diagram');
  });
  ok('nassWort: what falls in a wet piece', () => {
    const stueck = (code) => winter((h) => (h >= 14 && h < 20 ? { precip: 0.6, precipProb: 80, code: code(h) } : {})).hourly;
    const schnee = stueck((h) => (h === 16 ? 73 : 61)), regen = stueck(() => 61), pause = stueck((h) => (h === 19 ? 75 : 61)).map((x, h) => (h === 17 || h === 18 ? { ...x, precip: 0 } : x));
    assert.equal(L.nassWort(schnee, schnee[14]), 'Schnee', 'a piece in which it snows is snow, as in regenAussicht'); assert.equal(L.nassWort(regen, regen[14]), 'Regen');
    assert.equal(L.nassWort(pause, pause[14]), 'Regen', 'the snow after a dry pause is another piece'); assert.equal(L.nassWort(pause, pause[19]), 'Schnee');
    assert.equal(L.nassWort(schnee, schnee[17]), 'Regen', 'from hour `ab` on, not what fell before it');
    assert.equal(L.nassWort([], { code: 85 }), 'Schnee', 'an hour outside the list speaks for itself');
    const ab14 = (h) => L.regenAussicht(h, um(12, 40), 3); assert.deepEqual([ab14(schnee), ab14(regen)], ['Schnee ab 14:00 (80\u00a0%)', 'Regen ab 14:00 (80\u00a0%)'], 'the same word in the small field');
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
    const w = W.dryWindow(hours((h) => (h < 11 ? { precip: 1 } : {})), 3, at(8), data().daily);
    assert.deepEqual([w.start, w.end, w.hours], [iso(at(11)), iso(at(15)), 5]);
    assert.equal(W.dryWindow(hours(), 3, at(8), data().daily.map((d) => ({ ...d, sunset: `${d.date}T15:10` }))).end, iso(at(14)), 'only whole hours before sunset'); assert.equal(W.dryWindow(hours(), 3, at(8)).end, iso(at(14)), 'no sunset known: without the last hour of light');
  });

  // ---- solar spans
  // ---- the sentence of the day
  ok('wettersatz', () => {
    assert.equal(L.wettersatz(data((h) => (h === 14 ? { temp: 10 } : {})), at(12, 40)), 'Heute bis 10°, trocken, hell bis 16:23.');
    assert.equal(L.wettersatz(data((h) => (h >= 15 && h < 18 ? { precip: 1.5, precipProb: 80, code: 61 } : {})), at(12, 40)), 'Heute bis 8°, Regen ab 15 Uhr, etwa 5 mm, hell bis 16:23.');
    assert.equal(L.wettersatz(data((h) => (h >= 27 ? { temp: -2 } : h >= 20 ? { temp: 2 } : {})), at(21, 40)), 'Heute Nacht mindestens −2°, trocken, hell ab 07:00. Frost ab morgen 3 Uhr.');
    assert.match(L.wettersatz(data((h) => (h >= 12 && h < 34 ? { gust: 94 } : {})), at(12, 40)), /Sturmböen bis 94 km\/h, jetzt bis morgen 10 Uhr\.$/);
    // rain with a pause: the amount is of the wet hours, and "bis 14 Uhr" would say the rain ends there
    const pause = (h) => (h === 12 || h === 13 ? { precip: 2, precipProb: 80, code: 61 } : h >= 18 && h < 22 ? { precip: 2, precipProb: 80, code: 61 } : {});
    assert.equal(L.wettersatz(data(pause), at(12, 40), true), 'Heute bis 8°, Regen mit Pausen, etwa 12 mm, hell bis 16:23.');
    assert.equal(L.wettersatz(data((h) => (h === 12 || h === 13 ? { precip: 2, precipProb: 80, code: 61 } : {})), at(12, 40)), 'Heute bis 8°, Regen bis 14 Uhr, etwa 4 mm, hell bis 16:23.');
    // hours that do not count as wet (0,5 mm at 20 %) add nothing to the amount of the named rain
    assert.equal(L.wettersatz(data((h) => (h === 12 ? { precip: 2, precipProb: 80, code: 61 } : h > 12 && h < 24 ? { precip: 0.5, precipProb: 20 } : {})), at(12, 40)), 'Heute bis 8°, Regen bis 13 Uhr, etwa 2 mm, hell bis 16:23.');
    // around the freezing point: never "-0°"
    assert.equal(L.wettersatz(data(() => ({ temp: -0.3 })), at(12, 40)), 'Heute bis 0°, trocken, hell bis 16:23. Es friert.');
    assert.match(L.wettersatz(data(() => ({ temp: -0.4 })), at(21, 40)), /^Heute Nacht mindestens 0°, /);
    assert.equal(L.wettersatz(data(), at(8 * 24)), null, 'a forecast that does not reach now says nothing');
    assert.equal(L.wettersatz(undefined, at(12)), null);
  });
  ok('naechsterRegen', () => {
    assert.equal(L.naechsterRegen(hours((h) => (h === 40 ? { precip: 0.5, precipProb: 60 } : {})), at(12, 40)).time, iso(at(40)));
    assert.equal(L.naechsterRegen(hours(), at(12)), undefined);
  });
  // ---- the small field on Heute: the wet hours and the word of the band below it
  ok('regenAussicht', () => {
    const r = (f, code = 1, h = 12, m = 40) => L.regenAussicht(hours(f), at(h, m), code), nassAb = (n, mehr = {}) => (i) => (i >= n ? { precip: 0.6, precipProb: 80, code: 61, ...mehr } : {});
    assert.equal(r(() => ({})), 'vorerst trocken');
    assert.equal(r(nassAb(13)), 'Regen ab 13:00 (80\u00a0%)');
    assert.equal(r(nassAb(13, { code: 73 })), 'Schnee ab 13:00 (80\u00a0%)', 'snow is not called rain');
    assert.equal(r((i) => ({ ...nassAb(13)(i), ...(i === 15 ? { code: 73 } : {}) })), 'Schnee ab 13:00 (80\u00a0%)', 'a piece in which it snows is snow, as on the band');
    assert.equal(r(nassAb(13, { precip: 0, precipProb: 55 })), 'vorerst trocken', 'a risk without any rain is no wet hour');
    assert.equal(r(nassAb(0, { precip: 0.4, precipProb: 40, code: 1 })), 'Regen jederzeit (40\u00a0%)', 'wet all day at 40 %: not "vorerst trocken"');
    assert.equal(r(nassAb(0, { precip: 0.4, precipProb: 45 }), 61), '', 'it rains now: the name of the weather says it');
    assert.equal(r(() => ({}), 61), '', 'it rains now and the forecast is dry: never "Leichter Regen · vorerst trocken"');
    assert.equal(r(nassAb(18)), 'vorerst trocken', 'six hours, the running one included'); assert.equal(r(nassAb(17)), 'Regen ab 17:00 (80\u00a0%)');
    assert.equal(L.regenAussicht(hours(), at(24 * 20), 1), '', 'a forecast that does not reach now says nothing'); assert.equal(L.regenAussicht([], at(12), undefined), '');
    for (const code of [71, 73, 75, 77, 85, 86]) assert(L.schneit({ code })); for (const code of [61, 80, 82, 95]) assert(!L.schneit({ code }));
  });
  // ---- the diagrams: which hour the pointer reads, the bracket of a short print, the name of the solar window
  ok('stundeUnter', () => {
    const band = 20;   // stamp i stands at band * (i + 0,5)
    assert.equal(L.stundeUnter(band * 13.5 - 9, band, 48), 13, 'instant values: half a step left of the stamp is still this hour');
    assert.equal(L.stundeUnter(band * 13.5 + 9, band, 48), 13);
    assert.equal(L.stundeUnter(band * 13.5 + 11, band, 48), 14);
    // values of an hour: the bar of hour 13 reaches from stamp 13 to stamp 14
    assert.equal(L.stundeUnter(band * 13.5 + 1, band, 48, 0.5), 13, 'left end of the bar');
    assert.equal(L.stundeUnter(band * 13.5 + 15, band, 48, 0.5), 13, 'the right half of the bar reads its own hour, not the next');
    assert.equal(L.stundeUnter(band * 13.5 + 19, band, 48, 0.5), 13);
    assert.equal(L.stundeUnter(band * 14.5 + 1, band, 48, 0.5), 14);
    assert.equal(L.stundeUnter(band * 13.5 - 1, band, 48, 0.5), 12);
    assert.equal(L.stundeUnter(-50, band, 48, 0.5), 0); assert.equal(L.stundeUnter(5000, band, 48, 0.5), 47); assert.equal(L.stundeUnter(5, band, 0), 0);
  });
  ok('mindestSpanne', () => {
    assert.deepEqual(L.mindestSpanne(100, 140, 6, 30, 330), [100, 140], 'wide enough: as it is');
    assert.deepEqual(L.mindestSpanne(100, 102, 6, 30, 330), [98, 104], 'a short print keeps a bracket of 6 px around its middle');
    assert.deepEqual(L.mindestSpanne(30, 31, 6, 30, 330), [30, 36], 'kept inside the plot on the left');
    assert.deepEqual(L.mindestSpanne(328, 330, 6, 30, 330), [324, 330], 'and on the right');
  });
  ok('solarQuelle', () => {
    assert.equal(L.solarQuelle(false, { name: 'Sensorhalter v3', minutes: 96 }), 'Sensorhalter v3');
    assert.equal(L.solarQuelle(false, { name: undefined, minutes: 120 }), 'Beispiel (2 h)', 'an empty queue has no "next print"');
    assert.equal(L.solarQuelle(false, { name: '  ', minutes: 90 }), 'Beispiel (1 h 30 min)');
    assert.equal(L.solarQuelle(true, { name: 'Sensorhalter v3', minutes: 96 }), 'Eigene Werte', 'own numbers are not the queue print');
    assert.equal(L.solarQuelle(false, null), 'Beispiel');
  });
  console.log(`wetter-test: ${n} Gruppen bestanden`);
} finally { await vite.close(); }
