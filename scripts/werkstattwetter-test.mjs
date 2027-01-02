// The weather as answers for the workshop and the band of the sky under the diagrams. No browser, no weather request, no stored state.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (name, fn) => { try { fn(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } n++; };
try {
  const F = await vite.ssrLoadModule('/src/lib/werkstattwetter.ts');
  const W = await vite.ssrLoadModule('/src/lib/wetterrechnen.ts');   // (the rule for outdoors stands with the reckoning of the weather pages)
  const { FAUSTREGELN } = await vite.ssrLoadModule('/src/ui/Werkstattfragen.tsx');   // (the line both shells show under the answers)
  const pad = (x) => String(x).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
  const t0 = new Date('2026-11-13T00:00:00+01:00');   // a Friday
  const at = (h, min = 0) => new Date(t0.getTime() + h * 3600_000 + min * 60_000);
  // a week of mild, dry hours (dew point about 11 °C); f(h) overrides fields of hour h, counted from Friday 00:00
  const hours = (f = () => ({}), count = 168) => Array.from({ length: count }, (_, h) => ({ time: iso(at(h)), temp: 15, code: 1, precipProb: 5, precip: 0, cloud: 20, ghi: 0, isDay: at(h).getHours() >= 7 && at(h).getHours() < 16, wind: 8, gust: 15, humidity: 75, ...f(h) }));
  const days = (n = 7) => Array.from({ length: n }, (_, i) => { const key = iso(at(i * 24)).slice(0, 10); return { date: key, code: 1, tmax: 10, tmin: 3, sunrise: `${key}T07:00`, sunset: `${key}T16:20`, daylightSec: 33600, precipSum: 0, ghiSum: 5 }; });
  const jetzt = { temp: 15, humidity: 75 };

  // ---- 1. print with the sun
  ok('zeitraum', () => {
    assert.equal(F.zeitraum(+at(14, 20), +at(15, 56), at(12)), 'Heute 14:20–15:56');
    assert.equal(F.zeitraum(+at(22, 10), +at(27), at(12)), 'Heute 22:10 bis morgen 03:00');
    assert.equal(F.zeitraum(+at(55), +at(57), at(12)), 'So 07:00–09:00');
  });
  ok('sonneAntwort', () => {
    const plan = (usableWh, demandWh = 200) => ({ best: { start: +at(13), end: +at(15), usableWh, demandWh }, custom: false, preset: { name: 'Halter', minutes: 120 } });
    const a = F.sonneAntwort(plan(171), at(12));
    assert.deepEqual([a.antwort, a.detail, a.zahl, a.stand], ['Heute 13:00–15:00', 'Halter', '85 %', 'gut'], 'rounded down: the sun never carries more than said');
    assert.equal(F.sonneAntwort(plan(0.5), at(12)).zahl, 'unter 1 %'); assert.equal(F.sonneAntwort(plan(60), at(12)).stand, 'neutral');
    assert.equal(F.sonneAntwort({ custom: false, preset: null }, at(12)), null, 'no solar plant, no question');
    const kein = F.sonneAntwort({ problem: 'Kein Ertrag.', custom: false, preset: { minutes: 120 } }, at(12)); assert.equal(kein.antwort, 'Kein Sonnenfenster'); assert.equal(kein.detail, 'Kein Ertrag.'); assert.equal(kein.zahl, undefined);
    assert.equal(F.sonneAntwort({ ...plan(100), custom: true }, at(12)).detail, 'Eigene Werte');
  });

  // ---- 2. air the workshop
  ok('luft: the best hour', () => {
    assert.equal(F.luft(hours(), { temp: 15 }, at(12)), null, 'no humidity, no answer');
    assert.equal(F.luft(hours(), jetzt, at(12, 40)).beste.jetzt, true, 'the same air all day: now');
    const abend = F.luft(hours((h) => (h === 18 ? { humidity: 50 } : {})), jetzt, at(12, 40)); assert.equal(abend.beste.at, iso(at(18)));
    const nachts = F.luft(hours((h) => (h === 27 ? { humidity: 40 } : h === 32 ? { humidity: 55 } : {})), jetzt, at(12)); assert.equal(nachts.beste.at, iso(at(32)), 'not at 3 in the morning');
    assert.equal(F.luft(hours((h) => (h === 23 ? { humidity: 40 } : {})), jetzt, at(23, 30)).beste.jetzt, true, 'the running hour counts even late: whoever asks is awake');
    const regen = F.luft(hours((h) => (h === 18 ? { humidity: 40, precip: 1, precipProb: 80 } : h === 19 ? { humidity: 40, gust: 60 } : h === 20 ? { humidity: 50 } : {})), jetzt, at(12)); assert.equal(regen.beste.at, iso(at(20)), 'neither in rain nor in gusts');
    assert.equal(F.luft(hours((h) => (h === 14 ? { temp: 14.4 } : {})), jetzt, at(12)).beste.jetzt, true, 'half a degree is no difference');
    assert.equal(F.luft(hours((h) => ({ temp: h === 20 ? -9 : 3 })), { temp: 3, humidity: 75 }, at(12)).beste.jetzt, true, 'below 5 °C every air dries: no waiting');
    assert.equal(F.luft(hours((h) => (h >= 36 ? { humidity: 10 } : {})), jetzt, at(12)).beste.jetzt, true, 'only the next 24 hours');
    assert.equal(F.luft(hours(() => ({ precip: 2, precipProb: 90 })), jetzt, at(12)).beste, undefined);
  });
  ok('luftAntwort: words', () => {
    const w = (h, cur, now = at(12, 40)) => F.luftAntwort(h, cur, now);
    const kalt = w(hours(() => ({ temp: 2.8, humidity: 98 })), { temp: 2.8, humidity: 98 }); assert.deepEqual([kalt.antwort, kalt.detail, kalt.zahl, kalt.stand], ['Jetzt lüften', 'Taupunkt 3 °C, trocknet die Werkstatt', '31 %', 'gut'], 'fog at 3 °C is dry air indoors');
    const schwuel = w(hours((h) => (h === 31 ? { humidity: 60 } : { temp: 22, humidity: 80 })), { temp: 22, humidity: 80 }); assert.equal(schwuel.antwort, 'Rollen zu'); assert.equal(schwuel.stand, 'achtung'); assert.match(schwuel.detail, /^Taupunkt 18 °C\. Lüften besser morgen 7 Uhr\./);
    assert.match(w(hours(() => ({ temp: 22, humidity: 80 })), { temp: 22, humidity: 80 }).detail, /kaum trockener/);
    const grenze = w(hours((h) => ({ temp: 20, humidity: h === 13 ? 68 : 69 })), { temp: 20, humidity: 69 }); assert.equal(grenze.antwort, 'Rollen zu'); assert.match(grenze.detail, /kaum trockener/, 'a hair under the limit is no better hour');
    const bald = w(hours((h) => (h >= 15 && h < 18 ? { temp: 22, humidity: 80 } : {})), jetzt); assert.equal(bald.antwort, 'Jetzt lüften'); assert.equal(bald.detail, 'Ab heute 15 Uhr Rollen zu: Taupunkt bis 18 °C');
    const kurz = (a) => [a.antwort, a.detail, a.zahl], R = { precip: 2, precipProb: 90 }, kalt4 = { temp: 4, humidity: 95 };
    // rain is no damp air: the dew point decides, the rain is only named as what stands in the way
    assert.deepEqual(kurz(w(hours(() => ({ ...R, ...kalt4 })), kalt4)), ['Kurz lüften trocknet', 'Taupunkt 3 °C, Regen: Fenster nur kippen', '33 %'], 'cold rain: the air dries the room');
    const S = { ...R, code: 73 };   // (a day of snow read "Regen: Fenster nur kippen")
    assert.deepEqual(kurz(w(hours(() => ({ ...S, ...kalt4 })), kalt4)).slice(0, 2), ['Kurz lüften trocknet', 'Taupunkt 3 °C, Schnee: Fenster nur kippen']);
    assert.deepEqual([w(hours(() => S), jetzt).antwort, w(hours((h) => (h < 15 ? R : S)), jetzt).antwort], ['Tagsüber nur Schnee', 'Tagsüber nur Regen und Schnee']);
    assert.deepEqual(kurz(w(hours(() => R), jetzt)), ['Tagsüber nur Regen', 'Taupunkt 11 °C. Fenster höchstens kippen', '55 %']);
    assert.deepEqual(kurz(w(hours(() => ({ gust: 60, ...kalt4 })), kalt4)), ['Zum Lüften zu stürmisch', 'Taupunkt 3 °C. Tagsüber Böen ab 50 km/h', '33 %'], 'a storm is a no, also with dry air');
    assert.deepEqual(kurz(w(hours((h) => (h === 12 ? { gust: 60 } : R)), jetzt)).slice(0, 2), ['Tagsüber nur Regen oder Sturm', 'Taupunkt 11 °C']);
    assert.equal(w(hours((h) => (h === 18 ? { humidity: 50 } : {})), jetzt).antwort, 'Heute 18 Uhr lüften');
    assert.equal(F.luftAntwort(hours(), null, at(12)), null);
    // the number belongs to the hour the answer speaks of
    assert.equal(w(hours((h) => (h >= 20 ? { temp: 12, humidity: 45 } : { temp: 12 })), { temp: 12, humidity: 75 }).zahl, '27 %'); assert.equal(w(hours(), jetzt).zahl, '55 %');
    // damp air: "kaum trockener" only when no hour brings drier air
    const heiss = { temp: 28, humidity: 68 }, ab18 = w(hours((h) => (h < 18 ? heiss : { temp: 20, humidity: 70 })), heiss, at(14)); assert.equal(ab18.detail, 'Taupunkt 22 °C. Trockener heute 18 Uhr (Taupunkt 14 °C). PETG, TPU und Nylon vorher trocknen.');
    assert.match(w(hours((h) => (h < 16 ? heiss : { temp: 15, humidity: 70, ...R })), heiss, at(14)).detail, /Trockener heute 16 Uhr bei Regen \(Taupunkt 10 °C\)/);
    assert.match(w(hours((h) => (h < 16 ? heiss : { temp: 15, humidity: 70, ...S })), heiss, at(14)).detail, /Trockener heute 16 Uhr bei Schnee/);
    assert.match(w(hours((h) => (h >= 24 && h < 29 ? { temp: 18, humidity: 80 } : { temp: 22, humidity: 80 })), { temp: 22, humidity: 80 }, at(14)).detail, /Trockener morgen 0 Uhr \(/, 'by night too');
  });
  ok('luftAntwort: a forecast without hourly humidity', () => {
    const ohne = (f = () => ({})) => hours((h) => ({ humidity: undefined, ...f(h) })), w = (h, cur) => { const a = F.luftAntwort(h, cur, at(12, 40)); return [a.antwort, a.detail, a.zahl]; }, R = { precip: 2, precipProb: 90 };
    assert.deepEqual(w(ohne(), { temp: 9, humidity: 68 }), ['Jetzt lüften', 'Taupunkt 3 °C, trocknet die Werkstatt', '33 %'], 'a dry day is never called rain');
    assert.deepEqual(w(ohne(), jetzt), ['Jetzt lüften', 'Taupunkt 11 °C', '55 %']);
    assert.deepEqual(w(ohne(), { temp: 28, humidity: 68 }).slice(0, 2), ['Rollen zu', 'Taupunkt 22 °C. PETG, TPU und Nylon vorher trocknen.'], 'nothing is said about hours nobody knows');
    assert.deepEqual(w(ohne((h) => (h < 15 ? R : {})), jetzt), ['Heute 15 Uhr lüften', 'Jetzt Taupunkt 11 °C, dann trocken und ohne Sturm', undefined]);
    assert.equal(w(ohne(() => R), jetzt)[0], 'Tagsüber nur Regen');
  });

  // ---- 3. paint and glue outdoors
  ok('draussenAntwort', () => {
    const a = F.draussenAntwort(hours((h) => ({ temp: h === 13 ? 14 : 15 })), at(12, 40), days()); assert.deepEqual([a.antwort, a.detail, a.zahl], ['Heute 13–16 Uhr', '14 bis 15 °C, Wind bis 8 km/h', '3 h']); assert.equal(a.at, iso(at(13)));
    const kalt = F.draussenAntwort(hours(() => ({ temp: -3 })), at(12)); assert.deepEqual([kalt.antwort, kalt.detail, kalt.stand], ['Kein Fenster in Sicht', 'Bis Do meist zu kalt (unter 8 °C)', 'neutral']);
    assert.match(F.draussenAntwort(hours((h) => (h % 24 < 14 ? { wind: 30 } : { precip: 1 })), at(8)).detail, /meist zu windig/, 'the cause of most daylight hours');
    assert.equal(F.hindernis(hours(() => ({ isDay: false })), at(8)), undefined, 'night is no obstacle worth a word');
    assert.equal(F.draussenAntwort(hours((h) => ([10, 13].includes(h % 24) ? { precip: 1 } : h % 24 === 7 ? { wind: 30 } : {})), at(12), days()).detail, 'Bis Do keine 3 Stunden am Stück, immer wieder zu nass', 'three of nine hours are not "meist"');
    // the sun goes down at 16:20: the hour from 16 on is not one of daylight, though its stamp is
    const nach15 = hours((h) => ({ isDay: h % 24 >= 7 && h % 24 <= 16, ...(h < 14 ? { precip: 1 } : {}) }));
    assert.equal(F.draussenAntwort(nach15, at(12), days()).antwort, 'Morgen 7–16 Uhr', '14 to 16:20 are no three hours');
    assert.equal(F.draussenAntwort(nach15, at(12)).antwort, 'Morgen 7–16 Uhr', 'without sun times the last hour of light is left out');
    assert.equal(F.draussenAntwort(nach15, at(12), days().map((d) => ({ ...d, sunset: `${d.date}T17:00` }))).antwort, 'Heute 14–17 Uhr');
    const nebel = F.draussenAntwort(hours(() => ({ code: 45, humidity: undefined })), at(8), days()); assert.deepEqual([nebel.antwort, nebel.detail], ['Kein Fenster in Sicht', 'Bis Do meist zu feucht'], 'fog is damp, humidity or not');
    assert.match(F.draussenAntwort([], at(8)).detail, /reicht nicht/);
    // every limit that can say "zu nass" or "zu windig" stands in the rule: the rain risk at 0 mm and the gusts too
    const stunde = hours()[12], grund = (f) => W.draussenGrund({ ...stunde, ...f });
    assert.deepEqual([grund({}), grund({ gust: 34 }), grund({ gust: 35 }), grund({ precipProb: 24 }), grund({ precipProb: 25 }), grund({ gust: undefined })], [[], [], ['wind'], [], ['regen'], []]);
    assert.deepEqual([W.DRAUSSEN.boee, W.DRAUSSEN.risk, W.DRAUSSEN.wind], [35, 25, 15], 'no limit moved');
    const boeen = F.draussenAntwort(hours(() => ({ wind: 10, gust: 36 })), at(8), days()), risiko = F.draussenAntwort(hours(() => ({ precipProb: 26 })), at(8), days());
    assert.deepEqual([boeen.detail, risiko.detail], ['Bis Do meist zu windig', 'Bis Do meist zu nass']);
    assert.equal(boeen.regel, 'Mindestens 3 Stunden bei Tageslicht: kein Regen (Risiko unter 25 %), ab 8 °C, höchstens 85 % Luftfeuchte, Wind unter 15 km/h, Böen unter 35 km/h. Was dein Lack verlangt, steht auf der Dose.');
    assert.equal(a.regel, boeen.regel, 'the same rule with and without a window');
    // the visible line says the rule the answer reckons with, not a shorter one: every limit of DRAUSSEN, from the same text
    const D = W.DRAUSSEN;
    assert.equal(FAUSTREGELN, 'Faustregeln der App: Rollen zu ab 14 °C Taupunkt; draußen: kein Regen (Risiko unter 25 %), ab 8 °C, höchstens 85 % Luftfeuchte, Wind unter 15 km/h, Böen unter 35 km/h.');
    for (const grenze of [`unter ${D.risk} %`, `ab ${D.temp} °C`, `${D.humidity} % Luftfeuchte`, `Wind unter ${D.wind} km/h`, `Böen unter ${D.boee} km/h`]) assert.ok(FAUSTREGELN.includes(grenze) && boeen.regel.includes(grenze), `a limit of the rule is missing in a text: ${grenze}`);
    assert.ok(Object.keys(D).length === 5 && FAUSTREGELN.includes(F.DRAUSSEN_REGEL) && boeen.regel.includes(F.DRAUSSEN_REGEL), 'a new limit of DRAUSSEN belongs into DRAUSSEN_REGEL');
  });

  // ---- the band of the sky
  ok('himmel', () => {
    const h = hours().slice(11, 36); const p = F.himmel(h, days());
    const bei = (d) => p.find((x) => x.t === +d)?.licht;
    assert.equal(bei(at(12)), 'tag'); assert.equal(bei(at(16, 20)), 'daemmer'); assert.equal(bei(at(17)), 'nacht'); assert.equal(bei(at(16)), undefined, 'an hour inside a twilight is left to the blend'); assert.equal(bei(at(24)), 'nacht'); assert.equal(bei(at(31)), 'daemmer', 'sunrise of the next day');
    assert(p.every((x, i) => !i || x.t > p[i - 1].t), 'in the order of time'); assert(p[0].t <= +at(10, 30) && p[p.length - 1].t >= +at(35, 30), 'covers half an hour more on both sides');
    assert.deepEqual([...new Set(F.himmel(h, []).map((x) => x.licht))], ['ohne'], 'no sunrise known: a plain band');
    assert.deepEqual(F.himmel([], days()), []);
    assert.deepEqual([...new Set(F.himmel(h, [{ ...days()[0], sunrise: '', sunset: undefined }]).map((x) => x.licht))], ['ohne']);
    assert.equal(F.himmel(hours(() => ({ cloud: 140 })).slice(10, 14), days())[0].wolken, 1); assert.equal(F.himmel(hours(() => ({ cloud: undefined })).slice(10, 14), days())[0].wolken, 0);
  });
  ok('nasseStunden, himmelFarbe', () => {
    const r = F.nasseStunden(hours((h) => (h === 13 ? { precip: 2, precipProb: 80 } : h === 14 ? { precip: 1, precipProb: 80, code: 73 } : h === 15 ? { precip: 1, precipProb: 10 } : {})).slice(12, 18));
    assert.deepEqual(r.map((x) => [x.t, x.schnee]), [[+at(13, 30), false], [+at(14, 30), true]], 'in the middle of their hour; not at a risk under 30 %');
    assert.match(F.himmelFarbe({ licht: 'tag', wolken: 0 }), /grau.* 0%/); assert.match(F.himmelFarbe({ licht: 'tag', wolken: 1 }), / 92%/); assert.match(F.himmelFarbe({ licht: 'ohne', wolken: 1 }), /^var\(--hb-ohne/);
  });
  console.log(`werkstattwetter-test: ${n} groups OK`);
} finally { await vite.close(); }
